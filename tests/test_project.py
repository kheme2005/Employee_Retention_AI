
import unittest
import sqlite3
import joblib
import pandas as pd
import numpy as np
from pathlib import Path


BASE_DIR = Path(__file__).resolve().parent.parent

DATA_PATH = BASE_DIR / "data" / "processed" / "feature_engineered_data.csv"
MODEL_PATH = BASE_DIR / "models" / "best_model.pkl"
RECOMMENDATION_PATH = BASE_DIR / "reports" / "retention_recommendations.csv"
DB_PATH = BASE_DIR / "database" / "employee_history.db"


class TestEmployeeRetentionProject(unittest.TestCase):

    @classmethod
    def setUpClass(cls):

        cls.data = pd.read_csv(DATA_PATH)
        cls.model = joblib.load(MODEL_PATH)
        cls.recommendations = pd.read_csv(RECOMMENDATION_PATH)

    # Test 1: Feature engineering columns
    def test_feature_engineering_columns(self):

        required = [
            "PreviousExperienceYears",
            "CompanyTenureRatio",
            "RoleTenureRatio",
            "CompaniesPerWorkingYear"
        ]

        for column in required:
            self.assertIn(column, self.data.columns)

    # Test 2: Model prediction
    def test_model_prediction(self):

        X = self.data.drop(
            columns=["Attrition", "EmployeeNumber"]
        )

        sample = X.head(5)

        probabilities = self.model.predict_proba(sample)[:, 1]

        self.assertEqual(len(probabilities), 5)

        self.assertTrue(
            np.all(np.isfinite(probabilities))
        )

        self.assertTrue(
            np.all((probabilities >= 0) & (probabilities <= 1))
        )

    # Test 3: Recommendation report
    def test_recommendation_report(self):

        required = [
            "RecordNumber",
            "AttritionProbability",
            "ActualAttrition",
            "Recommendations"
        ]

        for column in required:
            self.assertIn(column, self.recommendations.columns)

        self.assertEqual(
            len(self.recommendations),
            len(self.data)
        )

        self.assertTrue(
            self.recommendations["AttritionProbability"]
            .between(0, 100).all()
        )

        self.assertTrue(
            self.recommendations["ActualAttrition"]
            .isin(["Yes", "No"]).all()
        )

    # Test 4: Prediction history database
    def test_prediction_history_database(self):

        self.assertTrue(DB_PATH.exists())

        with sqlite3.connect(DB_PATH) as connection:

            result = connection.execute("""
                PRAGMA table_info(prediction_history)
            """).fetchall()

        columns = [row[1] for row in result]

        required_columns = [
            "id",
            "prediction_date",
            "attrition_probability",
            "risk_category"
        ]

        for column in required_columns:
            self.assertIn(column, columns)

    # Test 5: Dataset target values
    def test_dataset_target_values(self):

        self.assertIn("Attrition", self.data.columns)

        self.assertTrue(
            self.data["Attrition"].isin(["Yes", "No"]).all()
        )


if __name__ == "__main__":
    unittest.main()
