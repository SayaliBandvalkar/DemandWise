# DemandWise — Threat Model & Risk Register

## 1. Threat Modeling Overview
This threat model assesses security risks, failure modes, and governance controls associated with the **DemandWise** engine in accordance with the STRIDE framework.

---

## 2. STRIDE Threat Analysis

| Threat Category | Potential Attack / Failure Vector | Impact Severity | DemandWise Mitigation Control |
| :--- | :--- | :--- | :--- |
| **Spoofing** | Someone uses the API without an account, forges a sign-in token, or guesses a password. | High | Every API route except `/health` and `/auth/*` needs a bearer token signed with HMAC-SHA256 (`DEMANDWISE_SECRET_KEY`). Tokens expire after 8 hours and stop working when the account is deleted or its password changes. Passwords are stored only as salted PBKDF2-SHA256 hashes. Sign-in pauses after 5 wrong passwords for one account, or 20 from one address, in 15 minutes. |
| **Spoofing** | Mass creation of accounts on a hosted copy. | Medium | At most 5 sign-ups per address per hour. `DEMANDWISE_ALLOW_SIGNUP=false` turns sign-up off, so only existing accounts can sign in. |
| **Tampering** | Malicious injection of negative demand or corrupted CSV headers into the pipeline. | High | `RetailDataValidator` checks required columns, types, duplicate keys and negative quantities before a dataset is used. |
| **Tampering** | Any signed-in account replaces the shared dataset. | Medium | By design every account has the same access. Each upload is recorded in the audit log under the user's name; on a hosted copy, sign-up can be turned off. |
| **Repudiation** | Disputing automated reorder decisions or model adjustments. | Medium | The SQLite audit log records every data load, model run, reconciliation, simulation and approval with the signed-in user's name. Each record's SHA-256 hash includes the previous record's hash, and the Audit Trail page re-checks the whole chain. |
| **Information Disclosure** | Leakage of supplier costs, pricing or account data; downloading server files through crafted web addresses. | High | The website server only returns files inside the built `frontend/dist` folder (encoded `..`, backslashes and absolute paths are refused). The signing key, password files and account database are git-ignored and excluded from Docker images (`.dockerignore`). The API docs pages are off when `DEBUG=false`. |
| **Denial of Service** | Very large uploads; repeated sign-in attempts; singular matrices in MinT. | Medium | CSV uploads are read in pieces and refused above 25 MB (`DEMANDWISE_MAX_UPLOAD_MB`). Sign-in and sign-up limits as above. MinT uses Ledoit-Wolf shrinkage, an eigenvalue floor and pseudo-inverse fallbacks. |
| **Elevation of Privilege** | Arbitrary code execution via serialized model files or upload paths. | Critical | No pickled models, `exec` or `eval`. Uploads are parsed as CSV into dataframes and always saved to a fixed path, never one taken from the file name. |

Known limits: the sign-in counters are kept in memory, so they reset when the server restarts and are not shared between several server instances. There are no roles, so the audit trail, not permissions, is the control for who changed what.

---

## 3. Operational Failure Modes & Fallback Matrix

| Component | Failure Condition | Graceful Fallback Strategy |
| :--- | :--- | :--- |
| **LightGBM** | Insufficient training history ($N < 21$ days) or missing compiler DLLs. | Automatically falls back to L2-regularized Ridge Autoregression with zero service interruption. |
| **Holt-Winters** | Series exhibits zero variance or non-seasonal short length ($N < 14$). | Automatically falls back to Simple Exponential Smoothing (SES) or trailing rolling average. |
| **MinT Reconciliation** | Error covariance matrix $W$ is singular or ill-conditioned. | Falls back to Weighted Least Squares (WLS) diagonal variance or Bottom-Up summing. |
| **Conformal Prediction** | Calibration set is smaller than required quantile coverage cutoff. | Gracefully defaults to empirical sample quantiles with variance scaling. |
