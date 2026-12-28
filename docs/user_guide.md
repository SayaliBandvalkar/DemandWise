# DemandWise — User Guide

## 1. Start DemandWise on Windows

DemandWise has two parts: a FastAPI backend (Python 3.12) and a React website. Start both, each in its own PowerShell window.

**Backend**

```powershell
cd D:\demandwise
.\.venv\Scripts\Activate.ps1
python -m uvicorn backend.app.main:app --reload --host 127.0.0.1 --port 8000
```

*(If scripts are blocked, first run `Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass`.)*

**Website**

```powershell
cd D:\demandwise\frontend
npm install --legacy-peer-deps   # first time only
npm run dev
```

Open `http://localhost:5173`.

To put DemandWise online, follow [DEPLOYMENT.md](../DEPLOYMENT.md).

---

## 2. Sign in

- **First time:** the backend creates the account `demandwise`. Its password comes from `DEMANDWISE_ADMIN_PASSWORD`. If that isn't set, a random password is saved in `artifacts/.demandwise_admin_password` and shown in the backend window.
- **Create account:** anyone can make their own account on the sign-in page, unless the site owner has turned this off (`DEMANDWISE_ALLOW_SIGNUP=false`).
- **Every account is the same.** Every signed-in account can use every page. There is no admin panel.
- After 5 wrong passwords in 15 minutes, sign-in for that account pauses for a while.
- Sessions last 8 hours.

---

## 3. The pages

The sidebar groups the nine pages in the order you normally use them.

| Page | What it is for |
| :--- | :--- |
| **Overview** | Sales, revenue and key results at a glance, plus the six-step planning workflow and who did each step. |
| **Data** | Upload, check and explore your sales data: quality checks, the store/product hierarchy, demo data and CSV upload (up to 25 MB). |
| **Forecast** | Predict demand for any product, store or region with one of five models (Naive, Seasonal Naive, Croston SBA, Exponential Smoothing, LightGBM). |
| **Reconciliation** | Make forecasts add up across every level (Bottom-Up, Top-Down, MinT Shrinkage). |
| **Uncertainty** | How trustworthy the forecast ranges are: 95% ranges from Split Conformal against residual bootstrap, with coverage and width. |
| **Inventory** | Test reorder policies before using them: lead time, service level and cost settings, with a day-by-day stock chart. |
| **Model Evaluation** | Which forecasting model works best (MAE, RMSE, MASE, WAPE). |
| **Drift & Monitoring** | Spot changes in demand (Population Stability Index) and forecast bias (tracking signal). |
| **Audit Trail** | A tamper-proof record of every action, with a check that the hash chain is intact. |

### The planning workflow

The Overview page tracks six steps for the current data:

1. Load and check the data
2. Forecast demand
3. Make the forecasts add up
4. Check the forecast ranges
5. Compare stock policies
6. Approve a stock policy

Click any step to open its page. Uploading new data starts the workflow again.

### Your data

A CSV needs these columns: `date`, `sku_id`, `category`, `store_id`, `region`, `units_sold`, `unit_price`, `unit_cost`. See [data/README.md](../data/README.md). Money is shown in Indian rupees (₹).

---

## 4. Run the tests

```powershell
cd D:\demandwise
.\.venv\Scripts\Activate.ps1
python -m pytest -q
```

96 tests should pass.

---

## 5. Re-run the benchmark

The Overview, Uncertainty, Inventory and Model Evaluation pages show results from `artifacts/experiments/benchmark_results.json`. After loading different data, re-run the benchmark so those results match:

```powershell
python -m demandwise.experiments.benchmark
```

---

## 6. Legacy Streamlit app

The original single-page Streamlit app is kept for reference only (`streamlit run app.py`, port 8501). It isn't maintained and doesn't have sign-in.
