# DemandWise — Deployment Guide

DemandWise runs as one service: a FastAPI (Python 3.12) backend that also serves the built React website. The `Dockerfile` builds both, and the app listens on port `8000`.

---

## Before you host: checklist

| | What | Why |
|---|---|---|
| 1 | Set **`DEMANDWISE_ADMIN_PASSWORD`** | The first account, `demandwise`, gets this password. Without it a random password is made and shown only in the server log. |
| 2 | Set **`DEMANDWISE_SECRET_KEY`** to a long random value | It signs sign-in tokens. Without it a new key is made on each fresh start and everyone is signed out. On Render, `render.yaml` generates one for you. |
| 3 | Decide on **`DEMANDWISE_ALLOW_SIGNUP`** | Every account can do everything, including uploading data that replaces the data for everyone. `false` (the default in `render.yaml` and `docker-compose.yml`) means only accounts that already exist can sign in. Set `true` to let visitors create accounts. |
| 4 | Keep the data | The app writes accounts, the audit trail and uploaded data to disk: `artifacts/` and `data/sample/`. On a host without a persistent disk (for example Render's free plan) **these reset on every restart and redeploy**. Attach a disk to `/app/artifacts` and `/app/data`, or accept the reset. |
| 5 | Keep `DEBUG=false` | Turns off the public API pages (`/docs`, `/redoc`). Set `ENABLE_API_DOCS=true` if you want them. |

Built-in protections, no setup needed:

- Only the built website can be downloaded from the server; other files on it cannot.
- After 5 wrong passwords for one account (or 20 from one address) in 15 minutes, sign-in pauses for that account or address.
- At most 5 new accounts per address per hour.
- CSV uploads are limited to 25 MB (`DEMANDWISE_MAX_UPLOAD_MB`).
- Docker images never contain the signing key, password files, account database or audit database (`.dockerignore`).

### All settings

| Variable | Default | Meaning |
|---|---|---|
| `DEMANDWISE_ADMIN_USERNAME` | `demandwise` | Username of the first account, made when there are no accounts. |
| `DEMANDWISE_ADMIN_PASSWORD` | random | Its password. |
| `DEMANDWISE_SECRET_KEY` | made once, kept in `artifacts/.demandwise_secret` | Signs sign-in tokens. |
| `DEMANDWISE_ALLOW_SIGNUP` | `true` | `false` hides **Create account** and refuses sign-ups. |
| `DEMANDWISE_MAX_UPLOAD_MB` | `25` | Largest CSV upload. |
| `DEMANDWISE_SIGNIN_FAILURES_PER_ACCOUNT` | `5` | Wrong passwords per account per 15 minutes. |
| `DEMANDWISE_SIGNIN_FAILURES_PER_ADDRESS` | `20` | Wrong passwords per address per 15 minutes. |
| `DEMANDWISE_SIGNUPS_PER_HOUR` | `5` | New accounts per address per hour. |
| `DEBUG` | `true` | Use `false` when hosting. |
| `ENABLE_API_DOCS` | `false` | Show `/docs` and `/redoc` even with `DEBUG=false`. |
| `SERVE_FRONTEND` | `false` | `true` serves the website from the same service (the Dockerfile sets it). |
| `CORS_ORIGINS` | local addresses | Only needed when the website and API are on different domains. |

---

## Option 1: Docker on your own machine or server

```bash
# optional: a .env file next to docker-compose.yml (never commit it)
#   DEMANDWISE_ADMIN_PASSWORD=choose-a-strong-password
#   DEMANDWISE_ALLOW_SIGNUP=false
docker compose up --build -d
```

- Website: `http://localhost:8000`
- Health check: `http://localhost:8000/health`

`docker-compose.yml` mounts `./artifacts` and `./data`, so accounts, the audit trail and uploads survive restarts.

---

## Option 2: Render

1. Push the repository to GitHub.
2. In Render choose **New + → Blueprint** and pick the repository; it reads `render.yaml`.
3. When asked, enter **`DEMANDWISE_ADMIN_PASSWORD`**. `DEMANDWISE_SECRET_KEY` is generated for you.
4. After the deploy, sign in as `demandwise` with that password.

On the free plan the disk is not kept (checklist item 4). On a paid plan add a disk in the service settings mounted at `/app/artifacts`. Uploaded data lives in `/app/data/sample`, so mount a disk there too if you upload your own data.

## Option 3: Railway, Fly.io, Google Cloud Run, AWS App Runner

All of them can build the `Dockerfile`. Set the same variables as in the checklist (`SERVE_FRONTEND=true`, `DEBUG=false`, `DEMANDWISE_ADMIN_PASSWORD`, `DEMANDWISE_SECRET_KEY`, `DEMANDWISE_ALLOW_SIGNUP`) and add a persistent volume for `/app/artifacts` and `/app/data` if the platform offers one.

```bash
# Google Cloud Run example
gcloud run deploy demandwise --source . --region us-central1 --allow-unauthenticated \
  --set-env-vars SERVE_FRONTEND=true,DEBUG=false,DEMANDWISE_ALLOW_SIGNUP=false \
  --set-secrets DEMANDWISE_SECRET_KEY=demandwise-secret:latest,DEMANDWISE_ADMIN_PASSWORD=demandwise-admin:latest
```

---

## Option 4: Website and API on different hosts

Backend (Render/Railway):

- Build: `pip install -r requirements.txt && pip install -e . --no-deps`
- Start: `uvicorn backend.app.main:app --host 0.0.0.0 --port $PORT --proxy-headers --forwarded-allow-ips='*'`
- Variables: the checklist above, plus `CORS_ORIGINS=https://<your-site>.vercel.app`

Website (Vercel/Netlify):

- Root directory `frontend`, build `npm run build`, output `dist`
- `VITE_API_URL=https://<your-backend>.onrender.com/api/v1`
