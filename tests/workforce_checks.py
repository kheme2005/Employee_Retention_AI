"""Shared synthetic checks called only inside the SQLite and loopback PostgreSQL harness."""

from base64 import b64encode
from contextlib import closing
from datetime import date
from io import BytesIO
from uuid import uuid4
import importlib
import secrets
import time
import unittest


def check_workforce():
    from fastapi import HTTPException, Response
    from openpyxl import load_workbook, Workbook
    from backend import workforce as w, followups as f, retention as plans, history, passkeys
    from backend.database import get_connection, migrate
    from backend.sheets import parse, spreadsheet, pdf
    from backend.scoring import score, prepare_features, result_fields
    from backend.evaluation import evaluation

    case = unittest.TestCase()
    owner, other = "user_sample", "user_second"
    with closing(get_connection()) as db:
        for user in [owner, other]:
            w.query(db, "INSERT INTO passkeys VALUES (?, ?, 0, ?)", user, "synthetic", user)
            w.query(db, "INSERT INTO accounts(workspace_id) VALUES (?)",user)
        token = "session_" + secrets.token_hex(32)
        w.query(
            db,
            "INSERT INTO login_sessions VALUES (?,?,?,?)",
            passkeys.digest(token),
            owner,
            int(time.time()) + 600,
            "http://localhost:5173",
        )
        db.commit()
    importlib.reload(passkeys)
    case.assertEqual(passkeys.session_workspace(token), owner)
    passkeys.logout(Response(), "Bearer " + token)
    with case.assertRaises(HTTPException):
        passkeys.session_workspace(token)

    def file(rows, kind="csv", confirm=False):
        return w.Upload(content=b64encode(spreadsheet(rows, kind)).decode(), kind=kind, confirm=confirm)

    def row(index):
        b = w.benchmark()[index]
        return [str(index + 1), "Fictional", b["actual"], *[b["employee_data"][k] for k in w.FIELDS]]

    sample = [w.COLUMNS, row(0)]
    for kind in ["csv", "xlsx"]:
        case.assertEqual(w.upload(file(sample, kind), owner)["valid"], 1)
    broken = row(1)
    broken[3] = ""
    broken[4] = "not a category"
    bad = file([*sample, row(0), broken])
    summary = w.upload(bad, owner)
    case.assertEqual((summary["valid"], summary["duplicates"], summary["empty"]), (1, 1, 1))
    with case.assertRaises(HTTPException):
        w.upload(bad.model_copy(update={"confirm": True}), owner)
    case.assertFalse(w.workspace(owner)["people"])
    with case.assertRaises(HTTPException):
        w.upload(file(sample), "demo")
    for raw in [b"bad workbook", b"PK"]:
        with case.assertRaises(HTTPException):
            parse(b64encode(raw), "xlsx")
    book = Workbook()
    book.active.append(["Header"])
    book.active.append(["=1+1"])
    buf = BytesIO()
    book.save(buf)
    with case.assertRaises(HTTPException):
        parse(b64encode(buf.getvalue()), "xlsx")
    values = [["Test"], [" =1+1"], ["@SUM(A1)"], ["-1+1"], ["+1"]]
    for kind in ["csv", "xlsx"]:
        exported = spreadsheet(values, kind)
        case.assertTrue(all(r[0].startswith("'") for r in parse(b64encode(exported), kind)[1:]))
        if kind == "xlsx":
            case.assertTrue(
                all(c.data_type != "f" for c in load_workbook(BytesIO(exported)).active["A"])
            )
    try:
        from pypdf import PdfReader
    except ImportError:
        print("Optional PDF reader unavailable")
    else:
        content = pdf(
            [["ID", "Description"]] + [[i, "Sample text " * 10] for i in range(65)],
            "Example",
            "Demo",
            "All",
            "65 rows",
        )
        reader = PdfReader(BytesIO(content))
        case.assertGreater(len(reader.pages), 1)
        for i, page in enumerate(reader.pages):
            case.assertIn(f"Page {i + 1}", page.extract_text())
            case.assertIn("Advisory", page.extract_text())
        print("Multi-page PDF parsed, repeated footer and page numbers verified")
    rows = [w.COLUMNS] + [row(i) for i in range(len(w.benchmark()))]
    upload = w.upload(file(rows, confirm=True), owner)
    case.assertEqual(upload["valid"], 1470)
    with case.assertRaises(HTTPException):
        w.upload(file(sample, confirm=True), owner)
    ids = w.workspace(owner)["imports"][0]["ids"]
    batch = w.Batch(ids=ids, save=True, request_id=uuid4())
    result = w.batch(batch, owner)
    case.assertFalse(result["failed"])
    case.assertEqual(len(result["results"]), 1470)
    for item in result["results"]:
        b = w.benchmark()[int(item["number"]) - 1]
        for field in ("attrition_probability", "risk_level", "prediction"):
            case.assertEqual(item[field], b[field])
    with case.assertRaises(HTTPException):
        w.batch(w.Batch(ids=ids[:1], save=True, request_id=batch.request_id), owner)
    case.assertEqual(history.get_predictions(owner, "", "All")["total"], 1470)
    case.assertEqual(history.get_predictions(other, "", "All")["total"], 0)
    person = w.Person(number="sample-new", employee_data=w.benchmark()[0]["employee_data"])
    key = w.create(person, other)["id"]
    with case.assertRaises(HTTPException):
        w.edit(key, w.Archive(archived=True), owner)
    partial = w.batch(w.Batch(ids=[ids[0], key], request_id=uuid4()), owner)
    case.assertEqual(partial["failed"], [key])
    expected = result_fields(score(prepare_features(person.employee_data)))
    for k, v in expected.items():
        case.assertEqual(partial["results"][0][k], v)
    with case.assertRaises(HTTPException):
        w.create(person, other)
    w.edit(key, person.model_copy(update={"name": "Fictional update"}), other)
    data = person.employee_data
    from backend import activity
    w.set_policy(w.RiskPolicy(medium=75,high=90),other)
    custom = w.batch(w.Batch(ids=[key],request_id=uuid4(),save=True),other)
    case.assertEqual(custom["results"][0]["risk_level"], "Medium")
    case.assertEqual(custom["results"][0]["attrition_probability"], expected["attrition_probability"])
    record=history.get_predictions(other,"","All")["records"][0]
    case.assertEqual((record["medium_threshold"],record["threshold"]),(75,90))
    case.assertEqual(activity.trends(other)["counts"][0]["headcount"],1)
    case.assertEqual(activity.feed(owner,"","Imports",1)["events"][0]["quantity"],1470)
    draft = plans.ManualRetentionPlanCreate(employee_data=data, person_id=key, request_id=uuid4())
    with case.assertRaises(HTTPException):
        plans.create_manual_retention_plan(draft, owner)
    plan = plans.create_manual_retention_plan(draft, other)["id"]
    case.assertEqual(plans.list_retention_plans(other,"","All")["plans"][0]["risk_level"],"Medium")
    w.set_policy(w.RiskPolicy(medium=30,high=60),other)
    case.assertEqual(w.workspace(other)["people"][0]["risk_level"],"High")
    case.assertEqual(history.get_predictions(other,"","All")["records"][0]["risk_category"],"Medium Risk")
    scenario = f.Scenario(
        name="Baseline", employee_data=data, person_id=key, changes={}, request_id=uuid4(), save=True
    )
    result = f.scenario(scenario, other)
    case.assertEqual(result["difference"], 0)
    case.assertEqual(len(w.workspace(owner)["scenarios"]), 0)
    with case.assertRaises(HTTPException):
        f.remove(result["id"], owner)
    with case.assertRaises(HTTPException):
        f.scenario(scenario.model_copy(update={"changes": {"Age": 23}}), other)
    outcome = f.Outcome(
        request_id=uuid4(),
        plan_id=plan,
        responsible="Fictional",
        action="Test",
        intervention=date.today(),
        outcome="Retained",
        outcome_date=date.today(),
    )
    with case.assertRaises(HTTPException):
        f.record(outcome, owner)
    f.record(outcome, other)
    with case.assertRaises(HTTPException):
        plans.delete_retention_plan(plan, other)
    w.edit(key, w.Archive(archived=True), other)
    migrate()
    case.assertEqual(w.workspace(other)["outcomes"][0]["person_id"], key)
    case.assertEqual(w.workspace(other)["people"][0]["archived"], 1)
    w.edit(key, w.Archive(archived=False), other)
    case.assertEqual(w.workspace(other)["people"][0]["id"], key)
    case.assertEqual(evaluation()["matrix"], [[214, 33], [23, 24]])
    print(
        "1,470 CSV imports and bulk comparisons, Excel, validation, ownership, scenarios, outcomes, session reload, logout and exports passed"
    )
