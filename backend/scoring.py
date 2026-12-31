"""One model, input schema and scoring policy for all RetainAI routes."""

from pathlib import Path
from typing import Literal

import hashlib
import joblib
import pandas as pd
from pydantic import BaseModel, Field, field_validator, model_validator

from src.employee_features import add_employee_features

BASE_DIR = Path(__file__).resolve().parent.parent
df = pd.read_csv(BASE_DIR / "data/processed/feature_engineered_data.csv")
model = joblib.load(BASE_DIR / "models/best_model_react.pkl")
MODEL_VERSION = "LR-" + hashlib.sha256((BASE_DIR / "models/best_model_react.pkl").read_bytes()).hexdigest()[:10]
FEATURE_COLUMNS = list(model.feature_names_in_)
# train_model_react.py encodes Attrition=Yes as 1.
POSITIVE_INDEX = list(model.classes_).index(1)
THRESHOLD = 0.60
MEDIUM_THRESHOLD = 0.30


class EmployeeInput(BaseModel):

    Age: int = Field(ge=18, le=60)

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

    DistanceFromHome: int = Field(ge=1)
    Education: int = Field(ge=1, le=5)

    EducationField: Literal[
        "Human Resources",
        "Life Sciences",
        "Marketing",
        "Medical",
        "Other",
        "Technical Degree"
    ]

    EnvironmentSatisfaction: int = Field(ge=1, le=4)

    Gender: Literal["Female", "Male"]

    HourlyRate: int = Field(ge=0)
    JobInvolvement: int = Field(ge=1, le=4)
    JobLevel: int = Field(ge=1, le=5)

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

    JobSatisfaction: int = Field(ge=1, le=4)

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
    PerformanceRating: int = Field(ge=3, le=4)
    RelationshipSatisfaction: int = Field(ge=1, le=4)
    StockOptionLevel: int = Field(ge=0, le=3)
    TotalWorkingYears: int = Field(ge=0)
    TrainingTimesLastYear: int = Field(ge=0)
    WorkLifeBalance: int = Field(ge=1, le=4)
    YearsAtCompany: int = Field(ge=0)
    YearsInCurrentRole: int = Field(ge=0)
    YearsSinceLastPromotion: int = Field(ge=0)
    YearsWithCurrManager: int = Field(ge=0)

    @field_validator("*", mode="before")
    @classmethod
    def reject_booleans(cls, value):
        if isinstance(value, bool):
            raise ValueError("Enter a number or select a listed option.")
        return value

    @field_validator("*")
    @classmethod
    def bounded_numbers(cls, value):
        if isinstance(value, int) and value > 2147483647:
            raise ValueError("Number exceeds the supported range.")
        return value

    @model_validator(mode="after")
    def validate_tenure(self):
        if self.TotalWorkingYears >= self.Age:
            raise ValueError("TotalWorkingYears must be less than Age.")
        if self.YearsAtCompany > self.TotalWorkingYears:
            raise ValueError("YearsAtCompany cannot exceed TotalWorkingYears")
        for field in ("YearsInCurrentRole", "YearsSinceLastPromotion", "YearsWithCurrManager"):
            if getattr(self, field) > self.YearsAtCompany:
                raise ValueError(f"{field} cannot exceed YearsAtCompany")
        return self


def prepare_features(employee: EmployeeInput):
    inputs = pd.DataFrame([employee.model_dump()])
    return add_employee_features(inputs)[FEATURE_COLUMNS]


def probabilities(features):
    return model.predict_proba(features[FEATURE_COLUMNS])[:, POSITIVE_INDEX]


def score(features):
    return float(probabilities(features)[0])


def classify_risk(probability,limits=(30,60)):
    if probability >= limits[1]/100:
        return "High"
    if probability >= limits[0]/100:
        return "Medium"
    return "Low"


def prediction(probability,limits=(30,60)):
    return "Likely to Leave" if probability >= limits[1]/100 else "Likely to Stay"


def percentage(probability):
    return round(float(probability) * 100, 2)


def result_fields(probability,limits=(30,60)):
    return {
        "prediction": prediction(probability,limits),
        "risk_level": classify_risk(probability,limits),
        "attrition_probability": percentage(probability),
    }
