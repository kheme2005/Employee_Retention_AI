# -----------------------------------
# STANDARD LIBRARIES
# -----------------------------------

import sqlite3
from contextlib import closing
from datetime import datetime
from pathlib import Path

# -----------------------------------
# DATA HANDLING
# -----------------------------------

import pandas as pd
import joblib

# -----------------------------------
# DASHBOARD AND VISUALIZATION
# -----------------------------------

import streamlit as st
import plotly.express as px
import matplotlib.pyplot as plt

# -----------------------------------
# MACHINE LEARNING EXPLAINABILITY
# -----------------------------------

import shap
from sklearn.model_selection import train_test_split
from lime.lime_tabular import LimeTabularExplainer

# -----------------------------------
# PAGE CONFIGURATION
# -----------------------------------

st.set_page_config(
    page_title="Employee Retention AI",
    page_icon="👥",
    layout="wide"
)

# Project root directory
BASE_DIR = Path(__file__).resolve().parent.parent

DATA_PATH = BASE_DIR / "data" / "processed" / "feature_engineered_data.csv"
RECOMMENDATION_PATH = BASE_DIR / "reports" / "retention_recommendations.csv"
MODEL_PATH = BASE_DIR / "models" / "best_model.pkl"


# -----------------------------------
# SQLITE DATABASE
# -----------------------------------

DB_PATH = BASE_DIR / "database" / "employee_history.db"


def initialize_database():

    DB_PATH.parent.mkdir(parents=True, exist_ok=True)

    with closing(sqlite3.connect(DB_PATH)) as connection, connection:

        connection.execute("""
            CREATE TABLE IF NOT EXISTS prediction_history (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                prediction_date TEXT,
                attrition_probability REAL,
                risk_category TEXT
            )
        """)


def save_prediction(probability, risk):

    with closing(sqlite3.connect(DB_PATH)) as connection, connection:

        connection.execute("""
            INSERT INTO prediction_history (
                prediction_date,
                attrition_probability,
                risk_category
            )
            VALUES (?, ?, ?)
        """, (
            datetime.now().strftime("%d-%m-%Y %I:%M:%S %p"),
            probability,
            risk
        ))


def get_prediction_history():

    with closing(sqlite3.connect(DB_PATH)) as connection:

        # Older standalone databases have no workspace column. If the web app
        # upgraded this file, keep its browser-specific rows out of this export.
        columns = {row[1] for row in connection.execute("PRAGMA table_info(prediction_history)")}
        where = "WHERE workspace_id = ?" if "workspace_id" in columns else ""
        history = pd.read_sql_query(f"""
            SELECT
                id AS 'Record ID',
                prediction_date AS 'Prediction Date',
                attrition_probability AS 'Attrition Probability (%)',
                risk_category AS 'Risk Category'
            FROM prediction_history
            {where}
            ORDER BY id DESC
        """, connection, params=("legacy",) if where else ())

    return history


# Create database table if it does not exist
initialize_database()


# -----------------------------------
# SHAP EXPLAINABILITY ENGINE
# -----------------------------------

@st.cache_resource
def load_shap_explainer():

    # Load the same dataset used for training
    data = pd.read_csv(DATA_PATH)

    X = data.drop(
        columns=["Attrition", "EmployeeNumber"],
        errors="ignore"
    )

    y = data["Attrition"].map({
        "No": 0,
        "Yes": 1
    })

    # Recreate original training split
    X_train, X_test, y_train, y_test = train_test_split(
        X,
        y,
        test_size=0.20,
        random_state=42,
        stratify=y
    )

    # Load trained pipeline
    pipeline = joblib.load(MODEL_PATH)

    preprocessor = pipeline.named_steps["preprocessor"]
    trained_model = pipeline.named_steps["model"]

    # Transform training data
    transformed_train = preprocessor.transform(X_train)

    if hasattr(transformed_train, "toarray"):
        transformed_train = transformed_train.toarray()

    # Background data for SHAP
    background = transformed_train[:100]

    feature_names = preprocessor.get_feature_names_out()

    # Create SHAP explainer
    explainer = shap.LinearExplainer(
        trained_model,
        background
    )

    return explainer, preprocessor, feature_names

# -----------------------------------
# LOAD DATA
# -----------------------------------

@st.cache_data
def load_data():
    employees = pd.read_csv(DATA_PATH)
    recommendations = pd.read_csv(RECOMMENDATION_PATH)

    return employees, recommendations


try:
    df, recommendations = load_data()

except FileNotFoundError as error:
    st.error(f"Required file not found: {error}")
    st.info(
        "Check that feature_engineered_data.csv and "
        "retention_recommendations.csv exist in their correct folders."
    )
    st.stop()


# -----------------------------------
# HEADER
# -----------------------------------

st.title("👥 Employee Retention AI")
st.subheader("Employee Attrition Prediction and Retention Dashboard")

st.caption(
    "Benchmark dataset: IBM HR Analytics Employee Attrition Dataset"
)

st.divider()


# -----------------------------------
# SIDEBAR
# -----------------------------------

st.sidebar.title("Navigation")

page = st.sidebar.radio(
    "Select Dashboard Page",
    [
        "Dashboard Overview",
        "Employee Analytics",
        "Retention Recommendations",
        "Individual Prediction",
        "Global SHAP Analysis",
        "Prediction History"
    ]
)

st.sidebar.divider()

st.sidebar.info(
    "This system provides decision-support information "
    "for understanding employee attrition."
)


# -----------------------------------
# DASHBOARD OVERVIEW
# -----------------------------------

if page == "Dashboard Overview":

    st.header("Dashboard Overview")

    total_employees = len(df)

    employees_left = (df["Attrition"] == "Yes").sum()

    employees_stayed = (df["Attrition"] == "No").sum()

    attrition_rate = (
        employees_left / total_employees
    ) * 100 if total_employees else 0

    col1, col2, col3, col4 = st.columns(4)

    col1.metric(
        "Total Employees",
        f"{total_employees:,}"
    )

    col2.metric(
        "Employees Left",
        f"{employees_left:,}"
    )

    col3.metric(
        "Employees Stayed",
        f"{employees_stayed:,}"
    )

    col4.metric(
        "Attrition Rate",
        f"{attrition_rate:.2f}%"
    )

    st.divider()

    left, right = st.columns(2)

    # Attrition distribution
    with left:

        st.subheader("Employee Attrition Distribution")

        attrition_data = (
            df["Attrition"]
            .value_counts()
            .reset_index()
        )

        attrition_data.columns = [
            "Attrition",
            "Employees"
        ]

        fig = px.pie(
            attrition_data,
            names="Attrition",
            values="Employees",
            hole=0.45,
            title="Employees Left vs Stayed"
        )

        st.plotly_chart(fig, width="stretch")

    # Department distribution
    with right:

        st.subheader("Employees by Department")

        department_data = (
            df.groupby("Department")
            .size()
            .reset_index(name="Employees")
        )

        fig = px.bar(
            department_data,
            x="Department",
            y="Employees",
            color="Department",
            title="Department-wise Employee Count"
        )

        st.plotly_chart(fig, use_container_width=True)

    st.divider()

    st.subheader("Attrition by Overtime")

    overtime_data = (
        df.groupby(["OverTime", "Attrition"])
        .size()
        .reset_index(name="Employees")
    )

    fig = px.bar(
        overtime_data,
        x="OverTime",
        y="Employees",
        color="Attrition",
        barmode="group",
        title="Overtime and Employee Attrition"
    )

    st.plotly_chart(fig, use_container_width=True)
        # -----------------------------------
    # MODEL INFORMATION
    # -----------------------------------

    st.divider()

    st.subheader("Model Information")

    col1, col2, col3 = st.columns(3)

    col1.metric("Algorithm", "Logistic Regression")
    col2.metric("ROC-AUC Score", "0.80")
    col3.metric("Prediction Threshold", "60%")

    with st.expander("Model Limitations and Responsible Use"):

        st.write("""
        - This project uses the IBM HR Analytics benchmark dataset.
        - Predictions are estimates, not guaranteed outcomes.
        - SHAP and LIME explain model behavior, not actual causes.
        - Retention recommendations are rule-based suggestions.
        - HR professionals must review predictions.
        - Predictions must not be used alone for firing,
          penalties or denying employee opportunities.
        """)


# -----------------------------------
# EMPLOYEE ANALYTICS
# -----------------------------------

elif page == "Employee Analytics":

    st.header("Employee Analytics")

    st.write(
        "Explore employee information and identify "
        "patterns associated with attrition."
    )

    # Department filter
    departments = sorted(df["Department"].dropna().unique())

    selected_department = st.selectbox(
        "Select Department",
        ["All Departments"] + departments
    )

    if selected_department == "All Departments":
        filtered_df = df.copy()
    else:
        filtered_df = df[
            df["Department"] == selected_department
        ]

    st.write(
        f"Employees displayed: {len(filtered_df)}"
    )

    st.divider()

    # Attrition by job role
    st.subheader("Attrition by Job Role")

    role_data = (
        filtered_df.groupby(["JobRole", "Attrition"])
        .size()
        .reset_index(name="Employees")
    )

    fig = px.bar(
        role_data,
        x="JobRole",
        y="Employees",
        color="Attrition",
        barmode="group",
        title="Job Role-wise Attrition"
    )

    st.plotly_chart(fig, use_container_width=True)

    st.divider()

    # Job satisfaction
    st.subheader("Job Satisfaction Analysis")

    satisfaction_data = (
        filtered_df.groupby(["JobSatisfaction", "Attrition"])
        .size()
        .reset_index(name="Employees")
    )

    fig = px.bar(
        satisfaction_data,
        x="JobSatisfaction",
        y="Employees",
        color="Attrition",
        barmode="group",
        title="Job Satisfaction and Attrition"
    )

    st.plotly_chart(fig, use_container_width=True)

    st.divider()

    # Work-life balance
    st.subheader("Work-Life Balance Analysis")

    balance_data = (
        filtered_df.groupby(["WorkLifeBalance", "Attrition"])
        .size()
        .reset_index(name="Employees")
    )

    fig = px.bar(
        balance_data,
        x="WorkLifeBalance",
        y="Employees",
        color="Attrition",
        barmode="group",
        title="Work-Life Balance and Attrition"
    )

    st.plotly_chart(fig, use_container_width=True)

    st.divider()

    st.subheader("Employee Data")

    display_columns = [
        "Department",
        "JobRole",
        "JobSatisfaction",
        "WorkLifeBalance",
        "OverTime",
        "YearsAtCompany",
        "Attrition"
    ]

    st.dataframe(
        filtered_df[display_columns],
        use_container_width=True
    )


# -----------------------------------
# RETENTION RECOMMENDATIONS
# -----------------------------------

elif page == "Retention Recommendations":

    st.header("Retention Recommendations")

    st.write(
        "Explore model-estimated attrition probabilities "
        "and rule-based suggestions for employee support."
    )

    # Risk filter
    risk_level = st.selectbox(
        "Filter Employees",
        [
            "All Employees",
            "High Risk (70% and above)",
            "Medium Risk (40% to below 70%)",
            "Low Risk (below 40%)"
        ]
    )

    filtered_recommendations = recommendations.copy()

    if risk_level == "High Risk (70% and above)":

        filtered_recommendations = (
            filtered_recommendations[
                filtered_recommendations["AttritionProbability"] >= 70
            ]
        )

    elif risk_level == "Medium Risk (40% to below 70%)":

        filtered_recommendations = (
            filtered_recommendations[
                (filtered_recommendations["AttritionProbability"] >= 40)
                & (filtered_recommendations["AttritionProbability"] < 70)
            ]
        )

    elif risk_level == "Low Risk (below 40%)":

        filtered_recommendations = (
            filtered_recommendations[
                filtered_recommendations["AttritionProbability"] < 40
            ]
        )

    st.write(
        f"Employees displayed: {len(filtered_recommendations)}"
    )

    st.divider()

    # Risk distribution
    st.subheader("Attrition Risk Distribution")

    risk_counts = pd.Series({
        "High Risk": (
            recommendations["AttritionProbability"] >= 70
        ).sum(),

        "Medium Risk": (
            (recommendations["AttritionProbability"] >= 40)
            & (recommendations["AttritionProbability"] < 70)
        ).sum(),

        "Low Risk": (
            recommendations["AttritionProbability"] < 40
        ).sum()
    }).reset_index()

    risk_counts.columns = ["Risk Level", "Employees"]

    fig = px.bar(
        risk_counts,
        x="Risk Level",
        y="Employees",
        color="Risk Level",
        title="Employees by Predicted Risk Category"
    )

    st.plotly_chart(fig, use_container_width=True)

    st.divider()

    # -----------------------------------
    # RECOMMENDATION ANALYTICS
    # -----------------------------------

    st.subheader("Retention Recommendation Analytics")

    recommendation_text = (
        recommendations["Recommendations"]
        .fillna("")
        .astype(str)
        .str.strip()
    )

    employees_with_recommendations = (
        recommendation_text.ne("")
    ).sum()

    employees_without_recommendations = (
        recommendation_text.eq("")
    ).sum()

    # Separate multiple suggestions for counting
    recommendation_items = (
        recommendation_text
        .str.split(r"\s*\|\s*|\s*;\s*", regex=True)
        .explode()
        .str.strip()
    )

    recommendation_items = recommendation_items[
        recommendation_items.ne("")
    ]

    total_suggestions = len(recommendation_items)

    col1, col2, col3 = st.columns(3)

    col1.metric(
        "Employees With Suggestions",
        int(employees_with_recommendations)
    )

    col2.metric(
        "Employees Without Suggestions",
        int(employees_without_recommendations)
    )

    col3.metric(
        "Total Suggested Actions",
        int(total_suggestions)
    )

    st.divider()

    st.subheader("Most Frequently Suggested Actions")

    if not recommendation_items.empty:

        recommendation_counts = (
            recommendation_items
            .value_counts()
            .reset_index()
        )

        recommendation_counts.columns = [
            "Retention Action",
            "Number of Suggestions"
        ]

        fig_recommendations = px.bar(
            recommendation_counts.head(10),
            x="Number of Suggestions",
            y="Retention Action",
            orientation="h",
            title="Top 10 Recommended Retention Actions"
        )

        fig_recommendations.update_layout(
            yaxis={"categoryorder": "total ascending"}
        )

        st.plotly_chart(
            fig_recommendations,
            use_container_width=True
        )

        st.dataframe(
            recommendation_counts,
            use_container_width=True
        )

    else:

        st.info("No retention recommendations are available.")

    st.caption(
        "These are rule-based suggestions generated from employee "
        "data. Their frequency does not prove that an action will "
        "prevent attrition."
    )
    # -----------------------------------
    # RISK-WISE RECOMMENDATION ANALYSIS
    # -----------------------------------

    st.divider()

    st.subheader("Risk-wise Recommendation Analysis")

    risk_analysis_df = recommendations[
        ["AttritionProbability", "Recommendations"]
    ].copy()

    # Assign risk categories
    risk_analysis_df["Risk Category"] = pd.cut(
        risk_analysis_df["AttritionProbability"],
        bins=[-float("inf"), 40, 70, float("inf")],
        labels=["Low Risk", "Medium Risk", "High Risk"],
        right=False
    )

    # Separate individual recommendations
    risk_analysis_df["Recommendation"] = (
        risk_analysis_df["Recommendations"]
        .fillna("")
        .astype(str)
        .str.split(r"\s*\|\s*|\s*;\s*", regex=True)
    )

    risk_analysis_df = risk_analysis_df.explode(
        "Recommendation"
    )

    risk_analysis_df["Recommendation"] = (
        risk_analysis_df["Recommendation"].str.strip()
    )

    risk_analysis_df = risk_analysis_df[
        risk_analysis_df["Recommendation"].ne("")
    ]

    if not risk_analysis_df.empty:

        risk_recommendation_counts = (
            risk_analysis_df
            .groupby(
                ["Risk Category", "Recommendation"],
                observed=True
            )
            .size()
            .reset_index(name="Count")
        )

        fig_risk_recommendations = px.bar(
            risk_recommendation_counts,
            x="Count",
            y="Recommendation",
            color="Risk Category",
            orientation="h",
            barmode="group",
            title="Retention Actions by Employee Risk Category"
        )

        st.plotly_chart(
            fig_risk_recommendations,
            use_container_width=True
        )

        # Summary table
        risk_recommendation_pivot = (
            risk_recommendation_counts
            .pivot(
                index="Recommendation",
                columns="Risk Category",
                values="Count"
            )
            .fillna(0)
            .astype(int)
            .reset_index()
        )

        st.write("**Risk-wise Recommendation Frequency Table**")

        st.dataframe(
            risk_recommendation_pivot,
            use_container_width=True
        )

    else:

        st.info("No risk-wise recommendation data is available.")

    st.caption(
        "Counts represent rule-based suggestions within each "
        "predicted risk category. They do not establish causation "
        "or guarantee successful retention."
    )
    st.divider()

    # Employee recommendation table
    st.subheader("Employee Recommendations")

    # Do not display historical actual outcomes as live predictions.
    display_df = filtered_recommendations.drop(
        columns=["ActualAttrition"],
        errors="ignore"
    )

    st.dataframe(
        display_df,
        use_container_width=True
    )

    st.divider()

    st.subheader("Individual Employee Details")

    if not filtered_recommendations.empty:

        selected_employee = st.selectbox(
            "Select Employee Record",
            filtered_recommendations["RecordNumber"].tolist()
        )

        employee_record = filtered_recommendations[
            filtered_recommendations["RecordNumber"]
            == selected_employee
        ].iloc[0]

        st.metric(
            "Estimated Attrition Probability",
            f"{employee_record['AttritionProbability']:.2f}%"
        )

        st.write("**Suggested Retention Actions:**")

        st.write(employee_record["Recommendations"])

    else:

        st.info("No employees found for this risk category.")


# -----------------------------------
# INDIVIDUAL EMPLOYEE PREDICTION
# -----------------------------------

elif page == "Individual Prediction":

    st.header("Individual Employee Attrition Prediction")

    st.write(
        "Enter employee details to estimate attrition probability "
        "and identify possible areas where employee support may help."
    )

    # Load the trained machine learning model
    @st.cache_resource
    def load_model():
        return joblib.load(MODEL_PATH)

    try:
        model = load_model()

    except Exception as error:
        st.error(f"Unable to load trained model: {error}")
        st.stop()

    # Features created automatically during feature engineering
    engineered_columns = [
        "PreviousExperienceYears",
        "CompanyTenureRatio",
        "RoleTenureRatio",
        "CompaniesPerWorkingYear"
    ]

    # Original input features (excluding target, ID and engineered features)
    input_columns = [
        column for column in df.columns
        if column not in [
            "Attrition",
            "EmployeeNumber",
            *engineered_columns
        ]
    ]

    st.info(
        "Fill in the employee information below. "
        "The system will automatically calculate engineered features."
    )

    employee_input = {}

    with st.form("employee_prediction_form"):

        st.subheader("Employee Information")

        left, right = st.columns(2)

        for index, column in enumerate(input_columns):

            selected_column = left if index % 2 == 0 else right

            with selected_column:

                if pd.api.types.is_numeric_dtype(df[column]):

                    default_value = float(df[column].median())

                    employee_input[column] = st.number_input(
                        column,
                        min_value=float(df[column].min()),
                        max_value=float(df[column].max()),
                        value=default_value,
                        step=1.0,
                        key=f"prediction_{column}"
                    )

                else:

                    options = sorted(
                        df[column].dropna().unique().tolist()
                    )

                    default_value = df[column].mode().iloc[0]

                    employee_input[column] = st.selectbox(
                        column,
                        options,
                        index=options.index(default_value),
                        key=f"prediction_{column}"
                    )

        st.divider()

        submitted = st.form_submit_button(
            "Predict Employee Attrition",
            width="stretch"
        )

    if submitted:
        # -----------------------------------
        # EMPLOYEE INPUT VALIDATION
        # -----------------------------------

        validation_errors = []

        if employee_input["YearsAtCompany"] > employee_input["TotalWorkingYears"]:
            validation_errors.append(
                "Years at company cannot exceed total working years."
            )

        if employee_input["YearsInCurrentRole"] > employee_input["YearsAtCompany"]:
            validation_errors.append(
                "Years in current role cannot exceed years at company."
            )

        if employee_input["YearsWithCurrManager"] > employee_input["YearsAtCompany"]:
            validation_errors.append(
                "Years with current manager cannot exceed years at company."
            )

        if employee_input["YearsSinceLastPromotion"] > employee_input["YearsAtCompany"]:
            validation_errors.append(
                "Years since last promotion cannot exceed years at company."
            )

        if validation_errors:
            for error in validation_errors:
                st.error(error)

            st.stop()

        # Calculate engineered features automatically
        total_experience = employee_input["TotalWorkingYears"]
        company_years = employee_input["YearsAtCompany"]
        role_years = employee_input["YearsInCurrentRole"]
        companies = employee_input["NumCompaniesWorked"]

        employee_input["PreviousExperienceYears"] = (
            total_experience - company_years
        )

        employee_input["CompanyTenureRatio"] = (
            company_years / total_experience
            if total_experience > 0 else 0
        )

        employee_input["RoleTenureRatio"] = (
            role_years / company_years
            if company_years > 0 else 0
        )

        employee_input["CompaniesPerWorkingYear"] = (
            companies / total_experience
            if total_experience > 0 else 0
        )

        # Maintain exactly the same feature order as model training
        model_features = [
            column for column in df.columns
            if column not in ["Attrition", "EmployeeNumber"]
        ]

        prediction_df = pd.DataFrame(
            [[employee_input[column] for column in model_features]],
            columns=model_features
        )

        # Predict attrition probability
        probability = model.predict_proba(prediction_df)[0][1] * 100

        # Classify risk
        if probability >= 70:

            risk = "High Risk"
            st.error("High predicted attrition risk")

        elif probability >= 40:

            risk = "Medium Risk"
            st.warning("Medium predicted attrition risk")

        else:

            risk = "Low Risk"
            st.success("Low predicted attrition risk")
            
        # Explain risk categories
        st.caption(
            "Risk categories: Low (<40%), Medium (40%-69.99%), "
            "High (70% or above). The model evaluation threshold "
            "of 60% is separate from these risk categories."
        )
        # Save prediction in SQLite database
        save_prediction(probability, risk)

        st.success("Prediction saved successfully in database.")

        st.divider()

        st.subheader("Prediction Results")

        col1, col2 = st.columns(2)

        col1.metric(
            "Estimated Attrition Probability",
            f"{probability:.2f}%"
        )

        col2.metric(
            "Risk Category",
            risk
        )

        # Probability visualization
        probability_chart = pd.DataFrame({
            "Category": ["Estimated Attrition Probability"],
            "Probability": [probability]
        })

        fig = px.bar(
            probability_chart,
            x="Category",
            y="Probability",
            range_y=[0, 100],
            title="Employee Attrition Probability (%)"
        )

        



        st.plotly_chart(fig, width="stretch")

        # -----------------------------------
        # INDIVIDUAL SHAP EXPLANATION
        # -----------------------------------

        st.divider()

        st.subheader("Explainable AI - SHAP Analysis")

        try:

            explainer, preprocessor, feature_names = load_shap_explainer()

            # Transform employee input
            transformed_employee = preprocessor.transform(prediction_df)

            if hasattr(transformed_employee, "toarray"):
                transformed_employee = transformed_employee.toarray()

            # Generate SHAP explanation
            shap_result = explainer(transformed_employee)

            st.write(
                "This chart explains which features influenced "
                "the model's prediction for this employee."
            )

            # SHAP waterfall chart
            shap.plots.waterfall(
                shap_result[0],
                max_display=12,
                show=False
            )

            shap_figure = plt.gcf()

            st.pyplot(shap_figure)

            plt.close(shap_figure)

            # SHAP contribution table
            shap_contributions = pd.DataFrame({
                "Feature": feature_names,
                "SHAP Contribution": shap_result.values[0]
            })

            shap_contributions["Absolute Impact"] = (
                shap_contributions["SHAP Contribution"].abs()
            )

            shap_contributions = shap_contributions.sort_values(
                "Absolute Impact",
                ascending=False
            )
                        # -----------------------------------
            # SHAP-INFORMED REVIEW SUGGESTIONS
            # -----------------------------------

            positive_shap = shap_contributions[
                shap_contributions["SHAP Contribution"] > 0
            ].head(5)

            shap_review_actions = {
                "OverTime": "Review overtime patterns and workload distribution.",
                "JobSatisfaction": "Discuss job satisfaction and workplace concerns.",
                "EnvironmentSatisfaction": "Invite feedback about the work environment.",
                "WorkLifeBalance": "Discuss work-life balance and possible support.",
                "YearsSinceLastPromotion": "Review career progression and promotion expectations.",
                "YearsInCurrentRole": "Discuss role growth and development opportunities.",
                "TrainingTimesLastYear": "Review access to relevant training.",
                "JobInvolvement": "Discuss opportunities for meaningful participation.",
                "YearsWithCurrManager": "Discuss manager support, communication and professional development.",
                "YearsAtCompany": "Review career development and growth opportunities in the organization."
            }

            st.subheader("SHAP-Informed HR Review Suggestions")

            shap_suggestions = []

            for feature in positive_shap["Feature"]:

                clean_feature = "".join(
                    ch.lower() for ch in str(feature)
                    if ch.isalnum()
                )

                for key, action in shap_review_actions.items():

                    clean_key = "".join(
                        ch.lower() for ch in key
                        if ch.isalnum()
                    )

                    if clean_key in clean_feature:
                        if action not in shap_suggestions:
                            shap_suggestions.append(action)

            if shap_suggestions:
                for action in shap_suggestions:
                    st.write(f"• {action}")
            else:
                st.info(
                    "No mapped job-related factors were found among "
                    "the top positive SHAP contributions."
                )
            st.subheader("Most Influential Features")

            st.dataframe(
                shap_contributions[
                    ["Feature", "SHAP Contribution"]
                ].head(12),
                width="stretch"
            )

            st.info(
                "Positive SHAP values increase the model's output "
                "towards attrition, while negative values decrease it. "
                "These contributions are on the model's log-odds scale, "
                "not percentage points."
            )

        except Exception as error:

            st.error(f"SHAP explanation could not be generated: {error}")

        
        # -----------------------------------
        # INDIVIDUAL LIME EXPLANATION
        # -----------------------------------

        st.divider()
        st.subheader("Explainable AI - LIME Analysis")

        try:

            st.write(
                "LIME explains which features influenced "
                "this individual employee's prediction."
            )

            # Load the preprocessing steps
            lime_explainer_shap, lime_preprocessor, lime_feature_names = (
                load_shap_explainer()
            )

            # Prepare training data for LIME
            X_lime = df.drop(
                columns=["Attrition", "EmployeeNumber"],
                errors="ignore"
            )

            y_lime = df["Attrition"].map({"No": 0, "Yes": 1})

            X_train_lime, X_test_lime, y_train_lime, y_test_lime = (
                train_test_split(
                    X_lime,
                    y_lime,
                    test_size=0.20,
                    random_state=42,
                    stratify=y_lime
                )
            )

            # Transform training data
            transformed_training = lime_preprocessor.transform(
                X_train_lime
            )

            if hasattr(transformed_training, "toarray"):
                transformed_training = transformed_training.toarray()

            # Transform the selected employee
            transformed_employee_lime = lime_preprocessor.transform(
                prediction_df
            )

            if hasattr(transformed_employee_lime, "toarray"):
                transformed_employee_lime = (
                    transformed_employee_lime.toarray()
                )

            # Create LIME explainer
            lime_explainer = LimeTabularExplainer(
                training_data=transformed_training,
                feature_names=list(lime_feature_names),
                class_names=["Stayed", "Left"],
                mode="classification",
                discretize_continuous=False,
                random_state=42
            )

            # Get the trained classification model
            trained_model = model.named_steps["model"]

            # Generate explanation
            lime_result = lime_explainer.explain_instance(
                data_row=transformed_employee_lime[0],
                predict_fn=trained_model.predict_proba,
                num_features=12,
                labels=[1]
            )

            # Display LIME chart
            lime_figure = lime_result.as_pyplot_figure(label=1)

            st.pyplot(lime_figure)

            plt.close(lime_figure)

            # Display numerical contributions
            st.subheader("LIME Feature Contributions")

            lime_details = pd.DataFrame(
                lime_result.as_list(label=1),
                columns=["Feature", "LIME Contribution"]
            )
            

            st.dataframe(
                lime_details,
                width="stretch"
            )

            # -----------------------------------
            # SHAP VS LIME COMPARISON
            # -----------------------------------

            st.divider()

            st.subheader("SHAP vs LIME Comparison")

            lime_weights = lime_result.as_map().get(1, [])

            lime_comparison = pd.DataFrame([
                {
                    "Feature": lime_feature_names[index],
                    "LIME Contribution": weight
                }
                for index, weight in lime_weights
                if 0 <= index < len(lime_feature_names)
            ])

            if "shap_contributions" in locals():

                comparison = pd.merge(
                    shap_contributions[
                        ["Feature", "SHAP Contribution"]
                    ],
                    lime_comparison,
                    on="Feature",
                    how="inner"
                )

                def compare_direction(row):

                    shap_value = row["SHAP Contribution"]
                    lime_value = row["LIME Contribution"]

                    if shap_value > 0 and lime_value > 0:
                        return "Both increase attrition output"

                    elif shap_value < 0 and lime_value < 0:
                        return "Both decrease attrition output"

                    else:
                        return "Different directions"

                comparison["Comparison"] = comparison.apply(
                    compare_direction,
                    axis=1
                )

                comparison = comparison.sort_values(
                    "SHAP Contribution",
                    key=lambda values: values.abs(),
                    ascending=False
                )

                st.write(
                    "Comparison of feature contributions identified "
                    "by both explainability methods."
                )

                if comparison.empty:

                    st.warning(
                        "No matching features were found between SHAP and LIME."
                    )

                else:

                    st.dataframe(
                        comparison.head(12),
                        width="stretch"
                    )

                st.info(
                    "Agreement means both methods indicate the same "
                    "direction of influence for a feature. Different "
                    "directions indicate that the explanations differ. "
                    "SHAP and LIME use different methods and scales, "
                    "so their contribution magnitudes should not be "
                    "compared directly."
                )

            else:
                st.warning(
                    "SHAP results are unavailable. "
                    "The comparison cannot be generated."
                )


            st.info(
                "LIME provides a local approximation of the model "
                "for this employee. Positive and negative values "
                "show the direction of its estimated contribution. "
                "They do not prove causation."
            )

        except Exception as error:

            st.error(
                f"LIME explanation could not be generated: {error}"
            )

        # -----------------------------------
        # RETENTION RECOMMENDATIONS
        # -----------------------------------

        suggestions = []

        if employee_input["OverTime"] == "Yes":
            suggestions.append("Review workload and overtime distribution.")

        if employee_input["JobSatisfaction"] <= 2:
            suggestions.append("Conduct a confidential job satisfaction discussion.")

        if employee_input["EnvironmentSatisfaction"] <= 2:
            suggestions.append("Discuss workplace environment concerns.")

        if employee_input["WorkLifeBalance"] <= 2:
            suggestions.append("Explore work-life balance improvements.")

        if employee_input["YearsSinceLastPromotion"] >= 4:
            suggestions.append("Review career growth and promotion opportunities.")

        if employee_input["YearsInCurrentRole"] >= 5:
            suggestions.append("Explore role development and new responsibilities.")

        if employee_input["TrainingTimesLastYear"] == 0:
            suggestions.append("Consider relevant training opportunities.")

        if employee_input["JobInvolvement"] <= 2:
            suggestions.append("Discuss employee engagement and participation.")

        if not suggestions:
            suggestions.append(
                "Consider voluntary employee feedback and regular check-ins."
            )

        st.divider()
        st.subheader("Suggested Retention Actions")

        for suggestion in suggestions:
            st.write(f"• {suggestion}")

        # -----------------------------------
        # DOWNLOAD INDIVIDUAL PREDICTION REPORT
        # -----------------------------------

        report_data = {
            **employee_input,
            "Attrition Probability (%)": round(probability, 2),
            "Risk Category": risk,
            "Suggested Actions": " | ".join(suggestions),
            "Generated At": datetime.now().strftime(
                "%d-%m-%Y %I:%M:%S %p"
            )
        }

        report_df = pd.DataFrame([report_data])

        csv_report = report_df.to_csv(
            index=False
        ).encode("utf-8")

        st.download_button(
            label="Download Individual Prediction Report",
            data=csv_report,
            file_name="individual_prediction_report.csv",
            mime="text/csv"
        )

        st.caption(
            "These suggestions are rule-based support recommendations. "
            "They are not guaranteed solutions."
        )

        st.warning(
            "This prediction is an estimate from a benchmark-trained model. "
            "It is not a certainty or a judgment about an employee. "
            "Human review is essential."
        )

# -----------------------------------
# GLOBAL SHAP ANALYSIS
# -----------------------------------

elif page == "Global SHAP Analysis":

    st.header("Global Explainable AI Analysis")

    st.write(
        "Understand which employee features influence "
        "attrition predictions across multiple employees."
    )

    try:
        explainer, preprocessor, feature_names = load_shap_explainer()

        X_global = df.drop(
            columns=["Attrition", "EmployeeNumber"],
            errors="ignore"
        )

        sample_size = min(300, len(X_global))

        X_sample = X_global.sample(
            n=sample_size,
            random_state=42
        )

        transformed_data = preprocessor.transform(X_sample)

        if hasattr(transformed_data, "toarray"):
            transformed_data = transformed_data.toarray()

        with st.spinner("Calculating Global SHAP values..."):
            global_shap_values = explainer(transformed_data)

        importance_values = abs(
            global_shap_values.values
        ).mean(axis=0)

        importance_df = pd.DataFrame({
            "Feature": feature_names,
            "Mean Absolute SHAP": importance_values
        })

        importance_df = importance_df.sort_values(
            "Mean Absolute SHAP",
            ascending=False
        )

        # GLOBAL FEATURE IMPORTANCE
        st.subheader("Global Feature Importance")

        st.write(
            "Features are ranked by their average absolute "
            "SHAP contribution across the employee sample."
        )

        top_features = (
            importance_df.head(15)
            .sort_values("Mean Absolute SHAP", ascending=True)
        )

        fig = px.bar(
            top_features,
            x="Mean Absolute SHAP",
            y="Feature",
            orientation="h",
            title="Top 15 Features Influencing Model Predictions"
        )

        st.plotly_chart(fig, width="stretch")

        # SHAP SUMMARY PLOT
        st.divider()
        st.subheader("Global SHAP Summary Plot")

        st.write(
            "This plot shows how feature values influence "
            "the model's predictions across sampled employees."
        )

        shap.plots.beeswarm(
            global_shap_values,
            max_display=15,
            show=False
        )

        shap_figure = plt.gcf()
        st.pyplot(shap_figure)
        plt.close(shap_figure)

        # FEATURE IMPORTANCE TABLE
        st.divider()
        st.subheader("Feature Importance Details")

        st.dataframe(
            importance_df.head(15),
            width="stretch"
        )

        st.info(
            "Global SHAP explains model behaviour across a sample "
            "of employees. Higher mean absolute SHAP values indicate "
            "greater average influence, not causation."
        )

    except Exception as error:
        st.error(
            f"Global SHAP analysis could not be generated: {error}"
        )

# -----------------------------------
# PREDICTION HISTORY
# -----------------------------------

elif page == "Prediction History":

    st.header("Employee Prediction History")

    st.write(
        "View previously saved employee attrition predictions."
    )

    try:

        history_df = get_prediction_history()

        if history_df.empty:

            st.info(
                "No prediction history available. "
                "Make your first employee prediction to see it here."
            )

        else:

            # Summary metrics
            total_predictions = len(history_df)

            high_risk = (
                history_df["Risk Category"] == "High Risk"
            ).sum()

            medium_risk = (
                history_df["Risk Category"] == "Medium Risk"
            ).sum()

            low_risk = (
                history_df["Risk Category"] == "Low Risk"
            ).sum()

            col1, col2, col3, col4 = st.columns(4)

            col1.metric("Total Predictions", total_predictions)
            col2.metric("High Risk", int(high_risk))
            col3.metric("Medium Risk", int(medium_risk))
            col4.metric("Low Risk", int(low_risk))

            st.divider()
            # Download prediction history
            csv_data = history_df.to_csv(index=False).encode("utf-8")

            st.download_button(
                label="Download Prediction History (CSV)",
                data=csv_data,
                file_name="prediction_history.csv",
                mime="text/csv"
            )

            # Risk distribution
            st.subheader("Prediction Risk Distribution")

            risk_data = pd.DataFrame({
                "Risk Category": ["High Risk", "Medium Risk", "Low Risk"],
                "Number of Predictions": [
                    int(high_risk),
                    int(medium_risk),
                    int(low_risk)
                ]
            })

            fig = px.bar(
                risk_data,
                x="Risk Category",
                y="Number of Predictions",
                title="Employee Prediction Risk Distribution"
            )

            st.plotly_chart(fig, width="stretch")

            st.divider()

            # Complete history
            st.subheader("All Previous Predictions")

            st.dataframe(
                history_df,
                width="stretch",
                hide_index=True
            )

    except Exception as error:

        st.error(f"Unable to load prediction history: {error}")


# -----------------------------------
# FOOTER
# -----------------------------------

st.divider()

st.caption(
    "Academic project | Employee Retention AI | "
    "Predictions are estimates, not certainty."
)

st.warning(
    "This dashboard uses a benchmark dataset. "
    "Predictions and recommendations should support fair, "
    "human-reviewed decisions. They must not be used alone "
    "to fire, penalize, or deny opportunities to employees."
)
