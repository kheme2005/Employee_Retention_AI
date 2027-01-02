# Employee Retention AI · project history

**Handover date · 30 December 2026**

**Repository** [kheme2005/Employee_Retention_AI](https://github.com/kheme2005/Employee_Retention_AI) · branch `main` · [initial review 124a877](https://github.com/kheme2005/Employee_Retention_AI/tree/124a8770fd8756a95169b749ec8d789378ace02f)

Read [AGENTS.md](AGENTS.md) before working and [ROADMAP.md](ROADMAP.md) for the next release. This record combines GitHub source and saved experiment results, the owner's earlier local tests, and deployment observations. The opening review predates the Windows checkout verification. The [production release](#30-december-2026--production-release) at the end records the current deployment.

## Initial handover

The project began as an original final-year B.E. AI and Data Science project. Its goal is to help HR explore workforce patterns, estimate attrition risk, understand which inputs influenced an estimate and plan supportive follow-up. RetainAI is the dashboard name.

At the initial review the public React site and FastAPI service both used `124a877`. Employee Analytics loaded from the live API after Render woke up. Prediction History showed two records and Retention Plans showed zero saved plans. Those counts are snapshots of the hosted environment. Earlier local counts came from another session and may refer to SQLite. They do not establish that data was lost.

The owner subsequently worked locally on manual plans and a What-if Simulator. The reviewed GitHub code lacks those additions. The next task is to inspect the local checkout, reconcile differences and test a single release candidate. Do not overwrite the local work with a fresh clone.

## 19–21 December · dataset and model

### Scope and data preparation

The owner chose to build the system from scratch. The starting point was the [IBM HR Analytics Employee Attrition benchmark](https://www.kaggle.com/datasets/pavansubhasht/ibm-hr-analytics-attrition-dataset). These are benchmark observations. No conclusion here establishes performance for a real employer.

1. `src/data_analysis.py` explored `data/raw/employee_data.csv`. The initial run recorded 1,470 rows, 35 columns and zero missing values. There were 1,233 stayed and 237 left, or 83.88% and 16.12%.
2. `src/clean_data.py` checks duplicates, drops duplicate rows, removes constant columns and rechecks missing values. It writes `data/processed/cleaned_data.csv`.
3. Exploratory analysis examined attrition, overtime, department, job satisfaction and work-life balance. The benchmark contains 961 Research & Development, 446 Sales and 63 Human Resources rows. These totals describe observed employees, not predicted departures.
4. `src/feature_engineering.py` adds four variables and writes `data/processed/feature_engineered_data.csv`. The resulting 1,470 × 36 table has 34 input columns, 27 numeric and 7 categorical. Exclude `Attrition` (target) and `EmployeeNumber` (lookup key). `src/feature_analysis.py` supports feature review.

| Derived input | Formula |
|---|---|
| `PreviousExperienceYears` | TotalWorkingYears − YearsAtCompany |
| `CompanyTenureRatio` | YearsAtCompany ÷ TotalWorkingYears |
| `RoleTenureRatio` | YearsInCurrentRole ÷ YearsAtCompany |
| `CompaniesPerWorkingYear` | NumCompaniesWorked ÷ TotalWorkingYears |

The training script for feature engineering returns zero for undefined ratios. In `124a877` the manual prediction path replaces zero denominators with one. This can change an input when the numerator is nonzero. A regression test is pending. Keep this distinction visible when comparing manual and benchmark predictions.

### Model selection and evaluation

The minority class makes raw accuracy misleading. A classifier always predicting “stayed” would already achieve 83.88% accuracy. The project compared models using F1, and retained precision, recall, ROC-AUC and confusion matrices for interpretation.

- Split the data into 1,176 training and 294 held-out rows with stratification and seed 42. Use five-fold cross-validation on training data.
- The React training pipeline scales numeric inputs, one-hot encodes categorical inputs with unknown-category handling and evaluates class-balanced classifiers. It tunes Logistic Regression using `model__C` and compares thresholds from 0.20 through 0.80 in steps of 0.05 using out-of-fold training probabilities.
- Logistic Regression led both saved comparisons. The two pipelines have separate artifacts. An early experiment recorded a 0.75 cutoff and ROC-AUC 0.8058. Later checked-in results supersede that experiment for the application.

| Mean cross-validation F1 | Original | React |
|---|---:|---:|
| Logistic Regression | 0.4916 | 0.4916 |
| Decision Tree | 0.3014 | 0.3114 |
| Random Forest | 0.4404 | 0.2760 |

| Saved held-out result | Original and React reports |
|---|---:|
| Decision threshold | 60% |
| Precision | 42.11% |
| Recall | 51.06% |
| F1 | 0.4615 |
| ROC-AUC | 0.8004 |

The recorded confusion matrix has 214 true negatives, 33 false positives, 23 false negatives and 24 true positives. At this cutoff the model flagged 57 cases, including 24 of the 47 actual departures. Avoid interpreting ROC-AUC as accuracy or treating the estimated probability as a guarantee.

**Diagnostic by gender.** The React test report shows recall of 56.25% for 116 female test rows and 48.39% for 178 male test rows. These group sizes include stayers. Recall is calculated among actual departures in each group. This limited diagnostic does not demonstrate fairness or readiness for employment decisions.

Evidence lives in `reports/model_comparison.csv`, `reports/test_results.csv`, `reports/threshold_comparison.csv` and `reports/gender_fairness_results.csv`, with corresponding `react_` versions. Keep `src/train_model.py` and `models/best_model.pkl` separate from `src/train_model_react.py` and `models/best_model_react.pkl`.

### Original Streamlit application

The first dashboard in `app/app.py` combined overview, employee analytics, a recommendations view and individual prediction. `src/retention_recommendations.py` produced `reports/retention_recommendations.csv` for all 1,470 rows. Individual SHAP waterfall plots, contribution tables, LIME and global explanations were part of the original work. The owner confirmed the local SHAP plot displayed.

The original app used SQLite history and supported CSV downloads. The legacy `tests/test_project.py` covers engineered columns, model prediction, the recommendations file, the history database and target values. Preserve this version as a reference. The original README primarily covers Streamlit. Do not infer that every Streamlit feature, particularly LIME, exists in the React dashboard.

## 22–26 December · custom React dashboard and FastAPI

The owner wanted a custom premium, futuristic interface and a shareable URL that works with the laptop switched off. The team kept Streamlit and added a React/Vite frontend with Recharts, a FastAPI backend and a separate model artifact. A training attempt failed because the parameter grid referenced `model__alpha`. The checked-in React script now tunes `model__C`. The saved reports above provide the final comparison.

- **Overview** presents benchmark totals, attrition, department distribution, ROC-AUC and threshold. Seeing this screen alone does not verify an API connection.
- **Employee Analytics** fetches aggregate data with a department filter. Charts cover employee distribution, attrition and satisfaction-related patterns.
- **Predictions** collects employee inputs, offers Load Sample Employee and Clear Form, and displays a probability, decision and threshold. The backend derives the four extra fields before inference. The UI submits the result to history separately. A successful prediction can therefore coexist with a failed history save.
- **Prediction History** supports search, prediction filters, CSV export and deletion. Later records preserve an input snapshot. An earlier local test returned 27 rows. The first 25 lacked full inputs while records 26 and 27 included them. Old rows must remain usable even when details are unavailable.
- **Persistence** moved from local SQLite alone to a dual implementation. `backend/history.py` uses PostgreSQL through psycopg when `DATABASE_URL` is set, otherwise `database/employee_history.db`. The plan router reuses these helpers. The browser never needs a database credential.
- **Preparation for public use** included a successful Vite build and backend syntax check at that stage. Later local changes still need a new build.

### Production configuration

| Component | Recorded configuration |
|---|---|
| Frontend | [retention-ai-web](https://retention-ai-web.vercel.app/) on Vercel, Vite project `retention-ai-web` |
| Backend | [employee-retention-ai-api](https://employee-retention-ai-api.onrender.com/) on Render, Singapore, free web service managed by `render.yaml` |
| API reference | [FastAPI Swagger UI](https://employee-retention-ai-api.onrender.com/docs), provided by the API |
| Database | Neon project `Employee Retention AI`, PostgreSQL 18, AWS Singapore. Public tables `prediction_history` and `retention_plans` verified |
| Source | GitHub `main`. Render auto-deploys on commits. Check the exact Vercel project because several projects link to this repository |

Vercel supplies `VITE_API_URL` at build time. The source falls back to `http://127.0.0.1:8000`. The Vercel key was present for production and preview, with its stored value masked. A successful remote analytics request provided practical evidence that the deployed frontend could reach a backend. Render reads `FRONTEND_URL` as a comma-separated list of allowed origins and also permits `http://localhost:5173`. The intended production origin is `https://retention-ai-web.vercel.app`.

Render builds with `pip install -r backend/requirements.txt` and starts with `python -m uvicorn backend.main:app --host 0.0.0.0 --port $PORT`. The health check is `GET /`. Port 10000 was detected in the deployment logs. Production requires no local terminal. Localhost always requires a running local server.

## 27 December · explanations, risk and action tracking

**Model Insights.** `backend/insights.py` uses SHAP LinearExplainer with a sampled background, combines transformed columns into original feature groups and returns up to 15 global features or 12 individual contributors. Positive contributions raise the modeled score. They do not establish causation or the effect of an intervention.

**Risk Analytics.** An early attempt assumed the positive class label was the string `Yes` and failed with a class lookup error. Later API output showed all 1,470 employees scored. The historical distribution was 262 high, 693 medium and 515 low. The high count is different from the 237 observed departures.

| Band | Raw probability | Decision |
|---|---|---|
| Low | Below 0.30 | Likely to Stay |
| Medium | At least 0.30 and below 0.60 | Likely to Stay |
| High | At least 0.60 | Likely to Leave |

The API returns percentages for display. Benchmark employee 1 produced 78.75% and High risk in a previous test. Use this as a regression reference only with the same model, data and feature preparation.

**Recommendations.** The dataset-backed engine requires a qualifying input and a positive contribution. It ranks by priority then contribution and returns up to five suggestions. Rules cover overtime, work-life balance, job, environment and relationship satisfaction, involvement, training, promotion delay, stock options, travel, previous employers and commute. For example, an overtime flag can prompt a workload discussion. The application does not promise that a change will retain an employee.

**Dataset retention plans.** The backend looks up `employee_number` and recomputes recommendations. It validates selected action text against current recommendations. At the reviewed commit an empty selection defaults to all available actions. The plan stores risk, actions, target review date, notes and status. Users can filter, update and delete plans. The lifecycle uses Pending, In Progress and Completed.

### HTTP contract at commit 124a877

| Method | Path | Use |
|---|---|---|
| GET | `/` | Basic API response |
| GET | `/api/analytics?department=All` | Dashboard aggregates |
| POST | `/api/predict` | Score a supplied employee |
| GET, POST | `/api/history` | Search or save predictions |
| DELETE | `/api/history/{record_id}`, `/api/history` | Delete one or clear history |
| GET | `/api/risk-analytics` | Risk totals and scored employees |
| GET | `/api/insights/summary` | Global SHAP importance |
| GET | `/api/insights/employee/{employee_number}` | Employee explanation and suggestions |
| GET, POST | `/api/retention-plans` | List or create a dataset plan |
| PATCH, DELETE | `/api/retention-plans/{plan_id}` | Update or remove one plan |

## 28–30 December · local work and hosting investigation

**Manual plans.** The owner saw personalized actions below a new prediction, a target review date and HR notes. The UI needed alignment and dark-field styling fixes. An initial save appeared to do nothing. Temporary button-click and validation alerts helped trace it. The owner subsequently confirmed creation, listing, a status update after refresh and deletion of a test plan. An apparent clipping issue when changing status was later reported as working. Removal of both alerts and final regression coverage remain unverified.

The discussed manual payload contains `employee_data`, `action_items`, `target_date` and `notes`. Look for `POST /api/retention-plans/manual` locally and confirm the actual path via the local OpenAPI schema. It is absent from the reviewed GitHub router. The deployed creation model requires a positive employee number and its original SQL requires a non-null value. Check how local code handles identity and schema upgrades before releasing.

**What-if Simulator.** Earlier local code referenced `WhatIfSimulatorPage.jsx`. A sample baseline included employee number, department, role, age, raw inputs, probability, prediction and risk level. The intended workflow compares original and changed inputs through the existing model without silently saving scenarios. The complete end-to-end result and any dedicated routes have not been verified. The reviewed production navigation did not include this page.

**Availability incident.** Public requests to both `/` and `/docs` returned 502 while the local app worked. Render had shown successful startup, data and model loading and repeated `GET /` responses of 200. A `HEAD /` response of 405 and missing favicon were separate observations. On 27 December deploy completion at 10:04:37 PM IST was followed by a clean shutdown at 10:19:37 PM IST. That interval fits [Render free-service idle behavior](https://render.com/docs/free). No traceback confirmed a crash. The precise cause of the repeated 502 responses remains unresolved.

On 30 December a separate browser saw Render's wake-up screen, then the API returned `Employee Retention AI API is running`. The public analytics charts, two history entries and empty plans page loaded. No production write was performed during that check. No restart, rollback or hosting upgrade was needed for that observed recovery. This was a successful check at one point in time.

**Development tools.** GitHub, Render, Vercel and Neon access was verified in the browser conversation. The owner installed Codex in VS Code and reported connecting the services there. Check the active local session's available tools before relying on them. Permission and conversation history can differ across sessions. Swagger requires no separate connection.

## Git milestones in order

| Commit | Change |
|---|---|
| `eae60e8` | Initial project setup |
| `a4538d3` | Demo file |
| `c3ed47a` | Original Employee Retention AI project milestone |
| `64b053b` | React and FastAPI deployment preparation |
| `65bf747` | Vercel frontend configuration change. Render built it but the internal health check timed out |
| `0480841` | Removed unnecessary Vercel configuration. Later deployment succeeded |
| `8e1dd65` | SHAP insights and employee risk analytics |
| `124a877` | Dataset retention-plan management. Last verified common deployment |

## Continuing this record

Append dated entries with the reason for a change, affected files, checks and outcomes, branch or commit, deployment status and remaining uncertainty. Keep the original chronology. Move current tasks and acceptance checks to [ROADMAP.md](ROADMAP.md).

## 30 December 2026 · Local prediction consistency

Inspection confirmed GitHub main, Render and Vercel at `124a877`. Manual plans and the simulator were local additions. The first inspection reproduced score changes in 11 unchanged cases with zero working years. Three crossed risk boundaries. New history entries also used different risk cutoffs (40% and 70%).

- Shared the four derived inputs between `src/feature_engineering.py` and the API through `src/employee_features.py`. Undefined ratios now return zero.
- Consolidated validation, model loading, feature order, positive class selection and raw score comparisons in `backend/scoring.py`. Updated main, insights, history, retention and simulator routes. New history saves use the validated snapshot to recompute the score. Older rows are untouched.
- Updated `frontend/src/App.jsx` to use the API risk band and `WhatIfSimulatorPage.jsx` to label changes in percentage points.
- Ran `tests/test_prediction_consistency.py` against the saved React model and isolated SQLite. All 1,470 unchanged simulations matched benchmark scores, decisions and risk bands with zero displayed change. A separate batch comparison against inputs rebuilt from the cleaned data found a maximum absolute raw score difference of 0.0. Risk totals remained 262 High, 693 Medium and 515 Low.
- Boundary scores, invalid inputs, a changed scenario, representative manual and benchmark SHAP explanations, history compatibility and manual plan scores passed. Backend compilation, frontend build and lint on both changed JSX files passed. Vite warned about bundle size. Full lint still reports four existing issues in Model Insights, Prediction History, Retention Plans and Risk Analytics.
- Local uncommitted work on main only. No retraining, dataset changes, production writes or release. Browser flows and PostgreSQL were not tested. Next, address manual plan identity and verify migration safety.

## 30 December 2026 · Local retention plan compatibility

Manual plans now store a null employee number and show their plan ID. Dataset plans require a positive benchmark number. The transactional startup migration in `backend/plan_schema.py` converts only zeros explicitly marked Manual. Unexpected identities abort the upgrade. SQLite preserves the ID sequence, indexes and triggers when rebuilding the original table. PostgreSQL alters it in place.

`backend/retention.py` verifies actions against server recommendations and accepts a request UUID. `frontend/src/usePlanRequest.js`, `App.jsx` and `RetentionPlansPage.jsx` reuse the same ID for retries of an unchanged draft. The database unique index prevents concurrent duplicate inserts. Reusing a key for different contents returns 409. Older callers may omit the key. Reloading the page starts a new draft.

- `tests/test_retention_plans.py` passed against isolated SQLite and a disposable PostgreSQL 18.7 loopback cluster. Tested fresh, original and manual schemas, repeated upgrades, rollback on an ambiguous zero, three concurrent requests, invalid actions, source/status filters, edits and deletion. An in-memory copy of the existing SQLite database passed repeated upgrades with no changes to stored plan fields or history counts.
- Headless Chrome against the local build and temporary SQLite passed manual and dataset saves, status persistence across reload, filtering and deletion. The harness directed browser API requests to the same local test server. Backend compilation, frontend build and lint on changed files passed. Three pre-existing lint errors remain in Model Insights, Prediction History and Risk Analytics. Vite still warns about bundle size.
- Windows blocked the installed psycopg binary driver. PostgreSQL tests used psycopg's Python implementation with PostgreSQL 18 libpq. No project dependency changes.
- Uncommitted on main at `124a877`. Existing SQLite and production data unchanged. The next backend startup will migrate its configured database. Before an authorized release, back up the target, verify rollback and confirm the new API before publishing the UI. The earlier manual implementation writes zero and cannot create plans under the new constraint.

## 30 December 2026 · Dashboard recovery and save feedback

Local changes on main based on `124a877`. No commit, push, deployment, hosting change or production write. The existing FastAPI health response was sufficient.

- Added `frontend/src/api.js`, `useApi.js` and `ReadError.jsx`. Updated App, its stylesheet, all five feature pages and `usePlanRequest.js`. The dashboard checks the API on load, when connectivity or visibility returns and every minute while visible. A slow or retrying request shows a non-blocking connection notice. Offline and failed requests have recovery controls. Changing a filter or leaving a page cancels obsolete reads.
- Each GET has a 15-second deadline including body transfer. Transient network failures, gateway errors and invalid success payloads such as HTML wake pages receive up to four retries after 3, 7, 15 and 25 seconds. The maximum scheduled wait including all attempts is about 125 seconds. POST, PATCH and DELETE have a 60-second timeout and no automatic retry. Failed lists no longer imply zero records. The score appears before history and SHAP finish. A failed save shows a warning and retrying explanations cannot submit another history record.
- Public GET checks at 13:30:39 IST on 30 December against `https://employee-retention-ai-api.onrender.com` saw 502 on `/api/analytics?department=All` in 0.52 s (Render ID `20d1c714-1682-4294`) and `/` in 0.56 s (`12c75978-70f2-44e3`). Render logged application startup completion at 13:31:28 IST. Swagger returned 200 after 48.51 s and analytics then returned 200 in 0.38 s with 1,470 employees and the expected Vercel CORS origin. No failure event or traceback appeared in the checked window. Memory samples alone do not identify the cause. The timing is consistent with cold startup.
- Two Chrome visits using a temporary local Vite build configured for Render passed live root and analytics checks. Browser tests on a disposable SQLite copy simulated a wake page, 502, lost history response, unavailable recommendations and list failures. Verified recovery, a single history save attempt, both themes, mobile offline recovery, department filters, risk profile, SHAP, simulator, both plan types, and history with and without input details. All writes used disposable local data.
- All six `frontend/tests/api.test.js` checks, full frontend lint, production build and Git whitespace checks passed. The existing Vite chunk-size advisory remains. Next, complete section 4 release testing. Verify repeated natural cold starts on the updated hosted UI after an authorized release.

## 30 December 2026 · Step 4 local release checks

Checked the uncommitted dashboard and API on main based on `124a877`. Used isolated Chrome sessions, temporary SQLite databases and a disposable local PostgreSQL 18.7 cluster. No retraining, changes to existing records, hosted checks, Neon changes, configuration changes, commits, pushes or deployments in this step.

### Fixes and decisions

- Two fresh browsers initially saw each other's history and retention plans. The frontend now creates a random demo key per browser profile and sends it only for history and plan operations. `backend/access.py` requires a bearer credential. The API uses its digest to restrict reads, writes, retries, edits and deletion and marks these responses non-cacheable. Clearing history requires confirmation and only clears the current workspace. The CSV export uses filtered records and protects spreadsheet text.
- This is a synthetic demo. Anyone with the key or access to that browser profile shares its records. Clearing site storage loses access. When storage is unavailable, the key lasts only in memory. There is no individual login or role management. Existing rows stay separate in a legacy workspace. The web API permits legacy access only with an explicitly configured server-side `RETAINAI_LEGACY_KEY`. No deployment setting was changed. The original Streamlit app reads standalone history and excludes browser rows from upgraded SQLite exports.
- Aligned validation for age, commute, ratings and tenure, rejected booleans in numeric inputs and tightened employee IDs. Kept submitted snapshots, notes and internal exception details out of error responses. Preserved an explicitly empty action selection and made history search case-insensitive across both databases.
- Fixed simulator selection while filtering, connection indicators, narrow prediction and explanation layouts, chart scrolling, accessible controls and styles overriding the selected theme. Closed the original Streamlit SQLite connections promptly after a Windows file-lock failure.

### Verification

- `tests/test_prediction_consistency.py` passed all 1,470 comparisons against the saved web model. Every unchanged scenario returned zero percentage-point change and matched the score, decision and risk band. Totals were 262 High, 693 Medium and 515 Low. Thresholds, changed inputs, representative SHAP explanations and no writes from simulation passed.
- `tests/test_workspace_api.py` passed three HTTP test groups covering credentials, two separate workspaces, legacy access, CORS, validation, private error responses and confirmed clearing. `tests/test_retention_plans.py` passed on SQLite and PostgreSQL, including old schemas, repeated upgrades, rollback, concurrent retries, edits, filtering and workspace separation. The local PostgreSQL run used psycopg's Python implementation with libpq.
- Exercised eight pages in light and dark themes at 1440, 820, 390 and 320 pixels in Chrome. Rechecked affected layouts after fixes. Tested department counts, risk sorting, insights, predictions, CSV, both plan types, dates, notes, statuses, deletion, simulation and reset. A second clean browser saw no records from the first. Failed saves retained the result, failed reads showed a recovery option, retrying explanations did not duplicate history, and offline recovery passed.
- Backend compilation, six frontend request tests, lint and production build passed. Vite still flags the main bundle size. The original app's SQLite functions passed independently on both schemas, including export isolation and file release. Four legacy checks for features, data, recommendations and history passed independently. The full legacy suite and Streamlit startup remain unverified because Windows Application Control blocked scikit-learn's `_seq_dataset` library in the separate `venv`. This did not affect web model tests in `.venv`.

### Before release

Backend startup upgrades history and plan tables with indexed workspace IDs. Review recovery for older records and arrange a recoverable backup before running against a persistent target. Coordinate the API and UI rollout. An older API ignores workspace boundaries and must not serve upgraded data. Test rollback with isolation preserved. Keep the demo synthetic. Recheck the hosted cold-start incident after approval and release.

## 30 December 2026 · Release candidate preparation

Work remains local on main at `124a877`. GitHub main, the Render live deploy and Vercel production alias all matched that commit. No release, production backup, production migration or hosting change has been performed. The published API still uses the older shared-record implementation. Use only fictional data.

- Render reports Singapore Free, auto-deploy on main, health path `/` and the build and start commands in `render.yaml`. The `DATABASE_URL` and `FRONTEND_URL` keys are present. Vercel reports `VITE_API_URL` for production and preview. Its published script uses the intended Render HTTPS URL. Only key names and public URLs were checked.
- Read-only Neon schema and count checks found PostgreSQL 18, identity primary keys, two history rows and zero plans. Both tables predate workspace ownership. The reported history window was six hours. No production row contents were retrieved.
- At 17:32:32 IST a GET for all department totals on the old service returned 502 in 0.65 seconds. The next root GET returned 502 in 0.36 seconds. Another analytics GET returned 200 in 37.77 seconds with 1,470 and the correct CORS origin. The earlier 13:30 IST Render metrics window showed a peak sampled memory usage of about 167 MiB against a 512 MiB limit. The sampled values do not determine the cause of the 502s.
- Moved schema work to `backend/database.py`. Hosted startup checks the schema and retries briefly. An explicit, direct PostgreSQL migration upgrades history, plans and passkeys together. SQLite retains automatic setup. Protected record routes have a versioned path to avoid sending the new UI to an older API. Recovery credentials are read-only.
- Added optional passkeys, separate demo and account workspaces, bounded single-use challenges, expiring in-memory sessions and stricter deployment origin checks. Demo and historical records are never assigned on signup. Browser navigation now survives refresh. Deferred chart pages and SHAP loading and cached only immutable benchmark views.
- Fresh 1,470-case regression passed. SQLite, five API test groups and a temporary PostgreSQL 18.7 upgrade, rollback and copy/restore drill passed. Virtual Chrome passkey registration and sign-in passed. Local SQLite startup in one comparison took 5.54 s and 166.0 MiB at the Git baseline and 4.04 s and 163.6 MiB for the candidate. These were separate local processes. Production latency can differ.

## 30 December 2026 · Release approval checkpoint

- Final local checks passed for all 1,470 unchanged scenarios with zero percentage-point change. The risk split stayed at 262 High, 693 Medium and 515 Low. No retraining or dataset changes. The saved Chrome runner exercised all eight pages at four widths in two themes, refreshes, both plan types, CSV, virtual passkeys, workspace isolation, failed saves and network recovery.
- Backend compilation, five HTTP and configuration test groups, eight frontend request tests, lint, build and Git whitespace checks passed. The initial bundle fell from about 769 KB to 258 KB. The largest deferred chunk was 420 KB. Updating minimatch and its transitive dependency resolved the npm audit finding. Pattern checks across the eight commits and working tree found no confirmed credentials. Nothing was staged.
- Render logged startup completion at 17:33:09 IST following the public 502s. Recovery timing supports a cold-start explanation. The new release still needs live checks. The separate Streamlit Windows library block remains open.
- Local PostgreSQL tests verified pre-upgrade and post-upgrade copies, record preservation and migration rollback. No hosted backup was created. The Neon connection inspected was read-only. The backup and migration gates are in [Roadmap section 5](ROADMAP.md#5-protect-data-and-publish-one-coordinated-release).
- The candidate requires `RETAINAI_DATABASE_URL` on Render to keep the upgraded database separate from older code. The existing Blueprint and cloud settings are untouched. Reconcile the key after approval and before the release commit. No commit, push, deployment or production write occurred.

## 30 December 2026 · Production release

- With owner approval, released the API on Render from `d35f5b8` and then the matching dashboard on Vercel from `74aad90`. Both came from GitHub main. Kept automatic deployments enabled and held the new UI until the API passed its live checks. The old dashboard briefly could not read protected records. All hosting stayed on the existing free plans.
- Created the Neon backup branch `retainai-backup-20261230` from the original `production` branch. Verified a restore on `retainai-live-v2` against the original values, IDs, counts, schema, indexes, keys and sequence state. Applied the transactional upgrade twice on the restore. Render now uses this upgraded branch through a limited runtime role and `RETAINAI_DATABASE_URL`. The old connection key was removed.
- Writes were not frozen. Source comparisons before and after switching found no drift. The two original historical records remain private and recoverable. The pre-release backup does not contain later writes. Preserve the active branch before recovery and follow [the rollback procedure](ROADMAP.md#5-protect-data-and-publish-one-coordinated-release).
- Live checks covered health, versioned record access, approved and rejected origins, benchmark counts, all department filters, risk, SHAP, recommendations, prediction, CSV history, both plan types and simulator changes and reset. The model and benchmark were unchanged from the 1,470 zero-difference comparisons.
- Isolated Chrome sessions used the public domains with local app servers stopped. Verified eight pages at four widths in both themes, refreshes, connection status, failed-read retry and offline recovery. Tested visitor separation and verified passkeys using a virtual authenticator. Confirmed private history after signing back in and removed only the fictional test rows and test credential. No test history, plans or credentials remained.
- Kept passkey sessions in memory. Refresh or an API restart requires sign-in again. Avoid storing a reusable account token in browser storage. Use only fictional data in this public demo.
- Render logs confirmed shutdown at 17:13:20 UTC and application startup completion at 17:15:31 UTC. A fresh Chrome visit at 17:14:54 UTC recovered automatically after two timed-out attempts. Health and analytics returned 200. The online dashboard showed 1,470 employees in 42.9 seconds and a warm refresh took 1.6 seconds. One natural cycle passed. No forced restart or keepalive was used.

## 31 December 2026 · RetainAI v1.1 local review

Started from a clean existing checkout at 29ca2c8 and confirmed GitHub main matched. Created local feature/retainai-v1.1. The released v1.0 targets above were left untouched. No commit, push, deployment, cloud configuration or production record change.

- Extended the existing FastAPI, React and storage paths for a private workforce, import and batch scoring, guided individual prediction, SHAP, saved scenarios, plan actions and observed follow-ups. Added three export formats, account session restoration and a 15-page dashboard in both themes. See [the file and test checkpoint](V1_1_PROGRESS.md).
- Reproduced the frozen model’s stratified 294-row test partition with 214 true negatives, 33 false positives, 23 false negatives and 24 true positives. Verified no employee ID overlap or ID/target features and checked training scaler means. These checks cannot rule out every source of bias. The 1,470-row comparisons test consistency only. Training, data, saved artifacts and Streamlit remain unchanged.
- Chrome tested 15 pages at eight widths in both themes, plus a virtual passkey, bulk import, linked plans, outcomes and recovery. All three isolated backend runners, temporary PostgreSQL migration/rollback/restore, extended workforce checks, Node, ESLint, build and dependency checks passed. No real employee information used.
- Preview uses a dedicated ignored SQLite file and loopback addresses. See README and ROADMAP for launch and future cutover. Hosted cookies and physical authenticators remain unverified. Stop at local owner review.

### 31 December 2026 · Enhanced v1.1 local review

- Added a public landing page with benchmark previews, account and recovery flows, onboarding, workspace activity and historical analytics, configurable thresholds and a checks-only CI workflow. Migration 002 keeps existing passkey ownership. Default risk boundaries and model artifacts remain unchanged.
- The local regression passed on SQLite and temporary PostgreSQL, including migrations, rollback, restore, 1,470 bulk comparisons per database and 1,470 unchanged simulations. Chrome covered the new pages in both themes, temporary mailbox recovery, virtual passkeys and existing workflows. Google tests used simulated identities.
- Left the earlier local servers running and verified [the second review](http://localhost:5174/) against a fresh local API on port 8001. Real provider credentials, hosted checks and release approval are pending. No production changes.

### 31 December 2026 · Local authentication integration

- Added private local settings, a single approved test recipient, Brevo HTTPS, optional SMTP, recovery notifications, resend controls and Google client validation. Seven targeted tests, simulated Google and mailbox Chrome flows, lint and build passed. Real Google account selection and inbox delivery still need owner verification. Only the enhanced preview was started. Production remains unchanged.

### 31 December 2026 · Final local polish

- The owner subsequently confirmed real Google sign-in and Brevo delivery. The temporary external review ended and the tunnel was stopped.
- Updated navigation, onboarding, review dates, prediction labels, plan layouts and reports. Simulator results now ignore late responses and show consistent percentage-point changes across exports.
- Focused tests, Chrome checks, lint and build passed. Both local services returned HTTP 200. SQLite integrity passed and the checked records matched the backup. Production remained unchanged.

### 31 December 2026 · Coordinated v1.1 release candidate

- Confirmed the live v1.0 database by correlating production reads with Neon table scans. Created a separate backup at 12:26:57 UTC, restored it into retainai-live-v11 and compared all original rows, schema, privileges and sequences. Migration 002 and restricted runtime checks passed on that isolated restore. The source remained writable.
- Published fe4db44 on the feature branch with Vercel Git builds held and a separate Render database variable. Linux CI passed after isolating the PostgreSQL socket in c2a3cd2.
- Froze writes to retainai-live-v2 and confirmed the source matched the restore before switching. Render serves c2a3cd2 and Vercel serves b1b02b7. Keep the source frozen. Preserve any new v1.1 writes and reconcile them before a coordinated rollback.
- Both main checks passed. Verified 18 guest routes, desktop and mobile navigation, live prediction and explanations, scenario comparisons, file downloads and the Google button. Rechecked the original history records after cutover. Interactive account verification is tracked in V1_1_PROGRESS.md.

### 31 December 2026 · Prediction dropdown correction

- Reproduced a native Chrome selection reverting between input and change in the deployed form. Moved validation updates into the same handler as value changes. The disposable Chrome test uses native keys for empty and prefilled predictions, missing-field errors, step navigation and the employee editor. Targeted Chrome, lint and build passed.

### 1 January 2027 · Startup and workspace verification

- Confirmed the deployed dropdown fix. Replaced periodic health requests with bounded, shared startup checks. Session restoration waits for readiness. A request after 15 idle minutes checks the service before sending changes. Writes never retry automatically.
- Eleven API tests passed. Chrome recovered after an 80-second simulated outage, preserved a draft after a failed request and submitted the write once. The disposable private test covered two accounts and the full fictional retention workflow. No production workspace records were created by the automation.
- Vercel deployed 84608af to retention-ai-web. Both GitHub checks passed. The separate employee-retention-ai project rejected its API URL. Keep its last deployment intact and ignore future Git builds there. Render stayed on c2a3cd2.
- Brevo confirmed delivery of registration, reset, resend and password-change messages. The owner confirmed password and physical passkey access. Google sign-in succeeded separately. The link conflict did not merge the accounts.
- Render shut down naturally at 13:26 UTC. One live browser navigation recovered in 51.015 seconds, with one workspace read and no reload. Verified the legacy project skip and the unchanged public alias after 486c3f4.

### 2 January 2027 · v1.1.1 frontend maintenance

- The live Workforce PDF opened with all 1,470 rows. The two earlier download failures could not be reproduced. Added a typed PDF, preparation status and a direct Workforce download link that reuses the generated file.
- The overview and report summaries distinguish benchmark from active private profiles. Empty workspaces offer add and import actions. Initial startup and slow in-session requests have distinct messages. Recovery timing is unchanged.
- Lint, build and focused Chrome tests passed in light and dark themes at desktop and mobile widths. Tested private actions only in disposable SQLite. No database, authentication, model, dataset or hosting changes are required.

### 2 January 2027 · v1.1.2 cleanup

- Removed the unused ReadError component, four disconnected stylesheets, three starter images and four unused Python imports. Kept active error handling, dynamically assigned chart colours and the migration confirmation.
- Corrected the duplicate report heading and the desktop Save settings alignment. Verified the affected views in isolated Chrome. The API changes require no restart or migration. Preserve v1.1.1 as the frontend rollback point.

### 2 January 2027 · Local startup experiment after v1.1.2

- A natural production wake took 47.20 seconds to visible profiles. Python launch to the server process log took 31.72 seconds. Storage readiness took another 3.59 seconds including framework startup.
- Tested concurrent spreadsheet loading during PostgreSQL readiness and direct roster serialization. The final local median for the first roster response fell from 495 to 161 ms. See V1_1_PROGRESS.md for timing boundaries and limitations. The 30-second production goal remains unverified. No release authorized.
