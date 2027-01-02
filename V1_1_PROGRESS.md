# RetainAI v1.1 · local review · 31 December 2026

**Branch** `feature/retainai-v1.1` in Employee_Retention_AI, based on 29ca2c8. The owner authorized coordinated release to the existing free services on 31 December 2026.

**Release status** [v1.1 is live](https://retention-ai-web.vercel.app/). The final handoff below supersedes earlier checkpoints. The temporary external tunnel is stopped.

## Completed stages and files

1. Verified Git state and protected main. Captured baseline on all eight original routes.
2. Added Inter and Lucide through frontend/package.json and lockfile. Shared layout in App.jsx, App.css, Kit.jsx, Charts.jsx, Fields.jsx and work.js.
3. Extended backend/database.py, workspace_schema.py, access.py, passkeys.py, main.py, history.py, retention.py, scoring.py, insights.py and requirements.txt. Updated frontend/src/api.js, main.jsx and WorkspaceDialog.jsx. Existing challenges stay in memory, expiring session digests persist.
4. Added workforce.py, sheets.py, Employees.jsx and ImportPage.jsx. Owner checks, validation, data limits, batched writes, transient processing counts, optional snapshots and exports.
5. Added Overview.jsx and upgraded EmployeeAnalyticsPage.jsx and RiskAnalyticsPage.jsx for the selected workforce.
6. Extracted Predictions.jsx and extended ModelInsightsPage.jsx and WhatIfSimulatorPage.jsx. Added followups.py for scenarios and outcomes.
7. Added evaluation.py and Performance.jsx for frozen model evaluation. Held-out F1 0.461538 and AUC 0.800413 match saved results.
8. Updated RetentionPlansPage.jsx and added PlanForm.jsx and Outcomes.jsx for list, board, actions and reviews.
9. Extended PredictionHistoryPage.jsx and added Reports.jsx. Filtered selection, confirmed deletion and CSV, Excel and PDF.
10. Responsive themes, navigation, dialogs, local font, keyboard search, retry controls and chart downloads. Standalone v1.0 page CSS files remain unused.
11. Updated tests/run_browser.py, browser_check.cjs and test_retention_plans.py. Added tests/visual.cjs and workforce_checks.py. Corrected readiness order, font entry point, UI test selectors and batch request bound during integration.
12. Added backend/local_preview.py. Review storage is ignored test-results/preview/v11-review.sqlite3. Local API at localhost:8000, Vite at localhost:5173. Updated AGENTS.md, README.md, PROJECT_HISTORY.md and ROADMAP.md.

## Verified locally

- Backend and tests compilation, pip check, installed frontend dependency tree, eight Node request tests, ESLint, Vite production build and Git whitespace checks passed.
- Isolated consistency runner passed 1,470 unchanged simulations with zero unexpected difference and risk counts 262 High, 693 Medium and 515 Low. No changes to data, models, original app, training code or saved reports.
- Five workspace HTTP test groups passed. SQLite and disposable loopback PostgreSQL passed fresh and legacy migration, repeat runs, rollback, ownership, concurrent plan retries, lifecycle, validation, workbook rejection, 1,470 CSV imports, all batch score comparisons, archived links, outcomes, session module reload and revocation. PostgreSQL copy/restore matched all application tables. The optional pypdf check ran with the PostgreSQL harness and parsed multiple pages.
- Chrome workflows passed manual prediction and plan, benchmark plan, all statuses at 1440/390/320, virtual passkey, Excel upload, batch history, risk, SHAP, three scenarios and limit, saved scenario after reload, editing a long fictional name, archive/restore, outcome, PDF and CSV, workspace separation, sign-out, login, offline/reconnect and independent retry after failed history and SHAP.
- Chrome layout sweep checked 15 pages × two themes × eight widths. See ignored test-results/before and test-results/after. The sweep used benchmark and empty states. Separate interaction tests covered populated records. Local preview check exercised keyboard search, back/forward and refresh with loopback-only requests.

## Review boundaries

No physical passkey, hosted cross-site cookie, cloud latency, full accessibility audit, production migration or deployment checks. Workload tests used synthetic and benchmark data. Browser pagination and limited recent activity feeds are for demonstration scale. Check README limits. Additional approval is required for any release. Follow the backup, migration, verification and rollback plan in ROADMAP.md. Include the new files when preparing a future reviewed change set.

## 31 December · Incremental review enhancements

Confirmed existing feature branch and uncommitted checkpoint. Installed argon2-cffi, google-auth and email-validator. Added migration 002, account parent keys, activity feed and snapshot queries. Google and mail settings absent. Next complete authentication, policy integration and UI, then test both disposable databases.

Added email codes, password and Google handlers, account linking, revocation, request limits, activity writes and workspace policies across scoring, SHAP, simulation, history and plans. API import/OpenAPI succeeded. Next exercise isolated auth and threshold tests and integrate public and dashboard pages.

Targeted tests/test_review.py passed 4 cases. Connected landing, sign-in, registration, recovery, method management, guest entry, onboarding, guide, activity, trends and threshold settings. Added checks-only GitHub Actions workflow. Next capture demo previews and verify new interfaces with Chrome, then integrated regression.

Chrome checked 9 screens at 360 and 1440 in both themes, onboarding and policy persistence. Captured benchmark previews as frontend/public/overview-{dark,light}.png. Consolidated regression started for the new schema, auth, activity and thresholds including synthetic email delivery. Next resolve any failures, update rollout notes and start isolated preview.

Integrated verification passed. Four review tests, five workspace tests, 1,470 unchanged simulation checks, SQLite and temporary PostgreSQL with 1,470 imports and bulk comparisons each, custom bands, isolation, migration rollback, PostgreSQL restore and PDF parsing passed. Eight Node checks, pip check, compilation, ESLint, production build, Chrome workflows including the temporary mailbox, and all 36 review layouts passed. Next back up the dedicated preview, start localhost and verify the running UI. No hosted tests or changes.

**Final local checkpoint** The original preview on ports 5173 and 8000 still used the older API. Left those processes and their SQLite file untouched. Started the enhanced UI on localhost:5174 with a separate Vite cache and the API on localhost:8001 using backend.local_preview --additional and ignored test-results/preview/v11-additional.sqlite3. Both endpoints returned 200. Chrome reached Explore Demo and 1,470 profiles with zero external requests or page errors. Checked the launcher syntax, Vite config lint and production build after the port change. Updated README, ROADMAP and PROJECT_HISTORY.

Guest and passkeys are available. Real Google and email flows need GOOGLE_CLIENT_ID with approved JavaScript origins and consent, plus SMTP_HOST, SMTP_USER, SMTP_PASSWORD and SMTP_FROM with allowed outbound delivery. See README for ports and setup. No real provider, physical passkey, hosted CI or deployment checks. Existing models, datasets and Streamlit are unchanged. Next action is owner review at http://localhost:5174/ and explicit approval before any release. No need to repeat the regression for this checkpoint.


## Local Google and Brevo integration · 31 December 2026


Created the ignored backend/.env.local without overwriting existing files. Verified the example is visible and the private file ignored. Owner supplies provider values and confirms the single allowed local inbox in that file. Next implement delivery and authentication protections.


Implemented backend/auth_mail.py, local review-only settings, Google client and nonce binding, bounded verification, Brevo HTTPS, opt-in SMTP, plain and HTML mail, keyed one-time code digests, resend cooldown and reset notices. Python compilation passed. No provider values detected yet. Next wire forms, email routes and targeted tests.


Connected verification and reset links, existing code entry, resend countdown, generic service warnings and bounded Google SDK loading. ESLint and production build passed. Next check the isolated authentication scenario and provider handling.


Seven targeted Python tests passed including signed Google fixtures with simulated public keys, session isolation, invalid claims, logout, resend, expiry, failure cleanup, transport errors and SMTP selection. Chrome FLOW=email passed the guest, registration, both email links, reload, passkey linking, revoke, reset and login path with a synthetic inbox. Next launch only ports 5174 and 8001 and check local readiness. No real email or login yet.


Google Chrome fixture passed registration, login and revocation. Public client ID filtering passed its focused test. Both enhanced preview services responded on 5174 and 8001 after the dedicated SQLite backup and final API refresh. The provider endpoint reported both unconfigured. Next manually fill backend/.env.local and reload without restarting. Register with the approved inbox, verify the code, link Google from My Account if using the same address, then sign out and sign in with Google. Check real reset, resend and confirmation email. No real messages, external account tests or production changes performed.


Live verification on localhost:5174 and 8001. Owner confirmed receipt and completed email verification. Google initially rejected the suppressed origin. Scoped the referrer policy to the Google control in Auth.jsx, verified the real Google button changed from HTTP 400 to 200 and checked the changed file with ESLint. Confirmed Google linking, logout and fresh Google login to the same verified private workspace via local security events. Next confirm recovery delivery, resend and reset notice only. No hosted app changes.


Real recovery verification complete. The owner confirmed receipt of the recovery, replacement code and password-change messages at the approved inbox. Local storage confirmed the completed reset, revoked session, consumed challenge and preserved Google link. The resend was confirmed by inbox receipt. No credentials or identifiers recorded. Stop at local review.


## Final polish · UI and functional review


External review tunnel and isolated server stopped using Stop-Review.ps1. Browser-local review dates, simulator display and stale-result handling, forms, profiles, navigation, onboarding, analytics, retention and exports are implemented. Six presentation unit tests, lint, build, new disposable Chrome polish flows and four layout combinations (360/1440, both themes) passed. Parsed CSV, Excel and PDF scores matched. Remaining work is wrapping long plan names, reviewing related presentation details, verifying only affected changes and loading the new API metadata on localhost:8001.


Long plan names now use a dedicated full-width row. Updated My Account labels, report group definitions, outcome exports and percentage-point labels. Fixed a timezone label cached at module load after a focused test exposed it. Affected date/PDF checks, ESLint and production build passed. Final browser subset in progress. Both local ports were idle on resume, so use the additional launcher after checking the dedicated SQLite backup.


31 December 2026 · Final local review ready. Chrome confirmed the 30-field prediction payload, preserved form inputs, delayed simulator response handling and the revised plan headers, reports and account layouts at 360 and 1440 px in both themes. CSV, Excel and PDF scenario changes agreed. Localhost ports 5174 and 8001 returned HTTP 200. SQLite integrity passed and checked tables matched the pre-polish backup. The external review port and tunnel are closed. Personal review only. No release actions taken.

## Coordinated release · 31 December 2026

Preflight. GitHub main matches 29ca2c8, feature and v1.1 tag absent. Rollback pair Render d35f5b8 (dep-dcqje4u1egvs73cadcj0, Free, main on commit, single worker) and Vercel 74aad90 (dpl_33XS78XLRLqiHU9F8bbAmxDFP51J, Hobby, main). Neon Free has 3 of 10 branches. Confirm the Render endpoint privately before copying retainai-live-v2. Preserve both older branches. No deployment yet.

Source verified by matching three HTTPS history reads from the production Render API to an increase of exactly three scans on retainai-live-v2. Backup retainai-v11-backup-20261231 (br-holy-lab-brxcgxyy, 2026-12-31 12:26:57 UTC) has no compute. Restored from that backup into retainai-live-v11 (br-dark-glade-brn4ca14). Source remains live. Require exact comparisons before migration and again under the cutover write freeze. Pre-stage scan found no secret matches in 74 files or 35 build artifacts.

The isolated restore matched source rows and ownership by ordered full-row hashes, 33 columns, indexes, constraints, grants and both sequence states. Two history records, zero plans or passkeys. Ran the PostgreSQL statements generated by backend.database.migrate against the verified schema through a Neon transaction with start and end guards. Migration 002 passed on the restore alone. Rechecked original rows, keys, sequences and schema subset after migration. No source changes.

The new restricted role retainai_v11_runtime has rights to 14 workflow tables and read-only migration metadata. The inherited v1.0 role cannot access any v1.1 table on the restore. Render Python 3.14.10. Added the version-specific database key and verified fail-closed startup selection. Render remains on main. frontend/vercel.json temporarily holds Git deployments until the new backend passes readiness. Restore normal Vercel Git settings in the frontend activation commit with [skip render]. Private setup pending in Render via Save only. Automatic approval review denied direct credential transfer. Confirm Google origin and Brevo plan before live checks. No write freeze or production cutover yet.

Feature branch pushed to GitHub at fe4db441022aaa492a41b75ca406966f636e7b0f after staged whitespace and inventory checks. RetainAI checks run 52965314577 started. GitHub main still at the original release. Source has nine DML grants to the v1.0 runtime across three tables. Verify writer drain, temporarily revoke only these grants and compare final records again immediately before main cutover. Restore the grants only for a reconciled rollback to the original release.

The first hosted run passed the dashboard and Python tests but pg_ctl could not start the disposable Linux cluster. Added a private POSIX socket directory in the test harness only. Pushed c2a3cd20cf87062669621dd0b2d0931af8ec23c9 on feature/retainai-v1.1. Check GitHub Actions run 52965658542. No Vercel deployment for the release commit.

GitHub Actions run 52965658542 passed both jobs, including PostgreSQL restore. No Vercel build for either feature SHA. Render still serves d35f5b8, with Google and Brevo keys saved and RETAINAI_V11_DATABASE_URL pending. Live route check prepared in ignored test-results/v11-release-routes.cjs, syntax checked only. Use NODE_PATH per README after Vercel activation. No production writes or emails sent.

Verified remote main 29ca2c8 and remote feature c2a3cd2. Only PROJECT_HISTORY.md, ROADMAP.md and this checkpoint have follow-up local changes. Prepared ignored test-results/v11-live-work.cjs for one-shot isolated live workflows after deployment with a hashed owner marker for safe cleanup. Syntax checked only. No release tag, live v1.1 tests, or production freeze yet. Resume with Render secret confirmation, Google origin and Brevo status. Keep v1.0 online until the private settings are complete.

Owner confirmed the v1.0 Render endpoint and frontend URL match, saved the Google and Brevo variables without deployment, and authorized the production origin in the External Google app (Testing). Render key inventory still lacks RETAINAI_V11_DATABASE_URL. Do not change the original key. Brevo plan and quota remain unverified.

Cutover · Owner saved RETAINAI_V11_DATABASE_URL. Confirmed all seven expected Render keys. Rechecked source and restore. Froze v1.0 writes by revoking only INSERT, UPDATE, DELETE on prediction_history, retention_plans and passkeys from retainai_runtime on retainai-live-v2 under a table lock. Final source and restore records, sequences, constraints and IDs matched. Fast-forwarded GitHub main to c2a3cd2. Keep v1.0 frozen after switch. For a failed cutover preserve and reconcile all new writes before restoring the previous pair and these nine grants.

Render deployment dep-dcr4u2mi0phs73ett9bg live at c2a3cd2. Verified public API version 1.1, docs, production CORS, auth settings, anonymous rejection, isolated guest history and plans, benchmark and analytics. Restored Vercel Git publishing and pushed b1b02b7 on main with [skip render]. Await production alias verification.

Production alias dpl_42NQwZno3acaaJTEkBXbfqzYzu7V now serves b1b02b7. Both main GitHub Actions runs passed. New clean Chrome guest session opened 18 dashboard routes and public auth pages, switched theme across reload, checked desktop and mobile, used only hosted URLs. Live sidebar, filtered risk KPI, non-persisted scenarios, displayed rounding, stale export prevention, CSV/XLSX/PDF, prediction and explanations passed. Auto-review blocked the separate fictional workspace script before execution. No passkey test record created. Manual authentication, Brevo allowance and scoped write-test approval pending.

Post-cutover verification. Confirmed all five Neon branches ready and the original two history records unchanged. Scanned 22 deployed scripts and styles with no private configuration or local targets detected. Google sign-in button loaded with no origin or policy errors. This does not verify a completed login. Sampled Render usage peaked at 202 MiB of 512 MiB. No natural cold start observed. Await owner confirmation of production sign-in, inbox and passkeys, Brevo plan and the separate write-test decision before tagging b1b02b7.

### 31 December 2026 · Production handoff

- fa29bc8 fixed the Vercel documentation ignore rule. The docs-only build was skipped, both GitHub jobs passed and the live release stayed on b1b02b7 with Render c2a3cd2. Keep automatic deployment on main.
- Verified migration 002, validated constraints, session and passkey ownership, outcome links and the v1.0 write freeze. The private write test remains blocked, with no test workspace marker. Do not attempt it without the separate approval and cleanup safeguards. The approved inbox had no matching account at the check. Interactive login, delivery and Brevo plan remain unconfirmed.
- Natural idle startup produced HTTP 200 after about 58 seconds. The browser missed the 125-second dashboard readiness deadline and the first warm check also timed out. A subsequent clean warm load showed four overview cards within five seconds. Automatic cold recovery remains unverified. Preserve the deployed build and existing backup.

The owner confirmed Brevo Free with remaining credits. Inbox delivery and interactive sign-in still need confirmation. Native selection in Predictions reverted to its old value on b1b02b7. The shared Fields.jsx fix passed lint, build and the isolated Chrome test with FLOW=polish and FIELDS_ONLY=1. Publish the frontend correction with Render skipped and verify on the public Predictions route without saving a prediction.

## 1 January 2027 · Final verification

Dropdown correction 34662ec passed live native input checks. Replaced periodic health polling with shared startup and concurrent GET handling, capped backoff and explicit connection feedback. Private session resume waits for readiness. Ten API tests, lint, build and disposable Chrome recovery passed, including 80 seconds of gateway failures and an unchanged draft after a failed prediction request.

FLOW=private passed in isolated Chrome on disposable SQLite, covering two private accounts, editing, CSV import, bulk scoring, history, thresholds, saved scenarios, plans, outcomes, file exports, revocation and session refresh. No production write script ran. Owner confirmed physical passkey and email access. Approved workspace shows verified email, a passkey and revocation. Confirm Google and reset evidence separately.

An additional idle-tab test and the final build passed. The live owner reports completing the reset and Google steps. At the first follow-up, the approved workspace still had no password reset or Google link event. Verify these independently before marking them passed. Keep the prior write freeze and backups untouched.

Frontend release 84608af is live on the existing Vercel domain. Render stayed on c2a3cd2. GitHub Actions 53140556898 passed both jobs. Free plans confirmed. Two recovery requests returned 200 for the approved test inbox. Check delivery and session revocation before closing. Wait for natural Render idleness without sending requests or polling the site.

Brevo delivered one verification email, two password recovery emails and one change notice to the approved inbox. Owner confirmed receipt, newest-code reset, password and physical passkey sign-in. Approved workspace audit confirmed password reset, revocation and subsequent login. Production Google login and logout succeeded separately. Two attempted links returned conflict and the approved account remained unlinked. No identity transfer or account merge was performed.

The owner chose to keep the Google workspace separate. Google login and logout succeeded, and the owner reported a successful refresh. Same-account Google linking was declined by the service. No merging is authorized. Vercel 84608af failure isolated to employee-retention-ai, whose API URL failed the build guard. The live retention-ai-web project built successfully. The owner authorized skipping only that other project by exact ID. Tested the rule on the release revision. Verify the next marked documentation commit cancels without moving the public alias.

At 13:10 UTC the first live idle window was interrupted by periodic root requests. The local outage test is verified. Do not infer a genuine cold start from elapsed time alone. Confirm Render startup and browser recovery together.

### Final v1.1 handoff · 1 January 2027

The recurring traffic stopped. Render logged shutdown at 13:26:01 UTC and startup completion at 13:28:46 UTC. A single clean Chrome visit to the production dashboard showed the startup notice and 1,470 benchmark profiles after 51.015 seconds. Two health attempts, one workspace GET, no reload, no local requests and no page errors. The separate 80-second recovery check was simulated.

Release v1.1 uses Vercel 84608af and Render c2a3cd2. The 486c3f4 rule change skipped the marked commit as expected. The canonical domain remained on its working build. The API URL guard still applies. Keep Google and email workspaces separate, retain the existing backups and keep v1.0 writes frozen. Private workflow verification used disposable SQLite. No production cleanup is required.

### Workforce maintenance · 2 January 2027

The original production export returned HTTP 200 and downloaded in 15.6 seconds. Its 82 pages matched all 1,470 requested rows. The available export logs show HTTP 200 responses. They cannot establish why two external downloads failed.

The v1.1.1 frontend sets the PDF content type and shows preparation feedback. Workforce keeps a direct download link for the generated file while the report is current. A blocked automatic download recovered with one export request. No server, schema or data changes. The existing v1.1 tag remains the rollback point.

Targeted local checks passed on the production build. Run `tests/run_browser.py` with `FLOW=maintenance` for disposable Chrome coverage, then `python tests/check_workforce_pdf.py test-results/maintenance/local.pdf` with pypdf available. Both themes passed at 360 and 1440 pixels. Each of 82 pages had a numbered footer, repeated column headings and complete rows. All 8,820 fields matched the request. Keep generated files out of Git.

### v1.1.2 cleanup · 2 January 2027

Starting point is v1.1.1 at b7fcfa2. Removed eight unreferenced frontend files and four unused Python imports. The report card now says “Performance metrics” under “Model evaluation”. Export titles and filenames are unchanged. The workspace label field and save button align on desktop.

Verified the isolated production build at 360 and 1440 pixels in both themes, including a screenshot comparison. Lint, six presentation checks, asset resolution, backend compilation and the disposable API input contract passed. The production build used a separate output folder. Keep Render on c2a3cd2 because all backend edits are import removals. No database steps. The annotated release tag records deployment verification.

### Cold-start investigation · 2 January 2027 · local only

Baseline is main 4bb0a40 and the unchanged Render service on c2a3cd2. Render logged natural shutdown at 08:51:30 UTC. A clean read-only Chrome visit began at 08:52:35.582 UTC. One health request succeeded without refresh. The dashboard showed 1,470 profiles at 08:53:22.782 UTC, 47.20 seconds after navigation. The earlier 51.015-second visit was also before these edits.

| Observed phase | Seconds |
| --- | ---: |
| Navigation to first API request | 1.12 |
| Request to Render logging the start command | 4.38 |
| Python command to Uvicorn server process log | 31.72 |
| Application startup including storage readiness | 3.59 |
| Ready to health response in Chrome | 4.11 |
| Health response to visible profiles | 2.28 |

Client and server timestamps approximate the network and routing intervals. The logs do not separately identify pure infrastructure wake time, CPU scheduling or Neon wake time. Three other January 2 boots took 29.12–30.11 seconds before the server process log and 2.37–2.75 seconds for application startup.

An isolated Python import trace attributed about 2.98 of 5.13 seconds to the scoring module including pandas, NumPy and scikit-learn dependencies. This local trace is not a Render per-module measurement. The model is 8,698 bytes and the dataset is 265,071 bytes. Both still load once before readiness. SHAP already loads on demand and caches its explainer. Thread limits and parallel model imports showed no reliable benefit. Kept the original model pipeline, training artifacts, database checks, retry rules and normal sleep behavior.

The local candidate loads the spreadsheet engine alongside PostgreSQL readiness. Both complete before serving. SQLite keeps sequential initialization. A declared workspace response type enables direct FastAPI serialization. The parsed demo payload matched the original after excluding the per-workspace guide key. First prediction, explanation, summary and evaluation results matched. An isolated XLSX export, preview and fictional import succeeded and the second private workspace stayed empty.

Final local medians from three interleaved fresh Uvicorn processes per version, disposable SQLite and loopback HTTP. These are fresh processes on the same machine, with no attempt to flush OS caches.

| Measurement | v1.1.2 | Local candidate |
| --- | ---: | ---: |
| Process launch to Uvicorn ready | 8.658 s | 8.158 s |
| Launch through first health and checked roster payload | 9.356 s | 8.652 s |
| First GET /api/work | 495 ms | 161 ms |
| Second GET /api/work | 387 ms | 47 ms |
| First prediction | 45 ms | 43 ms |
| First small XLSX export | 46 ms | 50 ms |

The readiness ranges overlapped. The clearest repeatable gain was roster serialization. Earlier parallel SQLite trials were inconsistent, so concurrency is limited to networked storage. With a simulated 2.5-second storage wait, the final initialization phase took 2.859 seconds sequentially and 2.503 seconds concurrently. This simulation excludes the earlier Python imports. Three startup tests covered the readiness barrier, storage retry failures and the local dependency failure path. No live PostgreSQL connection was used for the local trials.

No commit, push, deployment, hosting change or keep-alive. Production is unchanged. The 30-second goal is not demonstrated. After explicit approval and a backend release, measure one natural cold visit again with the same browser and log boundaries. Do not restart the service for testing.
