# RetainAI - Employee Retention AI

## Local v1.1 review · 31 December 2026

[RetainAI v1.1](https://retention-ai-web.vercel.app/) is live. Open the [guest dashboard](https://retention-ai-web.vercel.app/#overview) to explore the benchmark with fictional inputs. See [review progress](V1_1_PROGRESS.md) and [release and rollback](ROADMAP.md#local-v11-review).

Use the existing Python 3.13 dashboard environment. New runtime packages include openpyxl and defusedxml for restricted workbook import, ReportLab for PDF, Lucide React and locally bundled Inter. The package lock and backend requirements specify versions. For a clean setup install backend/requirements.txt in .venv and run npm.cmd ci in frontend. With dependencies present use two PowerShell terminals from the project root.

~~~powershell
# Terminal 1
Remove-Item Env:DATABASE_URL,Env:RENDER,Env:RETAINAI_DATABASE_URL,Env:RETAINAI_V11_DATABASE_URL,Env:RETAINAI_LEGACY_KEY -ErrorAction SilentlyContinue
.\.venv\Scripts\python.exe -m backend.local_preview
~~~

~~~powershell
# Terminal 2
Set-Location frontend
$env:VITE_API_URL = 'http://localhost:8000'
npm.cmd run dev -- --host localhost --port 5173 --strictPort
~~~

Open [the local dashboard](http://localhost:5173/). Use localhost consistently for both services. The launcher binds the API to loopback and isolates SQLite in ignored `test-results/preview/v11-review.sqlite3`. It refuses inherited hosting credentials. The regular server entry point still selects the configured database. Never use the public-target production bundle directly for review. Clear VITE_API_URL before building. The Chrome harness redirects the built app to its own disposable API.

- **Demo** offers read-only benchmark employees, manual predictions, explanations, plans, outcomes and simulation. Browser profiles keep separate demo activity.
- **Private workspace** opens from the workspace switcher. Use a passkey or a configured account method. Use fictional records only. Start with Import & Bulk Prediction and download a CSV or Excel template. The unique employee number and 30 model fields are required. Name and historical Attrition are optional. Use one values-only worksheet or UTF-8 CSV, at most 2 MB, 48 columns and 2,000 data rows. Review ignored columns and validation errors before confirmation. Import rejects the entire file on invalid records or duplicate IDs, including archived records. Imports enforce a 5,000-profile workspace limit. Score up to 2,000 selected records per batch. History saving is optional for batches.
- **Authentication** uses a server-stored session digest, a 30-minute absolute expiry, a memory-only bearer and an HttpOnly cookie. An existing tab can restore access after reload or API restart through an origin-checked POST. A tab marker contains no credential. Local cookies use Strict same-site handling. Hosted cookies use Secure, SameSite=None and a host-only name. Browser restrictions on third-party cookies may still require sign-in. Only explicit bearer headers authorize record operations. Sign-out revokes the server session. Keep one worker for challenges and transient progress counters.
- **Evidence** comes from the frozen logistic pipeline, its artifact digest, the split in src/train_model_react.py and reports/react_model_comparison.csv. Group diagnostics have small denominators. Replaying the test partition cannot establish results on future workers. The model uses sensitive features. Do not use it for automated employment actions.
- **Reports** use filtered rows on individual pages and workspace summaries in Reports & Exports. PDFs allow 2,000 records and 16 columns. CSV and Excel allow 10,000 records and 48 columns, subject to body and cell limits. Keep exports private. Large tables scroll horizontally within the page. List pagination is browser-side. The workspace feed returns the latest 30 imports, five batches, 200 saved scenarios and 10,000 outcome events.

### Enhanced review and account setup

The second local review uses [localhost:5174](http://localhost:5174/) and a separate ignored `v11-additional.sqlite3`. To run it alongside the earlier preview, add `--additional` to the backend command above. In terminal 2 use `$env:VITE_API_URL = 'http://localhost:8001'` and `npm.cmd run dev -- --host localhost --port 5174 --strictPort`. Use separate browser profiles for concurrent sign-ins because localhost cookies can span ports.

Guest and passkey entry work without external providers. Sign in to the intended workspace before linking an additional method in My Account. Email and Google stay unavailable until configured on the API. Keep passwords and provider secrets out of Vite and Git.

- For [Google Identity Services](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid), configure consent and any test users. Set `GOOGLE_CLIENT_ID` to a Web client ID. Authorize the exact JavaScript origins in use, including `http://localhost:5174` for this review, `http://localhost:5173` for the standard launcher or `https://retention-ai-web.vercel.app` in production. The ID token flow needs no client secret.
- For the additional preview only, fill in the ignored `backend/.env.local` using `backend/.env.example` as the template. Preserve existing values. Enter `GOOGLE_CLIENT_ID`, `BREVO_API_KEY`, `BREVO_SENDER_EMAIL`, `BREVO_SENDER_NAME` and one explicitly approved `RETAINAI_TEST_EMAIL`. Refresh the sign-in page after saving. System variables take priority. Local delivery is restricted to that inbox. Links use the configured frontend on loopback. Hosted mail requires an HTTPS frontend and separately configured backend variables.
- Brevo HTTPS is the default. To select SMTP explicitly set `RETAINAI_MAIL_PROVIDER=smtp` and `SMTP_HOST`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` in the API process. Use port 587 for STARTTLS or `SMTP_PORT=465` for implicit TLS. A failed submission is never automatically resent. Provider acceptance does not prove inbox delivery.
- Enter the one-time code on the matching form. Codes expire after ten minutes, replacement or API restart. Wait one minute between requests. Passwords use Argon2id and must contain 15 to 128 characters. Recovery revokes all active sessions. Keep one worker for challenges and rate limits.
- In Workspace Settings, choose ordered whole percentages from 1 through 99 or restore 30 and 60. Saved predictions retain their recorded bands. Historical Analytics groups saved predictions and new activity by UTC date. Headcount requires recorded snapshots. The Activity Log returns 15 events per page.
- Run `python -m unittest discover -s tests -p test_review.py` with the dashboard environment. For the Chrome runner set `$env:FLOW='email'` for the temporary mailbox test or `$env:CAPTURE='review'` for the additional 36 visual checks. Unset both between modes. The test mailbox never sends email.

The verification commands below remain applicable. The retention harness includes tests/workforce_checks.py on both databases. Installing pypdf in the testing environment enables an additional PDF parsing assertion. For local screenshots set `$env:CAPTURE='after'` before tests/run_browser.py, then remove the variable to run workflows. The visual runner checks 15 pages, eight widths and two themes. Playwright uses a virtual passkey and synthetic records.

RetainAI is an academic HR decision-support project. Explore the IBM benchmark, estimate attrition risk, inspect model explanations, plan supportive conversations and compare hypothetical scenarios. Use fictional inputs only. A prediction is an estimate. SHAP explains model behavior and cannot establish causation. Never automate employment decisions from these outputs.

[Public dashboard](https://retention-ai-web.vercel.app/) | [API health](https://employee-retention-ai-api.onrender.com/) | [API documentation](https://employee-retention-ai-api.onrender.com/docs)

The dashboard runs on Vercel, Render and Neon independently of VS Code. The [free Render service](https://render.com/docs/free) can sleep after inactivity. Leave the dashboard open while it reconnects. Startup checks retry for up to three minutes. If a save cannot be confirmed, check the records before submitting again. See [project history](PROJECT_HISTORY.md) for deployed revisions and [release procedures](ROADMAP.md) for recovery.

For focused local checks, select `$env:FLOW='recovery'` or `$env:FLOW='private'` before running `tests/run_browser.py` with the browser setup below. Both use loopback and disposable storage. Remove `Env:FLOW` afterward.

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

## Original v1.0 dashboard setup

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
| `RETAINAI_V11_DATABASE_URL` | Restricted v1.1 PostgreSQL connection on Render. Keep the v1.0 rollback connection under its original `RETAINAI_DATABASE_URL` key. |
| `DATABASE_URL` | Earlier hosted release key. Outside Render this selects PostgreSQL for local development or an explicit direct migration. Leave unset for SQLite. Never point an old service at upgraded data. |
| `RETAINAI_LEGACY_KEY` | Optional backend-only recovery credential. Unset by default. Use 32 random bytes encoded as 64 lowercase hexadecimal characters. Rotate or remove immediately after recovery. |

The dashboard uses `/v2/api/history` and `/v2/api/retention-plans`. The compatible unversioned paths on this API enforce the same authorization. The versioned URLs keep this UI from sending record operations to an old backend. The root response must include `record_api` equal to 2. Confirmed clearing is limited to the current workspace, including rows hidden by filters. Writes never retry automatically. A retained plan request UUID protects retries of the same draft while the plan exists. Check history after a lost save response.

- **Browser demo** uses a random key in browser storage. Shared profiles share access. Clearing site data loses access. With storage disabled the key lasts only for the current page.
- **Passkey** opens a separate account from the avatar. Create one or sign in using a supported browser and authenticator. User verification is required. A new passkey creates a new workspace. Demo and legacy data remain separate. Access depends on keeping that passkey or a synced copy. There is no account-reset service, staff directory or organization-wide role management.
- **Deployed v1.0 sessions** last up to 30 minutes in one browser page and one API worker. Refresh, API sleep or restart requires sign-in again. The v1.1 behavior is described above. Sign out on shared devices. Guest data remains available to other users of that browser profile.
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
