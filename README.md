# Employee Retention AI

An AI-powered Employee Attrition Prediction and Retention Support System developed as a final-year B.E. Artificial Intelligence and Data Science project.

## Project Overview

Employee Retention AI uses machine learning to estimate the likelihood of employee attrition and provide HR teams with explainable insights and suggested retention actions.

The system combines machine learning, explainable AI, rule-based recommendations, and an interactive Streamlit dashboard.

## Key Features

- **Employee Attrition Prediction:** Estimates the probability of employee attrition using a trained Logistic Regression model.
- **Employee Analytics:** Visualizes employee information and attrition patterns.
- **Explainable AI:** Uses SHAP and LIME to explain individual predictions and overall model behavior.
- **Retention Recommendations:** Generates rule-based suggestions based on selected employee-related factors.
- **Individual Prediction:** Allows users to enter employee details and obtain an attrition risk estimate.
- **Prediction History:** Stores prediction probability, risk category, and prediction date using SQLite.
- **Downloadable Reports:** Allows users to download prediction history and individual prediction reports as CSV files.
- **Model Evaluation:** Includes model comparison, threshold analysis, and a basic gender-based performance diagnostic.

## Technologies Used

- Python
- Pandas and NumPy
- Scikit-learn
- SHAP and LIME
- Streamlit
- Plotly and Matplotlib
- SQLite
- Joblib

## Project Structure

```text
Employee_Retention_AI/
│
├── app/
│   └── app.py
│
├── data/
│   ├── raw/
│   └── processed/
│
├── models/
│   └── best_model.pkl
│
├── reports/
│   ├── eda/
│   └── explainability/
│
├── src/
│   ├── clean_data.py
│   ├── data_analysis.py
│   ├── eda_analysis.py
│   ├── explainability.py
│   ├── feature_analysis.py
│   ├── feature_engineering.py
│   ├── retention_recommendations.py
│   └── train_model.py
│
├── tests/
│   └── test_project.py
│
├── requirements.txt
└── README.md
```

## Installation and Setup

### 1. Clone the repository

```bash
git clone https://github.com/kheme2005/Employee_Retention_AI.git
cd Employee_Retention_AI
```

### 2. Create a virtual environment

```bash
python -m venv venv
```

### 3. Activate the environment

For Windows PowerShell:

```powershell
.\venv\Scripts\Activate.ps1
```

### 4. Install dependencies

```bash
python -m pip install -r requirements.txt
```

## Running the Application

From the project root directory, execute:

```bash
streamlit run app/app.py
```

The Streamlit dashboard will open in your web browser.

## Dataset

This project uses the IBM HR Analytics Employee Attrition dataset.

**Dataset source:**  
https://www.kaggle.com/datasets/pavansubhasht/ibm-hr-analytics-attrition-dataset

The dataset is used for academic and experimental purposes. It represents benchmark data and should not be interpreted as real employee records from an organization.

Please refer to the dataset listing and its license for usage and redistribution terms.

## Important Notes and Limitations

- Predictions are estimates, not guaranteed outcomes.
- SHAP and LIME explain model behavior; they do not establish actual causes of employee attrition.
- Retention suggestions are rule-based and are not guaranteed interventions.
- Model performance depends on the dataset and its limitations.
- Predictions should support human review, not replace HR judgment.
- Predictions must not be used as the sole basis for firing, penalties, or denying employee opportunities.

## Project Purpose

This project demonstrates the application of machine learning and explainable AI to employee attrition analysis and retention decision support.

**Developed as an academic final-year project.**