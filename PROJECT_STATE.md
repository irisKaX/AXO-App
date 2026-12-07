# AXO – Start here
Updated 2026-12-07. Canonical project coordination: main branch + live GitHub Issues. This summary can lag; verify the issue and branch before acting.

## Current
- Release: 0.2 Core Foundation; stable 0.1 remains separate.
- Integration branch: axo-0.2; latest integrated commit 879c60b.
- #2 Application Foundation: implemented on development branch; CI build, Data Bridge and native Chrome screenshot checks passed; deployment skipped; accepted by Iris on 2026-12-07; issue closed. See https://github.com/irisKaX/AXO-App/issues/2 and https://github.com/irisKaX/AXO-App/actions/runs/47805483021.
- #3 Dashboard Foundation: implemented at d58f417, CI and independent preview QA PASS, accepted by Iris on 2026-12-07 and merged via PR #7 into axo-0.2 (fbc33be); issue closed. Native Bridge not independently tested on preview. See #3 and PR #7.
- #4 Data Foundation: dac05c5; CI, independent Codex review and Dot preview QA PASS, accepted by Iris 2026-12-07 and merged via PR #8 into axo-0.2 (879c60b); issue closed. Native asset ingestion not independently verified on preview. P3 firstSeenAt nonblocking, revisit before historical reporting; variant evidence historical, URL allowlist limited; O2 identity #5, final cutover #6. See #4.
- Active task: #5 Extension Foundation (Claude). PR #9 into axo-0.2; initial e4dea0a (typed Bridge, native MV3 app, O2 adapter, DB v2), CI PASS (47836977229). Second revision 682aede (https://github.com/irisKaX/AXO-App/commit/682aeded9d07253c9cba7c6b0c81034129f43dff) implements approved on-demand host permissions (session/trusted domains/denial/revocation) and access-aware tool handling. CI PASS (https://github.com/irisKaX/AXO-App/actions/runs/47843562309): build, Chrome Data Bridge and native screenshots; deploy skipped. Updated Claude handoff: https://github.com/irisKaX/AXO-App/issues/5#issuecomment-7485402359 (headless and real Chrome permission dialog via Xvfb; legacy Bridge checks). Ready for independent Codex review; not accepted or merged. Direct permission request from native AXO not separately tested; CMS ID equivalence unverified; component classification only. #6 pending (cross-origin data cutover, native icon action, packaging).
- Preview: https://iriskax.github.io/AXO-App/next/#/dashboard (pin dac05c5; Dot QA PASS; latest deployment and verify-pages PASS in run 47838191584). Stable 0.1 remains separate in deployment, but preview shares browser origin/storage; use an isolated profile for QA. Further deploy failure in run 47843919887 (builds PASS, deploy-pages failed, verify-pages skipped); subsequent main run 47855218505 completed stable and preview builds, deploy and verify-pages successfully (https://github.com/irisKaX/AXO-App/actions/runs/47855218505, 2026-12-07 15:37 UTC). Pin unchanged; both public builds verified by CI, no separate browser check. Permanent resolution of intermittent failure not established. No #5 preview deployed.
- Decisions: Clean Core + Migration; current basic black/white UI; native Chrome extension final target; Pages preview only; no Playground.
- No fixed working hours. Resume from issue status, not from a schedule.

## Start a session
Read AGENTS.md, this file on main and the assigned issue. Check live branch/PR status. Read deeper documentation only when relevant. Do not start a new task while its predecessor is awaiting approval unless explicitly authorized.

## Links
- Issues: https://github.com/irisKaX/AXO-App/issues
- Development branch: https://github.com/irisKaX/AXO-App/tree/axo-0.2
- Workflow: docs/WORKFLOW.md
