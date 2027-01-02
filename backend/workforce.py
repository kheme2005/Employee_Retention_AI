"""Owner-scoped workforce, immutable demo directory and batch scoring."""

import base64
import hashlib
from contextlib import closing
from datetime import datetime, timezone
from functools import lru_cache
import json
import re
from typing import Literal
from uuid import uuid4, UUID

import pandas as pd
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field, ValidationError, ConfigDict

from backend.activity import log
from backend.policy import thresholds,DEFAULT
from backend.access import Workspace
from backend.database import get_connection, placeholder, USE_POSTGRES
from backend.scoring import EmployeeInput, df, probabilities, result_fields, MODEL_VERSION
from src.employee_features import add_employee_features

router = APIRouter(prefix="/api/work", tags=["Workforce"])
FIELDS = list(EmployeeInput.model_fields)
COLUMNS = ["EmployeeNumber", "Name", "Attrition", *FIELDS]
mark = placeholder()


def now():
    return datetime.now(timezone.utc).isoformat(timespec="microseconds")


def private(owner):
    if not owner.startswith("user_"):
        raise HTTPException(403, "Sign in with a passkey to manage employees.")


def query(db, sql, *values):
    return db.execute(sql.replace("?", mark), values)


def many(db, sql, rows):
    with closing(db.cursor()) as cursor:
        cursor.executemany(sql.replace("?", mark), rows)
        if cursor.rowcount != len(rows):
            raise HTTPException(409, "Selection changed. Refresh before resubmitting.")


# A short-lived counter only while an import or batch is active, in the single API worker.
_progress = {}


@router.get("/progress/{request_id}")
def progress(request_id: UUID, owner: Workspace):
    private(owner)
    return {"completed": _progress.get((owner, request_id), 0)}


def encode(data):
    return json.dumps(data, separators=(",", ":"), allow_nan=False)


def event(db, table, owner, data, key=None, plan=None):
    key = str(key or uuid4())
    values = [key, owner, now(), encode(data)]
    if plan is not None:
        values.append(plan)
    cursor = query(
        db,
        f"INSERT INTO {table} VALUES ({','.join(['?'] * len(values))}) ON CONFLICT(id) DO NOTHING",
        *values,
    )
    if not cursor.rowcount:
        raise HTTPException(409, "Request already processed. Refresh to check the saved result.")
    return key


def events(db, table, owner, limit=200):
    rows = query(
        db,
        f"SELECT id,created,payload FROM {table} WHERE workspace_id=? ORDER BY created DESC LIMIT ?",
        owner,
        limit,
    )
    return [dict(json.loads(row["payload"]), id=row["id"], created=row["created"]) for row in rows]


@lru_cache(maxsize=4)
def benchmark(limits=DEFAULT):
    return [
        dict(
            id="demo-" + str(row["EmployeeNumber"]),
            number=str(row["EmployeeNumber"]),
            name="",
            actual=row["Attrition"],
            archived=0,
            employee_data={k: row[k] for k in FIELDS},
            **result_fields(value,limits),
        )
        for row, value in zip(df.to_dict("records"), probabilities(df))
    ]


def profile(row):
    return dict(
        id=row["id"],
        number=row["number"],
        name=row["name"],
        actual=row["actual"],
        archived=row["archived"],
        updated=row["updated"],
        employee_data=json.loads(row["employee_data"]),
        **json.loads(row["score_data"] or "{}"),
    )


@router.get("")
def workspace(owner: Workspace) -> dict:
    # A declared response lets FastAPI serialize the roster directly with Pydantic.
    if owner == "legacy":
        raise HTTPException(403, "Use the recovery endpoints.")
    signed = owner.startswith("user_")
    with closing(get_connection()) as db:
        limits=thresholds(owner,db)
        personnel = (
            [
                profile(row)
                for row in query(
                    db, "SELECT * FROM people WHERE workspace_id=? ORDER BY updated DESC", owner
                )
            ]
            if signed
            else benchmark(limits)
        )
        prefs = query(db, "SELECT label,seen FROM preferences WHERE workspace_id=?", owner).fetchone()
        return dict(
            guide_key=hashlib.sha256(("guide:" + owner).encode()).hexdigest()[:32],
            has_predictions=bool(query(db, "SELECT 1 FROM prediction_history WHERE workspace_id=? LIMIT 1",owner).fetchone()),
            people=personnel, thresholds=limits,
            private=signed,
            fields=EmployeeInput.model_json_schema()["properties"],
            settings=dict(prefs) if prefs else {},
            model=MODEL_VERSION,
            imports=events(db, "imports", owner, 30),
            batches=events(db, "batches", owner, 5),
            scenarios=events(db, "scenarios", owner),
            outcomes=events(db, "outcomes", owner, 10000),
        )


class Settings(BaseModel):
    label: str = Field(max_length=60)
    read: bool = False


@router.patch("/settings")
def settings(body: Settings, owner: Workspace):
    with closing(get_connection()) as db:
        query(
            db,
            """INSERT INTO preferences VALUES (?,?,?) ON CONFLICT(workspace_id)
            DO UPDATE SET label=excluded.label,seen=COALESCE(excluded.seen,preferences.seen)""",
            owner,
            body.label.strip(),
            now() if body.read else None,
        )
        db.commit()
    return {"message": "Preferences saved."}


class Person(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    number: str = Field(min_length=1, max_length=64, pattern=r"^[\w][\w ./-]*$")
    name: str = Field(default="", max_length=100, pattern=r"^(?:[^=+@\-\x00-\x1f][^\x00-\x1f]*)?$")
    actual: Literal["Yes", "No"] | None = None
    employee_data: EmployeeInput


def insert(db, owner, person):
    key = str(uuid4())
    row = query(
        db,
        """INSERT INTO people (id,workspace_id,number,normalized,name,employee_data,actual,updated)
        VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(workspace_id,normalized) DO NOTHING RETURNING id""",
        key,
        owner,
        person.number,
        person.number.casefold(),
        person.name,
        person.employee_data.model_dump_json(),
        person.actual,
        now(),
    ).fetchone()
    if not row:
        raise HTTPException(409, "Employee number already exists, including archived employees.")
    return key


@router.post("/people")
def create(body: Person, owner: Workspace):
    private(owner)
    with closing(get_connection()) as db:
        key = insert(db, owner, body)
        log(db,owner,"Employees","Employee created",snapshot=True)
        db.commit()
        return {"id": key}


class Archive(BaseModel):
    archived: bool


@router.patch("/people/{key}")
def edit(key: UUID, body: Person | Archive, owner: Workspace):
    private(owner)
    with closing(get_connection()) as db:
        if isinstance(body, Archive):
            result = query(
                db,
                "UPDATE people SET archived=?,updated=? WHERE id=? AND workspace_id=?",
                int(body.archived),
                now(),
                str(key),
                owner,
            )
        else:
            if query(
                db,
                "SELECT id FROM people WHERE normalized=? AND workspace_id=? AND id<>?",
                body.number.casefold(),
                owner,
                str(key),
            ).fetchone():
                raise HTTPException(409, "Employee number already exists.")
            result = query(
                db,
                """UPDATE people SET number=?,normalized=?,name=?,employee_data=?,actual=?,updated=?,score_data=NULL
                WHERE id=? AND workspace_id=? AND archived=0""",
                body.number,
                body.number.casefold(),
                body.name,
                body.employee_data.model_dump_json(),
                body.actual,
                now(),
                str(key),
                owner,
            )
        if not result.rowcount:
            raise HTTPException(404, "Employee unavailable.")
        action=("Employee archived" if body.archived else "Employee restored") if isinstance(body,Archive) else "Employee updated"
        log(db,owner,"Employees",action,snapshot=isinstance(body,Archive))
        db.commit()
        return {"message": "Employee updated."}


class Upload(BaseModel):
    kind: Literal["csv", "xlsx"]
    content: str = Field(max_length=2666670)
    mapping: dict[str, str] = Field(default_factory=dict, max_length=48)
    confirm: bool = False
    request_id: UUID = Field(default_factory=uuid4)


def canonical(header):
    return re.sub("[^a-z0-9]", "", header.lower())


@router.post("/import")
def upload(body: Upload, owner: Workspace):
    private(owner)
    try:
        return import_rows(body, owner)
    finally:
        _progress.pop((owner, body.request_id), None)


def import_rows(body, owner):
    from backend.sheets import parse

    rows = parse(body.content, body.kind)
    headers = rows.pop(0)
    aliases = {canonical(k): k for k in COLUMNS}
    aliases.update(employeeid="EmployeeNumber", employeename="Name")
    mapped = [body.mapping.get(h, aliases.get(canonical(h), "")) for h in headers]
    missing = [k for k in ["EmployeeNumber", *FIELDS] if k not in mapped]
    repeated = [k for k in COLUMNS if mapped.count(k) > 1]
    issues = []
    people = []
    duplicate = empty = 0
    with closing(get_connection()) as db:
        seen = {
            row["normalized"]
            for row in query(db, "SELECT normalized FROM people WHERE workspace_id=?", owner)
        }
        for index, cells in enumerate(rows, 2):
            item = dict(zip(mapped, cells))
            number = item.get("EmployeeNumber", "").casefold()
            errors = []
            if len(cells) > len(headers):
                errors.append("Unexpected extra columns")
            if number and number in seen:
                duplicate += 1
                errors.append("Duplicate employee number")
            seen.add(number)
            empty += sum(not item.get(k) for k in ["EmployeeNumber", *FIELDS])
            try:
                person = Person(
                    number=item.get("EmployeeNumber", ""),
                    name=item.get("Name", ""),
                    actual=item.get("Attrition") or None,
                    employee_data={k: item.get(k) for k in FIELDS},
                )
                if not errors:
                    people.append(person)
            except ValidationError as exc:
                errors.extend(f"{e['loc'][-1]} · {e['msg']}" for e in exc.errors(include_input=False))
            if errors:
                issues.append({"row": index, "error": " / ".join(errors)})
        result = dict(
            headers=headers,
            mapped=mapped,
            missing=missing,
            repeated=repeated,
            preview=rows[:6],
            total=len(rows),
            valid=len(people),
            duplicates=duplicate,
            empty=empty,
            issues=issues,
        )
        if body.confirm:
            if issues or missing or repeated:
                raise HTTPException(422, "Resolve all errors and revalidate. No rows imported.")
            if len(seen) > 5000:
                raise HTTPException(413, "Workspace limit is 5,000 employees.")
            ids = []
            for offset in range(0, len(people), 250):
                entries = []
                for person in people[offset : offset + 250]:
                    key = str(uuid4())
                    ids.append(key)
                    entries.append(
                        (
                            key,
                            owner,
                            person.number,
                            person.number.casefold(),
                            person.name,
                            person.employee_data.model_dump_json(),
                            person.actual,
                            now(),
                        )
                    )
                many(
                    db,
                    """INSERT INTO people (id,workspace_id,number,normalized,name,employee_data,actual,updated)
                    VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(workspace_id,normalized) DO NOTHING""",
                    entries,
                )
                _progress[(owner, body.request_id)] = len(ids)
            log(db,owner,"Imports","Dataset imported",len(ids),snapshot=True)
            result["id"] = event(db, "imports", owner, dict(kind=body.kind, count=len(ids), ids=ids))
            db.commit()
        return result


class Batch(BaseModel):
    ids: list[UUID] = Field(min_length=1, max_length=2000)
    request_id: UUID
    save: bool = False


@router.post("/batch")
def batch(body: Batch, owner: Workspace):
    private(owner)
    try:
        return run_batch(body, owner)
    finally:
        _progress.pop((owner, body.request_id), None)


def run_batch(body, owner):
    ids = list(map(str, body.ids))
    if len(set(ids)) != len(ids):
        raise HTTPException(422, "Select each employee once.")
    with closing(get_connection()) as db:
        marks = ",".join(["?"] * len(ids))
        if not USE_POSTGRES:
            db.execute("BEGIN IMMEDIATE")
        lock = " FOR UPDATE" if USE_POSTGRES else ""
        rows = query(
            db,
            f"SELECT * FROM people WHERE workspace_id=? AND archived=0 AND id IN ({marks}) ORDER BY id{lock}",
            owner,
            *ids,
        ).fetchall()
        limits=thresholds(owner,db)
        results = []
        if rows:
            inputs = [json.loads(r["employee_data"]) for r in rows]
            scores = probabilities(add_employee_features(pd.DataFrame(inputs)))
            for offset in range(0, len(rows), 250):
                updates = []
                snapshots = []
                for i in range(offset, min(len(rows), offset + 250)):
                    r, d = rows[i], inputs[i]
                    result = result_fields(scores[i],limits)
                    updates.append((encode(result), owner, r["id"]))
                    results.append(
                        dict(
                            id=r["id"],
                            number=r["number"],
                            department=d["Department"],
                            role=d["JobRole"],
                            **result,
                        )
                    )
                    if body.save:
                        stamp = now()
                        snapshots.append(
                            (
                                stamp,
                                stamp,
                                result["risk_level"] + " Risk",
                                d["Department"],
                                d["JobRole"],
                                result["prediction"],
                                result["attrition_probability"],
                                limits[1],
                                r["employee_data"],
                                owner,
                                r["id"],
                                str(body.request_id),
                                MODEL_VERSION,limits[0],
                            )
                        )
                many(db, "UPDATE people SET score_data=? WHERE workspace_id=? AND id=?", updates)
                if snapshots:
                    many(
                        db,
                        """INSERT INTO prediction_history
                       (created_at, prediction_date, risk_category, department,job_role,prediction,attrition_probability,
                        threshold,employee_data,workspace_id,person_id,batch_id,model_version,medium_threshold)
                       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
                        snapshots,
                    )
                _progress[(owner, body.request_id)] = len(results)
        done = {r["id"] for r in results}
        result = dict(
            results=results,
            failed=[k for k in ids if k not in done],
            saved=body.save,
            model=MODEL_VERSION,
        )
        result["thresholds"]=limits
        log(db,owner,"Predictions","Bulk prediction completed",len(results))
        key = event(db, "batches", owner, result, body.request_id)
        db.commit()
        return dict(result, id=key)


class Selection(BaseModel):
    ids: list[int] = Field(min_length=1, max_length=1000)


@router.post("/remove-history")
def remove_history(body: Selection, owner: Workspace):
    if any(i < 1 or i > 9223372036854775807 for i in body.ids):
        raise HTTPException(422, "Invalid record ID.")
    with closing(get_connection()) as db:
        marks = ",".join(["?"] * len(body.ids))
        result = query(
            db,
            f"DELETE FROM prediction_history WHERE workspace_id=? AND id IN ({marks})",
            owner,
            *body.ids,
        )
        if result.rowcount != len(body.ids):
            raise HTTPException(409, "Selection changed. Refresh history.")
        db.commit()
        return {"message": "Selected predictions deleted."}


class Export(BaseModel):
    kind: Literal["pdf", "csv", "xlsx"]
    title: str = Field(max_length=100)
    filters: str = Field(default="All", max_length=500)
    summary: str = Field(default="", max_length=500)
    rows: list[list[str | int | float | None]] = Field(max_length=10001, min_length=1)
    template: bool = False


@router.post("/export")
def export(body: Export, owner: Workspace):
    from backend.sheets import pdf, spreadsheet

    rows = body.rows
    if body.template:
        rows = [
            COLUMNS,
            ["SAMPLE-01", "Fictional example", "", *benchmark()[0]["employee_data"].values()],
        ]
    if (
        not 1 <= len(rows[0]) <= 48
        or any(len(r) != len(rows[0]) for r in rows)
        or sum(map(len, rows)) > 150000
    ):
        raise HTTPException(422, "Choose fewer rows or columns.")
    if body.kind == "pdf":
        if len(rows) > 2001 or len(rows[0]) > 16 or any(len(str(v)) > 600 for r in rows for v in r):
            raise HTTPException(422, "Narrow the selection or export the full table as Excel.")
        raw = pdf(
            rows,
            body.title,
            "Private workspace" if owner.startswith("user_") else "Browser demo",
            body.filters,
            body.summary,
        )
    else:
        raw = spreadsheet(rows, body.kind)
    return {"content": base64.b64encode(raw).decode()}


class RiskPolicy(BaseModel):
    medium:int=Field(strict=True,gt=0,lt=100)
    high:int=Field(strict=True,gt=0,lt=100)


@router.patch("/thresholds")
def set_policy(body:RiskPolicy,owner:Workspace):
    if body.medium>=body.high:
        raise HTTPException(422,"Medium must be lower than High.")
    limits=(body.medium,body.high)
    with closing(get_connection()) as db:
        if not USE_POSTGRES:
            db.execute("BEGIN IMMEDIATE")
        query(db,"""INSERT INTO risk_policy VALUES (?,?,?) ON CONFLICT(workspace_id)
            DO UPDATE SET medium=excluded.medium,high=excluded.high""",owner,*limits)
        # Reclassify from the original inputs, never from rounded displayed scores.
        lock=" FOR UPDATE" if USE_POSTGRES else ""
        rows=query(db,"SELECT id,employee_data FROM people WHERE workspace_id=? AND score_data IS NOT NULL ORDER BY id"+lock,owner).fetchall()
        if rows:
            data=pd.DataFrame([json.loads(row["employee_data"]) for row in rows])
            scores=probabilities(add_employee_features(data))
            many(db,"UPDATE people SET score_data=? WHERE id=? AND workspace_id=?",
                [(encode(result_fields(score,limits)),row["id"],owner) for row,score in zip(rows,scores)])
        log(db,owner,"Settings","Risk thresholds updated")
        db.commit()
    return {"message":"Risk thresholds saved."}
