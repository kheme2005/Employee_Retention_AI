import json
from backend.activity import log
from backend.policy import thresholds
from datetime import datetime, timezone
from uuid import UUID
from backend.access import verify_link
from backend.scoring import MODEL_VERSION

from fastapi import APIRouter, Header, HTTPException, Query
from pydantic import BaseModel, Field

from backend.access import RecordId, Workspace
from backend.database import get_connection, placeholder, USE_POSTGRES
from backend.scoring import (
    EmployeeInput, THRESHOLD, percentage, prepare_features, result_fields, score,
)

router = APIRouter(prefix="/api/history", tags=["Prediction History"])

class HistoryInput(BaseModel):
    person_id: UUID | None = None
    benchmark_number: int | None = Field(default=None,gt=0)
    employee_data: EmployeeInput
    prediction: str = Field(min_length=1)
    attrition_probability: float = Field(ge=0, le=100)
    threshold: float = Field(ge=0, le=100)


def get_legacy_prediction(item: dict) -> str:
    probability = item.get("attrition_probability")
    threshold = item.get("threshold")

    if probability is not None:
        try:
            probability = float(probability)
            threshold = percentage(THRESHOLD) if threshold is None else float(threshold)
            return (
                "Likely to Leave"
                if probability >= threshold
                else "Likely to Stay"
            )
        except (TypeError, ValueError):
            pass

    return (
        "Likely to Leave"
        if item.get("risk_category", "") == "High Risk"
        else "Likely to Stay"
    )


@router.post("")
def save_prediction(record: HistoryInput, workspace: Workspace):
    # Derive new records from the validated snapshot before display rounding.
    limits=thresholds(workspace)
    result = result_fields(score(prepare_features(record.employee_data)),limits)
    connection = get_connection()

    try:
        verify_link(connection, workspace, record.person_id, record.employee_data)
        if record.benchmark_number:
            from backend.simulator import get_employee_row, get_original_employee_data
            if workspace.startswith("user_") or get_original_employee_data(get_employee_row(record.benchmark_number)) != record.employee_data.model_dump():
                raise HTTPException(422, "Invalid benchmark link.")
        now_utc = datetime.now(timezone.utc)
        created_at = now_utc.isoformat(timespec="seconds")
        prediction_date = datetime.now().astimezone().strftime(
            "%d-%m-%Y %I:%M:%S %p"
        )

        risk_category = result["risk_level"] + " Risk"

        query = f"""
            INSERT INTO prediction_history (
                prediction_date, risk_category, created_at,
                department, job_role, prediction,
                attrition_probability, threshold, employee_data, workspace_id, person_id, benchmark_number, model_version,medium_threshold
            )
            VALUES ({', '.join([placeholder()] * 14)})
        """

        values = (
            prediction_date,
            risk_category,
            created_at,
            record.employee_data.Department,
            record.employee_data.JobRole,
            result["prediction"],
            result["attrition_probability"],
            limits[1],
            record.employee_data.model_dump_json(),
            workspace, str(record.person_id) if record.person_id else None, record.benchmark_number, MODEL_VERSION,limits[0]
        )

        if USE_POSTGRES:
            cursor = connection.execute(
                query + " RETURNING id",
                values
            )
            record_id = cursor.fetchone()["id"]
        else:
            cursor = connection.execute(query, values)
            record_id = cursor.lastrowid

        if record.person_id:
            mark = placeholder()
            connection.execute(f"UPDATE people SET score_data={mark} WHERE id={mark} AND workspace_id={mark} AND employee_data={mark}",
                               (json.dumps(result),str(record.person_id),workspace,record.employee_data.model_dump_json()))
        log(connection,workspace,"Predictions","Prediction saved")
        connection.commit()

        return {
            "message": "Prediction saved successfully",
            "id": record_id
        }

    finally:
        connection.close()


@router.get("")
def get_predictions(
    workspace: Workspace,
    search: str = Query(default="", max_length=200),
    prediction: str = Query(default="All", pattern="^(All|Likely to Stay|Likely to Leave)$")
):
    connection = get_connection()

    try:
        mark = placeholder()
        sql = f"SELECT * FROM prediction_history WHERE workspace_id = {mark}"
        values = [workspace]

        if prediction != "All":
            sql += f" AND prediction = {mark}"
            values.append(prediction)

        if search.strip():
            term = f"%{search.strip().lower()}%"
            sql += f"""
                AND (
                    LOWER(department) LIKE {mark}
                    OR LOWER(job_role) LIKE {mark}
                )
            """
            values.extend([term, term])

        sql += " ORDER BY id DESC"

        rows = connection.execute(sql, values).fetchall()
        records = []

        for row in rows:
            item = dict(row)
            item.pop("workspace_id")

            if not item.get("created_at"):
                item["created_at"] = item.get("prediction_date")

            if not item.get("prediction"):
                item["prediction"] = get_legacy_prediction(item)

            if item.get("threshold") is None:
                item["threshold"] = percentage(THRESHOLD)

            employee_data = item.get("employee_data")

            if employee_data:
                try:
                    item["employee_data"] = json.loads(employee_data)
                except (json.JSONDecodeError, TypeError):
                    item["employee_data"] = {}
            else:
                item["employee_data"] = {}

            records.append(item)

        return {
            "total": len(records),
            "records": records
        }

    finally:
        connection.close()


@router.delete("/{record_id}")
def delete_prediction(record_id: RecordId, workspace: Workspace):
    connection = get_connection()

    try:
        mark = placeholder()
        cursor = connection.execute(
            f"DELETE FROM prediction_history WHERE id = {mark} AND workspace_id = {mark}",
            (record_id, workspace)
        )

        connection.commit()

        if cursor.rowcount == 0:
            raise HTTPException(
                status_code=404,
                detail="Prediction record not found"
            )

        return {"message": "Record deleted successfully"}

    finally:
        connection.close()


@router.delete("")
def clear_predictions(workspace: Workspace, confirm: str = Header("", alias="X-Confirm-Clear")):
    if confirm != "history":
        raise HTTPException(400, "Confirm clearing this workspace history.")
    connection = get_connection()

    try:
        connection.execute(f"DELETE FROM prediction_history WHERE workspace_id = {placeholder()}", (workspace,))
        connection.commit()

        return {"message": "Prediction history cleared"}

    finally:
        connection.close()
