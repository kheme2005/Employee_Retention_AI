import hashlib
from backend.policy import thresholds
from backend.activity import log
import json
from contextlib import closing
from uuid import UUID
from datetime import date, datetime, timezone
from typing import Literal

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, Field

from backend.access import RecordId, Workspace
from backend.database import get_connection, placeholder
from backend.insights import ManualInsightRequest, explain_employee, explain_manual_employee

router = APIRouter(prefix="/api/retention-plans", tags=["Retention Plans"])

VALID_STATUSES = {"Pending", "In Progress", "Completed"}


class Details(BaseModel):
    priority: Literal["Low", "Medium", "High"] = "Medium"
    assignee: str = Field(default="",max_length=120)
    follow_up: date | None = None


class RetentionPlanCreate(Details):
    employee_number: int = Field(gt=0, strict=True)
    request_id: UUID | None = None
    action_items: list[str] = Field(default_factory=list, max_length=5)
    target_date: date | None = None
    notes: str = Field(default="", max_length=4000)


class ManualRetentionPlanCreate(ManualInsightRequest,Details):
    person_id: UUID | None = None
    request_id: UUID | None = None
    action_items: list[str] = Field(default_factory=list, max_length=5)
    target_date: date | None = None
    notes: str = Field(default="", max_length=4000)


class RetentionPlanUpdate(Details):
    checked: list[int] = Field(default_factory=list,max_length=5)
    archived: bool = False
    status: Literal["Pending", "In Progress", "Completed"] | None = None
    target_date: date | None = None
    notes: str | None = Field(default=None, max_length=4000)


def serialize_plan(row):
    item = dict(row)
    item.pop("workspace_id")
    item["checked"] = json.loads(item.get("checked") or "[]")

    raw_actions = item.get("action_items") or "[]"

    try:
        item["action_items"] = (
            json.loads(raw_actions)
            if isinstance(raw_actions, str)
            else raw_actions
        )
    except (json.JSONDecodeError, TypeError):
        item["action_items"] = []

    # The original employee data is stored for record-keeping,
    # but is not returned in the plans list.
    item.pop("employee_data", None)
    item.pop("request_id", None)
    item.pop("request_hash", None)

    return item


def get_safe_employee_data(data):
    return {
        key: (
            value.item()
            if hasattr(value, "item")
            else value
        )
        for key, value in data.items()
    }


@router.get("")
def list_retention_plans(
    workspace: Workspace,
    search: str = Query(default="", max_length=200),
    status: str = Query(default="All")
):
    if status not in {"All", *VALID_STATUSES}:
        raise HTTPException(status_code=400, detail="Invalid plan status.")

    connection = get_connection()
    try:
        mark = placeholder()
        sql = f"SELECT * FROM retention_plans WHERE workspace_id = {mark}"
        values = [workspace]

        if status != "All":
            sql += f" AND status = {mark}"
            values.append(status)

        if search.strip():
            term = f"%{search.strip().lower()}%"
            sql += (
                f" AND (CAST(employee_number AS TEXT) LIKE {mark}"
                f" OR LOWER(department) LIKE {mark}"
                f" OR LOWER(job_role) LIKE {mark}"
                f" OR LOWER(source_type) LIKE {mark})"
            )
            values.extend([term, term, term, term])

        sql += " ORDER BY id DESC"

        rows = connection.execute(sql, values).fetchall()
        plans = [serialize_plan(row) for row in rows]

        counts = {
            "total": len(plans),
            "pending": 0,
            "in_progress": 0,
            "completed": 0
        }

        for plan in plans:
            key = {
                "Pending": "pending",
                "In Progress": "in_progress",
                "Completed": "completed"
            }[plan["status"]]

            counts[key] += 1

        return {
            "total": len(plans),
            "summary": counts,
            "plans": plans
        }

    finally:
        connection.close()


@router.post("")
def create_retention_plan(record: RetentionPlanCreate, workspace: Workspace):
    if workspace.startswith("user_"):
        raise HTTPException(403,"Benchmark plans belong in demo mode.")
    insight = explain_employee(record.employee_number,thresholds(workspace))
    return save_plan(record, insight, "Dataset", record.employee_number, workspace)


@router.post("/manual")
def create_manual_retention_plan(record: ManualRetentionPlanCreate, workspace: Workspace):
    return save_plan(record, explain_manual_employee(record,thresholds(workspace)), "Manual", None, workspace)


def save_plan(record, insight, source, employee_number, workspace):
    available = {
        item["recommended_action"]: item
        for item in insight["retention_recommendations"]
    }
    requested = record.action_items
    # Preserve the dataset endpoint's default while supporting notes-only manual plans.
    if source == "Dataset" and "action_items" not in record.model_fields_set:
        requested = list(available)
    if len(set(requested)) != len(requested) or any(a not in available for a in requested):
        raise HTTPException(400, "Select each current recommendation at most once.")
    selected = [available[action] for action in requested]
    employee = get_safe_employee_data(insight["employee_data"])
    now = datetime.now(timezone.utc).isoformat(timespec="seconds")
    request_id = str(record.request_id) if record.request_id else None
    fingerprint = None
    if request_id:
        if workspace != "legacy":
            request_id = f"{workspace}:{request_id}"
        # Explicitly clearing all actions differs from omitting them on dataset plans.
        fields = record.model_dump(mode="json")
        if source == "Dataset":
            fields["action_items"] = requested
        payload = json.dumps(fields, sort_keys=True)
        fingerprint = hashlib.sha256(payload.encode()).hexdigest()
    person = getattr(record,"person_id",None)
    values = (
        employee_number, employee["Department"], employee["JobRole"],
        insight["risk_level"], insight["attrition_probability"], insight["prediction"],
        "Pending", record.target_date.isoformat() if record.target_date else None,
        record.notes.strip(), json.dumps(selected), now, now, source,
        json.dumps(employee), request_id, fingerprint, workspace,
        str(person) if person else None,record.priority,record.assignee,record.follow_up.isoformat() if record.follow_up else None,
    )
    mark = placeholder()
    with closing(get_connection()) as db:
        if person:
            from backend.access import verify_link
            verify_link(db, workspace, person, record.employee_data)
        # The unique index arbitrates simultaneous requests, including across workers.
        row = db.execute(f"""
            INSERT INTO retention_plans (
                employee_number, department, job_role, risk_level,
                attrition_probability, prediction, status, target_date,
                notes, action_items, created_at, updated_at, source_type,
                employee_data, request_id, request_hash, workspace_id,person_id,priority,assignee,follow_up
            ) VALUES ({", ".join([mark] * len(values))})
            ON CONFLICT (request_id) DO NOTHING RETURNING id
        """, values).fetchone()
        if row is None:
            row = db.execute(
                f"SELECT id, request_hash FROM retention_plans WHERE request_id={mark} AND workspace_id={mark}",
                (request_id, workspace),
            ).fetchone()
            if not row or row["request_hash"] != fingerprint:
                raise HTTPException(409, "This request ID was already used for a different plan.")
        else:
            log(db,workspace,"Plans","Plan created")
        db.commit()
        return {"message": "Retention plan created successfully.", "id": row["id"]}


@router.patch("/{plan_id}")
def update_retention_plan(plan_id: RecordId, update: RetentionPlanUpdate, workspace: Workspace):
    changes = update.model_dump(exclude_unset=True)
    if "checked" in changes:
        with closing(get_connection()) as db:
            mark = placeholder()
            row=db.execute(f"SELECT action_items FROM retention_plans WHERE id={mark} AND workspace_id={mark}",(plan_id,workspace)).fetchone()
            if not row:
                raise HTTPException(404,"Plan unavailable.")
            if any(i<0 or i>=len(json.loads(row["action_items"])) for i in changes["checked"]):
                raise HTTPException(422,"Invalid checklist item.")
        changes["checked"]=json.dumps(sorted(set(changes["checked"])))
    if "archived" in changes:
        changes["archived"]=int(changes["archived"])
    if changes.get("follow_up"):
        changes["follow_up"]=changes["follow_up"].isoformat()

    if "status" in changes and changes["status"] is None:
        raise HTTPException(422, "Select a valid plan status.")

    if not changes:
        raise HTTPException(
            status_code=400,
            detail="No changes were provided."
        )

    if "target_date" in changes:
        changes["target_date"] = (
            changes["target_date"].isoformat()
            if changes["target_date"] else None
        )

    if "notes" in changes and changes["notes"] is not None:
        changes["notes"] = changes["notes"].strip()

    changes["updated_at"] = datetime.now(timezone.utc).isoformat(
        timespec="seconds"
    )

    connection = get_connection()

    try:
        mark = placeholder()
        assignments = ", ".join(
            f"{column} = {mark}"
            for column in changes
        )

        values = list(changes.values()) + [plan_id, workspace]

        cursor = connection.execute(
            f"UPDATE retention_plans SET {assignments} WHERE id = {mark} AND workspace_id = {mark}",
            values
        )

        if cursor.rowcount:
            log(connection,workspace,"Plans","Plan marked "+changes["status"] if "status" in changes else "Plan updated")
        connection.commit()

        if cursor.rowcount == 0:
            raise HTTPException(
                status_code=404,
                detail="Retention plan not found."
            )

        return {"message": "Retention plan updated successfully."}

    finally:
        connection.close()


@router.delete("/{plan_id}")
def delete_retention_plan(plan_id: RecordId, workspace: Workspace):
    connection = get_connection()

    try:
        mark = placeholder()

        if connection.execute(f"SELECT 1 FROM outcomes WHERE plan_id={mark} AND workspace_id={mark}",(plan_id,workspace)).fetchone():
            raise HTTPException(409,"Archive this plan to preserve recorded follow-ups.")
        cursor = connection.execute(
            f"DELETE FROM retention_plans WHERE id = {mark} AND workspace_id = {mark}",
            (plan_id, workspace)
        )

        if cursor.rowcount:
            log(connection,workspace,"Plans","Plan deleted")
        connection.commit()

        if cursor.rowcount == 0:
            raise HTTPException(
                status_code=404,
                detail="Retention plan not found."
            )

        return {"message": "Retention plan deleted successfully."}

    finally:
        connection.close()
