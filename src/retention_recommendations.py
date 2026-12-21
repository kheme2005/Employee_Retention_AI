
import pandas as pd
import joblib
import os

# ---------------------------------------
# EMPLOYEE RETENTION RECOMMENDATION ENGINE
# ---------------------------------------

DATA_PATH = "data/processed/feature_engineered_data.csv"
MODEL_PATH = "models/best_model.pkl"
OUTPUT_PATH = "reports/retention_recommendations.csv"

def generate_recommendations(employee):

    recommendations = []

    # 1. Overtime
    if employee.get("OverTime") == "Yes":
        recommendations.append(
            "Review workload and overtime. Discuss workload distribution."
        )

    # 2. Job satisfaction
    if pd.notna(employee.get("JobSatisfaction")):
        if employee["JobSatisfaction"] <= 2:
            recommendations.append(
                "Conduct a confidential job satisfaction discussion."
            )

    # 3. Environment satisfaction
    if pd.notna(employee.get("EnvironmentSatisfaction")):
        if employee["EnvironmentSatisfaction"] <= 2:
            recommendations.append(
                "Discuss workplace environment concerns and possible improvements."
            )

    # 4. Work-life balance
    if pd.notna(employee.get("WorkLifeBalance")):
        if employee["WorkLifeBalance"] <= 2:
            recommendations.append(
                "Review work-life balance and discuss flexible work arrangements."
            )

    # 5. Career growth
    if pd.notna(employee.get("YearsSinceLastPromotion")):
        if employee["YearsSinceLastPromotion"] >= 4:
            recommendations.append(
                "Review career development and promotion opportunities."
            )

    # 6. Current role experience
    if pd.notna(employee.get("YearsInCurrentRole")):
        if employee["YearsInCurrentRole"] >= 5:
            recommendations.append(
                "Discuss role development, new responsibilities, and growth opportunities."
            )

    # 7. Training opportunities
    if pd.notna(employee.get("TrainingTimesLastYear")):
        if employee["TrainingTimesLastYear"] == 0:
            recommendations.append(
                "Explore relevant learning and professional development opportunities."
            )

    # 8. Job involvement
    if pd.notna(employee.get("JobInvolvement")):
        if employee["JobInvolvement"] <= 2:
            recommendations.append(
                "Discuss employee engagement and opportunities for meaningful participation."
            )

    if not recommendations:
        recommendations.append(
            "No specific rule-based concern identified. "
            "Consider a voluntary employee feedback discussion."
        )

    return recommendations


# ---------------------------------------
# LOAD DATA AND MODEL
# ---------------------------------------

print("Loading employee dataset and trained model...")

if not os.path.exists(DATA_PATH):
    raise FileNotFoundError(f"Dataset not found: {DATA_PATH}")

if not os.path.exists(MODEL_PATH):
    raise FileNotFoundError(f"Model not found: {MODEL_PATH}")

df = pd.read_csv(DATA_PATH)
pipeline = joblib.load(MODEL_PATH)

# Prepare model inputs
X = df.drop(
    columns=["Attrition", "EmployeeNumber"],
    errors="ignore"
)

# Predict probabilities
probabilities = pipeline.predict_proba(X)[:, 1]

# Create output report
results = []

for index, row in df.iterrows():

    employee_probability = probabilities[index]

    recommendations = generate_recommendations(row)

    results.append({
        "RecordNumber": index + 1,
        "AttritionProbability": round(
            employee_probability * 100, 2
        ),
        "ActualAttrition": row["Attrition"],
        "Recommendations": " | ".join(recommendations)
    })

# ---------------------------------------
# SAVE RESULTS
# ---------------------------------------

results_df = pd.DataFrame(results)

os.makedirs("reports", exist_ok=True)

results_df.to_csv(OUTPUT_PATH, index=False)

print("\n========== RETENTION RECOMMENDATIONS ==========")

print("\nFirst 10 employee records:")

print(results_df.head(10).to_string(index=False))

print("\nTotal employees processed:", len(results_df))

print("\nReport saved successfully:")
print(OUTPUT_PATH)

print("\n========== COMPLETED ==========")
