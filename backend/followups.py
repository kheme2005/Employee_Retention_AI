"""Explicit follow-ups and hypothetical scenario snapshots."""

from datetime import date
from typing import Literal
from uuid import UUID
from backend.policy import thresholds
from backend.activity import log
from contextlib import closing
from fastapi import HTTPException
from pydantic import BaseModel, Field
from backend.access import Workspace, verify_link
from backend.database import get_connection
from backend.scoring import (
    EmployeeInput,
    MODEL_VERSION,
    score,
    prepare_features,
    percentage,
    result_fields,
)
from backend.simulator import ALLOWED_CHANGES
from backend.workforce import event, query, router, private


class Outcome(BaseModel):
    request_id: UUID
    plan_id: int = Field(gt=0, le=9223372036854775807)
    responsible: str = Field(min_length=1, max_length=100)
    action: str = Field(min_length=1, max_length=500)
    intervention: date
    follow_up: date | None = None
    cost: float | None = Field(default=None, ge=0, le=1e10)
    feedback: str = Field(default="", max_length=1000)
    notes: str = Field(default="", max_length=1000)
    outcome: Literal["Retained", "Resigned", "Follow-up Pending", "Unknown"]
    outcome_date: date | None = None


@router.post("/outcomes")
def record(body: Outcome, owner: Workspace):
    if body.outcome in ("Retained", "Resigned") and not body.outcome_date:
        raise HTTPException(422, "A known outcome requires a date.")
    if (
        body.intervention > date.today()
        or (body.outcome_date and not body.intervention <= body.outcome_date <= date.today())
        or (body.follow_up and body.follow_up < body.intervention)
    ):
        raise HTTPException(422, "Check the intervention, outcome and follow-up dates.")
    with closing(get_connection()) as db:
        plan = query(
            db, "SELECT * FROM retention_plans WHERE id=? AND workspace_id=?", body.plan_id, owner
        ).fetchone()
        if not plan:
            raise HTTPException(404, "Plan unavailable.")
        payload = body.model_dump(mode="json", exclude={"request_id"})
        payload.update(
            department=plan["department"],
            person_id=plan["person_id"],
            employee_number=plan["employee_number"],
        )
        key = event(db, "outcomes", owner, payload, body.request_id, body.plan_id)
        query(
            db,
            "UPDATE retention_plans SET follow_up=? WHERE workspace_id=? AND id=?",
            payload["follow_up"],
            owner,
            body.plan_id,
        )
        log(db,owner,"Outcomes","Outcome recorded",outcome=body.outcome)
        db.commit()
        return {"id": key}


class Scenario(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    employee_data: EmployeeInput
    person_id: UUID | None = None
    changes: dict[str, int | str] = Field(max_length=7)
    save: bool = False
    request_id: UUID


@router.post("/scenario")
def scenario(body: Scenario, owner: Workspace):
    data = body.employee_data.model_dump()
    changes = body.changes
    if changes.keys() - ALLOWED_CHANGES or any(
        isinstance(v, str) and k != "OverTime" for k, v in changes.items()
    ):
        raise HTTPException(422, "Use only workplace controls.")
    if changes.get("TrainingTimesLastYear", 0) > max(12, data["TrainingTimesLastYear"]) or changes.get(
        "MonthlyIncome", 0
    ) > max(1, 2 * data["MonthlyIncome"]):
        raise HTTPException(422, "Limit salary to twice baseline and training to 12 sessions.")
    try:
        modified = EmployeeInput.model_validate(data | changes)
    except ValueError:
        raise HTTPException(422, "Check rating and tenure limits.") from None
    limits=thresholds(owner)
    a = score(prepare_features(body.employee_data))
    b = score(prepare_features(modified))
    result = dict(
        name=body.name,
        employee_data=data,
        changes=changes,
        model=MODEL_VERSION,
        person_id=str(body.person_id) if body.person_id else None,
        thresholds=limits, original=result_fields(a,limits),
        simulated=result_fields(b,limits),
        difference=percentage(b - a),
    )
    if body.save:
        private(owner)
        with closing(get_connection()) as db:
            verify_link(db, owner, body.person_id, body.employee_data)
            result["id"] = event(db, "scenarios", owner, result, body.request_id)
            db.commit()
    return result


@router.delete("/scenario/{key}")
def remove(key: UUID, owner: Workspace):
    private(owner)
    with closing(get_connection()) as db:
        if not query(
            db, "DELETE FROM scenarios WHERE id=? AND workspace_id=?", str(key), owner
        ).rowcount:
            raise HTTPException(404, "Scenario unavailable.")
        db.commit()
    return {"message": "Scenario removed."}
