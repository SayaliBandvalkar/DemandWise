# DemandWise — Project Status

**Project ID:** MDS-07  
**Official Project Title:** Hierarchical Demand Forecasting with Probabilistic Reconciliation and Inventory Decisions  
**Product Name:** DemandWise — Hierarchical Forecasting & Inventory Intelligence  
**Candidate:** M.Sc. Data Science, Semester III Capstone Project  
**Environment:** Windows 11 | PowerShell | Python 3.12 (`.venv`) | Node.js + npm  
**Status (December 2026):** React + FastAPI application complete, with sign-in, and ready to host (see [DEPLOYMENT.md](DEPLOYMENT.md)).

---

## 1. Component Status

| Component | Status | Details |
| :--- | :--- | :--- |
| **Data science core (`src/demandwise/`)** | ✅ Done | Naive, Seasonal Naive, Croston SBA, Exponential Smoothing, LightGBM; summing matrix $S \in \{0, 1\}^{77 \times 60}$ for the sample data. |
| **Reconciliation & uncertainty** | ✅ Done | Bottom-Up, Top-Down, MinT Shrinkage; Split Conformal Prediction and residual bootstrap. |
| **Inventory simulation** | ✅ Done | Day-by-day $(s, S)$ simulator comparing baseline, forecast-driven and uncertainty-aware policies, plus a stress test. |
| **FastAPI backend (`backend/`)** | ✅ Done | One router per domain under `/api/v1`, service layer, `/health`. API docs (`/docs`) in development only. |
| **Sign-in** | ✅ Done | Own accounts, self sign-up (can be turned off), PBKDF2 password hashes, signed 8-hour tokens. Every account has the same access; no roles, no admin panel. |
| **Hosting protections** | ✅ Done | Safe website file serving, sign-in and sign-up limits, 25 MB upload limit, secrets kept out of Docker images. |
| **React website (`frontend/`)** | ✅ Done | Vite + React 18 + TypeScript + Tailwind + Recharts + Lucide; nine pages plus sign-in; responsive; ₹ formatting. |
| **Audit trail** | ✅ Done | SQLite log with SHA-256 hash chain, user attribution and a verify check. |
| **Automated tests** | ✅ 96/96 passing | 42 unit tests + 54 integration tests (`python -m pytest -q`). |
| **Production build** | ✅ Passing | `npm run build` with no TypeScript errors; `npm audit` reports 0 vulnerabilities. |
| **Deployment** | ✅ Ready | `Dockerfile`, `docker-compose.yml`, `render.yaml`, `Procfile` and the checklist in `DEPLOYMENT.md`. |

---

## 2. Website Pages

| # | Page | Component | What it does |
| :---: | :--- | :--- | :--- |
| – | Sign in | `Login.tsx` | Sign in or create an account. |
| 1 | Overview | `ExecutiveOverview.tsx` | Welcome banner, KPIs with monthly mini-charts, the planning workflow, monthly demand/revenue chart and key results. |
| 2 | Data | `DataManagement.tsx` | Dataset summary, quality checks, hierarchy, demo data generator, CSV upload. |
| 3 | Forecast | `ForecastStudio.tsx` | Series and model selectors, horizon, actual vs forecast chart. |
| 4 | Reconciliation | `ReconciliationLab.tsx` | Bottom-Up, Top-Down and MinT; coherence check. |
| 5 | Uncertainty | `UncertaintyCalibration.tsx` | 95% forecast ranges from Split Conformal vs residual bootstrap, with coverage and width. |
| 6 | Inventory | `InventorySimulator.tsx` | Lead time, service level and cost settings; three-policy comparison; daily stock chart; approve a policy. |
| 7 | Model Evaluation | `ModelEvaluation.tsx` | Model leaderboard (MAE, RMSE, MASE, WAPE). |
| 8 | Drift & Monitoring | `ExperimentsMonitoring.tsx` | Population Stability Index and tracking signal; stress-test results. |
| 9 | Audit Trail | `AuditTrail.tsx` | Audit log with hashes, filters, export and chain verification. |

---

## 3. Test Suite (96 tests)

| File | Tests | Covers |
| :--- | ---: | :--- |
| `tests/unit/test_audit_chain.py` | 17 | Hash chain, tamper detection, legacy migration, concurrent writers |
| `tests/unit/test_data.py` | 4 | Generator and validator |
| `tests/unit/test_forecasting.py` | 5 | Forecasters and rolling-origin backtest |
| `tests/unit/test_hierarchy.py` | 2 | Hierarchy tree and coherent aggregation |
| `tests/unit/test_inventory.py` | 3 | Inventory parameters and simulator |
| `tests/unit/test_metrics.py` | 3 | Accuracy metrics |
| `tests/unit/test_reconciliation.py` | 4 | Coherence and reconciliation methods |
| `tests/unit/test_uncertainty.py` | 4 | Bootstrap, conformal and Winkler score |
| `tests/integration/test_api.py` | 12 | Every API area end to end |
| `tests/integration/test_auth.py` | 23 | Sign-in, sign-up, tokens, attribution, workflow, no admin panel |
| `tests/integration/test_hosting.py` | 18 | Sign-in limits, sign-up switch, upload limit, safe file serving |
| `tests/integration/test_pipeline.py` | 1 | Full pipeline run |

---

## 4. Benchmark Results (sample data, 14-day horizon)

From `artifacts/experiments/benchmark_results.json`; full tables in [docs/evaluation_report.md](docs/evaluation_report.md).

- **Best model (total series):** Exponential Smoothing, MASE 0.605, WAPE 3.02%.
- **Reconciliation:** coherence error 28.14 units → 0; Bottom-Up lowered total WAPE from 6.30% to 5.97%.
- **Intervals at 95%:** Split Conformal 92.9% coverage, residual bootstrap 37.7%.
- **Inventory:** the same fill rate for all three policies in this run; baseline cheapest.

---

## 5. Known Limits

- The sign-in counters live in memory: they reset on restart and aren't shared between several servers.
- On hosts without a persistent disk (for example Render's free plan), accounts, uploads and the audit trail reset on every restart.
- `scripts/verify_runtime.py` predates sign-in: it calls the API without a token and will report 401 errors.
- The legacy Streamlit app (`app.py`) is kept for reference only and isn't maintained.
