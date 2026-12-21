
import pandas as pd
import numpy as np
import joblib
import shap
import matplotlib.pyplot as plt
import os

from lime.lime_tabular import LimeTabularExplainer
from sklearn.model_selection import train_test_split

# Create output folder
os.makedirs("reports/explainability", exist_ok=True)

print("Loading dataset and trained model...")

# Load dataset and model
df = pd.read_csv("data/processed/feature_engineered_data.csv")
pipeline = joblib.load("models/best_model.pkl")

# Separate input and target
X = df.drop(columns=["Attrition", "EmployeeNumber"], errors="ignore")
y = df["Attrition"].map({"No": 0, "Yes": 1})

# Recreate the same train-test split
X_train, X_test, y_train, y_test = train_test_split(
    X,
    y,
    test_size=0.20,
    random_state=42,
    stratify=y
)

# Extract preprocessing and trained model
preprocessor = pipeline.named_steps["preprocessor"]
model = pipeline.named_steps["model"]

# Transform the data
X_train_transformed = preprocessor.transform(X_train)
X_test_transformed = preprocessor.transform(X_test)

# Convert sparse matrices into dense arrays
if hasattr(X_train_transformed, "toarray"):
    X_train_transformed = X_train_transformed.toarray()

if hasattr(X_test_transformed, "toarray"):
    X_test_transformed = X_test_transformed.toarray()

feature_names = preprocessor.get_feature_names_out()

print("Data preprocessing completed!")

# ---------------- SHAP EXPLANATION ----------------

print("\nGenerating SHAP explanations...")

background = X_train_transformed[:100]
test_sample = X_test_transformed[:100]

explainer = shap.LinearExplainer(model, background)
shap_values = explainer(test_sample)

# SHAP summary plot
shap.summary_plot(
    shap_values.values,
    test_sample,
    feature_names=feature_names,
    show=False
)

plt.tight_layout()
plt.savefig(
    "reports/explainability/shap_summary.png",
    bbox_inches="tight"
)
plt.close()

print("SHAP summary saved!")

# SHAP individual employee explanation
shap.plots.waterfall(
    shap_values[0],
    max_display=12,
    show=False
)

plt.savefig(
    "reports/explainability/shap_individual.png",
    bbox_inches="tight"
)
plt.close()

print("SHAP individual explanation saved!")

# ---------------- LIME EXPLANATION ----------------

print("\nGenerating LIME explanation...")

lime_explainer = LimeTabularExplainer(
    training_data=X_train_transformed,
    feature_names=list(feature_names),
    class_names=["Stayed", "Left"],
    mode="classification",
    discretize_continuous=False,
    random_state=42
)

# Select one test employee
employee = X_test_transformed[0]

lime_result = lime_explainer.explain_instance(
    data_row=employee,
    predict_fn=model.predict_proba,
    num_features=12
)

# Save LIME plot
fig = lime_result.as_pyplot_figure(label=1)

fig.savefig(
    "reports/explainability/lime_individual.png",
    bbox_inches="tight"
)

plt.close(fig)

print("LIME individual explanation saved!")

# Display explanation
print("\n========== LIME EXPLANATION ==========")

for feature, contribution in lime_result.as_list(label=1):
    print(f"{feature}: {contribution:.4f}")

print("\n========== EXPLAINABILITY COMPLETED ==========")
