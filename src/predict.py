"""Inference and native XGBoost TreeSHAP explainability helpers."""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd
import xgboost as xgb

from src.train import MODEL_PATH, assign_risk_category, transform_features


@lru_cache(maxsize=1)
def load_model_artifact(model_path: Path | str | None = None) -> dict[str, Any]:
    """Load and cache the serialized churn model artifact."""
    path = Path(model_path) if model_path is not None else MODEL_PATH
    if not path.exists():
        raise FileNotFoundError(
            f"Trained model not found at '{path}'. Run 'python -m src.train' first."
        )
    return joblib.load(path)


def _build_default_feature_row(df_reference: pd.DataFrame, feature_cols: list[str]) -> dict[str, Any]:
    """Create a baseline feature dictionary using medians/modes from the reference dataset."""
    defaults: dict[str, Any] = {}
    for col in feature_cols:
        if pd.api.types.is_numeric_dtype(df_reference[col]):
            defaults[col] = float(df_reference[col].median())
        else:
            mode_vals = df_reference[col].mode(dropna=True)
            defaults[col] = str(mode_vals.iloc[0]) if not mode_vals.empty else "No"
    return defaults


def _explain_single_row(
    artifact: dict[str, Any],
    row_df: pd.DataFrame,
    top_n: int = 6,
) -> list[dict[str, Any]]:
    """Compute top positive/negative TreeSHAP drivers for a single customer row."""
    model = artifact["model"]
    prep = artifact["preprocessor"]
    X_enc = transform_features(row_df[artifact["feature_columns"]], prep)

    contribs = model.predict(xgb.DMatrix(X_enc), pred_contribs=True)[0, :-1]

    grouped: dict[str, float] = {}
    for col_name, sv in zip(X_enc.columns.tolist(), contribs):
        base_col = next(
            (c for c in artifact["feature_columns"] if col_name == c or col_name.startswith(f"{c}_")),
            col_name,
        )
        grouped[base_col] = grouped.get(base_col, 0.0) + float(sv)

    sorted_drivers = sorted(grouped.items(), key=lambda x: abs(x[1]), reverse=True)[:top_n]
    return [
        {
            "feature": feat,
            "value": str(row_df.iloc[0].get(feat, "")),
            "shap_impact": round(impact, 4),
            "direction": "Increases Churn Risk" if impact > 0 else "Reduces Churn Risk",
        }
        for feat, impact in sorted_drivers
    ]


def predict_single_customer(
    payload: dict[str, Any],
    reference_df: pd.DataFrame,
) -> dict[str, Any]:
    """Score a single customer dictionary and return probability, risk tier, and TreeSHAP drivers."""
    artifact = load_model_artifact()
    feature_cols = artifact["feature_columns"]
    prep = artifact["preprocessor"]
    model = artifact["model"]

    row_data = _build_default_feature_row(reference_df, feature_cols)
    for key, val in payload.items():
        if key in row_data and val is not None:
            row_data[key] = val

    row_df = pd.DataFrame([row_data])[feature_cols]
    X_enc = transform_features(row_df, prep)
    prob = float(model.predict(xgb.DMatrix(X_enc))[0])
    risk = assign_risk_category(prob)
    predicted_churn = int(prob >= 0.50)

    drivers = _explain_single_row(artifact, row_df, top_n=6)
    top_risk = [d["feature"] for d in drivers if d["shap_impact"] > 0][:2]
    top_protect = [d["feature"] for d in drivers if d["shap_impact"] < 0][:2]

    explanation_parts = [
        f"The {artifact['model_name']} model estimates a {prob * 100:.1f}% churn probability ({risk} risk)."
    ]
    if top_risk:
        explanation_parts.append(f"Primary upward risk drivers: {', '.join(top_risk)}.")
    if top_protect:
        explanation_parts.append(f"Protective factors reducing risk: {', '.join(top_protect)}.")

    return {
        "model_name": artifact["model_name"],
        "churn_probability": round(prob, 4),
        "predicted_churn": predicted_churn,
        "predicted_label": "Likely to Churn" if predicted_churn == 1 else "Likely to Stay",
        "risk_category": risk,
        "top_factors": drivers,
        "explanation": " ".join(explanation_parts),
    }


def predict_batch_dataframe(
    input_df: pd.DataFrame,
    reference_df: pd.DataFrame,
) -> pd.DataFrame:
    """Validate and score a batch DataFrame of customers."""
    artifact = load_model_artifact()
    feature_cols = artifact["feature_columns"]
    prep = artifact["preprocessor"]
    model = artifact["model"]
    defaults = _build_default_feature_row(reference_df, feature_cols)

    prepared = input_df.copy()
    for col in feature_cols:
        if col not in prepared.columns:
            prepared[col] = defaults[col]
        else:
            if pd.api.types.is_numeric_dtype(reference_df[col]):
                prepared[col] = pd.to_numeric(prepared[col], errors="coerce").fillna(defaults[col])
            else:
                prepared[col] = prepared[col].fillna(defaults[col]).astype(str)

    X_enc = transform_features(prepared[feature_cols], prep)
    probs = model.predict(xgb.DMatrix(X_enc))
    id_series = (
        input_df["Customer ID"].astype(str)
        if "Customer ID" in input_df.columns
        else pd.Series([f"ROW-{i + 1}" for i in range(len(input_df))])
    )

    return pd.DataFrame(
        {
            "Customer ID": id_series,
            "Contract": prepared.get("Contract", "N/A"),
            "Tenure in Months": prepared.get("Tenure in Months", 0),
            "Monthly Charge": np.round(prepared.get("Monthly Charge", 0.0), 2),
            "churn_probability": np.round(probs, 4),
            "risk_category": [assign_risk_category(float(p)) for p in probs],
            "predicted_churn": (probs >= 0.50).astype(int),
        }
    )
