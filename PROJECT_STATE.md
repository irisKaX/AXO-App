# AXO – Start here
Updated 2026-12-08. Canonical project coordination: main branch + live GitHub Issues. This summary can lag; verify the issue and branch before acting.

## Current
- Release: 0.2 Core Foundation; stable 0.1 remains separate.
- Integration branch: axo-0.2; latest integrated commit 879c60b.
- #2 Application Foundation: implemented on development branch; CI build, Data Bridge and native Chrome screenshot checks passed; deployment skipped; accepted by Iris on 2026-12-07; issue closed. See https://github.com/irisKaX/AXO-App/issues/2 and https://github.com/irisKaX/AXO-App/actions/runs/47805483021.
- #3 Dashboard Foundation: implemented at d58f417, CI and independent preview QA PASS, accepted by Iris on 2026-12-07 and merged via PR #7 into axo-0.2 (fbc33be); issue closed. Native Bridge not independently tested on preview. See #3 and PR #7.
- #4 Data Foundation: dac05c5; CI, independent Codex review and Dot preview QA PASS, accepted by Iris 2026-12-07 and merged via PR #8 into axo-0.2 (879c60b); issue closed. Native asset ingestion not independently verified on preview. P3 firstSeenAt nonblocking, revisit before historical reporting; variant evidence historical, URL allowlist limited; O2 identity #5, final cutover #6. See #4.
- Active task: #5 Extension Foundation (Claude), [PR #9](https://github.com/irisKaX/AXO-App/pull/9) into axo-0.2. Independent Codex review of 682aede FAIL (3 P1, 2 P2: permission lifecycle and request limits; https://github.com/irisKaX/AXO-App/issues/5#issuecomment-7508863056). Fix 577760e, CI PASS incl. native AXO consent E2E (https://github.com/irisKaX/AXO-App/actions/runs/48011419287); re-review FAIL (2 P1: unverified session transition and blocked grant fallback; P2 concurrent request cleanup; https://github.com/irisKaX/AXO-App/issues/5#issuecomment-7509798786). Latest revision [b1bccd6](https://github.com/irisKaX/AXO-App/commit/b1bccd6ecaf30ed62fb608a585bd3faeba324f41) implements fail-closed access, per-request cleanup and rejection of results after revoke/re-grant. Claude handoff https://github.com/irisKaX/AXO-App/issues/5#issuecomment-7510642257; push CI PASS https://github.com/irisKaX/AXO-App/actions/runs/48016650885 and PR CI PASS https://github.com/irisKaX/AXO-App/actions/runs/48016660688 (rerun after headless Chrome exit; deploy skipped). Implemented and developer/CI verified; independent targeted Codex re-review of b1bccd6 pending. No acceptance or merge. Full browser restart and live O2 crawl during revocation not independently verified; CMS identity equivalence unverified, components classified only. #6 pending (cross-origin data cutover, native icon action, packaging).
- Preview: https://iriskax.github.io/AXO-App/next/#/dashboard (pin dac05c5; Dot QA PASS). Main run https://github.com/irisKaX/AXO-App/actions/runs/48006653794 completed both builds, deploy and verify-pages PASS on 8 Dec; pin unchanged. Previous intermittent deploy failures (47843919887 etc.) not proven permanently resolved; no separate browser check. Stable 0.1 remains separate in deployment, but preview shares browser origin/storage; use an isolated QA profile. No #5 preview deployed.
- Decisions: Clean Core + Migration; current basic black/white UI; native Chrome extension final target; Pages preview only; no Playground. On 8 Dec Iris approved a shared AXO Collector service and Collector Foundation first in 0.3 (see DECISIONS.md / ROADMAP.md); 0.2 scope unchanged, 0.3 not authorized to start.
- No fixed working hours. Resume from issue status, not from a schedule.

## Start a session
Read AGENTS.md, this file on main and the assigned issue. Check live branch/PR status. Read deeper documentation only when relevant. Do not start a new task while its predecessor is awaiting approval unless explicitly authorized.

## Links
- Issues: https://github.com/irisKaX/AXO-App/issues
- Development branch: https://github.com/irisKaX/AXO-App/tree/axo-0.2
- Workflow: docs/WORKFLOW.md
