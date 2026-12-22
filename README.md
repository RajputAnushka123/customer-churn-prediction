# RetentionIQ — Customer Churn Prediction & Retention Intelligence Dashboard

An end-to-end, explainable Data Science and full-stack web application that analyzes telecom customer behavior, predicts individual and batch churn risk using **XGBoost** + **TreeSHAP**, and delivers an interactive **React + FastAPI** executive & operations dashboard.

---

## 1. Business Problem & Objectives
Customer acquisition is significantly more expensive than customer retention. **RetentionIQ** helps telecom management and retention teams:
- Monitor historical churn KPIs, customer segments, and monthly billing exposure.
- Predict individual and bulk customer churn probabilities without data leakage.
- Classify customers into configurable risk tiers (**Low < 0.30**, **Medium 0.30–0.70**, **High >= 0.70**).
- Explain *why* a customer is flagged as high risk using **TreeSHAP** feature contributions.
- Track retention outreach actions persistently using **SQLite**.

---

## 2. Technology Stack & Why Each Tool Was Chosen
| Layer | Technology | Purpose |
| :--- | :--- | :--- |
| **Data Processing** | Python 3.13, Pandas, NumPy | Cleaning, numeric type enforcement, stratified splitting, and aggregations |
| **ML & Explainability** | XGBoost 3.4.1, Joblib, TreeSHAP (`pred_contribs=True`) | Gradient-boosted churn classification + exact Shapley feature attributions |
| **Backend API** | FastAPI, Pydantic, Uvicorn, SQLite | High-performance REST API, schema validation, CSV batch scoring, and action persistence |
| **Frontend Dashboard** | React (Vite), Tailwind CSS, Recharts, Axios, Lucide React | Responsive 10-page SaaS analytics & prediction UI |
| **Testing** | Pytest, FastAPI TestClient | Automated API & pipeline verification |

---

## 3. Dataset & Data Cleaning (`src/preprocessing.py`)
- **Source**: Telecom Customer Churn dataset (`data/raw/telecom_customer_churn.csv`, `7,043` rows × `38` columns).
- **Target (`Customer Status`)**: `Stayed` (`4,720` / `67.02%`), `Churned` (`1,869` / `26.54%`), `Joined` (`454` / `6.45%`).
- **Key Cleaning Steps**:
  - Replaced `120` negative `Monthly Charge` billing anomalies with the median positive monthly charge.
  - Filled conditional missing values for customers without internet/phone services (`Internet Type` → `None`, `Avg Monthly GB Download` → `0.0`).
  - **Strict Leakage Prevention**: Excluded `Customer ID`, `Churn Category`, `Churn Reason`, and high-cardinality geographic fields (`City`, `Zip Code`, `Latitude`, `Longitude`) from ML training features.

---

## 4. Machine Learning Results (`src/train.py`, `reports/model_metrics.json`)
Evaluated on a stratified 20% holdout test split (`1,318` customers) of `Churned` vs. `Stayed` accounts (`5,271` training rows):

| Model | Accuracy | Precision | Recall | F1-Score | ROC-AUC | PR-AUC |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| Logistic Regression (L2 Baseline) | 84.22% | 73.06% | 70.32% | 71.66% | 0.8935 | 0.7958 |
| **XGBoost (Standard) — Production** | **88.69%** | **82.23%** | **76.74%** | **79.39%** | **0.9317** | **0.8806** |
| XGBoost (Class-Weighted Tuned) | 85.20% | 70.39% | 82.62% | 76.01% | 0.9312 | 0.8807 |

**Top 5 Global TreeSHAP Drivers** (`reports/feature_importance.csv`):
1. `Contract_Month-to-Month` (`1.0177`)
2. `Tenure in Months` (`0.8322`)
3. `Number of Referrals` (`0.6665`)
4. `Number of Dependents` (`0.4047`)
5. `Monthly Charge` (`0.4016`)

---

## 5. How to Run Locally (Windows PowerShell)

### 1. Train / Refresh the ML Model (Optional — artifacts already included)
```powershell
.\.venv\Scripts\python.exe -m src.train
```

### 2. Start the FastAPI Backend
```powershell
.\.venv\Scripts\uvicorn.exe api.main:app --host 127.0.0.1 --port 8000
```
Swagger API docs: `http://127.0.0.1:8000/docs`

### 3. Start the React Frontend
```powershell
cd frontend
npm.cmd run dev
```
Open `http://localhost:5173` in your browser.
