# DemandWise — Website (React + TypeScript + Vite)

The DemandWise website. It talks to the FastAPI backend under `/api/v1`. For the whole project, see the [main README](../README.md).

## Run it

```powershell
npm install --legacy-peer-deps   # first time only
npm run dev                      # http://localhost:5173
```

The backend must be running on `http://127.0.0.1:8000`; the Vite dev server forwards `/api` there.

## Commands

| Command | What it does |
| :--- | :--- |
| `npm run dev` | Development server with hot reload |
| `npm run build` | Type-check and build the production site into `dist/` |
| `npx tsc --noEmit -p tsconfig.app.json` | Type-check only |

## Settings

| Variable | Default | Meaning |
| :--- | :--- | :--- |
| `VITE_API_URL` | `/api/v1` | API address. Set it only when the website and the API are on different domains. |

## Layout

```text
src/
  api/client.ts        typed API client (adds the sign-in token, handles expired sessions)
  auth/                session storage, sign-in context, workflow step → page map
  components/          Sidebar, Header, KpiCard, WorkflowCard, Toast, Logo, chart helpers
  pages/               Login + the nine pages (Overview, Data, Forecast, Reconciliation,
                       Uncertainty, Inventory, Model Evaluation, Drift & Monitoring, Audit Trail)
  types/index.ts       shared response types
  format.ts            Indian rupee and number formatting (en-IN)
  theme.ts             chart colours (mirror the CSS variables in index.css)
  index.css            design tokens ("Sage & Terracotta") and shared styles
```

Colours are CSS variables in `src/index.css`, used through Tailwind (`tailwind.config.js`). The design uses solid colours only, no gradients.
