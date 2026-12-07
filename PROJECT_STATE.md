# AXO – Start here
Updated 2026-12-07. Canonical project coordination: main branch + live GitHub Issues. This summary can lag; verify the issue and branch before acting.

## Current
- Release: 0.2 Core Foundation; stable 0.1 remains separate.
- Integration branch: axo-0.2; latest integrated commit fbc33be.
- #2 Application Foundation: implemented on development branch; CI build, Data Bridge and native Chrome screenshot checks passed; deployment skipped; accepted by Iris on 2026-12-07; issue closed. See https://github.com/irisKaX/AXO-App/issues/2 and https://github.com/irisKaX/AXO-App/actions/runs/47805483021.
- #3 Dashboard Foundation: implemented at d58f417, CI and independent preview QA PASS, accepted by Iris on 2026-12-07 and merged via PR #7 into axo-0.2 (fbc33be); issue closed. Native Bridge not independently tested on preview. See #3 and PR #7.
- Active task: #4 Data Foundation (Claude). First implementation 01b032b in PR #8 into axo-0.2; CI PASS (47817742992), independent review changes required (3 P1, 1 P2). Dexie 4 and local asset recording approved, #4 not accepted. Next: Claude fixes occurrence loss/order/identity and empty source, minimizes sensitive URL retention, then CI/handoff and Codex re-review. Final data cutover condition recorded in #6. #5 and #6 remain pending. https://github.com/irisKaX/AXO-App/issues/4 · https://github.com/irisKaX/AXO-App/pull/8
- Preview: https://iriskax.github.io/AXO-App/next/#/dashboard (pin d58f417). After failed Pages deploy 47819057079, main run [47820469273](https://github.com/irisKaX/AXO-App/actions/runs/47820469273) recovered: preview/build/deploy/verify-pages PASS on 2026-12-07. Underlying artifact failure not proven permanently fixed. No preview switch for #4. Stable 0.1 remains separate in deployment, but preview shares browser origin/storage; use an isolated profile for QA.
- Decisions: Clean Core + Migration; current basic black/white UI; native Chrome extension final target; Pages preview only; no Playground.
- No fixed working hours. Resume from issue status, not from a schedule.

## Start a session
Read AGENTS.md, this file on main and the assigned issue. Check live branch/PR status. Read deeper documentation only when relevant. Do not start a new task while its predecessor is awaiting approval unless explicitly authorized.

## Links
- Issues: https://github.com/irisKaX/AXO-App/issues
- Development branch: https://github.com/irisKaX/AXO-App/tree/axo-0.2
- Workflow: docs/WORKFLOW.md
