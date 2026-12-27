
from functools import lru_cache
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
import shap

from fastapi import APIRouter, HTTPException


router = APIRouter(prefix="/api/insights", tags=["Model Insights"])

BASE_DIR = Path(__file__).resolve().parent.parent
MODEL_PATH = BASE_DIR / "models" / "best_model_react.pkl"
DATA_PATH = BASE_DIR / "data" / "processed" / "feature_engineered_data.csv"

model = joblib.load(MODEL_PATH)
df = pd.read_csv(DATA_PATH)

FEATURE_COLUMNS = df.drop(
    columns=["Attrition", "EmployeeNumber"]
).columns.tolist()

preprocessor = model.named_steps["preprocessor"]
classifier = model.named_steps["model"]

FEATURE_NAMES = preprocessor.get_feature_names_out().tolist()


def get_feature_group(processed_name):
    for feature in sorted(FEATURE_COLUMNS, key=len, reverse=True):
        if (
            processed_name == f"numeric__{feature}"
            or processed_name.startswith(f"categorical__{feature}_")
            or processed_name == f"categorical__{feature}"
        ):
            return feature
    return processed_name


GROUPS = {}
for index, name in enumerate(FEATURE_NAMES):
    GROUPS.setdefault(get_feature_group(name), []).append(index)


def transform(data):
    result = preprocessor.transform(data[FEATURE_COLUMNS])
    if hasattr(result, "toarray"):
        result = result.toarray()
    return np.asarray(result)


@lru_cache(maxsize=1)
def get_explainer():
    background_data = df[FEATURE_COLUMNS].sample(
        min(100, len(df)), random_state=42
    )
    background = transform(background_data)
    return shap.LinearExplainer(classifier, background)


def grouped_values(values):
    result = []

    for name, indices in GROUPS.items():
        contribution = float(np.sum(values[indices]))

        result.append({
            "feature": name,
            "contribution": round(contribution, 5),
            "direction": "Increases attrition risk"
            if contribution > 0 else "Reduces attrition risk"
        })

    return result


def classify_risk(probability):
    if probability >= 0.60:
        return "High"
    elif probability >= 0.30:
        return "Medium"
    return "Low"


def generate_retention_recommendations(row, contributions):
    """
    Generate advisory HR recommendations only when:
    1. The employee's actual feature value meets a rule.
    2. That feature has a positive SHAP contribution.
    """

    contribution_map = {
        item["feature"]: item["contribution"]
        for item in contributions
    }

    recommendations = []

    def add_recommendation(
        feature,
        condition,
        concern,
        action,
        priority="Medium"
    ):
        contribution = contribution_map.get(feature, 0)

        if condition and contribution > 0:
            recommendations.append({
                "feature": feature,
                "concern": concern,
                "recommended_action": action,
                "priority": priority,
                "shap_contribution": round(contribution, 5)
            })

    add_recommendation(
        "OverTime",
        str(row["OverTime"]).strip().lower() == "yes",
        "Employee is working overtime.",
        "Review workload, overtime frequency and staffing. "
        "Discuss whether tasks can be redistributed.",
        "High"
    )

    add_recommendation(
        "WorkLifeBalance",
        float(row["WorkLifeBalance"]) <= 2,
        "Employee has a low work-life balance score.",
        "Discuss flexible scheduling, workload balance and "
        "opportunities for adequate rest.",
        "High"
    )

    add_recommendation(
        "JobSatisfaction",
        float(row["JobSatisfaction"]) <= 2,
        "Employee has a low job satisfaction score.",
        "Arrange a one-to-one discussion to understand job "
        "expectations, concerns and possible role improvements.",
        "High"
    )

    add_recommendation(
        "EnvironmentSatisfaction",
        float(row["EnvironmentSatisfaction"]) <= 2,
        "Employee has a low work environment satisfaction score.",
        "Ask about workplace challenges, team support and "
        "the employee's work environment.",
        "Medium"
    )

    add_recommendation(
        "RelationshipSatisfaction",
        float(row["RelationshipSatisfaction"]) <= 2,
        "Employee has a low relationship satisfaction score.",
        "Discuss team communication and manager support. "
        "Offer appropriate mentoring or conflict resolution.",
        "Medium"
    )

    add_recommendation(
        "JobInvolvement",
        float(row["JobInvolvement"]) <= 2,
        "Employee has a low job involvement score.",
        "Discuss meaningful responsibilities, career interests "
        "and opportunities to participate in decisions.",
        "Medium"
    )

    add_recommendation(
        "TrainingTimesLastYear",
        float(row["TrainingTimesLastYear"]) <= 1,
        "Employee received very little training last year.",
        "Identify skill-development needs and offer relevant "
        "training or learning opportunities.",
        "Medium"
    )

    add_recommendation(
        "YearsSinceLastPromotion",
        float(row["YearsSinceLastPromotion"]) >= 3,
        "Employee has gone several years without a promotion.",
        "Review career progression, promotion expectations "
        "and possible development milestones.",
        "Medium"
    )

    add_recommendation(
        "StockOptionLevel",
        float(row["StockOptionLevel"]) == 0,
        "Employee has no stock option level recorded.",
        "Review the overall compensation and recognition "
        "package. Check which benefits are available under "
        "company policy.",
        "Low"
    )

    add_recommendation(
        "BusinessTravel",
        str(row["BusinessTravel"]).strip() == "Travel_Frequently",
        "Employee frequently travels for work.",
        "Discuss travel workload, scheduling flexibility "
        "and possible travel reduction.",
        "Medium"
    )

    add_recommendation(
        "NumCompaniesWorked",
        float(row["NumCompaniesWorked"]) >= 4,
        "Employee has worked at several previous companies.",
        "Discuss career expectations, role fit and what "
        "would encourage long-term growth in the organization.",
        "Low"
    )

    add_recommendation(
        "DistanceFromHome",
        float(row["DistanceFromHome"]) >= 20,
        "Employee has a relatively long commute.",
        "Discuss flexible working arrangements or other "
        "commute-related support where company policy allows.",
        "Low"
    )

    priority_order = {"High": 0, "Medium": 1, "Low": 2}

    recommendations.sort(
        key=lambda item: (
            priority_order[item["priority"]],
            -item["shap_contribution"]
        )
    )

    return recommendations[:5]


@router.get("/summary")
def get_model_insights():
    try:
        sample = df[FEATURE_COLUMNS].sample(
            min(300, len(df)), random_state=42
        )

        transformed = transform(sample)

        values = np.asarray(
            get_explainer().shap_values(transformed)
        )

        importance = []

        for name, indices in GROUPS.items():
            grouped = values[:, indices].sum(axis=1)

            mean_abs = float(np.mean(np.abs(grouped)))
            mean_direction = float(np.mean(grouped))

            importance.append({
                "feature": name,
                "importance": round(mean_abs, 5),
                "average_contribution": round(mean_direction, 5),
                "direction": "Increases attrition risk"
                if mean_direction > 0 else "Reduces attrition risk"
            })

        importance.sort(
            key=lambda item: item["importance"],
            reverse=True
        )

        return {
            "total_employees": int(len(df)),
            "explained_sample": int(len(sample)),
            "processed_features": len(FEATURE_NAMES),
            "global_importance": importance[:15],
            "message": "Global SHAP importance calculated successfully."
        }

    except Exception as error:
        raise HTTPException(status_code=500, detail=str(error))


@router.get("/employee/{employee_number}")
def explain_employee(employee_number: int):
    try:
        matches = df[df["EmployeeNumber"] == employee_number]

        if matches.empty:
            raise HTTPException(
                status_code=404,
                detail="Employee Number not found in the dataset."
            )

        row = matches.iloc[0]
        employee_data = matches[FEATURE_COLUMNS]

        transformed = transform(employee_data)

        shap_values = np.asarray(
            get_explainer().shap_values(transformed)
        )[0]

        contributions = grouped_values(shap_values)

        contributions.sort(
            key=lambda item: abs(item["contribution"]),
            reverse=True
        )

        probability = float(
            model.predict_proba(employee_data)[0][1]
        )

        recommendations = generate_retention_recommendations(
            row,
            contributions
        )

        risk_level = classify_risk(probability)

        return {
            "employee_number": employee_number,
            "prediction": "Likely to Leave"
            if probability >= 0.60 else "Likely to Stay",
            "attrition_probability": round(probability * 100, 2),
            "risk_level": risk_level,
            "actual_attrition": str(row["Attrition"]),
            "top_contributors": contributions[:12],
            "retention_recommendations": recommendations,
            "recommendation_count": len(recommendations),
            "explanation_scale": "SHAP contributions are in log-odds.",
            "message": (
                "This explanation describes model behaviour, "
                "not causation. Recommendations are advisory."
            )
        }

    except HTTPException:
        raise
    except Exception as error:
        raise HTTPException(status_code=500, detail=str(error))
