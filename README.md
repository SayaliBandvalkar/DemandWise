# DemandWise — Hierarchical Forecasting & Inventory Intelligence

[![Python 3.12](https://img.shields.io/badge/python-3.12-blue.svg)](https://www.python.org/downloads/)
[![React 18](https://img.shields.io/badge/React-18-61dafb.svg)](https://react.dev/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.111-009688.svg)](https://fastapi.tiangolo.com/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Tests](https://img.shields.io/badge/Tests-96%20Passed-brightgreen.svg)]()

> **Project ID:** MDS-07  
> **Official Title:** Hierarchical Demand Forecasting with Probabilistic Reconciliation and Inventory Decisions  
> **Candidate:** M.Sc. Data Science, Semester III Capstone Project  
> **Deliverable Archive:** `DemandWise_React_FastAPI_Final.zip` (built with `python scripts/package_react_zip.py`)

---

## 🌟 Overview & Architecture

**DemandWise** is an enterprise-grade full-stack demand intelligence platform combining **React 18 (TypeScript + Vite + Tailwind CSS + Recharts + Lucide)** on the frontend with a high-performance **FastAPI (Python 3.12)** backend. It solves the critical industrial challenge of **cross-echelon forecast incoherence** while equipping supply chain planners with calibrated uncertainty intervals and risk-optimized replenishment decisions.

The platform retains 100% of the mathematical algorithms developed during the capstone while offering an enterprise microservices architecture with real REST APIs and interactive dashboards.

### Core Scientific Innovations:
1. **Mathematical Summing Matrix Hierarchy:** Models a 77-series retail structure (60 SKU-store series) ($\boldsymbol{y}_t = \boldsymbol{S}\boldsymbol{b}_t$) spanning SKU-store combinations, store aggregates, category aggregates, regional totals, and national demand.
2. **Multi-Model Forecasting Engine:** Features Naive, Seasonal Naive ($m=7$), Croston's Syntetos-Boylan Approximation (SBA) for intermittent demand, Holt-Winters Exponential Smoothing, and Gradient-Boosted LightGBM regressors with non-leaking lag features.
3. **Provable Forecast Reconciliation:** Implements Bottom-Up, Top-Down proportions, and Minimum Trace (MinT) Shrinkage, reducing coherence errors from **28.14 units to exactly 0**; Bottom-Up also lowers top-level WAPE from 6.30% to 5.97%.
4. **Conformal Uncertainty Calibration:** Deploys distribution-free Split Conformal Prediction, achieving **92.9% empirical coverage** against a nominal 95% target, where uncalibrated residual bootstrap covers only 37.7%.
5. **Discrete-Event Inventory Simulator:** Evaluates $(s, S)$ replenishment policies across lead times, simulating order queues, holding costs, lost sales penalties, and service fill rates under baseline, forecast-driven, and uncertainty-aware strategies.
6. **Enterprise MLOps & Governance:** Features SHA-256 hashed SQLite audit logging, Population Stability Index (PSI) drift detection, tracking signal alerts, sign-in with per-user attribution, and 9 interactive React pages.

Benchmark figures come from `artifacts/experiments/benchmark_results.json` (sample data, 14-day horizon); full tables are in [docs/evaluation_report.md](docs/evaluation_report.md).

---

## 🚀 Quick Start (Windows PowerShell)

All commands are Windows 11 PowerShell-compatible.

### 1. Backend Setup & Run

Open a PowerShell terminal in the project directory:

```powershell
cd D:\demandwise

# 1. Activate Python virtual environment
.\.venv\Scripts\Activate.ps1

# (Optional: install backend dependencies if setting up on a new machine)
# python -m pip install -r requirements.txt
# python -m pip install -e . --no-deps

# 2. Run the automated Pytest suite (96/96 passing)
python -m pytest -v

# 3. Launch the FastAPI Backend Server
python -m uvicorn backend.app.main:app --reload --host 127.0.0.1 --port 8000
```

- **Backend Health Check:** `http://127.0.0.1:8000/health`
- **Interactive OpenAPI Documentation (Swagger UI):** `http://127.0.0.1:8000/docs` (development only; off when `DEBUG=false` unless `ENABLE_API_DOCS=true`)

---

### 2. Frontend Setup & Run

Open a second PowerShell terminal in the project directory:

```powershell
cd D:\demandwise\frontend

# 1. Install dependencies (Node v18+ / npm required)
npm install --legacy-peer-deps

# 2. Verify production build (TypeScript + Vite)
npm run build

# 3. Launch Vite Development Server
npm run dev
```

- **React Web Application:** `http://localhost:5173`

#### Sign-in and users

Every API call except `/health` and `/auth/*` needs a signed-in user. There are no shared demo accounts: each person signs in with their own username and password.

- **Create account.** Anyone can create an account from the login page (**Create account**) and use every planning page straight away. Set `DEMANDWISE_ALLOW_SIGNUP=false` to turn this off on a hosted copy.
- **First account.** The first time the backend starts with no accounts, it creates the account `demandwise`. It takes the password from `DEMANDWISE_ADMIN_PASSWORD`. If that is not set, it generates a random password and saves it in `artifacts/.demandwise_admin_password`.
- **Every account is the same.** There are no roles: every signed-in account can use every page. There is no admin panel.
- **Storage.** Accounts are kept in `artifacts/demandwise_users.db` (SQLite; set `DEMANDWISE_USERS_DB` to move it). Passwords are stored only as salted PBKDF2-SHA256 hashes.
- `DEMANDWISE_SECRET_KEY`: the key that signs sign-in tokens. If it is not set, a random key is created in `artifacts/.demandwise_secret`.

The user database, the admin password file and the signing key are all git-ignored. Before hosting, read the checklist in [DEPLOYMENT.md](DEPLOYMENT.md).

The Overview page shows the six-step planning workflow and who did each step: load data → forecast → reconcile → check ranges → compare stock policies → approve a policy. Every action is recorded in the Audit Trail under the name of the user who did it.

---

### 3. Hosting

Read [DEPLOYMENT.md](DEPLOYMENT.md) before putting DemandWise online. It has a checklist (first-account password, signing key, sign-up switch, keeping data) and steps for Docker, Render and other hosts.

---

### 4. Alternative Legacy Streamlit App (Reference)

To launch the original legacy Streamlit single-page application (kept for reference only; not maintained and without sign-in):

```powershell
cd D:\demandwise
.\.venv\Scripts\Activate.ps1
streamlit run app.py
```

- **Streamlit Interface:** `http://localhost:8501`

---

## 📁 Repository Structure

```text
demandwise/
  ├── backend/                       # FastAPI Modern Backend Service Layer
  │   └── app/
  │       ├── core/config.py         # CORS, database, and paths configuration
  │       ├── core/security.py       # Accounts, password hashing, sign-in tokens
  │       ├── core/limits.py         # Sign-in/sign-up limits, sign-up switch, upload size
  │       ├── schemas/               # Pydantic v2 validation models
  │       ├── services/              # Domain services (Data, Forecast, Reconcile, Inventory, Analytics)
  │       ├── api/v1/endpoints/      # REST API routers (datasets, hierarchy, forecasts, inventory, etc.)
  │       └── main.py                # Root FastAPI app with lifespan handler
  ├── frontend/                      # React 18 + TypeScript + Vite + Tailwind CSS Frontend
  │   ├── src/
  │   │   ├── api/client.ts          # Typed REST API client
  │   │   ├── types/index.ts         # TypeScript schema interfaces
  │   │   ├── auth/                  # Session, sign-in context
  │   │   ├── components/            # Sidebar, Header, KpiCard, WorkflowCard, Toast
  │   │   ├── pages/                 # Sign-in + 9 application pages
  │   │   ├── App.tsx                # Page switcher and layout shell
  │   │   └── index.css              # Design tokens and shared styles (solid colours)
  │   ├── package.json               # Frontend dependencies
  │   └── vite.config.ts             # Vite build configuration
  ├── src/demandwise/                # Core Data Science & Mathematical Engine
  │   ├── data/                      # Generator, schema validator, CSV ingestion
  │   ├── forecasting/               # Summing matrix S, models, rolling-origin backtest
  │   ├── reconciliation/            # Bottom-Up, Top-Down, MinT Shrinkage
  │   ├── uncertainty/               # Residual Bootstrap & Conformal Prediction
  │   ├── inventory/                 # (s, S) Replenishment & discrete-event simulator
  │   ├── evaluation/                # Scale-free MASE, RMSSE, WAPE, Coherence metrics
  │   ├── monitoring/                # Population Stability Index (PSI) & Tracking Signal
  │   └── governance/                # SHA-256 SQLite compliance audit trail
  ├── tests/                         # Automated Pytest Suite (96 tests)
  │   ├── unit/                      # Mathematical domain logic unit tests
  │   └── integration/               # Pipeline and FastAPI endpoint integration tests
  ├── data/sample/retail_hierarchy.csv # Deterministic 10,800-row hierarchical dataset (180 days)
  ├── artifacts/
  │   ├── experiments/benchmark_results.json # Verified empirical benchmark results
  │   └── demandwise_audit.db        # SQLite cryptographic compliance audit trail
  ├── scripts/
  │   ├── run_pipeline.py            # End-to-end batch data science pipeline
  │   ├── verify_runtime.py          # Live HTTP server verification test
  │   └── package_react_zip.py       # Production deliverable packager
  ├── app.py                         # Preserved original Streamlit app (legacy reference)
  ├── requirements.txt               # Pinned Python dependencies
  ├── pyproject.toml                 # Package definition and pytest configuration
  ├── Dockerfile, docker-compose.yml, render.yaml, Procfile # Hosting
  ├── DEPLOYMENT.md                  # Hosting guide and checklist
  ├── PROJECT_STATUS.md              # Current status, pages and tests
  ├── docs/                          # Architecture, methodology, evaluation, user guide, threat model
  ├── CONTINUATION_LOG.md            # Engineering log of the migration (historical)
  └── MIGRATION_PLAN.md              # Migration roadmap (historical)
```

---

## 📊 Website Pages

1. **Overview (`ExecutiveOverview.tsx`):** Welcome banner, KPIs with monthly mini-charts, the six-step planning workflow, monthly demand/revenue chart and key results.
2. **Data (`DataManagement.tsx`):** Dataset summary, quality checks, the store/product hierarchy, demo data generator and CSV upload.
3. **Forecast (`ForecastStudio.tsx`):** Five models for any product, store or region; actual vs forecast chart.
4. **Reconciliation (`ReconciliationLab.tsx`):** Bottom-Up, Top-Down and MinT Shrinkage with a coherence check.
5. **Uncertainty (`UncertaintyCalibration.tsx`):** 95% ranges from Split Conformal vs residual bootstrap, with coverage and width.
6. **Inventory (`InventorySimulator.tsx`):** $(s, S)$ policy simulation with lead time, service level and cost settings; approve a policy.
7. **Model Evaluation (`ModelEvaluation.tsx`):** Model leaderboard with MAE, RMSE, MASE and WAPE.
8. **Drift & Monitoring (`ExperimentsMonitoring.tsx`):** Population Stability Index and tracking signal; stress-test results.
9. **Audit Trail (`AuditTrail.tsx`):** Hash-chained audit log with filters, export and chain verification.

---

## 🔬 Mathematical Formulations

### 1. Hierarchical Summing Constraint
$$\boldsymbol{y}_t = \boldsymbol{S}\boldsymbol{b}_t$$
where, for the sample data, $\boldsymbol{y}_t \in \mathbb{R}^{77}$, $\boldsymbol{b}_t \in \mathbb{R}^{60}$, and $\boldsymbol{S} \in \{0, 1\}^{77 \times 60}$.

### 2. Optimal MinT Reconciliation
$$\tilde{\boldsymbol{y}}_n = \boldsymbol{S}(\boldsymbol{S}'\boldsymbol{W}^{-1}\boldsymbol{S})^{-1}\boldsymbol{S}'\boldsymbol{W}^{-1}\hat{\boldsymbol{y}}_n$$
where $\boldsymbol{W}$ is estimated via Schäfer-Strimmer / Ledoit-Wolf shrinkage.

### 3. Split Conformal Prediction
$$P(Y_{n+1} \in [\hat{y}_{n+1} - \hat{q}_{1-\alpha}, \hat{y}_{n+1} + \hat{q}_{1-\alpha}]) \ge 1 - \alpha$$
guaranteeing finite-sample coverage without asymptotic normality assumptions.

---

## 📦 Deliverable Archive Verification

To build and verify the deliverable archive at any time:

```powershell
python scripts/package_react_zip.py
```

This creates `DemandWise_React_FastAPI_Final.zip` containing all source code, tests, configuration templates, sample datasets, and documentation (excluding virtual environments and node modules).
