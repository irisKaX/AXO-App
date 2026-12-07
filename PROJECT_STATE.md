# AXO – Start here
Updated 2026-12-07. Canonical project coordination: main branch + live GitHub Issues. This summary can lag; verify the issue and branch before acting.

## Current
- Release: 0.2 Core Foundation; stable 0.1 remains separate.
- Integration branch: axo-0.2; latest integrated commit 879c60b.
- #2 Application Foundation: implemented on development branch; CI build, Data Bridge and native Chrome screenshot checks passed; deployment skipped; accepted by Iris on 2026-12-07; issue closed. See https://github.com/irisKaX/AXO-App/issues/2 and https://github.com/irisKaX/AXO-App/actions/runs/47805483021.
- #3 Dashboard Foundation: implemented at d58f417, CI and independent preview QA PASS, accepted by Iris on 2026-12-07 and merged via PR #7 into axo-0.2 (fbc33be); issue closed. Native Bridge not independently tested on preview. See #3 and PR #7.
- #4 Data Foundation: dac05c5; CI, independent Codex review and Dot preview QA PASS, accepted by Iris 2026-12-07 and merged via PR #8 into axo-0.2 (879c60b); issue closed. Native asset ingestion not independently verified on preview. P3 firstSeenAt nonblocking, revisit before historical reporting; variant evidence historical, URL allowlist limited; O2 identity #5, final cutover #6. See #4.
- Active task: #5 Extension Foundation (Claude), approved for start. Base axo-0.2 at 879c60b, task-specific branch, PR into axo-0.2 only; implementation not yet confirmed. #6 pending.
- Preview: https://iriskax.github.io/AXO-App/next/#/dashboard (pin dac05c5; deployment verified in run 47829452515 and Dot QA PASS). Stable 0.1 remains separate in deployment, but preview shares browser origin/storage; use an isolated profile for QA. Prior Pages artifact failure recovered on run 47820469273; permanent resolution not established.
- Decisions: Clean Core + Migration; current basic black/white UI; native Chrome extension final target; Pages preview only; no Playground.
- No fixed working hours. Resume from issue status, not from a schedule.

## Start a session
Read AGENTS.md, this file on main and the assigned issue. Check live branch/PR status. Read deeper documentation only when relevant. Do not start a new task while its predecessor is awaiting approval unless explicitly authorized.

## Links
- Issues: https://github.com/irisKaX/AXO-App/issues
- Development branch: https://github.com/irisKaX/AXO-App/tree/axo-0.2
- Workflow: docs/WORKFLOW.md
