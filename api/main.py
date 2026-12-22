"""FastAPI backend for the Customer Churn Prediction & Retention Intelligence Dashboard."""

from __future__ import annotations

import io
import json
import logging
import os
from functools import lru_cache
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
from fastapi import FastAPI, File, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from api.retention_db import (
    create_retention_action,
    init_retention_db,
    list_retention_actions,
    update_retention_action_status,
)
from src.predict import (
    _explain_single_row,
    load_model_artifact,
    predict_batch_dataframe,
    predict_single_customer,
)
from src.preprocessing import (
    DEFAULT_PROCESSED_DATA_PATH,
    clean_telco_data,
    generate_data_quality_report,
    load_raw_data,
)
from src.train import (
    FEATURE_IMPORTANCE_PATH,
    METRICS_PATH,
    MODEL_PATH,
    PREDICTIONS_PATH,
)

logging.basicConfig(level=os.getenv("LOG_LEVEL", "INFO"))
logger = logging.getLogger(__name__)

PROJECT_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_MODEL_PATH = Path(os.getenv("MODEL_PATH", MODEL_PATH))
FRONTEND_DIST_DIR = PROJECT_ROOT / "frontend" / "dist"

ADDON_SERVICE_COLUMNS = [
    "Online Security",
    "Online Backup",
    "Device Protection Plan",
    "Premium Tech Support",
    "Streaming TV",
    "Streaming Movies",
    "Streaming Music",
    "Unlimited Data",
]

app = FastAPI(
    title="Customer Churn & Retention Intelligence API",
    description="Backend API serving telecom churn analytics, segmentation, and ML predictions.",
    version="1.0.0",
)

allowed_origins = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:3000",
    "http://127.0.0.1:3000",
]
extra_origin = os.getenv("FRONTEND_ORIGIN")
if extra_origin:
    allowed_origins.append(extra_origin)

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_origin_regex=r"https://.*\.netlify\.app",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class SinglePredictRequest(BaseModel):
    """Pydantic request schema for individual customer churn prediction."""

    Gender: str = "Female"
    Age: int = Field(default=40, ge=18, le=120)
    Married: str = "No"
    Number_of_Dependents: int = Field(default=0, ge=0, alias="Number of Dependents")
    Number_of_Referrals: int = Field(default=0, ge=0, alias="Number of Referrals")
    Tenure_in_Months: int = Field(default=6, ge=0, le=120, alias="Tenure in Months")
    Offer: str = "None"
    Phone_Service: str = Field(default="Yes", alias="Phone Service")
    Multiple_Lines: str = Field(default="No", alias="Multiple Lines")
    Internet_Service: str = Field(default="Yes", alias="Internet Service")
    Internet_Type: str = Field(default="Fiber Optic", alias="Internet Type")
    Avg_Monthly_GB_Download: float = Field(default=20.0, ge=0, alias="Avg Monthly GB Download")
    Online_Security: str = Field(default="No", alias="Online Security")
    Online_Backup: str = Field(default="No", alias="Online Backup")
    Device_Protection_Plan: str = Field(default="No", alias="Device Protection Plan")
    Premium_Tech_Support: str = Field(default="No", alias="Premium Tech Support")
    Streaming_TV: str = Field(default="No", alias="Streaming TV")
    Streaming_Movies: str = Field(default="No", alias="Streaming Movies")
    Streaming_Music: str = Field(default="No", alias="Streaming Music")
    Unlimited_Data: str = Field(default="Yes", alias="Unlimited Data")
    Contract: str = "Month-to-Month"
    Paperless_Billing: str = Field(default="Yes", alias="Paperless Billing")
    Payment_Method: str = Field(default="Bank Withdrawal", alias="Payment Method")
    Monthly_Charge: float = Field(default=75.0, ge=0, alias="Monthly Charge")
    Total_Charges: float = Field(default=450.0, ge=0, alias="Total Charges")

    model_config = {"populate_by_name": True}


class RetentionActionCreate(BaseModel):
    customer_id: str
    segment: str
    recommended_action: str
    owner: str = "Retention Team"
    notes: str = ""


class RetentionActionUpdate(BaseModel):
    status: str = Field(..., pattern="^(Pending|In Progress|Completed)$")


@lru_cache(maxsize=1)
def get_cleaned_dataframe() -> pd.DataFrame:
    """Load and cache the cleaned telecom customer dataset with derived grouping columns."""
    if DEFAULT_PROCESSED_DATA_PATH.exists():
        df = pd.read_csv(DEFAULT_PROCESSED_DATA_PATH)
    else:
        df = clean_telco_data(load_raw_data(), exclude_joined=False)

    tenure_bins = [-1, 6, 12, 24, 48, 1000]
    tenure_labels = ["0-6m", "7-12m", "13-24m", "25-48m", "49+m"]
    df["Tenure Group"] = pd.cut(
        df["Tenure in Months"], bins=tenure_bins, labels=tenure_labels
    ).astype(str)

    age_bins = [0, 29, 44, 59, 150]
    age_labels = ["18-29", "30-44", "45-59", "60+"]
    df["Age Group"] = pd.cut(df["Age"], bins=age_bins, labels=age_labels).astype(str)

    charge_bins = [-1, 35, 65, 95, 10000]
    charge_labels = ["<$35", "$35-$65", "$65-$95", "$95+"]
    df["Monthly Charge Range"] = pd.cut(
        df["Monthly Charge"], bins=charge_bins, labels=charge_labels
    ).astype(str)

    df["Addon Count"] = sum(
        (df[col] == "Yes").astype(int) for col in ADDON_SERVICE_COLUMNS if col in df.columns
    )
    return df


def get_predictions_dataframe() -> pd.DataFrame:
    """Load scored customer predictions merged with core customer attributes."""
    df = get_cleaned_dataframe()
    if PREDICTIONS_PATH.exists():
        preds = pd.read_csv(PREDICTIONS_PATH)
        merged = df.merge(
            preds[["customerID", "churn_probability", "risk_category", "predicted_churn"]],
            left_on="Customer ID",
            right_on="customerID",
            how="left",
        )
        return merged
    df_copy = df.copy()
    df_copy["churn_probability"] = np.nan
    df_copy["risk_category"] = "Unavailable"
    df_copy["predicted_churn"] = np.nan
    return df_copy


def apply_common_filters(
    df: pd.DataFrame,
    customer_status: str | None = None,
    contract: str | None = None,
    internet_service: str | None = None,
    payment_method: str | None = None,
    gender: str | None = None,
    age_group: str | None = None,
    tenure_group: str | None = None,
    city: str | None = None,
    min_tenure: int | None = None,
    max_tenure: int | None = None,
    min_monthly_charge: float | None = None,
    max_monthly_charge: float | None = None,
) -> pd.DataFrame:
    """Apply optional global filters to the customer DataFrame."""
    filtered = df
    if customer_status and customer_status != "All":
        filtered = filtered[filtered["Customer Status"] == customer_status]
    if contract and contract != "All":
        filtered = filtered[filtered["Contract"] == contract]
    if internet_service and internet_service != "All":
        filtered = filtered[filtered["Internet Service"] == internet_service]
    if payment_method and payment_method != "All":
        filtered = filtered[filtered["Payment Method"] == payment_method]
    if gender and gender != "All":
        filtered = filtered[filtered["Gender"] == gender]
    if age_group and age_group != "All":
        filtered = filtered[filtered["Age Group"] == age_group]
    if tenure_group and tenure_group != "All":
        filtered = filtered[filtered["Tenure Group"] == tenure_group]
    if city and city != "All":
        filtered = filtered[filtered["City"] == city]
    if min_tenure is not None:
        filtered = filtered[filtered["Tenure in Months"] >= min_tenure]
    if max_tenure is not None:
        filtered = filtered[filtered["Tenure in Months"] <= max_tenure]
    if min_monthly_charge is not None:
        filtered = filtered[filtered["Monthly Charge"] >= min_monthly_charge]
    if max_monthly_charge is not None:
        filtered = filtered[filtered["Monthly Charge"] <= max_monthly_charge]
    return filtered


def _group_churn_stats(
    df: pd.DataFrame,
    group_col: str,
    ordered_labels: list[str] | None = None,
) -> list[dict[str, Any]]:
    """Aggregate total customers, churned customers, churn rate, and revenue by a column."""
    if df.empty:
        return []
    grouped = (
        df.groupby(group_col, observed=False)
        .agg(
            total_customers=("Customer ID", "count"),
            churned_customers=("Churn", "sum"),
            avg_monthly_charge=("Monthly Charge", "mean"),
            total_revenue=("Total Revenue", "sum"),
        )
        .reset_index()
    )
    grouped["churn_rate"] = np.where(
        grouped["total_customers"] > 0,
        (grouped["churned_customers"] / grouped["total_customers"]) * 100,
        0.0,
    )
    if ordered_labels:
        order_map = {label: idx for idx, label in enumerate(ordered_labels)}
        grouped["_order"] = grouped[group_col].map(lambda x: order_map.get(str(x), 999))
        grouped = grouped.sort_values("_order").drop(columns=["_order"])
    else:
        grouped = grouped.sort_values("total_customers", ascending=False)

    return [
        {
            "label": str(row[group_col]),
            "total_customers": int(row["total_customers"]),
            "churned_customers": int(row["churned_customers"]),
            "retained_customers": int(row["total_customers"] - row["churned_customers"]),
            "churn_rate": round(float(row["churn_rate"]), 2),
            "avg_monthly_charge": round(float(row["avg_monthly_charge"]), 2),
            "total_revenue": round(float(row["total_revenue"]), 2),
        }
        for _, row in grouped.iterrows()
    ]


def _build_retention_recommendations(row: pd.Series) -> list[str]:
    """Generate attribute-grounded retention recommendations for a single customer."""
    recs: list[str] = []
    if row.get("Contract") == "Month-to-Month":
        recs.append("Consider offering a 1-year or 2-year contract upgrade with loyalty incentives.")
    if float(row.get("Monthly Charge", 0)) >= 80:
        recs.append("Review high monthly charges and evaluate bundle discounts or right-sized plans.")
    if int(row.get("Tenure in Months", 0)) <= 12:
        recs.append("Prioritize early-lifecycle onboarding check-in for short-tenure customer.")
    if row.get("Internet Service") == "Yes" and row.get("Premium Tech Support") == "No":
        recs.append("Evaluate adding Premium Tech Support or Online Security to strengthen service stickiness.")
    if row.get("Internet Type") == "Fiber Optic" and row.get("Online Security") == "No":
        recs.append("Review Fiber Optic service quality and security add-on awareness.")
    if not recs:
        recs.append("Maintain proactive relationship cadence and monitor billing satisfaction.")
    return recs


@app.on_event("startup")
def on_startup() -> None:
    """Initialize SQLite retention action tracker on startup."""
    init_retention_db()


@app.get("/")
def root() -> Any:
    """Serve the built React dashboard when available, otherwise return API metadata."""
    index_file = FRONTEND_DIST_DIR / "index.html"
    if index_file.exists():
        return FileResponse(index_file)
    return {
        "service": "Customer Churn Prediction & Retention Intelligence API",
        "version": "1.0.0",
        "docs": "/docs",
    }


@app.get("/health")
def health_check() -> dict[str, Any]:
    """Verify API health, dataset availability, and trained model status."""
    try:
        df = get_cleaned_dataframe()
        dataset_loaded = True
        row_count = int(len(df))
    except Exception as exc:
        logger.exception("Failed to load dataset in health check: %s", exc)
        dataset_loaded = False
        row_count = 0

    return {
        "status": "healthy" if dataset_loaded else "degraded",
        "dataset_loaded": dataset_loaded,
        "total_records": row_count,
        "model_ready": DEFAULT_MODEL_PATH.exists(),
        "predictions_ready": PREDICTIONS_PATH.exists(),
    }


@app.get("/api/filters/options")
def get_filter_options() -> dict[str, Any]:
    """Return valid filter options derived directly from the cleaned dataset."""
    df = get_cleaned_dataframe()
    top_cities = df["City"].value_counts().head(25).index.tolist()
    return {
        "customer_statuses": sorted(df["Customer Status"].dropna().unique().tolist()),
        "contracts": ["Month-to-Month", "One Year", "Two Year"],
        "internet_services": sorted(df["Internet Service"].dropna().unique().tolist()),
        "internet_types": sorted(df["Internet Type"].dropna().unique().tolist()),
        "payment_methods": sorted(df["Payment Method"].dropna().unique().tolist()),
        "genders": sorted(df["Gender"].dropna().unique().tolist()),
        "age_groups": ["18-29", "30-44", "45-59", "60+"],
        "tenure_groups": ["0-6m", "7-12m", "13-24m", "25-48m", "49+m"],
        "cities": sorted([str(c) for c in top_cities]),
        "risk_categories": ["High", "Medium", "Low"],
        "tenure_range": {
            "min": int(df["Tenure in Months"].min()),
            "max": int(df["Tenure in Months"].max()),
        },
        "monthly_charge_range": {
            "min": round(float(df["Monthly Charge"].min()), 2),
            "max": round(float(df["Monthly Charge"].max()), 2),
        },
    }


@app.get("/api/overview")
def get_executive_overview(
    customer_status: str | None = None,
    contract: str | None = None,
    internet_service: str | None = None,
    payment_method: str | None = None,
    min_tenure: int | None = None,
    max_tenure: int | None = None,
    min_monthly_charge: float | None = None,
    max_monthly_charge: float | None = None,
) -> dict[str, Any]:
    """Compute Executive Overview KPIs, charts, and data-driven business insights."""
    base_df = get_cleaned_dataframe()
    df = apply_common_filters(
        base_df,
        customer_status=customer_status,
        contract=contract,
        internet_service=internet_service,
        payment_method=payment_method,
        min_tenure=min_tenure,
        max_tenure=max_tenure,
        min_monthly_charge=min_monthly_charge,
        max_monthly_charge=max_monthly_charge,
    )

    if df.empty:
        return {
            "kpis": {
                "total_customers": 0,
                "active_customers": 0,
                "churned_customers": 0,
                "overall_churn_rate": 0.0,
                "retention_rate": 0.0,
                "avg_tenure": 0.0,
                "avg_monthly_charges": 0.0,
                "total_revenue": 0.0,
                "estimated_revenue_at_risk": 0.0,
                "revenue_at_risk_method": (
                    "Sum of Monthly Charge for Churned customers in the filtered view "
                    "(historical monthly billing exposure; not guaranteed future loss)."
                ),
            },
            "charts": {
                "status_distribution": [],
                "churn_by_contract": [],
                "churn_by_tenure_group": [],
                "churn_by_internet_type": [],
                "monthly_charges_comparison": [],
                "payment_method_distribution": [],
                "churn_by_age_group": [],
                "churn_by_gender": [],
            },
            "business_insights": ["No customers match the currently selected filters."],
        }

    total_customers = int(len(df))
    churned_customers = int((df["Customer Status"] == "Churned").sum())
    active_customers = int(df["Customer Status"].isin(["Stayed", "Joined"]).sum())
    overall_churn_rate = round((churned_customers / total_customers) * 100, 2)
    retention_rate = round(100.0 - overall_churn_rate, 2)
    avg_tenure = round(float(df["Tenure in Months"].mean()), 1)
    avg_monthly_charges = round(float(df["Monthly Charge"].mean()), 2)
    total_revenue = round(float(df["Total Revenue"].sum()), 2)
    estimated_revenue_at_risk = round(
        float(df.loc[df["Customer Status"] == "Churned", "Monthly Charge"].sum()), 2
    )

    status_counts = df["Customer Status"].value_counts()
    status_distribution = [
        {
            "status": str(status),
            "count": int(count),
            "percentage": round((int(count) / total_customers) * 100, 2),
        }
        for status, count in status_counts.items()
    ]

    churn_by_contract = _group_churn_stats(
        df, "Contract", ["Month-to-Month", "One Year", "Two Year"]
    )
    churn_by_tenure_group = _group_churn_stats(
        df, "Tenure Group", ["0-6m", "7-12m", "13-24m", "25-48m", "49+m"]
    )
    churn_by_internet_type = _group_churn_stats(
        df, "Internet Type", ["Fiber Optic", "DSL", "Cable", "None"]
    )
    payment_method_distribution = _group_churn_stats(df, "Payment Method")
    churn_by_age_group = _group_churn_stats(
        df, "Age Group", ["18-29", "30-44", "45-59", "60+"]
    )
    churn_by_gender = _group_churn_stats(df, "Gender")

    charges_comp = []
    for label, mask in [
        ("Churned", df["Customer Status"] == "Churned"),
        ("Retained (Stayed/Joined)", df["Customer Status"].isin(["Stayed", "Joined"])),
    ]:
        subset = df.loc[mask, "Monthly Charge"]
        if not subset.empty:
            charges_comp.append(
                {
                    "group": label,
                    "count": int(len(subset)),
                    "avg_monthly_charge": round(float(subset.mean()), 2),
                    "median_monthly_charge": round(float(subset.median()), 2),
                    "min_monthly_charge": round(float(subset.min()), 2),
                    "max_monthly_charge": round(float(subset.max()), 2),
                }
            )

    insights: list[str] = []
    if churn_by_contract:
        top_contract = max(churn_by_contract, key=lambda x: x["churn_rate"])
        insights.append(
            f"{top_contract['label']} contracts have the highest observed churn rate at "
            f"{top_contract['churn_rate']}% ({top_contract['churned_customers']:,} of "
            f"{top_contract['total_customers']:,} customers)."
        )
    if churn_by_tenure_group:
        top_tenure = max(churn_by_tenure_group, key=lambda x: x["churn_rate"])
        insights.append(
            f"Customers in the {top_tenure['label']} tenure group show the highest churn rate "
            f"at {top_tenure['churn_rate']}%, highlighting early-lifecycle retention as a key area to investigate."
        )
    if churn_by_internet_type:
        top_net = max(churn_by_internet_type, key=lambda x: x["churn_rate"])
        insights.append(
            f"Among internet types, {top_net['label']} has the highest churn rate at "
            f"{top_net['churn_rate']}% (average monthly charge ${top_net['avg_monthly_charge']:.2f})."
        )
    if churn_by_age_group:
        top_age = max(churn_by_age_group, key=lambda x: x["churn_rate"])
        insights.append(
            f"The {top_age['label']} age bracket exhibits the highest churn rate among age segments "
            f"at {top_age['churn_rate']}%."
        )
    if len(charges_comp) == 2:
        churned_avg = charges_comp[0]["avg_monthly_charge"]
        retained_avg = charges_comp[1]["avg_monthly_charge"]
        diff = round(churned_avg - retained_avg, 2)
        direction = "higher" if diff >= 0 else "lower"
        insights.append(
            f"Churned customers paid an average of ${churned_avg:.2f}/month compared to "
            f"${retained_avg:.2f}/month for retained customers (${abs(diff):.2f} {direction})."
        )

    return {
        "kpis": {
            "total_customers": total_customers,
            "active_customers": active_customers,
            "churned_customers": churned_customers,
            "overall_churn_rate": overall_churn_rate,
            "retention_rate": retention_rate,
            "avg_tenure": avg_tenure,
            "avg_monthly_charges": avg_monthly_charges,
            "total_revenue": total_revenue,
            "estimated_revenue_at_risk": estimated_revenue_at_risk,
            "revenue_at_risk_method": (
                "Sum of Monthly Charge for Churned customers in the filtered view "
                "(historical monthly billing exposure; not guaranteed future loss)."
            ),
        },
        "charts": {
            "status_distribution": status_distribution,
            "churn_by_contract": churn_by_contract,
            "churn_by_tenure_group": churn_by_tenure_group,
            "churn_by_internet_type": churn_by_internet_type,
            "monthly_charges_comparison": charges_comp,
            "payment_method_distribution": payment_method_distribution,
            "churn_by_age_group": churn_by_age_group,
            "churn_by_gender": churn_by_gender,
        },
        "business_insights": insights,
    }


@app.get("/api/analytics/customers")
def get_customer_analytics(
    customer_status: str | None = None,
    gender: str | None = None,
    age_group: str | None = None,
    contract: str | None = None,
    internet_service: str | None = None,
    tenure_group: str | None = None,
    payment_method: str | None = None,
    city: str | None = None,
) -> dict[str, Any]:
    """Return demographic, tenure, contract, service, and geographic analytics."""
    df = apply_common_filters(
        get_cleaned_dataframe(),
        customer_status=customer_status,
        gender=gender,
        age_group=age_group,
        contract=contract,
        internet_service=internet_service,
        tenure_group=tenure_group,
        payment_method=payment_method,
        city=city,
    )

    total = int(len(df))
    if total == 0:
        return {
            "total_customers": 0,
            "age_distribution": [],
            "gender_distribution": [],
            "top_cities": [],
            "tenure_distribution": [],
            "contract_distribution": [],
            "internet_type_distribution": [],
            "payment_method_distribution": [],
            "service_subscriptions": [],
        }

    age_dist = _group_churn_stats(df, "Age Group", ["18-29", "30-44", "45-59", "60+"])
    gender_dist = _group_churn_stats(df, "Gender")
    tenure_dist = _group_churn_stats(df, "Tenure Group", ["0-6m", "7-12m", "13-24m", "25-48m", "49+m"])
    contract_dist = _group_churn_stats(df, "Contract", ["Month-to-Month", "One Year", "Two Year"])
    internet_dist = _group_churn_stats(df, "Internet Type", ["Fiber Optic", "DSL", "Cable", "None"])
    payment_dist = _group_churn_stats(df, "Payment Method")

    top_cities_df = (
        df.groupby("City")
        .agg(
            total_customers=("Customer ID", "count"),
            churned_customers=("Churn", "sum"),
            avg_monthly_charge=("Monthly Charge", "mean"),
        )
        .sort_values("total_customers", ascending=False)
        .head(10)
        .reset_index()
    )
    top_cities = [
        {
            "city": str(r["City"]),
            "total_customers": int(r["total_customers"]),
            "churned_customers": int(r["churned_customers"]),
            "churn_rate": round(float(r["churned_customers"] / r["total_customers"] * 100), 2),
            "avg_monthly_charge": round(float(r["avg_monthly_charge"]), 2),
        }
        for _, r in top_cities_df.iterrows()
    ]

    service_cols = [
        "Phone Service",
        "Multiple Lines",
        "Internet Service",
        "Online Security",
        "Online Backup",
        "Device Protection Plan",
        "Premium Tech Support",
        "Streaming TV",
        "Streaming Movies",
        "Streaming Music",
        "Unlimited Data",
        "Paperless Billing",
    ]
    service_subs = []
    for col in service_cols:
        if col in df.columns:
            yes_count = int((df[col] == "Yes").sum())
            service_subs.append(
                {
                    "service": col,
                    "subscribers": yes_count,
                    "adoption_rate": round((yes_count / total) * 100, 2),
                }
            )
    service_subs.sort(key=lambda x: x["adoption_rate"], reverse=True)

    return {
        "total_customers": total,
        "avg_age": round(float(df["Age"].mean()), 1),
        "avg_tenure": round(float(df["Tenure in Months"].mean()), 1),
        "age_distribution": age_dist,
        "gender_distribution": gender_dist,
        "top_cities": top_cities,
        "tenure_distribution": tenure_dist,
        "contract_distribution": contract_dist,
        "internet_type_distribution": internet_dist,
        "payment_method_distribution": payment_dist,
        "service_subscriptions": service_subs,
    }


@app.get("/api/analytics/churn")
def get_churn_analysis(
    contract: str | None = None,
    internet_service: str | None = None,
    payment_method: str | None = None,
    age_group: str | None = None,
) -> dict[str, Any]:
    """Return deep-dive historical churn rates and counts across key dimensions."""
    df = apply_common_filters(
        get_cleaned_dataframe(),
        contract=contract,
        internet_service=internet_service,
        payment_method=payment_method,
        age_group=age_group,
    )
    if df.empty:
        return {"total_customers": 0, "key_findings": ["No matching records."]}

    by_contract = _group_churn_stats(df, "Contract", ["Month-to-Month", "One Year", "Two Year"])
    by_tenure = _group_churn_stats(df, "Tenure Group", ["0-6m", "7-12m", "13-24m", "25-48m", "49+m"])
    by_internet = _group_churn_stats(df, "Internet Type", ["Fiber Optic", "DSL", "Cable", "None"])
    by_payment = _group_churn_stats(df, "Payment Method")
    by_charges = _group_churn_stats(df, "Monthly Charge Range", ["<$35", "$35-$65", "$65-$95", "$95+"])
    by_age = _group_churn_stats(df, "Age Group", ["18-29", "30-44", "45-59", "60+"])

    addon_comparison = []
    for svc in ["Online Security", "Premium Tech Support", "Device Protection Plan", "Online Backup"]:
        if svc in df.columns:
            with_svc = df[df[svc] == "Yes"]
            without_svc = df[df[svc] == "No"]
            addon_comparison.append(
                {
                    "service": svc,
                    "with_service_churn_rate": round(float(with_svc["Churn"].mean() * 100), 2)
                    if not with_svc.empty
                    else 0.0,
                    "without_service_churn_rate": round(float(without_svc["Churn"].mean() * 100), 2)
                    if not without_svc.empty
                    else 0.0,
                    "with_count": int(len(with_svc)),
                    "without_count": int(len(without_svc)),
                }
            )

    top_churn_cities = (
        df.groupby("City")
        .agg(total_customers=("Customer ID", "count"), churned_customers=("Churn", "sum"))
        .sort_values("churned_customers", ascending=False)
        .head(10)
        .reset_index()
    )
    city_churn = [
        {
            "city": str(r["City"]),
            "total_customers": int(r["total_customers"]),
            "churned_customers": int(r["churned_customers"]),
            "churn_rate": round(float(r["churned_customers"] / r["total_customers"] * 100), 2),
        }
        for _, r in top_churn_cities.iterrows()
    ]

    findings: list[str] = []
    if by_contract:
        mc = max(by_contract, key=lambda x: x["churn_rate"])
        findings.append(
            f"Contract association: {mc['label']} accounts show a {mc['churn_rate']}% churn rate "
            f"({mc['churned_customers']:,} churned), compared to lower rates on multi-year contracts."
        )
    if by_charges:
        hc = max(by_charges, key=lambda x: x["churn_rate"])
        findings.append(
            f"Billing tier pattern: The {hc['label']} monthly charge tier has the highest observed churn rate at {hc['churn_rate']}%."
        )
    if addon_comparison:
        sec = addon_comparison[0]
        findings.append(
            f"Support & security correlation (not causation): Customers without {sec['service']} churned at "
            f"{sec['without_service_churn_rate']}% versus {sec['with_service_churn_rate']}% for subscribers."
        )

    return {
        "total_customers": int(len(df)),
        "churned_customers": int(df["Churn"].sum()),
        "overall_churn_rate": round(float(df["Churn"].mean() * 100), 2),
        "by_contract": by_contract,
        "by_tenure_group": by_tenure,
        "by_internet_type": by_internet,
        "by_payment_method": by_payment,
        "by_monthly_charge_range": by_charges,
        "by_age_group": by_age,
        "by_additional_services": addon_comparison,
        "top_churn_cities": city_churn,
        "key_findings": findings,
    }


@app.get("/api/segmentation")
def get_customer_segmentation(
    segment_id: str = "high_value",
    limit: int = Query(default=25, ge=5, le=100),
) -> dict[str, Any]:
    """Compute business-rule customer segments and ML high-risk segment with sample inspection."""
    df = get_predictions_dataframe()

    segment_defs = [
        {
            "id": "high_value",
            "name": "High-Value Customers",
            "rule": "Tenure >= 24 months AND Monthly Charge >= $70",
            "is_ml_segment": False,
            "mask": (df["Tenure in Months"] >= 24) & (df["Monthly Charge"] >= 70),
        },
        {
            "id": "new_customers",
            "name": "New Customers",
            "rule": "Tenure <= 6 months",
            "is_ml_segment": False,
            "mask": df["Tenure in Months"] <= 6,
        },
        {
            "id": "long_tenure",
            "name": "Long-Tenure Customers",
            "rule": "Tenure >= 48 months",
            "is_ml_segment": False,
            "mask": df["Tenure in Months"] >= 48,
        },
        {
            "id": "high_monthly_charge",
            "name": "High Monthly Charge",
            "rule": "Monthly Charge >= $85",
            "is_ml_segment": False,
            "mask": df["Monthly Charge"] >= 85,
        },
        {
            "id": "multi_service",
            "name": "Multi-Service Subscribers",
            "rule": "4 or more add-on services",
            "is_ml_segment": False,
            "mask": df["Addon Count"] >= 4,
        },
        {
            "id": "high_churn_risk",
            "name": "High Churn Risk (ML)",
            "rule": "ML Predicted Churn Probability >= 0.70",
            "is_ml_segment": True,
            "mask": df["churn_probability"].fillna(-1) >= 0.70,
        },
    ]

    segments_summary = []
    selected_df = df.iloc[0:0]
    for seg in segment_defs:
        sub = df[seg["mask"]]
        count = int(len(sub))
        segments_summary.append(
            {
                "id": seg["id"],
                "name": seg["name"],
                "rule": seg["rule"],
                "is_ml_segment": seg["is_ml_segment"],
                "customer_count": count,
                "avg_tenure": round(float(sub["Tenure in Months"].mean()), 1) if count else 0.0,
                "avg_monthly_charge": round(float(sub["Monthly Charge"].mean()), 2) if count else 0.0,
                "churn_rate": round(float(sub["Churn"].mean() * 100), 2) if count else 0.0,
                "total_revenue": round(float(sub["Total Revenue"].sum()), 2) if count else 0.0,
            }
        )
        if seg["id"] == segment_id:
            selected_df = sub

    sample_cols = [
        "Customer ID",
        "Customer Status",
        "Contract",
        "Tenure in Months",
        "Monthly Charge",
        "Total Revenue",
        "Internet Type",
        "churn_probability",
        "risk_category",
    ]
    samples = (
        selected_df[sample_cols]
        .head(limit)
        .replace({np.nan: None})
        .to_dict(orient="records")
    )

    return {
        "segments": segments_summary,
        "selected_segment_id": segment_id,
        "sample_customers": samples,
    }


@app.get("/api/revenue")
def get_revenue_insights() -> dict[str, Any]:
    """Return financial and revenue-at-risk analytics without double-counting."""
    df = get_predictions_dataframe()
    total_revenue = round(float(df["Total Revenue"].sum()), 2)
    avg_monthly_revenue = round(float(df["Monthly Charge"].mean()), 2)
    total_monthly_recurring = round(
        float(df.loc[df["Customer Status"] != "Churned", "Monthly Charge"].sum()), 2
    )
    historical_churned_monthly = round(
        float(df.loc[df["Customer Status"] == "Churned", "Monthly Charge"].sum()), 2
    )
    predicted_high_risk_monthly = round(
        float(
            df.loc[
                (df["Customer Status"] != "Churned") & (df["risk_category"] == "High"),
                "Monthly Charge",
            ].sum()
        ),
        2,
    )

    def _rev_group(col: str, order: list[str] | None = None) -> list[dict[str, Any]]:
        g = (
            df.groupby(col)
            .agg(
                customers=("Customer ID", "count"),
                total_revenue=("Total Revenue", "sum"),
                monthly_charges=("Monthly Charge", "sum"),
            )
            .reset_index()
        )
        if order:
            omap = {v: i for i, v in enumerate(order)}
            g["_o"] = g[col].map(lambda x: omap.get(str(x), 999))
            g = g.sort_values("_o").drop(columns=["_o"])
        else:
            g = g.sort_values("total_revenue", ascending=False)
        return [
            {
                "label": str(r[col]),
                "customers": int(r["customers"]),
                "total_revenue": round(float(r["total_revenue"]), 2),
                "monthly_charges": round(float(r["monthly_charges"]), 2),
            }
            for _, r in g.iterrows()
        ]

    # Disjoint tenure-tier revenue distribution (avoids double-counting across overlapping segments)
    rev_by_tenure = _rev_group("Tenure Group", ["0-6m", "7-12m", "13-24m", "25-48m", "49+m"])

    return {
        "kpis": {
            "total_revenue": total_revenue,
            "avg_monthly_revenue": avg_monthly_revenue,
            "active_monthly_recurring": total_monthly_recurring,
            "historical_churned_monthly_billing": historical_churned_monthly,
            "predicted_high_risk_monthly_exposure": predicted_high_risk_monthly,
        },
        "revenue_by_status": _rev_group("Customer Status"),
        "revenue_by_contract": _rev_group("Contract", ["Month-to-Month", "One Year", "Two Year"]),
        "revenue_by_internet_type": _rev_group("Internet Type", ["Fiber Optic", "DSL", "Cable", "None"]),
        "revenue_by_tenure_group": rev_by_tenure,
        "methodology_note": (
            "Active Monthly Recurring sums Monthly Charge for Stayed and Joined accounts. "
            "Predicted High-Risk Monthly Exposure sums Monthly Charge for non-churned accounts with "
            "ML churn probability >= 0.70. Historical Churned Monthly Billing reflects past churned accounts. "
            "These estimates represent monthly billing exposure, not guaranteed future financial loss."
        ),
    }


@app.post("/api/predict")
def predict_individual(request: SinglePredictRequest) -> dict[str, Any]:
    """Score an individual customer and return churn probability, risk tier, and SHAP drivers."""
    if not DEFAULT_MODEL_PATH.exists():
        raise HTTPException(
            status_code=503,
            detail="Trained ML model artifact not found. Run 'python -m src.train' first.",
        )
    ref_df = get_cleaned_dataframe()
    payload = request.model_dump(by_alias=True)
    return predict_single_customer(payload, ref_df)


@app.post("/api/predict/batch")
async def predict_batch(file: UploadFile = File(...)) -> dict[str, Any]:
    """Score an uploaded CSV file of customers and return predictions + risk distribution."""
    if not DEFAULT_MODEL_PATH.exists():
        raise HTTPException(
            status_code=503,
            detail="Trained ML model artifact not found. Run 'python -m src.train' first.",
        )
    if not file.filename or not file.filename.lower().endswith(".csv"):
        raise HTTPException(status_code=400, detail="Please upload a valid .csv file.")

    contents = await file.read()
    try:
        input_df = pd.read_csv(io.BytesIO(contents))
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Could not parse CSV: {exc}") from exc

    if input_df.empty:
        raise HTTPException(status_code=400, detail="Uploaded CSV contains no rows.")

    ref_df = get_cleaned_dataframe()
    scored_df = predict_batch_dataframe(input_df, ref_df)

    risk_counts = scored_df["risk_category"].value_counts().to_dict()
    return {
        "total_scored": int(len(scored_df)),
        "predicted_churn_count": int(scored_df["predicted_churn"].sum()),
        "risk_distribution": {
            "High": int(risk_counts.get("High", 0)),
            "Medium": int(risk_counts.get("Medium", 0)),
            "Low": int(risk_counts.get("Low", 0)),
        },
        "predictions": scored_df.head(200).to_dict(orient="records"),
        "csv_content": scored_df.to_csv(index=False),
    }


@app.get("/api/customers/risk")
def list_customer_risk(
    search: str | None = None,
    risk_category: str | None = None,
    contract: str | None = None,
    sort_by: str = "churn_probability",
    sort_order: str = "desc",
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=5, le=100),
) -> dict[str, Any]:
    """Search, filter, sort, and paginate customer risk records."""
    df = get_predictions_dataframe()
    if search:
        q = search.strip().lower()
        df = df[df["Customer ID"].astype(str).str.lower().str.contains(q, na=False)]
    if risk_category and risk_category != "All":
        df = df[df["risk_category"] == risk_category]
    if contract and contract != "All":
        df = df[df["Contract"] == contract]

    sort_map = {
        "churn_probability": "churn_probability",
        "monthly_charges": "Monthly Charge",
        "tenure": "Tenure in Months",
        "total_revenue": "Total Revenue",
        "customer_id": "Customer ID",
    }
    sort_col = sort_map.get(sort_by, "churn_probability")
    ascending = sort_order.lower() == "asc"
    df = df.sort_values(sort_col, ascending=ascending, na_position="last")

    total = int(len(df))
    start = (page - 1) * page_size
    page_df = df.iloc[start : start + page_size]

    records = [
        {
            "customer_id": str(r["Customer ID"]),
            "customer_status": str(r["Customer Status"]),
            "tenure": int(r["Tenure in Months"]),
            "contract": str(r["Contract"]),
            "internet_service": str(r["Internet Type"]) if r["Internet Service"] == "Yes" else "None",
            "monthly_charges": round(float(r["Monthly Charge"]), 2),
            "total_revenue": round(float(r["Total Revenue"]), 2),
            "churn_probability": None if pd.isna(r["churn_probability"]) else round(float(r["churn_probability"]), 4),
            "risk_category": str(r["risk_category"]),
        }
        for _, r in page_df.iterrows()
    ]

    return {
        "total": total,
        "page": page,
        "page_size": page_size,
        "total_pages": max(1, (total + page_size - 1) // page_size),
        "items": records,
    }


@app.get("/api/customers/{customer_id}")
def get_customer_detail(customer_id: str) -> dict[str, Any]:
    """Return full customer profile, ML probability, SHAP drivers, and retention actions."""
    df = get_predictions_dataframe()
    match = df[df["Customer ID"] == customer_id]
    if match.empty:
        raise HTTPException(status_code=404, detail=f"Customer '{customer_id}' not found.")

    row = match.iloc[0]
    shap_drivers: list[dict[str, Any]] = []
    if DEFAULT_MODEL_PATH.exists():
        artifact = load_model_artifact()
        shap_drivers = _explain_single_row(artifact, match.iloc[[0]], top_n=6)

    return {
        "profile": {
            "customer_id": str(row["Customer ID"]),
            "customer_status": str(row["Customer Status"]),
            "gender": str(row["Gender"]),
            "age": int(row["Age"]),
            "married": str(row["Married"]),
            "dependents": int(row["Number of Dependents"]),
            "city": str(row["City"]),
            "tenure_months": int(row["Tenure in Months"]),
            "contract": str(row["Contract"]),
            "payment_method": str(row["Payment Method"]),
            "paperless_billing": str(row["Paperless Billing"]),
            "offer": str(row["Offer"]),
        },
        "services": {
            "phone_service": str(row["Phone Service"]),
            "multiple_lines": str(row["Multiple Lines"]),
            "internet_service": str(row["Internet Service"]),
            "internet_type": str(row["Internet Type"]),
            "online_security": str(row["Online Security"]),
            "online_backup": str(row["Online Backup"]),
            "device_protection": str(row["Device Protection Plan"]),
            "premium_tech_support": str(row["Premium Tech Support"]),
            "streaming_tv": str(row["Streaming TV"]),
            "streaming_movies": str(row["Streaming Movies"]),
            "unlimited_data": str(row["Unlimited Data"]),
        },
        "billing": {
            "monthly_charge": round(float(row["Monthly Charge"]), 2),
            "total_charges": round(float(row["Total Charges"]), 2),
            "total_refunds": round(float(row["Total Refunds"]), 2),
            "total_revenue": round(float(row["Total Revenue"]), 2),
        },
        "prediction": {
            "churn_probability": None
            if pd.isna(row["churn_probability"])
            else round(float(row["churn_probability"]), 4),
            "risk_category": str(row["risk_category"]),
            "main_risk_factors": shap_drivers,
        },
        "recommended_actions": _build_retention_recommendations(row),
    }


@app.get("/api/retention")
def get_retention_intelligence() -> dict[str, Any]:
    """Return risk tier counts, high-risk billing exposure, recommendations, and tracked actions."""
    df = get_predictions_dataframe()
    active_df = df[df["Customer Status"] != "Churned"]

    high_df = active_df[active_df["risk_category"] == "High"]
    med_df = active_df[active_df["risk_category"] == "Medium"]
    low_df = active_df[active_df["risk_category"] == "Low"]

    high_risk_exposure = round(float(high_df["Monthly Charge"].sum()), 2)

    priority_segments = [
        {
            "segment": "Month-to-Month High-Risk Active Customers",
            "customer_count": int(len(high_df[high_df["Contract"] == "Month-to-Month"])),
            "monthly_exposure": round(
                float(high_df.loc[high_df["Contract"] == "Month-to-Month", "Monthly Charge"].sum()), 2
            ),
            "recommended_action": "Evaluate targeted contract migration offers (1-Year/2-Year) with loyalty benefits.",
        },
        {
            "segment": "Early-Tenure (<= 6m) High-Risk Active Customers",
            "customer_count": int(len(high_df[high_df["Tenure in Months"] <= 6])),
            "monthly_exposure": round(
                float(high_df.loc[high_df["Tenure in Months"] <= 6, "Monthly Charge"].sum()), 2
            ),
            "recommended_action": "Investigate onboarding experience and early service satisfaction.",
        },
        {
            "segment": "High-Charge (>= $80) Without Tech Support",
            "customer_count": int(
                len(high_df[(high_df["Monthly Charge"] >= 80) & (high_df["Premium Tech Support"] == "No")])
            ),
            "monthly_exposure": round(
                float(
                    high_df.loc[
                        (high_df["Monthly Charge"] >= 80) & (high_df["Premium Tech Support"] == "No"),
                        "Monthly Charge",
                    ].sum()
                ),
                2,
            ),
            "recommended_action": "Review high monthly charges and assess value-add support/security bundles.",
        },
    ]

    top_high_risk = (
        high_df.sort_values(["churn_probability", "Monthly Charge"], ascending=False)
        .head(15)[["Customer ID", "Contract", "Tenure in Months", "Monthly Charge", "churn_probability"]]
        .to_dict(orient="records")
    )

    return {
        "risk_summary": {
            "scope": "Active customers (Stayed + Joined)",
            "high_risk_count": int(len(high_df)),
            "medium_risk_count": int(len(med_df)),
            "low_risk_count": int(len(low_df)),
            "high_risk_monthly_exposure": high_risk_exposure,
        },
        "priority_segments": priority_segments,
        "top_high_risk_customers": top_high_risk,
        "tracked_actions": list_retention_actions(),
        "disclaimer": (
            "Recommendations are derived from observed customer attributes and model risk drivers; "
            "they are intended to guide retention outreach and do not guarantee churn prevention."
        ),
    }


@app.post("/api/retention/actions")
def add_retention_action(body: RetentionActionCreate) -> dict[str, Any]:
    """Persist a new retention action item to SQLite."""
    return create_retention_action(
        customer_id=body.customer_id,
        segment=body.segment,
        recommended_action=body.recommended_action,
        owner=body.owner,
        notes=body.notes,
    )


@app.patch("/api/retention/actions/{action_id}")
def patch_retention_action(action_id: int, body: RetentionActionUpdate) -> dict[str, Any]:
    """Update the status of a persisted retention action."""
    updated = update_retention_action_status(action_id, body.status)
    if updated is None:
        raise HTTPException(status_code=404, detail=f"Action {action_id} not found.")
    return updated


@app.get("/api/model/performance")
def get_model_performance() -> dict[str, Any]:
    """Return real evaluation metrics and SHAP global feature importance."""
    if not METRICS_PATH.exists():
        raise HTTPException(
            status_code=503,
            detail="Model evaluation metrics not found. Run 'python -m src.train' first.",
        )
    with open(METRICS_PATH, "r", encoding="utf-8") as f:
        metrics_data = json.load(f)

    feature_importance = []
    if FEATURE_IMPORTANCE_PATH.exists():
        fi_df = pd.read_csv(FEATURE_IMPORTANCE_PATH).head(15)
        feature_importance = fi_df.to_dict(orient="records")

    return {
        **metrics_data,
        "feature_importance": feature_importance,
        "metric_explanations": {
            "Accuracy": "Share of all predictions (churn + stay) that were correct.",
            "Precision": "Of customers predicted to churn, the percentage who actually churned (controls outreach waste).",
            "Recall": "Of all customers who actually churned, the percentage the model caught (critical for retention).",
            "F1-score": "Harmonic mean of Precision and Recall, balancing false alarms and missed churners.",
            "ROC-AUC": "Probability that a randomly chosen churner is ranked higher risk than a non-churner (1.0 is perfect).",
            "PR-AUC": "Area under the Precision-Recall curve, especially informative for imbalanced churn classes.",
        },
    }


@app.get("/api/data/overview")
def get_dataset_overview() -> dict[str, Any]:
    """Return dataset schema, missing-value audit, and column metadata."""
    raw_df = load_raw_data()
    cleaned_df = get_cleaned_dataframe()
    raw_report = generate_data_quality_report(raw_df)

    col_summary = raw_report["column_summary"].reset_index().rename(columns={"index": "column"})
    return {
        "total_records": int(len(cleaned_df)),
        "raw_columns_count": int(raw_df.shape[1]),
        "cleaned_columns_count": int(cleaned_df.shape[1]),
        "duplicate_rows": raw_report["duplicate_rows"],
        "columns": col_summary.to_dict(orient="records"),
    }


@app.get("/api/data/preview")
def get_dataset_preview(
    search: str | None = None,
    customer_status: str | None = None,
    contract: str | None = None,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=5, le=100),
) -> dict[str, Any]:
    """Return paginated, searchable, filterable customer records (excluding raw geo/leakage clutter)."""
    df = apply_common_filters(
        get_cleaned_dataframe(),
        customer_status=customer_status,
        contract=contract,
    )
    if search:
        q = search.strip().lower()
        df = df[
            df["Customer ID"].astype(str).str.lower().str.contains(q, na=False)
            | df["City"].astype(str).str.lower().str.contains(q, na=False)
        ]

    preview_cols = [
        "Customer ID",
        "Customer Status",
        "Gender",
        "Age",
        "Tenure in Months",
        "Contract",
        "Internet Service",
        "Internet Type",
        "Payment Method",
        "Monthly Charge",
        "Total Charges",
        "Total Revenue",
    ]
    total = int(len(df))
    start = (page - 1) * page_size
    page_df = df[preview_cols].iloc[start : start + page_size].replace({np.nan: None})
    return {
        "total": total,
        "page": page,
        "page_size": page_size,
        "total_pages": max(1, (total + page_size - 1) // page_size),
        "columns": preview_cols,
        "rows": page_df.to_dict(orient="records"),
    }


@app.get("/api/data/export")
def export_filtered_data(
    customer_status: str | None = None,
    contract: str | None = None,
) -> StreamingResponse:
    """Export filtered non-sensitive customer records as CSV."""
    df = apply_common_filters(
        get_cleaned_dataframe(),
        customer_status=customer_status,
        contract=contract,
    )
    export_cols = [
        "Customer ID",
        "Customer Status",
        "Gender",
        "Age",
        "Tenure in Months",
        "Contract",
        "Internet Service",
        "Internet Type",
        "Payment Method",
        "Monthly Charge",
        "Total Charges",
        "Total Revenue",
    ]
    csv_bytes = df[export_cols].to_csv(index=False).encode("utf-8")
    return StreamingResponse(
        io.BytesIO(csv_bytes),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=telco_filtered_export.csv"},
    )


if (FRONTEND_DIST_DIR / "assets").exists():
    app.mount("/assets", StaticFiles(directory=FRONTEND_DIST_DIR / "assets"), name="assets")


@app.get("/favicon.svg")
def favicon() -> Any:
    """Serve frontend favicon when built."""
    fav = FRONTEND_DIST_DIR / "favicon.svg"
    if fav.exists():
        return FileResponse(fav)
    raise HTTPException(status_code=404, detail="Favicon not found.")
