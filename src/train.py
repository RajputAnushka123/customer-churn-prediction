"""Model training, evaluation, native TreeSHAP importance, and customer risk scoring pipeline."""

from __future__ import annotations

import json
import logging
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd
import xgboost as xgb

from src.preprocessing import (
    BINARY_TARGET_COLUMN,
    DEFAULT_PROCESSED_DATA_PATH,
    ID_COLUMNS,
    LEAKAGE_COLUMNS,
    TARGET_STATUS_COLUMN,
    clean_telco_data,
    load_raw_data,
)

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger(__name__)

PROJECT_ROOT = Path(__file__).resolve().parent.parent
MODELS_DIR = PROJECT_ROOT / "models"
REPORTS_DIR = PROJECT_ROOT / "reports"
PREDICTIONS_DIR = PROJECT_ROOT / "data" / "predictions"

MODEL_PATH = MODELS_DIR / "churn_model_pipeline.joblib"
METRICS_PATH = REPORTS_DIR / "model_metrics.json"
FEATURE_IMPORTANCE_PATH = REPORTS_DIR / "feature_importance.csv"
PREDICTIONS_PATH = PREDICTIONS_DIR / "customer_churn_predictions.csv"

GEO_EXCLUDE_COLS = ["City", "Zip Code", "Latitude", "Longitude"]

RISK_THRESHOLD_LOW = 0.30
RISK_THRESHOLD_HIGH = 0.70


def assign_risk_category(
    probability: float,
    low_threshold: float = RISK_THRESHOLD_LOW,
    high_threshold: float = RISK_THRESHOLD_HIGH,
) -> str:
    """Classify churn probability into configurable Low, Medium, or High risk tiers."""
    if probability < low_threshold:
        return "Low"
    if probability < high_threshold:
        return "Medium"
    return "High"


def get_feature_columns(df: pd.DataFrame) -> tuple[list[str], list[str], list[str]]:
    """Return (all_features, numeric_features, categorical_features) excluding ID/leakage/geo."""
    excluded = set(
        ID_COLUMNS
        + LEAKAGE_COLUMNS
        + GEO_EXCLUDE_COLS
        + [TARGET_STATUS_COLUMN, BINARY_TARGET_COLUMN, "Tenure Group", "Age Group", "Monthly Charge Range", "Addon Count"]
    )
    feature_cols = [c for c in df.columns if c not in excluded]
    num_cols = [c for c in feature_cols if pd.api.types.is_numeric_dtype(df[c])]
    cat_cols = [c for c in feature_cols if not pd.api.types.is_numeric_dtype(df[c])]
    return feature_cols, num_cols, cat_cols


def _stratified_split_indices(y: np.ndarray, test_size: float = 0.20, seed: int = 42) -> tuple[np.ndarray, np.ndarray]:
    """Perform a reproducible stratified train/test index split."""
    rng = np.random.default_rng(seed)
    train_idx: list[np.ndarray] = []
    test_idx: list[np.ndarray] = []
    for cls in np.unique(y):
        cls_idx = np.where(y == cls)[0]
        rng.shuffle(cls_idx)
        n_test = max(1, int(round(len(cls_idx) * test_size)))
        test_idx.append(cls_idx[:n_test])
        train_idx.append(cls_idx[n_test:])
    tr = np.concatenate(train_idx)
    te = np.concatenate(test_idx)
    rng.shuffle(tr)
    rng.shuffle(te)
    return tr, te


def _fit_preprocessor(
    X_train: pd.DataFrame,
    num_cols: list[str],
    cat_cols: list[str],
) -> dict[str, Any]:
    """Fit numeric standardization statistics and one-hot encoded column schema on training data."""
    means = X_train[num_cols].mean().to_dict()
    stds = X_train[num_cols].std(ddof=0).replace(0, 1.0).to_dict()
    encoded_sample = pd.get_dummies(X_train[cat_cols], prefix=cat_cols, dtype=float)
    encoded_columns = num_cols + encoded_sample.columns.tolist()
    return {
        "num_cols": num_cols,
        "cat_cols": cat_cols,
        "means": {k: float(v) for k, v in means.items()},
        "stds": {k: float(v) for k, v in stds.items()},
        "encoded_columns": encoded_columns,
    }


def transform_features(df: pd.DataFrame, prep: dict[str, Any]) -> pd.DataFrame:
    """Apply fitted numeric standardization and one-hot encoding schema."""
    num_cols = prep["num_cols"]
    cat_cols = prep["cat_cols"]
    out = pd.DataFrame(index=df.index)
    for col in num_cols:
        vals = pd.to_numeric(df[col], errors="coerce").fillna(prep["means"][col])
        out[col] = (vals - prep["means"][col]) / prep["stds"][col]
    dummies = pd.get_dummies(df[cat_cols].astype(str), prefix=cat_cols, dtype=float)
    combined = pd.concat([out, dummies], axis=1)
    return combined.reindex(columns=prep["encoded_columns"], fill_value=0.0)


def _compute_metrics(y_true: np.ndarray, y_prob: np.ndarray, threshold: float = 0.50) -> dict[str, Any]:
    """Compute classification, ROC-AUC, PR-AUC, and curve metrics using NumPy."""
    y_pred = (y_prob >= threshold).astype(int)
    tp = int(((y_true == 1) & (y_pred == 1)).sum())
    tn = int(((y_true == 0) & (y_pred == 0)).sum())
    fp = int(((y_true == 0) & (y_pred == 1)).sum())
    fn = int(((y_true == 1) & (y_pred == 0)).sum())

    total = len(y_true)
    accuracy = (tp + tn) / total if total else 0.0
    precision = tp / (tp + fp) if (tp + fp) else 0.0
    recall = tp / (tp + fn) if (tp + fn) else 0.0
    f1 = (2 * precision * recall / (precision + recall)) if (precision + recall) else 0.0

    # Sort descending by probability for ROC and PR curves
    order = np.argsort(-y_prob)
    y_sorted = y_true[order]
    pos_total = max(1, int(y_true.sum()))
    neg_total = max(1, int((1 - y_true).sum()))

    tps = np.cumsum(y_sorted)
    fps = np.cumsum(1 - y_sorted)
    tpr = np.concatenate(([0.0], tps / pos_total))
    fpr = np.concatenate(([0.0], fps / neg_total))
    roc_auc = float(np.trapezoid(tpr, fpr))

    prec_pts = tps / np.maximum(1, tps + fps)
    rec_pts = tps / pos_total
    prec_full = np.concatenate(([1.0], prec_pts))
    rec_full = np.concatenate(([0.0], rec_pts))
    pr_auc = float(np.trapezoid(prec_full, rec_full))

    idx = np.linspace(0, len(fpr) - 1, min(35, len(fpr)), dtype=int)
    roc_curve = [{"x": round(float(fpr[i]), 4), "y": round(float(tpr[i]), 4)} for i in idx]
    pr_curve = [{"x": round(float(rec_full[i]), 4), "y": round(float(prec_full[i]), 4)} for i in idx]

    return {
        "accuracy": round(float(accuracy), 4),
        "precision": round(float(precision), 4),
        "recall": round(float(recall), 4),
        "f1_score": round(float(f1), 4),
        "roc_auc": round(roc_auc, 4),
        "pr_auc": round(pr_auc, 4),
        "confusion_matrix": {"tn": tn, "fp": fp, "fn": fn, "tp": tp},
        "roc_curve": roc_curve,
        "pr_curve": pr_curve,
    }


def _fit_logistic_baseline(X: np.ndarray, y: np.ndarray, lr: float = 0.1, epochs: int = 400, l2: float = 0.01) -> tuple[np.ndarray, float]:
    """Fit an L2-regularized Logistic Regression baseline via gradient descent."""
    n_samples, n_features = X.shape
    weights = np.zeros(n_features, dtype=float)
    bias = 0.0
    for _ in range(epochs):
        logits = np.clip(X @ weights + bias, -30, 30)
        preds = 1.0 / (1.0 + np.exp(-logits))
        err = preds - y
        grad_w = (X.T @ err) / n_samples + l2 * weights
        grad_b = float(np.mean(err))
        weights -= lr * grad_w
        bias -= lr * grad_b
    return weights, bias


def train_and_evaluate() -> dict[str, Any]:
    """Train Logistic Regression baseline and XGBoost models, evaluate, compute TreeSHAP, and save artifacts."""
    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    REPORTS_DIR.mkdir(parents=True, exist_ok=True)
    PREDICTIONS_DIR.mkdir(parents=True, exist_ok=True)

    if DEFAULT_PROCESSED_DATA_PATH.exists():
        full_df = pd.read_csv(DEFAULT_PROCESSED_DATA_PATH)
    else:
        full_df = clean_telco_data(load_raw_data(), exclude_joined=False)

    train_eval_df = full_df[full_df[TARGET_STATUS_COLUMN].isin(["Churned", "Stayed"])].reset_index(drop=True)
    feature_cols, num_cols, cat_cols = get_feature_columns(train_eval_df)

    y = train_eval_df[BINARY_TARGET_COLUMN].to_numpy(dtype=int)
    tr_idx, te_idx = _stratified_split_indices(y, test_size=0.20, seed=42)

    X_train_raw = train_eval_df.iloc[tr_idx][feature_cols]
    X_test_raw = train_eval_df.iloc[te_idx][feature_cols]
    y_train = y[tr_idx]
    y_test = y[te_idx]

    prep = _fit_preprocessor(X_train_raw, num_cols, cat_cols)
    X_train = transform_features(X_train_raw, prep)
    X_test = transform_features(X_test_raw, prep)

    pos_weight = float((y_train == 0).sum() / max(1, (y_train == 1).sum()))
    results: list[dict[str, Any]] = []

    # 1. Logistic Regression Baseline
    lr_w, lr_b = _fit_logistic_baseline(X_train.to_numpy(), y_train)
    lr_logits = np.clip(X_test.to_numpy() @ lr_w + lr_b, -30, 30)
    lr_probs = 1.0 / (1.0 + np.exp(-lr_logits))
    results.append({"model_name": "Logistic Regression (L2 Baseline)", **_compute_metrics(y_test, lr_probs)})

    # 2. XGBoost (Standard)
    dtrain = xgb.DMatrix(X_train, label=y_train)
    dtest = xgb.DMatrix(X_test, label=y_test)
    xgb_std = xgb.train(
        params={
            "objective": "binary:logistic",
            "eval_metric": "logloss",
            "max_depth": 4,
            "eta": 0.08,
            "subsample": 0.85,
            "colsample_bytree": 0.85,
            "seed": 42,
        },
        dtrain=dtrain,
        num_boost_round=150,
    )
    xgb_std_probs = xgb_std.predict(dtest)
    results.append({"model_name": "XGBoost (Standard)", **_compute_metrics(y_test, xgb_std_probs)})

    # 3. XGBoost (Class-Weighted Tuned)
    xgb_tuned = xgb.train(
        params={
            "objective": "binary:logistic",
            "eval_metric": "logloss",
            "max_depth": 5,
            "eta": 0.05,
            "subsample": 0.85,
            "colsample_bytree": 0.80,
            "min_child_weight": 3,
            "scale_pos_weight": pos_weight,
            "seed": 42,
        },
        dtrain=dtrain,
        num_boost_round=260,
    )
    xgb_tuned_probs = xgb_tuned.predict(dtest)
    results.append({"model_name": "XGBoost (Class-Weighted Tuned)", **_compute_metrics(y_test, xgb_tuned_probs)})

    # Select best XGBoost model by ROC-AUC and F1 balance
    xgb_candidates = {
        "XGBoost (Standard)": (xgb_std, results[1]),
        "XGBoost (Class-Weighted Tuned)": (xgb_tuned, results[2]),
    }
    best_name, (best_model, _) = max(
        xgb_candidates.items(), key=lambda kv: (kv[1][1]["roc_auc"], kv[1][1]["f1_score"])
    )
    logger.info("Selected production model: %s", best_name)

    # Native XGBoost TreeSHAP global feature importance on test set
    contribs = best_model.predict(dtest, pred_contribs=True)
    # Last column is bias term; drop it
    shap_values = contribs[:, :-1]
    mean_abs_shap = np.abs(shap_values).mean(axis=0)

    fi_df = (
        pd.DataFrame(
            {
                "feature": X_test.columns.tolist(),
                "mean_abs_shap": np.round(mean_abs_shap, 6),
            }
        )
        .sort_values("mean_abs_shap", ascending=False)
        .reset_index(drop=True)
    )
    fi_df.to_csv(FEATURE_IMPORTANCE_PATH, index=False)

    # Save model bundle
    artifact = {
        "model": best_model,
        "preprocessor": prep,
        "model_name": best_name,
        "feature_columns": feature_cols,
        "numeric_features": num_cols,
        "categorical_features": cat_cols,
        "risk_thresholds": {
            "low": RISK_THRESHOLD_LOW,
            "high": RISK_THRESHOLD_HIGH,
        },
        "training_rows": int(len(X_train)),
        "test_rows": int(len(X_test)),
    }
    joblib.dump(artifact, MODEL_PATH)

    metrics_payload = {
        "selected_model": best_name,
        "evaluation_dataset": "Holdout 20% stratified test split of Churned vs Stayed customers",
        "train_size": int(len(X_train)),
        "test_size": int(len(X_test)),
        "imbalance_handling": f"Class weighting (scale_pos_weight={pos_weight:.2f}) on training split",
        "models": results,
    }
    with open(METRICS_PATH, "w", encoding="utf-8") as f:
        json.dump(metrics_payload, f, indent=2)

    # Score all 7,043 customers
    X_all = transform_features(full_df[feature_cols], prep)
    all_probs = best_model.predict(xgb.DMatrix(X_all))
    pred_df = pd.DataFrame(
        {
            "customerID": full_df["Customer ID"],
            "actual_churn": full_df[BINARY_TARGET_COLUMN].astype(int),
            "customer_status": full_df[TARGET_STATUS_COLUMN],
            "churn_probability": np.round(all_probs, 4),
            "risk_category": [assign_risk_category(float(p)) for p in all_probs],
            "monthly_charges": full_df["Monthly Charge"].round(2),
            "tenure": full_df["Tenure in Months"].astype(int),
            "predicted_churn": (all_probs >= 0.50).astype(int),
        }
    )
    pred_df.to_csv(PREDICTIONS_PATH, index=False)
    logger.info("Saved predictions for %d customers to %s", len(pred_df), PREDICTIONS_PATH)
    return metrics_payload


if __name__ == "__main__":
    train_and_evaluate()
