# RetainAI - Employee Retention AI

RetainAI is an academic HR decision-support project. Explore the IBM benchmark, estimate attrition risk, inspect model explanations, plan supportive conversations and compare hypothetical scenarios. Use fictional inputs only. A prediction is an estimate. SHAP explains model behavior and cannot establish causation. Never automate employment decisions from these outputs.

[Public dashboard](https://retention-ai-web.vercel.app/) | [API health](https://employee-retention-ai-api.onrender.com/) | [API documentation](https://employee-retention-ai-api.onrender.com/docs)

The dashboard runs on Vercel, Render and Neon independently of VS Code. The [free Render service](https://render.com/docs/free) can sleep after inactivity. Leave the dashboard open during startup and use its recovery controls if needed. See [project history](PROJECT_HISTORY.md) for deployed revisions and [release procedures](ROADMAP.md) for recovery.

## Architecture

| Component | Responsibilities |
|---|---|
| `frontend/` | React and Vite dashboard, hash navigation, Recharts, light and dark themes, responsive layouts, connection and retry feedback |
| `backend/main.py` | FastAPI lifespan, CORS, department analytics, prediction and risk analytics |
| `backend/scoring.py` and `src/employee_features.py` | Shared feature order, ratios, classification and saved model inference |
| `backend/insights.py` and `backend/simulator.py` | Global and individual SHAP, personalized suggestions and no-write What-If Simulator |
| `backend/history.py` and `backend/retention.py` | Search, filtered CSV source, saved predictions and manual or benchmark plans with status, notes and dates |
| `backend/access.py`, `backend/origins.py` and `backend/passkeys.py` | Workspace isolation, recovery policy and passkey verification |
| `backend/database.py` and `backend/plan_schema.py` | Local SQLite initialization, explicit PostgreSQL migrations, schema readiness and rollback on migration failure |
| `app/app.py` | Separate original Streamlit dashboard with SHAP, LIME, recommendations and SQLite downloads |

The web application uses `models/best_model_react.pkl` and `data/processed/feature_engineered_data.csv`. The original Streamlit model is `models/best_model.pkl`. Both pipelines use logistic regression. Use probabilities before rounding for decisions. Below 30% is Low, 30% to below 60% is Medium, and 60% or more is High. The saved React test ROC-AUC is 0.8004, F1 is 0.4615. These benchmark results cannot establish performance or fairness in a real workforce. See the evaluation and group diagnostics in `reports/`.

The [IBM HR Analytics dataset](https://www.kaggle.com/datasets/pavansubhasht/ibm-hr-analytics-attrition-dataset) contains 1,470 benchmark observations. Refer to its listing for license and redistribution terms. Keep the datasets and model files unchanged during setup. Load model artifacts only from trusted sources.

## Local dashboard setup

Use a clean checkout for development. The commands below use Windows PowerShell, Python 3.13 and a current Node.js installation compatible with the lockfile. Local SQLite uses `database/employee_history.db` and upgrades it on startup. Back up an existing file first. Use the isolated tests below when you want to avoid writing to that file.

~~~powershell
# Terminal 1 at the repository root
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend/requirements.txt
Remove-Item Env:DATABASE_URL -ErrorAction SilentlyContinue
Remove-Item Env:RENDER -ErrorAction SilentlyContinue
.\.venv\Scripts\python.exe -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
~~~

~~~powershell
# Terminal 2
Set-Location frontend
npm.cmd ci
$env:VITE_API_URL = 'http://127.0.0.1:8000'
npm.cmd run dev
~~~

Open [localhost:5173](http://localhost:5173) for local passkeys. The API reference is at [localhost:8000/docs](http://localhost:8000/docs). Clear the development `VITE_API_URL` before a production build. The build accepts only the intended public HTTPS API and defaults to that origin.

## Configuration and access

| Name | Use |
|---|---|
| `VITE_API_URL` | Public API origin. Vercel must use `https://employee-retention-ai-api.onrender.com`. Only public values belong in browser builds. |
| `FRONTEND_URL` | Exact trusted browser origins, comma separated. Use `https://retention-ai-web.vercel.app` in production. Local origins are automatic only outside Render. |
| `RENDER` | Platform indicator. Hosted startup requires the new PostgreSQL runtime credential and refuses missing configuration. |
| `RETAINAI_DATABASE_URL` | Application-only PostgreSQL connection on Render for the upgraded target. Supply via the hosting secret manager during approved cutover. |
| `DATABASE_URL` | Earlier hosted release key. Outside Render this selects PostgreSQL for local development or an explicit direct migration. Leave unset for SQLite. Never point an old service at upgraded data. |
| `RETAINAI_LEGACY_KEY` | Optional backend-only recovery credential. Unset by default. Use 32 random bytes encoded as 64 lowercase hexadecimal characters. Rotate or remove immediately after recovery. |

The dashboard uses `/v2/api/history` and `/v2/api/retention-plans`. The compatible unversioned paths on this API enforce the same authorization. The versioned URLs keep this UI from sending record operations to an old backend. The root response must include `record_api` equal to 2. Confirmed clearing is limited to the current workspace, including rows hidden by filters. Writes never retry automatically. A retained plan request UUID protects retries of the same draft while the plan exists. Check history after a lost save response.

- **Browser demo** uses a random key in browser storage. Shared profiles share access. Clearing site data loses access. With storage disabled the key lasts only for the current page.
- **Passkey** opens a separate account from the avatar. Create one or sign in using a supported browser and authenticator. User verification is required. A new passkey creates a new workspace. Demo and legacy data remain separate. Access depends on keeping that passkey or a synced copy. There is no account-reset service, staff directory or organization-wide role management.
- **Sessions** last up to 30 minutes in one browser page and one API worker. Sign in again after refresh, API sleep or restart. Multiple workers would need a shared challenge and session store. Sign out on shared devices. Guest data remains available to other users of that browser profile.
- **Legacy recovery** is read-only. After confirming ownership, a trusted operator may use the short-lived configured credential as a bearer token from a private client for GET requests to the history and plans endpoints. Never enter it in a URL, frontend config, logs or chat. Keep backups and exports private. Do not reassign records whose owner cannot be established. No automatic recovery is possible for lost demo keys.

## Verification

From the root, use the separate isolated runners. Each creates a temporary application copy or checks a new loopback PostgreSQL cluster before modifying tables. They require the dashboard dependencies above.

~~~powershell
.\.venv\Scripts\python.exe -m compileall -q backend tests
.\.venv\Scripts\python.exe -m unittest discover -s tests -p test_prediction_consistency.py
.\.venv\Scripts\python.exe -m unittest discover -s tests -p test_retention_plans.py
.\.venv\Scripts\python.exe -m unittest discover -s tests -p test_workspace_api.py
.\.venv\Scripts\python.exe tests/test_retention_plans.py --postgres-bin 'C:\Program Files\PostgreSQL\18\bin'
Set-Location frontend
Remove-Item Env:VITE_API_URL -ErrorAction SilentlyContinue
npm.cmd run lint
node --test tests/api.test.js
npm.cmd run build
Set-Location ..
~~~

For end-to-end tests, install Chrome and make `playwright-core` available to Node. The following keeps browser tooling out of production dependencies.

~~~powershell
$tools = Join-Path $env:TEMP 'retainai-browser-tools'
npm.cmd install --prefix $tools --ignore-scripts playwright-core@1.66.1
$env:NODE_PATH = Join-Path $tools 'node_modules'
.\.venv\Scripts\python.exe tests/run_browser.py
~~~

The browser runner serves the built UI and API from loopback, redirects dashboard fetches to that API, blocks other network destinations and uses disposable SQLite. It exercises a virtual passkey. It cannot validate live network routing or physical authenticators.

## Separate original application

Use a separate virtual environment because the original model requires scikit-learn 1.10.0 and the web model requires 1.7.2.

~~~powershell
python -m venv venv
.\venv\Scripts\python.exe -m pip install -r requirements.txt
.\venv\Scripts\python.exe -m streamlit run app/app.py
~~~

The original dashboard reads local SQLite and excludes browser and passkey records in upgraded files. Keep it private. Windows Application Control may block the unsigned original scikit-learn extension on this machine. Use an approved compatible environment and leave Windows protections enabled.

## Release and recovery

See [Roadmap section 5](ROADMAP.md#5-protect-data-and-publish-one-coordinated-release). The active Neon database is on the `retainai-live-v2` branch. The original branch named `production` is the pre-release source. Always verify the target explicitly. Never give older code the upgraded connection. The Render Blueprint declares the runtime key with `sync: false`. Its value is supplied separately. A push to `main` can deploy both services. Back up the active branch and verify a separate restore before a migration.
