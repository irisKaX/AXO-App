# AXO – Start here
Updated 2026-12-08. Canonical project coordination: main branch + live GitHub Issues. This summary can lag; verify the issue and branch before acting.

## Current
- Release: 0.2 Core Foundation; stable 0.1 remains separate.
- Integration branch: axo-0.2; latest integrated commit 34f1a1b.
- #2 Application Foundation: implemented on development branch; CI build, Data Bridge and native Chrome screenshot checks passed; deployment skipped; accepted by Iris on 2026-12-07; issue closed. See https://github.com/irisKaX/AXO-App/issues/2 and https://github.com/irisKaX/AXO-App/actions/runs/47805483021.
- #3 Dashboard Foundation: implemented at d58f417, CI and independent preview QA PASS, accepted by Iris on 2026-12-07 and merged via PR #7 into axo-0.2 (fbc33be); issue closed. Native Bridge not independently tested on preview. See #3 and PR #7.
- #4 Data Foundation: dac05c5; CI, independent Codex review and Dot preview QA PASS, accepted by Iris 2026-12-07 and merged via PR #8 into axo-0.2 (879c60b); issue closed. Native asset ingestion not independently verified on preview. P3 firstSeenAt nonblocking, revisit before historical reporting; variant evidence historical, URL allowlist limited; O2 identity #5, final cutover #6. See #4.
- #5 Extension Foundation: final revision 065acf6, push and PR CI PASS (48024837164, 48024843991), independent targeted Codex review PASS (https://github.com/irisKaX/AXO-App/issues/5#issuecomment-7511788954); accepted by Iris 2026-12-08, merged via PR #9 into axo-0.2 (2c1a876); issue closed. Native MV3, typed Bridge, O2 adapter, on-demand permissions and fail-closed lifecycle. Actual overlapping dialogs/full browser restart only simulated, live O2 crawl during revocation and CMS identity equivalence unverified; conservative session evidence can shorten externally granted access. See #5.
- #6 Core Integration: 2b10e00, push/PR CI PASS (48027833307, 48027848317), independent Claude review PASS (https://github.com/irisKaX/AXO-App/issues/6#issuecomment-7512331086), accepted by Iris 2026-12-08, merged via PR #10 into axo-0.2 (34f1a1b). Migration/rollback, native icon, tool parity and ZIP update verified on synthetic data. All five foundation implementations accepted; actual user data migration and stable cutover not yet performed.
- Active task: #6 final cutover preparation (Codex), authorized by Iris: add pre-export impact counts (retained/removed pages, bulk choice), targeted regression/CI, then deploy updated /next/ preview for Iris and Dot QA after accepting fix. Test real-profile export on a local working copy before cutover. DB-dependent startup is nonblocking debt; large export memory to be assessed practically. No stable release, actual migration, or 0.3 until separately approved. See https://github.com/irisKaX/AXO-App/issues/6.
- Preview: https://iriskax.github.io/AXO-App/next/#/dashboard (pin dac05c5; Dot QA PASS). Main run https://github.com/irisKaX/AXO-App/actions/runs/48006653794 completed both builds, deploy and verify-pages PASS on 8 Dec; pin unchanged. Previous intermittent deploy failures (47843919887 etc.) not proven permanently resolved; no separate browser check. Stable 0.1 remains separate in deployment, but preview shares browser origin/storage; use an isolated QA profile. No #5 preview deployed.
- Decisions: Clean Core + Migration; current basic black/white UI; native Chrome extension final target; Pages preview only; no Playground. On 8 Dec Iris approved a shared AXO Collector service and Collector Foundation first in 0.3 (see DECISIONS.md / ROADMAP.md); 0.2 scope unchanged, 0.3 not authorized to start.
- No fixed working hours. Resume from issue status, not from a schedule.

## Start a session
Read AGENTS.md, this file on main and the assigned issue. Check live branch/PR status. Read deeper documentation only when relevant. Do not start a new task while its predecessor is awaiting approval unless explicitly authorized.

## Links
- Issues: https://github.com/irisKaX/AXO-App/issues
- Development branch: https://github.com/irisKaX/AXO-App/tree/axo-0.2
- Workflow: docs/WORKFLOW.md
