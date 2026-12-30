"""Run with python -m unittest discover -s tests -p test_prediction_consistency.py."""

import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest


class PredictionConsistency(unittest.TestCase):
    def test_isolated_api(self):
        # API imports initialize tables. Run only against a fresh disposable copy.
        root = Path(__file__).resolve().parents[1]
        with tempfile.TemporaryDirectory() as directory:
            dest = Path(directory)
            for path in [
                *root.glob("backend/*.py"),
                root / "src/employee_features.py",
                root / "models/best_model_react.pkl",
                root / "data/processed/feature_engineered_data.csv",
                Path(__file__).resolve(),
            ]:
                target = dest / path.relative_to(root)
                target.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(path, target)
            env = dict(os.environ, DATABASE_URL="", RENDER="", PYTHONPATH=str(dest))
            subprocess.run(
                [sys.executable, "-B", "tests/test_prediction_consistency.py", "--isolated"],
                cwd=dest, env=env, check=True,
            )


def check_api():
    from collections import Counter
    if os.getenv("RENDER") or os.getenv("DATABASE_URL") != "" or (Path.cwd() / "database").exists():
        raise RuntimeError("Tests require an empty disposable workspace")
    from fastapi import HTTPException
    from pydantic import ValidationError
    from backend import history, insights, main, retention, simulator
    from backend.scoring import EmployeeInput, df, model, prepare_features, result_fields

    from backend.database import migrate, prepare_storage
    migrate()
    prepare_storage()
    case = unittest.TestCase()
    case.assertFalse(history.USE_POSTGRES)
    case.assertIn("/api/simulator/run", main.app.openapi()["paths"])
    case.assertEqual(list(model.classes_), [0, 1])
    case.assertEqual(len(df), 1470)
    case.assertEqual(df.EmployeeNumber.nunique(), 1470)
    reference = df.drop(columns=["EmployeeNumber", "Attrition"])
    baseline = model.predict_proba(reference)[:, 1]
    risk = main.get_risk_analytics()["employees"]
    case.assertEqual(Counter(r["risk_level"] for r in risk), {"High": 262, "Medium": 693, "Low": 515})
    by_id = {r["employee_number"]: r for r in risk}
    choices = simulator.get_simulator_employees()["employees"]
    for i, row in df.iterrows():
        number = int(row.EmployeeNumber)
        employee = EmployeeInput.model_validate(row.to_dict())
        features = prepare_features(employee)
        case.assertEqual(list(features), list(reference))
        for field in reference.columns[-4:]:
            case.assertAlmostEqual(features[field].iat[0], reference[field].iat[i], places=12)
        actual = main.predict_employee(employee)
        scenario = simulator.run_what_if_simulation(simulator.WhatIfRequest(employee_number=number))
        case.assertEqual(scenario["probability_change"], 0.0)
        case.assertEqual(scenario["changed_fields"], [])
        expected = result_fields(float(baseline[i]))
        for key, suffix in [("attrition_probability", "probability"),
                            ("prediction", "prediction"), ("risk_level", "risk_level")]:
            case.assertEqual(actual[key], expected[key])
            case.assertEqual(by_id[number][key], expected[key])
            case.assertEqual(scenario["original_" + suffix], expected[key])
            case.assertEqual(scenario["simulated_" + suffix], expected[key])
            if key != "prediction":
                case.assertEqual(choices[i][key], expected[key])
    print("1470/1470 unchanged scenarios: zero delta, identical scores, bands and decisions.")

    for value, band in [(0.2999, "Low"), (0.299999, "Low"), (0.30, "Medium"),
                        (0.5999, "Medium"), (0.599999, "Medium"), (0.60, "High")]:
        fields = result_fields(value)
        case.assertEqual(fields["risk_level"], band)
        case.assertEqual(fields["prediction"], "Likely to Leave" if band == "High" else "Likely to Stay")
    db = history.get_connection()
    for table in ("prediction_history", "retention_plans"):
        case.assertEqual(db.execute(f"SELECT count(*) FROM {table}").fetchone()[0], 0)
    for number in [1, int(df.loc[df.TotalWorkingYears == 0, "EmployeeNumber"].iloc[0])]:
        original = simulator.get_simulator_employee(number)
        data = original["employee_data"]
        expected = main.predict_employee(EmployeeInput(**data))
        manual = insights.explain_manual_employee(insights.ManualInsightRequest(employee_data=data))
        benchmark = insights.explain_employee(number)
        for key in ("prediction", "attrition_probability", "risk_level"):
            case.assertEqual(manual[key], expected[key])
            case.assertEqual(benchmark[key], expected[key])
        history.save_prediction(history.HistoryInput(employee_data=data, **expected), "legacy")
        saved = db.execute("SELECT * FROM prediction_history ORDER BY id DESC LIMIT 1").fetchone()
        case.assertEqual(saved["risk_category"], expected["risk_level"] + " Risk")
        case.assertEqual(saved["attrition_probability"], expected["attrition_probability"])
        retention.create_manual_retention_plan(retention.ManualRetentionPlanCreate(employee_data=data), "legacy")
        plan = db.execute("SELECT * FROM retention_plans ORDER BY id DESC LIMIT 1").fetchone()
        case.assertEqual(plan["risk_level"], expected["risk_level"])
        case.assertEqual(plan["attrition_probability"], expected["attrition_probability"])
    db.execute("INSERT INTO prediction_history (risk_category) VALUES ('High Risk')")
    db.commit()
    db.close()
    legacy = history.get_predictions("legacy", "", "All")["records"][0]
    case.assertEqual(legacy["prediction"], "Likely to Leave")
    change = {"OverTime": "No" if data["OverTime"] == "Yes" else "Yes"}
    changed = simulator.run_what_if_simulation(simulator.WhatIfRequest(employee_number=number, changes=change))
    corrected = main.predict_employee(EmployeeInput(**(data | change)))
    case.assertEqual(changed["simulated_probability"], corrected["attrition_probability"])
    case.assertNotEqual(changed["probability_change"], 0)
    for invalid in [{"Age": 0}, {"Age": 61}, {"DistanceFromHome": 0}, {"JobSatisfaction": True},
                    {"PerformanceRating": 1}, {"JobSatisfaction": 5}, {"YearsAtCompany": 1}, {"OverTime": "Maybe"}]:
        with case.assertRaises(ValidationError):
            insights.ManualInsightRequest(employee_data=data | invalid)
    with case.assertRaises(HTTPException) as error:
        simulator.run_what_if_simulation(simulator.WhatIfRequest(employee_number=number, changes={"WorkLifeBalance": 0}))
    case.assertEqual(error.exception.status_code, 422)
    print("Boundaries, validation, changed scenario, SHAP, history and manual plans passed.")


if __name__ == "__main__":
    if sys.argv[1:] == ["--isolated"]:
        check_api()
    else:
        unittest.main()
