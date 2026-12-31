"""Fictional UI fixtures imported only inside run_browser.py's disposable directory."""
from contextlib import closing
from datetime import date, timedelta
from pathlib import Path
from uuid import uuid4
import os

from fastapi.responses import JSONResponse
from backend import database, workforce, history, retention, followups, passkeys
from backend.scoring import result_fields, prepare_features, score


def populate(app):
    assert not database.USE_POSTGRES and Path(database.__file__).resolve().parents[1] == Path.cwd()
    assert os.environ.get("FLOW") == "polish" and os.environ["FRONTEND_URL"].startswith("http://localhost:")
    assert not database.DATABASE_PATH.exists()
    database.migrate()
    owner = "user_" + uuid4().hex
    with closing(database.get_connection()) as db:
        db.execute("INSERT INTO accounts(workspace_id) VALUES (?)", (owner,))
        db.commit()
    before = workforce.workspace(owner)
    assert not before["has_predictions"] and before["guide_key"] != workforce.workspace("other")["guide_key"]
    fields = workforce.df.iloc[0].to_dict()
    person = workforce.Person(number="TEST-01", name="Fictional " + "Longname" * 9,
                              employee_data={k: fields[k] for k in workforce.FIELDS})
    key = workforce.create(person, owner)["id"]
    workforce.create(person.model_copy(update={"number":"TEST-02", "name":"Unscored example"}), owner)
    data = person.employee_data
    values = result_fields(score(prepare_features(data)))
    history.save_prediction(history.HistoryInput(person_id=key,employee_data=data,threshold=60,**values),owner)
    assert workforce.workspace(owner)["has_predictions"]
    for i,status in enumerate(["Pending","In Progress","Completed","Completed"]):
        today = date.today()
        plan = retention.create_manual_retention_plan(retention.ManualRetentionPlanCreate(
            person_id=key, employee_data=data, request_id=uuid4(), assignee="Example manager",
            target_date=today-timedelta(days=12),follow_up=today+timedelta(days=[3,0,-3,-4][i])),owner)
        retention.update_retention_plan(plan["id"],retention.RetentionPlanUpdate(status=status),owner)
    followups.record(followups.Outcome(request_id=uuid4(),plan_id=plan["id"],responsible="Example",
        action="Career review",intervention=today,outcome="Retained",outcome_date=today,cost=120),owner)

    @app.middleware("http")
    async def test_workspace(request, call_next):
        if request.url.path == "/api/auth/resume" and request.method == "POST":
            with closing(database.get_connection()) as db:
                token = passkeys.issue_session(db,owner,os.environ["FRONTEND_URL"],JSONResponse({}),"Test workspace")
            return JSONResponse(dict(active=True,**token))
        return await call_next(request)
