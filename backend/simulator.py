
from backend.policy import Policy,DEFAULT
from functools import lru_cache
from typing import Any

import pandas as pd
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field, ValidationError

from backend.scoring import (
    EmployeeInput, FEATURE_COLUMNS, classify_risk, df, percentage, prediction,
    prepare_features, probabilities, score,
)


router = APIRouter(
    prefix="/api/simulator",
    tags=["What-if Simulator"]
)

ALLOWED_CHANGES = {
    "MonthlyIncome",
    "OverTime",
    "JobSatisfaction",
    "WorkLifeBalance",
    "EnvironmentSatisfaction",
    "YearsSinceLastPromotion",
    "TrainingTimesLastYear",
}


class WhatIfRequest(BaseModel):
    employee_number: int = Field(gt=0, strict=True)
    changes: dict[str, Any] = Field(default_factory=dict)


def to_python_value(value):
    if hasattr(value, "item"):
        value = value.item()

    if pd.isna(value):
        return None

    return value


def get_employee_row(employee_number):
    matches = df[df["EmployeeNumber"] == employee_number]

    if matches.empty:
        raise HTTPException(
            status_code=404,
            detail=f"Employee {employee_number} was not found."
        )

    return matches.iloc[0]


def get_original_employee_data(row):
    return {
        field: to_python_value(row[field])
        for field in EmployeeInput.model_fields.keys()
    }


@router.get("/employees")
@lru_cache(maxsize=4)
def get_simulator_employees(limits:Policy=DEFAULT):
    scores = probabilities(df)
    employees = []

    for index, (_, row) in enumerate(df.iterrows()):
        probability = scores[index]

        employees.append({
            "employee_number": int(row["EmployeeNumber"]),
            "age": int(row["Age"]),
            "department": str(row["Department"]),
            "job_role": str(row["JobRole"]),
            "attrition_probability": percentage(probability),
            "risk_level": classify_risk(probability,limits),
        })

    return {
        "total": len(employees),
        "employees": employees,
    }


@router.get("/employee/{employee_number}")
def get_simulator_employee(employee_number: int,limits:Policy=DEFAULT):
    row = get_employee_row(employee_number)

    original_data = get_original_employee_data(row)

    # Use the original engineered dataset row for the baseline.
    # This ensures the baseline matches the existing trained model input.
    original_features = df.loc[
        df["EmployeeNumber"] == employee_number,
        FEATURE_COLUMNS
    ]

    probability = score(original_features)

    return {
        "employee_number": employee_number,
        "department": str(row["Department"]),
        "job_role": str(row["JobRole"]),
        "age": int(row["Age"]),
        "employee_data": original_data,
        "original_probability": percentage(probability),
        "original_prediction": prediction(probability,limits),
        "original_risk_level": classify_risk(probability,limits),
    }


@router.post("/run")
def run_what_if_simulation(request: WhatIfRequest,limits:Policy=DEFAULT):
    row = get_employee_row(request.employee_number)

    invalid_fields = [
        field for field in request.changes
        if field not in ALLOWED_CHANGES
    ]

    if invalid_fields:
        raise HTTPException(
            status_code=400,
            detail="Only the listed simulation fields can be changed."
        )

    original_data = get_original_employee_data(row)
    simulated_data = original_data.copy()
    simulated_data.update(request.changes)

    try:
        validated = EmployeeInput.model_validate(simulated_data)
    except ValidationError as error:
        raise HTTPException(
            status_code=422,
            detail=error.errors(include_input=False, include_context=False, include_url=False),
        ) from error

    simulated_data = validated.model_dump()
    simulated_features = prepare_features(validated)
    original_features = df.loc[
        df["EmployeeNumber"] == request.employee_number,
        FEATURE_COLUMNS
    ]

    original_probability = score(original_features)
    simulated_probability = score(simulated_features)

    changed_fields = []

    for field in ALLOWED_CHANGES:
        if original_data[field] != simulated_data[field]:
            changed_fields.append({
                "field": field,
                "original": original_data[field],
                "simulated": simulated_data[field],
            })

    return {
        "employee_number": request.employee_number,
        "original_probability": percentage(original_probability),
        "simulated_probability": percentage(simulated_probability),
        "probability_change": percentage(simulated_probability - original_probability),
        "original_prediction": prediction(original_probability,limits),
        "simulated_prediction": prediction(simulated_probability,limits),
        "original_risk_level": classify_risk(original_probability,limits),
        "simulated_risk_level": classify_risk(simulated_probability,limits),
        "changed_fields": changed_fields,
        "message": (
            "This is a hypothetical model scenario, not a guarantee "
            "or proof that changing these factors will cause an outcome."
        ),
    }
