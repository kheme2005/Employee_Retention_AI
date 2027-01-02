# Employee Retention AI · release roadmap

## Local v1.1 review

31 December 2026 · The v1.0 release record follows this section. [Review progress](V1_1_PROGRESS.md) tracks checks and current limitations.

- [x] Extend the existing React and FastAPI dashboard on the local feature branch, preserving both model artifacts and the Streamlit application.
- [x] Exercise SQLite and a disposable PostgreSQL cluster, including repeat upgrades, rollback, restore, isolation, imports, bulk predictions and retention outcomes.
- [x] Inspect the 15 routes in Chrome across both themes and the eight requested viewport widths. Verify a private workflow with a virtual authenticator.
- [x] Start and check the isolated v1.1 localhost preview.
- [x] Add landing and account pages, onboarding, activity, historical analytics, workspace thresholds and a checks-only workflow. Verify the 36 new layouts, virtual passkey linking, temporary mailbox recovery, simulated Google identity and disposable migration 002.
- [x] Verify signed Google test tokens, local Brevo delivery controls and isolated recovery with synthetic messages.
- [x] Verify real Google sign-in and Brevo registration, resend and password recovery locally.
- [x] Complete dashboard polish and targeted Chrome checks in both themes at 360 and 1440 pixels.
- [x] Hosted CI passed dashboard and API jobs, including PostgreSQL migration and restore, on c2a3cd2.
- [x] Owner confirmed physical passkey and email access. Verified registration and revocation events for the approved test workspace.
- [x] Owner authorized the coordinated release. Restored and verified the fresh backup and migrated only the isolated v1.1 target.
- [x] Verified hosted backup, restore, migration and CORS. Released the backend first and verified all 18 dashboard routes on the production domain.
- [x] Verified production registration, email resend, reset, session revocation, password login and physical passkey access. Google sign-in succeeded separately. The owner chose to preserve separate workspaces after the link conflict.
- [x] Verify native dropdown selections and validation in Predictions and the employee editor in isolated Chrome.
- [x] Verify bounded recovery, idle request behavior and draft preservation locally. Exercise isolated private workflows across two workspaces.
- [x] Confirm a real Render shutdown and automatic production dashboard recovery in one visit. Confirm the separate legacy Vercel project skips Git builds.

### v1.1.1 maintenance · 2 January 2027

- [x] Verify all 1,470 benchmark rows, PDF pagination and a user-initiated download after blocking automatic download.
- [x] Check benchmark and private profile labels, empty workspace actions, filtered results and startup feedback in isolated Chrome.

### v1.1.2 cleanup · 2 January 2027

- [x] Verify unused references before removal and confirm the build still contains all runtime assets.
- [x] Compare Reports & Exports and Workspace Settings in both themes on desktop and mobile. Verify the backend import cleanup against disposable storage.

### Startup timing after v1.1.2 · Local only

- [x] Correlate a natural cold visit with Render startup logs and compare the local candidate against v1.1.2 using disposable storage.
- [ ] After explicit release approval and deployment, measure a natural cold visit with the candidate. The target is approximately 30 seconds to visible profiles. Preserve normal idle sleep.

### Future release and rollback

1. Check Git revisions, host targets, Neon project and exact active branch ID again. The active branch is `retainai-live-v11`. Keep `retainai-live-v2` frozen for v1.0 rollback and preserve the original `production` branch. Confirm the accepted change set includes untracked modules, lockfile and requirements. Keep automatic release triggers in mind.
2. After approval, plan a write freeze, capture pre-cutover counts, IDs, ownership and schema, back up the active database and verify a restore on an isolated candidate. Avoid losing writes during cutover. Keep the old serving target and revision pair available for rollback.
3. Only on the explicitly verified candidate, use a direct nonpooled PostgreSQL connection in DATABASE_URL outside Render and run `python -m backend.database --apply`. This transaction upgrades history and plans and adds people, imports, batches, scenarios, outcomes, preferences and login_sessions. Migration 002 preserves passkey workspace IDs when introducing account identities and adds verification challenges, activity, thresholds and the saved medium boundary. Check constraints, indexes, row preservation, schema readiness and repeatability. Hosted startup remains read-only. Test read and write isolation on synthetic accounts.
4. Point the single-worker Render candidate at its verified RETAINAI_V11_DATABASE_URL. Reserve RETAINAI_DATABASE_URL for v1.0. Keep exact FRONTEND_URL origins, no legacy key and HTTPS. Check health and versioned routes before the matching Vercel release. Verify VITE_API_URL, passkey RP origins, cookie-blocked sign-in fallback, browser recovery and downloads. Resume writes after verification.
5. On failure pause writes, preserve the failed target for reconciliation and restore the prior frontend, backend and matching old database connection together. Verify ownership and totals before reopening. Reconcile any accepted post-cutover writes before switching databases. Never attach unscoped code to upgraded storage. No destructive down migration is provided.

**Checkpoint · 30 December 2026**

**Goal** A visitor can open [RetainAI](https://retention-ai-web.vercel.app/) with VS Code closed, wait through a sleeping backend, explore the benchmark, score a sample employee, review history, manage both kinds of plans and run a hypothetical comparison.

**v1.0 historical checkpoint** Released on 30 December 2026. Render runs `d35f5b8` and Vercel runs `74aad90`. The latter contains the same backend. The active Neon branch is `retainai-live-v2`. The original `production` branch and `retainai-backup-20261230` retain pre-release data. Use only fictional data on the public site.

Checked boxes describe evidence at the checkpoint. Open boxes require verification or implementation. A test from an earlier build is not a pass for the next release.

## Baseline already achieved

- [x] Load and analyze IBM HR data, add four engineered inputs, compare classifiers and save model evaluation results.
- [x] Build the original Streamlit application with explanations, recommendations, history and CSV downloads.
- [x] Build the React/Vite dashboard, FastAPI prediction and analytics routes, sample and clear controls, and prediction history.
- [x] Add global and individual SHAP insights, risk analytics, ranked actions and dataset retention-plan management.
- [x] Deploy the frontend to Vercel and backend to Render at `124a877`. Verify the two expected tables on Neon.
- [x] Confirm local manual plan creation, viewing, status persistence and deletion with the owner.
- [x] Observe the hosted API recovering from sleep and the public analytics, history and plans pages loading on 30 December.
- [x] Reconciled local additions after `124a877`. Manual plans and the simulator passed local release checks.
- [ ] Confirm reliability across repeated cold starts. One natural recovery passed on the new version. The earlier 502 cause remains unconfirmed.

## 1. Reconcile local work with GitHub

Run these read-only commands in the existing project root. The owner does not need to start the app for this step.

```powershell
git rev-parse --show-toplevel
git status --short --branch
git branch -vv
git log -1 --oneline
git ls-remote origin refs/heads/main
git diff --stat
git diff --cached --stat
git ls-files --others --exclude-standard
```

- [x] Separate untracked, modified, staged and committed-but-unpushed work. Compare with current remote `main`. If the remote moved, inspect both sides before integrating anything.
- [x] Locate the simulator component and styling, navigation, prediction-to-plan handler, manual API route, request schema, table initialization and any migrations. Check frontend and backend together.
- [x] Locate any remaining debug alerts in `handleCreateRetentionPlan`. No temporary alerts found. During future edits remove only the temporary “button clicked” and “validation passed” messages during authorized edits. Preserve useful validation, confirmation and error feedback.
- [x] Review the diff for credentials, local databases, generated output and unexpected model or data changes. Preserve original artifacts and unrelated edits.

**Exit check** Produce one short inventory covering local-only features, missing pieces, affected files and proposed changes. Do not use `git pull`, reset or checkout to replace the local working tree during discovery.

## 2. Verify feature and storage compatibility

Use disposable SQLite and an isolated PostgreSQL test database or authorized test branch. The API upgrades SQLite during startup. PostgreSQL requires an explicit migration and fails closed on an old schema. Verify the target before starting a server or running migrations.

- [x] **Manual plan identity.** A manual employee number is null. Dataset numbers remain positive. Tested transactional upgrades and rollback in disposable SQLite and PostgreSQL 18, plus preservation on an in-memory copy of local SQLite.
- [x] **Manual creation.** Verified local OpenAPI, server recommendation validation, duplicate protection with concurrent requests, and both creation flows in Chrome. The optional request ID protects retries of the same draft while the plan exists.
- [x] **Plan management.** Verified status changes, counts, source and status filtering, date and note edits, reload and deletion on test data. Run `.\.venv\Scripts\python.exe -m unittest discover -s tests -p test_retention_plans.py` for isolated SQLite. For a temporary PostgreSQL cluster, run `.\.venv\Scripts\python.exe tests/test_retention_plans.py --postgres-bin <path-to-postgresql-bin>` with a working psycopg driver. The tests create their own database.
- [x] **History compatibility in the browser.** Load a record with no input snapshot and a newer record with full inputs. Missing details should leave older records readable. Never reconstruct missing data from an unrelated benchmark employee.
- [x] **Simulator.** Chrome exercised selection, unchanged and modified scenarios and reset. The separate `/api/simulator` routes passed benchmark risk and no-write checks.
- [x] **Prediction parity.** Rebuilt all four derived features for 1,470 employees. Training and inference now use zero for undefined ratios. All unchanged simulation calls returned zero percentage-point change and matched the model decisions and risk bands. No history or plans were created by simulations.
- [x] **Thresholds.** Passed 0.2999, 0.3000, 0.5999 and 0.6000 plus values just below both cutoffs that round up for display. Verified class 1 and the 262 High, 693 Medium, 515 Low split.
- [x] **Local API checks.** Verified a changed overtime scenario, rejection of invalid inputs, sample SHAP results, history with and without a snapshot, and manual plan scores in temporary SQLite. Run `.\.venv\Scripts\python.exe -m unittest discover -s tests -p test_prediction_consistency.py` from the root to repeat. See the separate browser and PostgreSQL checks above.

**Exit check** Existing and freshly created schemas support both plan types. No data is lost. The same valid inputs lead to the same model features and scores across pages.

## 3. Resolve intermittent availability

Start with evidence. Keep the existing Uvicorn binding and health path unless a current failure shows why either needs to change.

1. With local servers stopped, open the public frontend after a natural idle period. Start with Employee Analytics so the UI itself makes the first API request. Record time, timezone, request URL, status, response time and any Render request ID.
2. Compare [API root](https://employee-retention-ai-api.onrender.com/), [Swagger](https://employee-retention-ai-api.onrender.com/docs) and [analytics](https://employee-retention-ai-api.onrender.com/api/analytics?department=All) with the dashboard result. Check for expected JSON or rendered documentation. A loading page alone is insufficient.
3. Match the same time window in [Render](https://dashboard.render.com/web/srv-dcntkg6q1p3s73bjhp2g). Check events, startup messages, failed health checks, instance availability and memory if available. Empty metrics are inconclusive.
4. If Render responds but the UI fails, inspect the browser's actual request destination and CORS response. Verify Vercel project `retention-ai-web`, production `VITE_API_URL`, and Render `FRONTEND_URL`. Rebuild the frontend only when an authorized configuration change requires it.
5. If Render itself fails, investigate before redeploying. Hosted revision `124a877` loads the dataset and model twice. The local API shares them through `backend/scoring.py` and verifies PostgreSQL readiness in `backend/database.py`. Measure timing and memory before attributing failures to these paths. If no process starts, preserve the timestamp and request ID for hosting support.

- [x] Show a clear waking-up state, a bounded timeout and a visible retry option. Retry transient read requests with a delay and limit. Avoid automatic duplicate writes or silently treating errors as empty results.
- [x] Chrome recovered from simulated cold-start HTML and 502 responses and passed warm reload and offline checks. Two read-only visits using the local build with the live API succeeded. Public GET checks separately observed recovery about 49 seconds after a 502. See the history for request IDs.
- [x] Full frontend lint and build passed. Run `node --test tests/api.test.js` from `frontend` for eight request tests. A failed history save keeps the score visible. Retrying recommendations does not resubmit history.
- [x] After release, verified one natural Render shutdown and restart with a fresh Chrome session on the public dashboard. It retried automatically and displayed all 1,470 employees in 42.9 seconds. Warm refresh took 1.6 seconds.
- [ ] Compare future natural wake-ups with this first release observation and investigate any recurring 502s.

**Exit check** A user can reach a working dashboard after sleep or receive a clear recoverable error. A single warm success does not close the incident.

## 4. Local release checks

- [x] On 30 December 2026 the local dashboard on main plus uncommitted changes passed the workflows below. All 1,470 unchanged comparisons returned zero change. Disposable SQLite and PostgreSQL 18.7 passed compatibility checks.
- [x] Tested eight pages in light and dark themes at 1440, 820, 390 and 320 pixels in isolated Chrome. Rechecked affected pages after layout fixes. Verified offline recovery and failed saves.
- [x] Verified input rejection, response privacy, browser isolation, legacy record protection and bulk confirmation. Repeat the local HTTP checks with `.\.venv\Scripts\python.exe -m unittest discover -s tests -p test_workspace_api.py`.
- [x] Backend compilation, frontend lint, production build and all eight request tests passed. Page splitting cleared the bundle warning. The follow-up npm audit reported zero findings.
- [ ] Verify the separate Streamlit model and startup in a compatible environment where the required library is approved. Standalone history passed on old and upgraded SQLite schemas. See [the history](PROJECT_HISTORY.md) for the Windows limitation.

Run the checks from [AGENTS.md](AGENTS.md). Record the Git revision, local changes, database type and result. Use the following cases on isolated test data.

| Area | Test | Passing result |
|---|---|---|
| Overview and analytics | Select All, Sales, HR and R&D | Counts 1,470, 446, 63 and 961. Charts follow the filter |
| Predictions | Load sample, score, clear, submit invalid fields | Valid result with 60% threshold. Clear removes stale output. Invalid input is explained |
| History | Save once, refresh, search, filter, export CSV | Exactly one matching new record, readable after refresh, export respects the displayed selection |
| History failure | Simulate a failed save after a successful score | Score stays accessible and the save failure is clear |
| Risk | Check totals, sorting and boundary cases | Bands sum to 1,470. Reference split 262 high, 693 medium, 515 low for unchanged artifacts |
| Insights | Open global view and benchmark employee 1 | Contributions and actions render. Historical reference 78.75% high. Show an advisory explanation |
| Dataset plan | Choose suggested actions, add a date and notes, save | Correct employee, selected actions and date persist after refresh |
| Manual plan | Predict new inputs, select actions, add date and notes, save | Plan is distinguishable from dataset plans. No fake employee number or duplicate |
| Plan management | Filter Pending, In Progress and Completed, change status, reload, delete only a test plan | Status, counts and remaining plans are correct. All content scrolls into view |
| Simulator | Compare unchanged inputs, change one factor, reset | Initial difference is zero. Delta uses percentage points. Reset restores baseline and history count is unchanged |
| Layout | Check desktop, narrow viewport, light and dark themes | Navigation, date, HR notes, buttons, text and charts remain readable |
| Build | Run lint, production build, Python checks and applicable tests | No unexplained errors. Record skipped tests and reasons |

## 5. Protect data and publish one coordinated release

### Local work and pre-release checks

- [x] Checked GitHub, Render and Vercel against `124a877`. Confirmed the public HTTPS API destination, production CORS response and Neon 18 table shape. No secret values or production employee data were collected.
- [x] Verified guest separation, user-verified passkeys with Chrome's virtual authenticator, private sessions, sign-out, read-only historical recovery and versioned record requests. Keep the demo synthetic. Individual accounts do not provide enterprise HR authorization.
- [x] Tested atomic upgrade, repeated execution, failure rollback, copy and restore against an isolated PostgreSQL cluster. Verified the older schema is rejected on PostgreSQL startup. SQLite still works independently.
- [x] Verified all eight routes and refreshes, 64 layout combinations, end-to-end workflows, the saved web model and failure recovery. See [README](README.md) for commands and [history](PROJECT_HISTORY.md) for results and limitations.
- [x] Released in two code commits. The backend was pushed first and the UI was held locally until API and database checks passed.

### Production release on 30 December 2026

- [x] Owner approved the release. Confirmed free capacity, repository and service identities. Used the write-capable Neon integration.
- [x] Created a separate backup branch and restored it to a new branch. Compared original field values, IDs, indexes, schema, primary keys, counts and sequence state. Ran the transactional PostgreSQL upgrade twice only on the restore. Both legacy rows were retained.
- [x] Configured a separate runtime role and Render secret. The old backend never received the new connection through its database variable. Kept the service on the Free plan. Used staged code pushes with automatic deployments enabled. The old UI briefly lacked access to protected records during cutover. No write freeze was enforced. Source data was compared before and after switching.
- [x] Checked Render startup, model endpoints, database reads, `record_api=2`, authentication boundaries and CORS before publishing the dashboard. Both public URLs passed browser checks without local app servers.
- [x] Verified fictional records, account isolation, passkey registration, reload, login, logout, navigation, both themes, layout and network recovery. Removed only release-test records and verified zero remaining test rows. The original two records still matched.

### Next coordinated release

1. Reconfirm the live commit, project, branch and runtime configuration. Obtain approval before release actions. Keep credentials and private comparisons out of logs.
2. For schema changes, pause writes, verify the backup and restore, migrate the restored target and verify access before switching. Verify holds if automatic promotion could mix incompatible versions. Where backward compatibility permits, publish the API first and hold UI changes until it is ready.
3. Review the staged inventory, credential scan and whitespace before each commit. Verify the remote SHA. A frontend-only commit can include `[skip render]`. After verifying the preceding production deployment, a separate documentation push can include `[skip render] [skip vercel]`. The Vercel ignore script checks the subject and limits eligible changes to the five root guides and the ignore configuration itself. It always skips the separate legacy employee-retention-ai project by ID. Never use both markers for a mixed push. Verify public aliases, API readiness and compatible code revisions.
4. Verify the site after natural sleep with local servers stopped. Use only authorized synthetic workspaces for writes and verify cleanup.

### Backup and migration verification for future releases

Keep the original Neon branch frozen. Use distinct source, backup and restore identifiers. Choose a protected backup branch at the freeze point and a separate restore branch created from that backup if free capacity allows. If there is only room for one extra branch, use a private encrypted PostgreSQL archive and restore to a fresh empty target instead. Confirm the required tools, storage, permissions and cost before freezing traffic. Do not proceed without a tested restore.

1. Before copying, record the UTC freeze time and the source project, branch, endpoint and database in the private release log. Check active writers have drained. Recount both tables. The earlier count of two history rows and zero plans is historical evidence only.
2. For the archive option, use PostgreSQL 18 tools with separate preconfigured direct connections `retainai_source` and `retainai_restore`. Keep credentials outside the repository and archive outside the working tree on encrypted storage. The following instructions apply only after approval. Use a new archive path and an empty restore database. Stop on any command error.

   ```powershell
   # Set $archive to a new file path on encrypted storage before running.
   if ([string]::IsNullOrWhiteSpace($archive) -or (Test-Path -LiteralPath $archive)) {
     throw 'Choose a new private backup path'
   }
   pg_dump --dbname=service=retainai_source --format=custom --file=$archive
   if ($LASTEXITCODE -ne 0) { throw 'Backup failed' }
   pg_restore --list $archive | Out-Null
   if ($LASTEXITCODE -ne 0) { throw 'Archive unreadable' }
   pg_restore --dbname=service=retainai_restore --single-transaction --no-owner --no-privileges $archive
   if ($LASTEXITCODE -ne 0) { throw 'Restore failed' }
   ```

3. For either method, compare source and restored schema, IDs, all original column values ordered by primary key, ownership, identity sequence state and counts inside a trusted environment. Record pass or fail and aggregate counts only. Verify the restricted runtime role's grants separately, especially after an archive restore. Never print snapshots, notes, passkey data or connection strings.
4. Verify the migration shell points at the restore endpoint, never the source or backup. Confirm the host, branch and database against the private log. Run `python -m backend.database --apply` outside Render. Repeat it and run comparisons after each run. For a restore from the original 2026 schema, every original row must have `workspace_id = 'legacy'`, original dataset plan IDs must remain positive, and the new passkey table must start empty. If the source has evolved, preserve existing workspace assignments and passkeys and investigate any unexpected differences before proceeding.
5. Keep the source and verified backup intact through cutover. Provide only the upgraded endpoint to the new runtime. Retain the `RETAINAI_DATABASE_URL` declaration and `sync: false` in `render.yaml`. Supply the value through Render separately. Verify the old deployment cannot use this credential. Never place the upgraded URL in the old key on Render.

### Recovery if a check fails

- Before cutover, keep the source and copies untouched. A failed migration rolls back its transaction. Investigate on a fresh isolated copy.
- After cutover, freeze writes again and preserve the upgraded target including any new rows, workspace IDs, credentials and sequences. Prefer fixing forward. Only use an API revision that enforces ownership and understands the deployed schema. Never reconnect `124a877` to the upgraded database or publicly reopen its shared record routes.
- If data recovery is needed, restore the verified backup to another isolated target, replay the migration, reconcile later records and verify account access and counts before switching. Never overwrite the only copy, discard new records or roll back application and data independently. Keep maintenance in place if a safe revision is unavailable.

**Release is complete when** both services run the approved commit, the protected data survives cutover, the public checks pass and the dashboard works with local servers stopped.

## Record the next session

Use one entry per meaningful checkpoint. Leave uncertain items open.

```text
Date and environment
Branch and commit
Local changes still uncommitted
Changes made and why
Tests passed, failed or skipped
Vercel and Render revisions verified
Database impact and recovery plan if relevant
Next action
```
