# AXO – Start here
Updated 2026-12-07. Canonical project coordination: main branch + live GitHub Issues. This summary can lag; verify the issue and branch before acting.

## Current
- Release: 0.2 Core Foundation; stable 0.1 remains separate.
- Integration branch: axo-0.2; latest integrated commit fbc33be.
- #2 Application Foundation: implemented on development branch; CI build, Data Bridge and native Chrome screenshot checks passed; deployment skipped; accepted by Iris on 2026-12-07; issue closed. See https://github.com/irisKaX/AXO-App/issues/2 and https://github.com/irisKaX/AXO-App/actions/runs/47805483021.
- #3 Dashboard Foundation: implemented at d58f417, CI and independent preview QA PASS, accepted by Iris on 2026-12-07 and merged via PR #7 into axo-0.2 (fbc33be); issue closed. Native Bridge not independently tested on preview. See #3 and PR #7.
- Active task: #4 Data Foundation (Claude), PR #8 at dac05c5 into axo-0.2. CI PASS (47827050358), independent Codex review PASS (801 delivery orders and targeted probes); P3 firstSeenAt semantics nonblocking, revisit before historical reporting. QA preview requested, verify deployment before Dot QA. Fresh isolated profile, synthetic data only. Variant evidence historical, URL allowlist limited; O2 identity #5, final cutover #6. Iris acceptance pending; no merge or #5/#6 start. https://github.com/irisKaX/AXO-App/issues/4#issuecomment-7483264708
- Preview: https://iriskax.github.io/AXO-App/next/#/dashboard (pin dac05c5; deployment not yet verified). Stable 0.1 remains separate in deployment, but preview shares browser origin/storage; use an isolated profile for QA. Prior Pages artifact failure recovered on run 47820469273; permanent resolution not established.
- Decisions: Clean Core + Migration; current basic black/white UI; native Chrome extension final target; Pages preview only; no Playground.
- No fixed working hours. Resume from issue status, not from a schedule.

## Start a session
Read AGENTS.md, this file on main and the assigned issue. Check live branch/PR status. Read deeper documentation only when relevant. Do not start a new task while its predecessor is awaiting approval unless explicitly authorized.

## Links
- Issues: https://github.com/irisKaX/AXO-App/issues
- Development branch: https://github.com/irisKaX/AXO-App/tree/axo-0.2
- Workflow: docs/WORKFLOW.md
