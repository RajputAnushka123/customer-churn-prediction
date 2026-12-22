"""Data loading, quality auditing, and cleaning utilities for Telecom Customer Churn."""

from __future__ import annotations

import logging
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd

logger = logging.getLogger(__name__)

PROJECT_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_RAW_DATA_PATH = PROJECT_ROOT / "data" / "raw" / "telecom_customer_churn.csv"
DEFAULT_PROCESSED_DATA_PATH = PROJECT_ROOT / "data" / "processed" / "telecom_churn_cleaned.csv"

ID_COLUMNS = ["Customer ID"]
LEAKAGE_COLUMNS = ["Churn Category", "Churn Reason"]
TARGET_STATUS_COLUMN = "Customer Status"
BINARY_TARGET_COLUMN = "Churn"

NUMERIC_COLUMNS = [
    "Age",
    "Number of Dependents",
    "Number of Referrals",
    "Tenure in Months",
    "Avg Monthly Long Distance Charges",
    "Avg Monthly GB Download",
    "Monthly Charge",
    "Total Charges",
    "Total Refunds",
    "Total Extra Data Charges",
    "Total Long Distance Charges",
    "Total Revenue",
    "Latitude",
    "Longitude",
    "Zip Code",
]


def load_raw_data(filepath: Path | str | None = None) -> pd.DataFrame:
    """Load the raw telecom customer churn CSV file.

    Args:
        filepath: Optional path to the raw CSV file. Defaults to
            ``data/raw/telecom_customer_churn.csv``.

    Returns:
        Raw DataFrame loaded from CSV.

    Raises:
        FileNotFoundError: If the dataset file does not exist.
    """
    path = Path(filepath) if filepath is not None else DEFAULT_RAW_DATA_PATH
    if not path.exists():
        raise FileNotFoundError(
            f"Dataset not found at '{path}'. "
            "Place 'telecom_customer_churn.csv' in data/raw/ before running."
        )
    df = pd.read_csv(path, keep_default_na=True, na_values=["", " "])
    logger.info("Loaded raw dataset with %d rows and %d columns from %s", len(df), df.shape[1], path)
    return df


def identify_column_types(df: pd.DataFrame) -> dict[str, list[str]]:
    """Separate DataFrame columns into numerical and categorical lists.

    Excludes identifier, target, and post-churn leakage columns from feature lists.

    Args:
        df: Input DataFrame.

    Returns:
        Dictionary with keys ``numerical``, ``categorical``, ``excluded``.
    """
    excluded = set(ID_COLUMNS + LEAKAGE_COLUMNS + [TARGET_STATUS_COLUMN, BINARY_TARGET_COLUMN])
    feature_cols = [col for col in df.columns if col not in excluded]

    numerical = [col for col in feature_cols if pd.api.types.is_numeric_dtype(df[col])]
    categorical = [col for col in feature_cols if not pd.api.types.is_numeric_dtype(df[col])]

    return {
        "numerical": numerical,
        "categorical": categorical,
        "excluded": [col for col in df.columns if col in excluded],
    }


def generate_data_quality_report(df: pd.DataFrame) -> dict[str, Any]:
    """Compute a comprehensive data quality summary for the dataset.

    Args:
        df: Raw or cleaned DataFrame.

    Returns:
        Dictionary containing shape, duplicate counts, missing value summary,
        data types, unique value counts, and numeric anomaly checks.
    """
    missing_counts = df.isna().sum()
    missing_pct = (missing_counts / len(df) * 100).round(2)
    missing_df = pd.DataFrame(
        {
            "dtype": df.dtypes.astype(str),
            "missing_count": missing_counts,
            "missing_pct": missing_pct,
            "unique_count": df.nunique(dropna=True),
        }
    )

    negative_monthly_charges = 0
    if "Monthly Charge" in df.columns:
        monthly = pd.to_numeric(df["Monthly Charge"], errors="coerce")
        negative_monthly_charges = int((monthly < 0).sum())

    negative_total_charges = 0
    if "Total Charges" in df.columns:
        total = pd.to_numeric(df["Total Charges"], errors="coerce")
        negative_total_charges = int((total < 0).sum())

    return {
        "n_rows": int(df.shape[0]),
        "n_columns": int(df.shape[1]),
        "duplicate_rows": int(df.duplicated().sum()),
        "duplicate_customer_ids": (
            int(df["Customer ID"].duplicated().sum()) if "Customer ID" in df.columns else 0
        ),
        "negative_monthly_charges": negative_monthly_charges,
        "negative_total_charges": negative_total_charges,
        "column_summary": missing_df,
    }


def clean_telco_data(
    df: pd.DataFrame,
    exclude_joined: bool = False,
) -> pd.DataFrame:
    """Clean and standardize the telecom customer churn dataset.

    Steps performed:
    1. Drop exact duplicate rows if any.
    2. Strip leading/trailing whitespace from string columns.
    3. Convert numeric columns (including ``Total Charges`` and ``Monthly Charge``)
       to proper numeric types.
    4. Replace negative ``Monthly Charge`` billing-error entries with NaN and
       impute with the median positive ``Monthly Charge``.
    5. Fill conditional missing values in service-specific columns
       (e.g., ``Internet Type`` -> ``None``, ``Avg Monthly GB Download`` -> ``0.0``).
    6. Create binary ``Churn`` target (1 = ``Churned``, 0 = ``Stayed`` / ``Joined``).
       If ``exclude_joined=True``, ``Joined`` customers are removed so the binary
       target reflects established customers (``Churned`` vs ``Stayed``).

    Args:
        df: Raw telecom DataFrame.
        exclude_joined: Whether to filter out ``Joined`` customers.

    Returns:
        Cleaned DataFrame ready for EDA, SQL analytics, and ML pipelines.
    """
    cleaned = df.copy()
    cleaned = cleaned.drop_duplicates().reset_index(drop=True)

    # Strip whitespace in object/string columns
    obj_cols = cleaned.select_dtypes(include=["object", "string"]).columns
    for col in obj_cols:
        cleaned[col] = cleaned[col].where(cleaned[col].isna(), cleaned[col].astype(str).str.strip())

    # Ensure numeric columns are properly typed
    for col in NUMERIC_COLUMNS:
        if col in cleaned.columns:
            cleaned[col] = pd.to_numeric(cleaned[col], errors="coerce")

    # Handle negative Monthly Charge anomalies (e.g. billing credit artifacts)
    if "Monthly Charge" in cleaned.columns:
        neg_mask = cleaned["Monthly Charge"] < 0
        if neg_mask.any():
            median_pos = cleaned.loc[cleaned["Monthly Charge"] >= 0, "Monthly Charge"].median()
            logger.info(
                "Replacing %d negative Monthly Charge values with median (%.2f)",
                int(neg_mask.sum()),
                median_pos,
            )
            cleaned.loc[neg_mask, "Monthly Charge"] = median_pos

    # Conditional missing values for customers without Internet or Phone service
    conditional_no_cols = [
        "Multiple Lines",
        "Online Security",
        "Online Backup",
        "Device Protection Plan",
        "Premium Tech Support",
        "Streaming TV",
        "Streaming Movies",
        "Streaming Music",
        "Unlimited Data",
    ]
    for col in conditional_no_cols:
        if col in cleaned.columns:
            cleaned[col] = cleaned[col].fillna("No")

    if "Internet Type" in cleaned.columns:
        cleaned["Internet Type"] = cleaned["Internet Type"].fillna("None")

    if "Offer" in cleaned.columns:
        cleaned["Offer"] = cleaned["Offer"].fillna("None")

    for zero_col in ["Avg Monthly Long Distance Charges", "Avg Monthly GB Download"]:
        if zero_col in cleaned.columns:
            cleaned[zero_col] = cleaned[zero_col].fillna(0.0)

    # Handle any remaining missing Total Charges (e.g., tenure == 0)
    if "Total Charges" in cleaned.columns and cleaned["Total Charges"].isna().any():
        cleaned["Total Charges"] = cleaned["Total Charges"].fillna(
            cleaned["Monthly Charge"] * cleaned["Tenure in Months"].fillna(0)
        )

    # Optionally exclude newly joined customers for binary churn modeling
    if exclude_joined and TARGET_STATUS_COLUMN in cleaned.columns:
        before_count = len(cleaned)
        cleaned = cleaned[cleaned[TARGET_STATUS_COLUMN] != "Joined"].reset_index(drop=True)
        logger.info(
            "Excluded %d 'Joined' customers (%d remaining).",
            before_count - len(cleaned),
            len(cleaned),
        )

    # Binary target: 1 if Churned, 0 otherwise
    if TARGET_STATUS_COLUMN in cleaned.columns:
        cleaned[BINARY_TARGET_COLUMN] = np.where(
            cleaned[TARGET_STATUS_COLUMN] == "Churned", 1, 0
        ).astype(int)

    return cleaned


def save_processed_data(
    df: pd.DataFrame,
    filepath: Path | str | None = None,
) -> Path:
    """Save cleaned DataFrame to CSV in ``data/processed/``.

    Args:
        df: Cleaned DataFrame.
        filepath: Optional destination path.

    Returns:
        Path where the CSV was saved.
    """
    out_path = Path(filepath) if filepath is not None else DEFAULT_PROCESSED_DATA_PATH
    out_path.parent.mkdir(parents=True, exist_ok=True)
    df.to_csv(out_path, index=False)
    logger.info("Saved processed dataset (%d rows) to %s", len(df), out_path)
    return out_path
