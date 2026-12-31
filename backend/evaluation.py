"""Reconstruct the saved split and evaluate the frozen dashboard artifact. Never train here."""

from functools import lru_cache
import numpy as np
import csv
from backend.scoring import BASE_DIR
from sklearn.calibration import calibration_curve
from sklearn.metrics import (
    average_precision_score,
    brier_score_loss,
    classification_report,
    confusion_matrix,
    roc_auc_score,
    roc_curve,
    precision_recall_curve,
)
from sklearn.model_selection import train_test_split
from backend.scoring import df, probabilities, THRESHOLD, MODEL_VERSION, FEATURE_COLUMNS, model
from backend.insights import get_model_insights


@lru_cache(maxsize=1)
def evaluation():
    y = df.Attrition.map({"Yes": 1, "No": 0})
    train, test = train_test_split(df, test_size=0.2, random_state=42, stratify=y)
    if set(train.EmployeeNumber) & set(test.EmployeeNumber) or {"EmployeeNumber", "Attrition"} & set(
        FEATURE_COLUMNS
    ):
        raise ValueError("Split integrity failure")
    transform = model.named_steps["preprocessor"].named_transformers_["numeric"]
    scaler = transform.named_steps["scaler"]
    np.testing.assert_allclose(scaler.mean_, train[transform.feature_names_in_].mean().values)
    truth = y.loc[test.index]
    p = probabilities(test)
    pred = p >= THRESHOLD
    report = classification_report(truth, pred, output_dict=True, zero_division=0)
    fpr, tpr, _ = roc_curve(truth, p)
    precision, recall, _ = precision_recall_curve(truth, p)
    observed, estimated = calibration_curve(truth, p, n_bins=8, strategy="quantile")

    def points(x, y):
        return [dict(x=float(a), y=float(b)) for a, b in zip(x, y)]

    fairness = []
    for name, group in test.groupby("Gender"):
        mask = test.Gender == name
        tn, fp, fn, tp = confusion_matrix(truth[mask], pred[mask], labels=[0, 1]).ravel().tolist()
        fairness.append(
            dict(
                name=name,
                total=len(group),
                positives=tp + fn,
                negatives=fp + tn,
                recall=tp / (tp + fn) if tp + fn else None,
                fpr=fp / (fp + tn) if fp + tn else None,
            )
        )
    comparison = []
    path = BASE_DIR / "reports/react_model_comparison.csv"
    if path.is_file():
        with path.open(encoding="utf-8-sig") as handle:
            comparison = [[r["Model"], float(r["Mean CV F1"])] for r in csv.DictReader(handle)]
    return dict(
        comparison=comparison,
        version=MODEL_VERSION,
        train=len(train),
        test=len(test),
        threshold=THRESHOLD,
        report=report,
        matrix=confusion_matrix(truth, pred).tolist(),
        auc=float(roc_auc_score(truth, p)),
        ap=float(average_precision_score(truth, p)),
        brier=float(brier_score_loss(truth, p)),
        roc=points(fpr, tpr),
        pr=points(recall[::-1], precision[::-1]),
        calibration=points(estimated, observed),
        fairness=fairness,
        importance=get_model_insights()["global_importance"],
    )
