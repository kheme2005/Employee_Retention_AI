# Employee Retention AI · working instructions

## Local v1.1 review · 31 December 2026

On `feature/retainai-v1.1`, read [V1_1_PROGRESS.md](V1_1_PROGRESS.md) before resuming. Use the README review launcher instead of the v1.0 local database commands below. Production v1.1 runs from main. Keep v1.0 recovery targets separate. Do not publish or migrate hosted data without explicit approval.

The UI now shares the shell in App.jsx, components in Kit.jsx, fields in Fields.jsx and workspace helpers in work.js. Predictions.jsx owns the guided form. The remaining feature pages are loaded by App.jsx. Keep workspace IDs server-derived. The new work routes live in workforce.py and followups.py. The migration in workspace_schema.py runs inside database.migrate. Use one API worker for passkey challenges and progress counters. Login session digests now persist with absolute expiry. Never print browser cookies or tokens.

These instructions apply to the repository root and its descendants. Follow more specific instructions in subdirectories and the user's current request. This is an academic HR decision-support application. Keep the working application intact while completing the requested task.

## Start every project session here

1. Read [PROJECT_HISTORY.md](PROJECT_HISTORY.md) for decisions and evidence, then [ROADMAP.md](ROADMAP.md) for the current checkpoint. Check the dates. Local files, current Git state and live observations can supersede this snapshot.
2. Confirm the project root with `git rev-parse --show-toplevel`. Inspect `git status --short --branch`, `git log -1 --oneline`, `git diff --stat` and `git diff --cached --stat`. Review relevant untracked files too. Exclude secrets, employee records and generated files from output.
3. Check `git branch -vv`. If the remote is available, compare `git ls-remote origin refs/heads/main` with the cached `git rev-parse origin/main`. A stale remote-tracking branch can mislead you. After a permitted fetch, use `git log --left-right --oneline origin/main...HEAD` and `git diff --stat origin/main`. Untracked files are absent from that diff.
4. On the first handover, summarize local-only work, missing files, the active branch and deployment differences before editing. If asked only to inspect, stop after reporting findings. If authorized to implement, make a coordinated set of changes and verify them.

## Work with the owner

- Use plain English and short, concrete steps. Inspect the code yourself when accessible. Avoid asking the owner to paste logs or files that you can already read.
- Preserve the premium, futuristic dashboard style, both themes, responsive layouts and working features. Keep changes focused. Avoid piecemeal replacement snippets and unrelated rewrites.
- Respect pauses. If the owner says to continue tomorrow, stop and give a short checkpoint.
- Preserve uncommitted work. Never discard changes, overwrite a newer local file, reset the worktree or force-push as a shortcut. Review the staged diff and stage only intended files.
- Obtain explicit authorization before committing, pushing, opening a PR, restarting, deploying, changing cloud configuration or modifying production data. A push to `main` can deploy both services. Account access alone does not authorize a release.
- Never publish credentials, connection strings, private notes, real employee details, local databases, environment files, build output or virtual environments. Check variable presence without displaying secret values. Use fictional or benchmark data for testing.

## Know which application you are changing

| Area | Entry points | Responsibility |
|---|---|---|
| Current UI | `frontend/src/App.jsx` and `App.css` | Navigation, overview, employee analytics, prediction form, theme and styling |
| Feature pages | `frontend/src/{PredictionHistoryPage,RiskAnalyticsPage,ModelInsightsPage,RetentionPlansPage}.jsx` | History, risk, explanations and plans. Check sibling styles before editing |
| Simulator | `frontend/src/WhatIfSimulatorPage.jsx` | Verify existence and wiring in the local checkout before assuming availability |
| FastAPI | `backend/main.py` | CORS, routers, data and model loading, analytics, prediction and risk |
| Storage and access | `backend/{database,plan_schema,access,passkeys,origins}.py` | Atomic upgrades, read-only hosted readiness checks, demo and passkey ownership, legacy recovery |
| Dashboard client | `frontend/src/{api.js,useApi.js,usePlanRequest.js,WorkspaceDialog.jsx,EmployeeAnalyticsPage.jsx}` | Versioned records, bounded reads, account changes, retry identity and lazy-loaded analytics |
| Supporting APIs | `backend/history.py`, `backend/insights.py`, `backend/retention.py` | Storage, SHAP and recommendations, plan lifecycle |
| Current ML | `src/train_model_react.py`, `models/best_model_react.pkl` | Separate training and inference artifacts for the web app |
| Original app | `app/app.py`, `models/best_model.pkl`, root `requirements.txt` | Streamlit version. Preserve independently |
| Hosting | `render.yaml`, `backend/requirements.txt`, `frontend/package.json` | Render Blueprint, Python dependencies and Vite scripts |

The root README covers the React dashboard and the separate original Streamlit app. Use the React and FastAPI paths for the public dashboard. Do not retrain or replace model artifacts during routine setup.

## Local development on Windows

Use the existing project environment. The commands assume `.venv`. If the checkout uses `venv` instead, substitute its actual name. From the root, first check whether `DATABASE_URL` is present without printing it. Inspect any local environment loaders. Check `RENDER` and `RETAINAI_DATABASE_URL` too. Hosted startup checks an existing PostgreSQL schema. SQLite startup upgrades the local file. Use the isolated tests for all write verification.

```powershell
Test-Path Env:DATABASE_URL
Test-Path Env:RENDER
Test-Path Env:RETAINAI_DATABASE_URL
Test-Path .\.venv\Scripts\python.exe
```

For an isolated SQLite session, use a disposable checkout or back up the local database before write tests. Clear the database variable only in the test terminal. This fallback uses the existing local file if one exists.

```powershell
# Terminal 1, repository root
Remove-Item Env:DATABASE_URL,Env:RENDER,Env:RETAINAI_DATABASE_URL -ErrorAction SilentlyContinue
.\.venv\Scripts\python.exe -m uvicorn backend.main:app --reload
```

```powershell
# Terminal 2, repository root
Set-Location frontend
$env:VITE_API_URL = 'http://127.0.0.1:8000'
npm.cmd run dev
```

If dependencies are missing, use the backend interpreter with `-m pip install -r backend/requirements.txt` from the root. In `frontend` use `npm.cmd ci` when a compatible lockfile exists. Check the Python and Node versions before changing dependency pins. For the original app use its own environment and `python -m streamlit run app/app.py`.

Open [local UI](http://localhost:5173) and [local Swagger](http://127.0.0.1:8000/docs). Use the actual Vite port if different and check allowed origins. Local processes can stop when VS Code closes. Public hosting runs independently.

## Release safety

- Read [the release checklist](ROADMAP.md#5-protect-data-and-publish-one-coordinated-release) before a release. Verify the actual Git, Vercel, Render and Neon targets and keep read-only inspection separate from approval to publish.
- Render v1.1 requires `RETAINAI_V11_DATABASE_URL` for `retainai-live-v11`. Preserve the v1.0 key `RETAINAI_DATABASE_URL` for `retainai-live-v2`. Never give an older server the upgraded database. The branch named `production` is the old source. Check branch IDs explicitly before any Neon operation. Use `DATABASE_URL` outside Render only for a verified local or authorized direct migration target. No automatic PostgreSQL migrations or SQLite fallback on Render. Keep the application at one worker while challenges and progress are held in memory.
- Preserve the distinction between demo keys, passkey sessions and read-only legacy recovery. Keep legacy recovery disabled unless explicitly needed. Sign-in never claims older records. Never put a bearer credential in browser build variables, fixtures, URLs, docs or logs.
- For reproducible checks follow [README.md](README.md). Run the three isolated Python test files, disposable PostgreSQL test, frontend Node tests and the Chrome runner. The browser runner builds on the production bundle and forces loopback requests. Clear a local `VITE_API_URL` override before building.

## Invariants and verification

- Keep raw input validation, feature names, order, preprocessing and probability units consistent across prediction, history, explanations, risk and simulations. Compare unrounded scores with the threshold. See the history file for formulas.
- Keep employee identity, prediction record ID and plan ID separate. Never invent a benchmark employee number for a manual submission. Handle older history entries without input snapshots.
- Use parameterized SQL and preserve both SQLite and PostgreSQL behavior. Check schema compatibility on existing databases. Verify any migration against a disposable copy before release. Do not assume a fresh-table definition upgrades an existing table.
- Keep recommendations advisory. SHAP explains a model score. Simulations are hypothetical. Never use these outputs to make automatic employment decisions.
- In `frontend` run `npm.cmd run lint` and `npm.cmd run build` after UI changes. From the root use `.\.venv\Scripts\python.exe -m compileall -q backend` for syntax checks and run relevant tests. The original `python -m unittest discover -s tests` suite targets legacy artifacts and local storage. It cannot prove the current API or UI works.
- Exercise affected flows from [ROADMAP.md](ROADMAP.md). Use read-only production checks unless the owner approves a specific write. Never retry a create request blindly after a timeout.
- End with changed files, tests and results, unresolved risks, and what is local versus deployed. After meaningful authorized project changes, append a dated entry to the history and update roadmap checkboxes based on evidence. Keep secrets and personal data out of both.
