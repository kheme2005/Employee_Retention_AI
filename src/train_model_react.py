import pandas as pd
import numpy as np
import os
import joblib
from sklearn.model_selection import cross_val_predict
from sklearn.model_selection import train_test_split, StratifiedKFold, cross_val_score
from sklearn.compose import ColumnTransformer
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from sklearn.impute import SimpleImputer

from sklearn.linear_model import LogisticRegression
from sklearn.tree import DecisionTreeClassifier
from sklearn.ensemble import RandomForestClassifier

from sklearn.metrics import (
    classification_report,
    confusion_matrix,
    precision_score,
    recall_score,
    f1_score,
    roc_auc_score
)

# ==========================================
# 1. LOAD DATASET
# ==========================================

df = pd.read_csv("data/processed/feature_engineered_data.csv")

print("Dataset loaded successfully!")
print("Dataset shape:", df.shape)

# ==========================================
# 2. SEPARATE INPUT AND TARGET
# ==========================================

# Remove target and employee ID from input features
X = df.drop(columns=["Attrition", "EmployeeNumber"], errors="ignore")

# Convert target into numeric values
y = df["Attrition"].map({
    "No": 0,
    "Yes": 1
})

if y.isnull().any():
    raise ValueError("Unexpected values found in Attrition column.")

print("\nInput features:", X.shape[1])
print("Target distribution:")
print(y.value_counts())

# ==========================================
# 3. IDENTIFY COLUMN TYPES
# ==========================================

numeric_features = X.select_dtypes(
    include=["number"]
).columns.tolist()

categorical_features = X.select_dtypes(
    include=["object", "string"]
).columns.tolist()

print("\nNumeric features:", len(numeric_features))
print("Categorical features:", len(categorical_features))

# ==========================================
# 4. PREPROCESSING
# ==========================================

numeric_pipeline = Pipeline(steps=[
    ("imputer", SimpleImputer(strategy="median")),
    ("scaler", StandardScaler())
])

categorical_pipeline = Pipeline(steps=[
    ("imputer", SimpleImputer(strategy="most_frequent")),
    ("encoder", OneHotEncoder(handle_unknown="ignore"))
])

preprocessor = ColumnTransformer(transformers=[
    ("numeric", numeric_pipeline, numeric_features),
    ("categorical", categorical_pipeline, categorical_features)
])

# ==========================================
# 5. TRAIN-TEST SPLIT
# ==========================================

X_train, X_test, y_train, y_test = train_test_split(
    X,
    y,
    test_size=0.20,
    random_state=42,
    stratify=y
)

print("\nTraining records:", len(X_train))
print("Testing records:", len(X_test))

# ==========================================
# 6. CREATE THREE ML MODELS
# ==========================================

models = {
    "Logistic Regression": LogisticRegression(
        C=1.0,
        max_iter=2000,
        class_weight="balanced",
        random_state=42
    ),

    "Decision Tree": DecisionTreeClassifier(
        class_weight="balanced",
        random_state=42
    ),

    "Random Forest": RandomForestClassifier(
        n_estimators=300,
        class_weight="balanced",
        random_state=42
    )
}

# ==========================================
# 7. VALIDATE AND COMPARE MODELS
# ==========================================

cv = StratifiedKFold(
    n_splits=5,
    shuffle=True,
    random_state=42
)

results = []
trained_pipelines = {}

print("\n========== MODEL VALIDATION ==========")

for name, model in models.items():

    pipeline = Pipeline(steps=[
        ("preprocessor", preprocessor),
        ("model", model)
    ])

    scores = cross_val_score(
        pipeline,
        X_train,
        y_train,
        cv=cv,
        scoring="f1",
        n_jobs=-1
    )

    mean_score = scores.mean()

    results.append({
        "Model": name,
        "Mean CV F1": mean_score,
        "Std CV F1": scores.std()
    })

    trained_pipelines[name] = pipeline

    print(f"\n{name}")
    print("F1 scores:", scores)
    print("Mean F1:", round(mean_score, 4))

# ==========================================
# 8. SELECT BEST MODEL
# ==========================================

results_df = pd.DataFrame(results)

results_df = results_df.sort_values(
    by="Mean CV F1",
    ascending=False
)

print("\n========== MODEL COMPARISON ==========")
print(results_df.to_string(index=False))

best_model_name = results_df.iloc[0]["Model"]
best_pipeline = trained_pipelines[best_model_name]

# ==========================================
# 8A. LOGISTIC REGRESSION HYPERPARAMETER TUNING
# ==========================================

from sklearn.model_selection import GridSearchCV

print("\n========== HYPERPARAMETER TUNING ==========")

if best_model_name == "Logistic Regression":

    parameter_grid = {
        "model__C": [0.01, 0.1, 1, 10, 100]
    }

    grid_search = GridSearchCV(
        estimator=best_pipeline,
        param_grid=parameter_grid,
        scoring="f1",
        cv=cv,
        n_jobs=-1
    )

    grid_search.fit(X_train, y_train)

    best_pipeline = grid_search.best_estimator_

    print("Best Parameters:", grid_search.best_params_)
    print("Best Cross-Validation F1:",
          round(grid_search.best_score_, 4))

else:
    print("Logistic Regression was not selected.")
    print("Keeping the originally selected model.")


print("\nSelected model:", best_model_name)


# ==========================================
# 9. THRESHOLD OPTIMIZATION
# ==========================================
os.makedirs("models", exist_ok=True)
os.makedirs("reports", exist_ok=True)
print("\n========== THRESHOLD OPTIMIZATION ==========")

# Generate cross-validation probabilities
oof_probabilities = cross_val_predict(
    best_pipeline,
    X_train,
    y_train,
    cv=cv,
    method="predict_proba",
    n_jobs=-1
)[:, 1]

# Test different thresholds using training predictions
threshold_results = []

for threshold in np.arange(0.20, 0.81, 0.05):

    threshold_predictions = (
        oof_probabilities >= threshold
    ).astype(int)

    threshold_results.append({
        "Threshold": round(threshold, 2),
        "Precision": precision_score(
            y_train,
            threshold_predictions,
            zero_division=0
        ),
        "Recall": recall_score(
            y_train,
            threshold_predictions,
            zero_division=0
        ),
        "F1 Score": f1_score(
            y_train,
            threshold_predictions,
            zero_division=0
        )
    })

threshold_df = pd.DataFrame(threshold_results)

best_threshold = threshold_df.loc[
    threshold_df["F1 Score"].idxmax(),
    "Threshold"
]

print("\nThreshold Comparison:")
print(threshold_df.to_string(index=False))

print("\nSelected Threshold:", best_threshold)

# ==========================================
# 10. FINAL TEST EVALUATION
# ==========================================

# Train selected model on complete training data
best_pipeline.fit(X_train, y_train)

# Predict probabilities on untouched test data
y_probability = best_pipeline.predict_proba(X_test)[:, 1]

# ==========================================
# THRESHOLD COMPARISON ON TEST DATA
# ==========================================

print("\n========== TEST THRESHOLD COMPARISON ==========")

for threshold in [0.50, 0.75]:

    test_predictions = (
        y_probability >= threshold
    ).astype(int)

    print(f"\nThreshold: {threshold}")

    print("Precision:",
          round(precision_score(
              y_test, test_predictions, zero_division=0
          ), 4))

    print("Recall:",
          round(recall_score(
              y_test, test_predictions, zero_division=0
          ), 4))

    print("F1 Score:",
          round(f1_score(
              y_test, test_predictions, zero_division=0
          ), 4))

    print("Confusion Matrix:")
    print(confusion_matrix(y_test, test_predictions))


# Apply selected threshold
y_pred = (
    y_probability >= best_threshold
).astype(int)

print("\n========== FINAL TEST RESULTS ==========")

print("\nClassification Report:")
print(
    classification_report(
        y_test,
        y_pred,
        target_names=["Stayed", "Left"],
        zero_division=0
    )
)

print("\nConfusion Matrix:")
print(confusion_matrix(y_test, y_pred))

precision = precision_score(y_test, y_pred, zero_division=0)
recall = recall_score(y_test, y_pred, zero_division=0)
f1 = f1_score(y_test, y_pred, zero_division=0)
roc_auc = roc_auc_score(y_test, y_probability)

print("\nPrecision:", round(precision, 4))
print("Recall:", round(recall, 4))
print("F1 Score:", round(f1, 4))
print("ROC-AUC:", round(roc_auc, 4))

# ==========================================
# 10A. GENDER-WISE FAIRNESS EVALUATION
# ==========================================

print("\n========== GENDER-WISE FAIRNESS CHECK ==========")

# Prepare test results with gender information
fairness_data = pd.DataFrame({
    "Gender": X_test["Gender"].values,
    "Actual": y_test.values,
    "Predicted": y_pred
})

fairness_results = []

for gender, group in fairness_data.groupby("Gender"):

    actual_left = (group["Actual"] == 1).sum()

    correct_left_predictions = (
        (group["Actual"] == 1) &
        (group["Predicted"] == 1)
    ).sum()

    group_recall = (
        correct_left_predictions / actual_left
        if actual_left > 0 else np.nan
    )

    fairness_results.append({
        "Gender": gender,
        "Employee Count": len(group),
        "Actual Attrition Rate (%)": round(
            group["Actual"].mean() * 100, 2
        ),
        "Predicted Attrition Rate (%)": round(
            group["Predicted"].mean() * 100, 2
        ),
        "Attrition Recall": round(group_recall, 4)
        if not np.isnan(group_recall) else np.nan
    })

fairness_df = pd.DataFrame(fairness_results)

print("\nGender-wise Fairness Results:")
print(fairness_df.to_string(index=False))

# Save fairness results
fairness_df.to_csv(
    "reports/react_gender_fairness_results.csv",
    index=False
)

print("\nFairness results saved:")
print("reports/react_gender_fairness_results.csv")


# Save threshold comparison
threshold_df.to_csv(
    "reports/react_threshold_comparison.csv",
    index=False
)


# ==========================================
# 11. SAVE MODEL AND RESULTS
# ==========================================

os.makedirs("models", exist_ok=True)
os.makedirs("reports", exist_ok=True)

joblib.dump(
    best_pipeline,
    "models/best_model_react.pkl"
)

results_df.to_csv(
    "reports/react_model_comparison.csv",
    index=False
)

test_results = pd.DataFrame([{
    "Selected Model": best_model_name,
    "Selected Threshold": best_threshold,
    "Precision": precision,
    "Recall": recall,
    "F1 Score": f1,
    "ROC-AUC": roc_auc
}])

test_results.to_csv(
    "reports/react_test_results.csv",
    index=False
)

print("\nModel saved: models/best_model_react.pkl")
print("Comparison saved: 	reports/react_model_comparison.csv")
print("Test results saved: reports/react_test_results.csv")

print("\nMachine Learning Training Completed!")