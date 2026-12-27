
import os
from pathlib import Path
from typing import Literal

import joblib
import pandas as pd
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from backend.history import router as history_router
from backend.insights import router as insights_router

from backend.retention import router as retention_router


# -----------------------------------
# PROJECT PATHS
# -----------------------------------

BASE_DIR = Path(__file__).resolve().parent.parent

DATA_PATH = (
    BASE_DIR
    / "data"
    / "processed"
    / "feature_engineered_data.csv"
)

MODEL_PATH = BASE_DIR / "models" / "best_model_react.pkl"


# -----------------------------------
# FASTAPI APPLICATION
# -----------------------------------

app = FastAPI(
    title="Employee Retention AI API",
    description="Backend API for employee workforce analytics",
    version="1.0"
)


# -----------------------------------
# CORS CONFIGURATION
# -----------------------------------

FRONTEND_URLS = os.getenv("FRONTEND_URL", "")

ALLOWED_ORIGINS = ["http://localhost:5173"] + [
    url.strip().rstrip("/")
    for url in FRONTEND_URLS.split(",")
    if url.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# -----------------------------------
# HISTORY ROUTER
# -----------------------------------

app.include_router(history_router)
app.include_router(insights_router)

app.include_router(retention_router)


# -----------------------------------
# EMPLOYEE INPUT VALIDATION
# -----------------------------------

class EmployeeInput(BaseModel):

    Age: int = Field(ge=0)

    BusinessTravel: Literal[
        "Non-Travel",
        "Travel_Frequently",
        "Travel_Rarely"
    ]

    DailyRate: int = Field(ge=0)

    Department: Literal[
        "Human Resources",
        "Research & Development",
        "Sales"
    ]

    DistanceFromHome: int = Field(ge=0)
    Education: int = Field(ge=0)

    EducationField: Literal[
        "Human Resources",
        "Life Sciences",
        "Marketing",
        "Medical",
        "Other",
        "Technical Degree"
    ]

    EnvironmentSatisfaction: int = Field(ge=0)

    Gender: Literal["Female", "Male"]

    HourlyRate: int = Field(ge=0)
    JobInvolvement: int = Field(ge=0)
    JobLevel: int = Field(ge=0)

    JobRole: Literal[
        "Healthcare Representative",
        "Human Resources",
        "Laboratory Technician",
        "Manager",
        "Manufacturing Director",
        "Research Director",
        "Research Scientist",
        "Sales Executive",
        "Sales Representative"
    ]

    JobSatisfaction: int = Field(ge=0)

    MaritalStatus: Literal[
        "Divorced",
        "Married",
        "Single"
    ]

    MonthlyIncome: int = Field(ge=0)
    MonthlyRate: int = Field(ge=0)
    NumCompaniesWorked: int = Field(ge=0)

    OverTime: Literal["No", "Yes"]

    PercentSalaryHike: int = Field(ge=0)
    PerformanceRating: int = Field(ge=0)
    RelationshipSatisfaction: int = Field(ge=0)
    StockOptionLevel: int = Field(ge=0)
    TotalWorkingYears: int = Field(ge=0)
    TrainingTimesLastYear: int = Field(ge=0)
    WorkLifeBalance: int = Field(ge=0)
    YearsAtCompany: int = Field(ge=0)
    YearsInCurrentRole: int = Field(ge=0)
    YearsSinceLastPromotion: int = Field(ge=0)
    YearsWithCurrManager: int = Field(ge=0)


# -----------------------------------
# LOAD EMPLOYEE DATASET
# -----------------------------------

if not DATA_PATH.exists():
    raise FileNotFoundError(
        f"Employee dataset not found: {DATA_PATH}"
    )

df = pd.read_csv(DATA_PATH)


# -----------------------------------
# LOAD TRAINED MODEL
# -----------------------------------

if not MODEL_PATH.exists():
    raise FileNotFoundError(
        f"Trained model not found: {MODEL_PATH}"
    )

model = joblib.load(MODEL_PATH)

print("Employee dataset loaded successfully.")
print("Trained ML model loaded successfully.")


# -----------------------------------
# HOME / HEALTH CHECK
# -----------------------------------

@app.get("/")
def home():
    return {
        "message": "Employee Retention AI API is running"
    }


# -----------------------------------
# EMPLOYEE ANALYTICS
# -----------------------------------

@app.get("/api/analytics")
def get_analytics(department: str = "All"):

    data = df.copy()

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
        # Convert employee details into a DataFrame.
        input_data = pd.DataFrame([
            employee.model_dump()
        ])

        # Calculate engineered features.
        input_data["PreviousExperienceYears"] = (
            input_data["TotalWorkingYears"]
            - input_data["YearsAtCompany"]
        )

        input_data["CompanyTenureRatio"] = (
            input_data["YearsAtCompany"]
            / input_data["TotalWorkingYears"].replace(0, 1)
        )

        input_data["RoleTenureRatio"] = (
            input_data["YearsInCurrentRole"]
            / input_data["YearsAtCompany"].replace(0, 1)
        )

        input_data["CompaniesPerWorkingYear"] = (
            input_data["NumCompaniesWorked"]
            / input_data["TotalWorkingYears"].replace(0, 1)
        )

        # Arrange features in the exact model training order.
        model_features = df.drop(
            columns=["Attrition", "EmployeeNumber"]
        ).columns

        input_data = input_data[model_features]

        # Get attrition probability.
        probability = model.predict_proba(input_data)[0][1]

        # Apply the selected prediction threshold.
        threshold = 0.60

        prediction = (
            "Likely to Leave"
            if probability >= threshold
            else "Likely to Stay"
        )

        return {
            "prediction": prediction,
            "attrition_probability": round(
                probability * 100,
                2
            ),
            "threshold": threshold * 100,
            "message": (
                "This prediction is decision support only, "
                "not a final HR decision."
            )
        }

    except Exception as error:
        raise HTTPException(
            status_code=500,
            detail=str(error)
        )

# -----------------------------------
# EMPLOYEE RISK ANALYTICS
# -----------------------------------

@app.get("/api/risk-analytics")
def get_risk_analytics():
    try:
        # Remove columns that are not used as model inputs.
        features = df.drop(
            columns=["Attrition", "EmployeeNumber"],
            errors="ignore"
        )

        # Find the probability column for Attrition = Yes.
        classes = list(model.classes_)
        yes_index = classes.index(1)

        probabilities = model.predict_proba(features)[:, yes_index]

        employees = []

        for position, (_, employee) in enumerate(df.iterrows()):
            probability = float(probabilities[position])

            if probability >= 0.60:
                risk_level = "High"
            elif probability >= 0.30:
                risk_level = "Medium"
            else:
                risk_level = "Low"

            employees.append({
                "employee_number": int(employee["EmployeeNumber"]),
                "department": str(employee["Department"]),
                "job_role": str(employee["JobRole"]),
                "monthly_income": int(employee["MonthlyIncome"]),
                "years_at_company": int(employee["YearsAtCompany"]),
                "overtime": str(employee["OverTime"]),
                "attrition_probability": round(probability * 100, 2),
                "risk_level": risk_level,
                "prediction": "Likely to Leave" if probability >= 0.60 else "Likely to Stay"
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

    except Exception as error:
        raise HTTPException(
            status_code=500,
            detail=f"Unable to generate risk analytics: {str(error)}"
        )
