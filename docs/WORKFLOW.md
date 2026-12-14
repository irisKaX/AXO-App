# AXO – event-driven development workspace
GitHub is the canonical shared memory. Work from Mac, work PC or phone whenever convenient. No daily start time, shift or fixed sequence of clock hours.

## Roles
Iris approves coherent work packages, material product/risk decisions, user acceptance and explicitly authorized merges/publication. Codex and Claude both implement and test. Prefer Codex for frontend, browser interactions and routine fixes; Claude for architecture, Collector, asset identity and complex data logic. Assign flexibly by complexity, risk and reported capacity, not a 50/50 quota. Either can independently review the other's work when risk warrants it. ChatGPT coordinates, monitors and maintains main documentation. Dot is optional for supplementary QA/research only; its report or automatic activation is never a mandatory acceptance or release gate. Do not duplicate the hourly tracker or wait for Dot. Required functional, security and data-integrity verification remains unchanged.

## Task lifecycle
1. Read AGENTS.md, PROJECT_STATE.md on main and live issue. Confirm approved package, user-visible acceptance criteria, branch, dependency, owner and non-overlapping file/contract boundaries. ChatGPT tracks planned, handed off and actually claimed separately.
2. Claim work in an issue comment (agent, scope, branch, expected files). Independent tasks within the approved package may run concurrently. If shared files/contracts overlap, sequence those changes or agree an interface before editing. A GitHub request/comment does not itself launch an agent.
3. Work on a task-specific branch based on the current integration branch named in PROJECT_STATE.md; use separate worktrees locally if needed. Never work on main application code. Do not reset another agent's uncommitted changes.
4. Verify with existing relevant checks and user-facing scenarios. Report exact commands and results, including skipped checks. Fix ordinary in-scope findings without separate approval per commit. Avoid broad audits, duplicate builds and new frameworks. Keep existing CI/release gates; run complete required integration/release verification at the appropriate boundary. Do not retry repeatedly merely to obtain a green result.
5. Push branch, open PR against the current integration branch if appropriate, post handoff on issue. No auto-merge or production switch.
6. Review changed code and affected behavior only. Independent review is required for material security, permissions, data integrity, migration, release-gate or shared-contract risk; low-risk changes need not receive a duplicate agent review. Provide a consolidated package handoff and a single practical user acceptance where feasible. Mark done only with evidence; stop at package boundary or material blocker.

## Decisions and release gates (approved 2026-12-10)
- Approval of a package covers ordinary implementation, diagnosis, targeted tests and in-scope fixes; no micro-approval per commit. It does not grant authorization for a new stage, scope expansion, sensitive permissions, destructive actions, merge without explicit authorization, or publication. Explicit package-level merge authorization may cover named integration PRs if conditions are satisfied; do not infer it from approval of scope.
- P0 urgent containment and escalation; P1 release blocker; P2 assess actual user/security/data impact; P3 package-level UX work; P4 backlog. Document nonblocking debt in the existing issue and report it together; never hide a material unknown or failed required check.
- Release acceptance remains tied to the exact candidate and approved archive hash, required native verification, data preservation, update and rollback, and explicit Iris authorization for main merge/publication. A changed artifact requires renewed acceptance; do not weaken gates.
- For Polish & Fixes after v0.6.1 release, propose one package using #29 (Codex UX/context), #30 and #32 (Claude data identity/scope, subject to capacity), coordinated shared contracts and one integrated practical test. Do not start before explicit package approval. Keep later Web Brain work out of this scope.

## Handoff format (issue comment)
Status: in progress / blocked / ready for review / accepted.
Agent, branch, commit/PR:
Changed scope:
Checks passed / failed / not run:
Remaining work / blockers:
Next action and owner:
Decision needed from Iris (if any):

## Context budget
Always read AGENTS.md, PROJECT_STATE.md and assigned issue; load PRODUCT_VISION.md, DECISIONS.md, ROADMAP.md and architecture audit only for relevant questions. Use diffs and targeted source reads, not whole repository dumps. No repeated broad audits. Keep handoffs short. A new chat can resume from GitHub without replaying prior conversations. Do not store credentials or internal company content in this public repository.

## Cloud setup
Use Codex Cloud with irisKaX/AXO-App, select the current integration branch from PROJECT_STATE.md as base, use existing package scripts and dependency lockfile. Claude can use its connected GitHub environment or separate local worktree. Check actual connectivity and permissions on both computers; do not bypass employer controls. Cloud tasks may not exercise native extension APIs; distinguish preview tests from actual Chrome tests.

## Release candidates after v0.6.1

Use the intended next manifest version for polish builds. The integration CI checks the ZIP, manifest, native behavior, update and cold rollback and retains the PR archive for review. Download the inner installation ZIP and hash its bytes. After Iris gives the single explicit release authorization for that exact version and SHA-256 (including pin preparation, main merge and publication), record its lowercase digest in `scripts/release-pins/vX.Y.Z.sha256` and review the pin change independently. Re-run the release checks against the approved bytes before publication. Keep all historical release pins. Only development CI for axo-0.3-polish can measure an unapproved version. Main-target PRs and publication require a matching approval file. A changed candidate requires renewed acceptance.

## Streamlined workflow (approved by Iris 2026-12-14)

1. One scoped package approval: issues, owners, acceptance criteria, integration branch and explicit conditional authorization for named integration PRs. If authorization covers integration, do not request it again when conditions pass; otherwise obtain it once per package. Ordinary implementation, diagnostics, tests and in-scope fixes proceed autonomously.
2. Targeted review based on material risk; test the affected regression matrix together. No duplicate broad QA or routine PM status checks by agents. Preserve all required CI, native checks, security/data integrity, archive and rollback gates.
3. Integrate approved PRs when conditions pass and prepare one exact candidate ZIP. One joint practical acceptance. One final explicit Iris release authorization covering exact version/hash, pin preparation, main merge and publication conditional on all release checks passing. Prepare the pin and release PR, independently review pin change, verify required CI/current main/actual merge tree and exact archive, then merge and publish under that authorization without another routine approval. If the artifact, approved scope or material risk changes, stop and obtain renewed approval. Verify published archive and Pages. Never bypass gates or change approved pins.
4. A separately approved next package may run concurrently with release preparation on an isolated branch/worktree. Do not mix it into the release candidate; coordinate shared contracts and dependencies.
5. One consolidated handoff per owner/package boundary or material blocker; live issues track ongoing details. Update main documentation at meaningful package boundaries, decisions or blockers, not each routine commit or CI result. Report only relevant status and next action to Iris.

This supersedes redundant separate routine approval steps, not explicit authorization, security checks, or scope boundaries. Approval of this workflow itself authorizes no specific release, integration merge or new package.
