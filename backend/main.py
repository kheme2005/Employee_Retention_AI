import asyncio
from contextlib import asynccontextmanager
from functools import lru_cache

from fastapi import FastAPI, HTTPException
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from backend.database import prepare_storage
from backend.origins import ALLOWED_ORIGINS
from backend.passkeys import router as auth_router
from backend.scoring import (
    EmployeeInput, THRESHOLD, df, percentage, prepare_features, probabilities,
    result_fields, score,
)
from backend.history import router as history_router
from backend.insights import router as insights_router
from backend.retention import router as retention_router
from backend.simulator import router as simulator_router


# -----------------------------------
# FASTAPI APPLICATION
# -----------------------------------

@asynccontextmanager
async def lifespan(_app):
    for attempt in range(3):
        try:
            await asyncio.to_thread(prepare_storage)
            break
        except Exception:
            if attempt == 2:
                raise RuntimeError("Storage unavailable. Verify the database and schema.") from None
            await asyncio.sleep(2 ** attempt)
    yield


app = FastAPI(
    lifespan=lifespan,
    title="Employee Retention AI API",
    description="Backend API for employee workforce analytics",
    version="1.0"
)


# -----------------------------------
# CORS CONFIGURATION
# -----------------------------------

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_methods=["GET", "POST", "PATCH", "DELETE", "HEAD"],
    allow_headers=["Authorization", "Content-Type", "X-Confirm-Clear"],
)


# -----------------------------------
# API ROUTERS
# -----------------------------------

@app.exception_handler(RequestValidationError)
async def validation_error(_request, exc):
    # Keep field-level feedback without reflecting submitted snapshots or HR notes.
    errors = [{"loc": e["loc"], "msg": e["msg"], "type": e["type"]} for e in exc.errors()]
    return JSONResponse(status_code=422, content={"detail": errors})


# Versioned record paths fail closed against the earlier, unscoped API.
app.include_router(auth_router)
app.include_router(history_router, prefix="/v2")
app.include_router(retention_router, prefix="/v2")
app.include_router(history_router)
app.include_router(insights_router)
app.include_router(retention_router)
app.include_router(simulator_router)


@app.middleware("http")
async def private_responses(request, call_next):
    if request.method in {"POST", "PATCH"}:
        length = request.headers.get("content-length")
        if length is None:
            return JSONResponse({"detail": "Content length required."}, status_code=411)
        if not length.isdigit() or len(length) > 8 or int(length) > 65536:
            return JSONResponse({"detail": "Request too large."}, status_code=413)
    response = await call_next(request)
    response.headers["Cache-Control"] = "no-store"
    response.headers["X-Content-Type-Options"] = "nosniff"
    return response


# -----------------------------------
# HOME / HEALTH CHECK
# -----------------------------------

@app.head("/", include_in_schema=False)
@app.get("/")
def home():
    return {
        "message": "Employee Retention AI API is running", "record_api": 2
    }


# -----------------------------------
# EMPLOYEE ANALYTICS
# -----------------------------------

@app.get("/api/analytics")
def get_analytics(department: str = "All"):

    data = df

    if department != "All":
        data = data[
            data["Department"] == department
        ]

    if data.empty:
        raise HTTPException(
            status_code=404,
            detail="No employee records found"
        )

    total_employees = len(data)

    stayed = int(
        (data["Attrition"] == "No").sum()
    )

    left = int(
        (data["Attrition"] == "Yes").sum()
    )

    department_counts = (
        data["Department"]
        .value_counts()
        .to_dict()
    )

    attrition_counts = {
        "Stayed": stayed,
        "Left": left
    }

    satisfaction_counts = (
        data["JobSatisfaction"]
        .value_counts()
        .sort_index()
        .to_dict()
    )

    work_life_counts = (
        data["WorkLifeBalance"]
        .value_counts()
        .sort_index()
        .to_dict()
    )

    attrition_by_department = (
        data.groupby(["Department", "Attrition"])
        .size()
        .unstack(fill_value=0)
    )

    attrition_by_job_role = (
        data.groupby(["JobRole", "Attrition"])
        .size()
        .unstack(fill_value=0)
    )

    return {
        "total_employees": total_employees,
        "stayed": stayed,
        "left": left,

        "attrition_rate": round(
            (left / total_employees) * 100,
            2
        ),

        "department_distribution": [
            {
                "name": name,
                "employees": int(count)
            }
            for name, count in department_counts.items()
        ],

        "attrition_distribution": [
            {
                "name": name,
                "value": count
            }
            for name, count in attrition_counts.items()
        ],

        "job_satisfaction": [
            {
                "rating": int(rating),
                "employees": int(count)
            }
            for rating, count in satisfaction_counts.items()
        ],

        "work_life_balance": [
            {
                "rating": int(rating),
                "employees": int(count)
            }
            for rating, count in work_life_counts.items()
        ],

        "attrition_by_department": [
            {
                "name": name,
                "Stayed": int(row.get("No", 0)),
                "Left": int(row.get("Yes", 0))
            }
            for name, row in attrition_by_department.iterrows()
        ],

        "attrition_by_job_role": [
            {
                "name": name,
                "Stayed": int(row.get("No", 0)),
                "Left": int(row.get("Yes", 0))
            }
            for name, row in attrition_by_job_role.iterrows()
        ]
    }


# -----------------------------------
# EMPLOYEE ATTRITION PREDICTION
# -----------------------------------

@app.post("/api/predict")
def predict_employee(employee: EmployeeInput):

    try:
        probability = score(prepare_features(employee))
        return {
            **result_fields(probability),
            "threshold": percentage(THRESHOLD),
            "message": (
                "This prediction is decision support only, "
                "not a final HR decision."
            )
        }

    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Unable to process the model request."
        )

# -----------------------------------
# EMPLOYEE RISK ANALYTICS
# -----------------------------------

@app.get("/api/risk-analytics")
@lru_cache(maxsize=1)
def get_risk_analytics():
    try:
        scores = probabilities(df)
        employees = []

        for position, (_, employee) in enumerate(df.iterrows()):
            employees.append({
                "employee_number": int(employee["EmployeeNumber"]),
                "department": str(employee["Department"]),
                "job_role": str(employee["JobRole"]),
                "monthly_income": int(employee["MonthlyIncome"]),
                "years_at_company": int(employee["YearsAtCompany"]),
                "overtime": str(employee["OverTime"]),
                **result_fields(scores[position]),
            })

        # Highest-risk employees appear first.
        employees.sort(
            key=lambda item: item["attrition_probability"],
            reverse=True
        )

        high_risk = sum(1 for item in employees if item["risk_level"] == "High")
        medium_risk = sum(1 for item in employees if item["risk_level"] == "Medium")
        low_risk = sum(1 for item in employees if item["risk_level"] == "Low")

        # Department-wise breakdown.
        department_risk = []

        for department_name in sorted(set(item["department"] for item in employees)):
            department_employees = [
                item for item in employees
                if item["department"] == department_name
            ]

            department_risk.append({
                "department": department_name,
                "total": len(department_employees),
                "high": sum(1 for item in department_employees if item["risk_level"] == "High"),
                "medium": sum(1 for item in department_employees if item["risk_level"] == "Medium"),
                "low": sum(1 for item in department_employees if item["risk_level"] == "Low")
            })

        return {
            "total_employees": len(employees),
            "high_risk": high_risk,
            "medium_risk": medium_risk,
            "low_risk": low_risk,
            "department_risk": department_risk,
            "employees": employees
        }

    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Unable to generate risk analytics."
        )
