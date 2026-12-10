# AXO – event-driven development workspace
GitHub is the canonical shared memory. Work from Mac, work PC or phone whenever convenient. No daily start time, shift or fixed sequence of clock hours.

## Roles
Iris approves scope, product decisions and user acceptance. Codex implements and runs relevant automated checks. Claude handles difficult architecture and targeted independent review where warranted by risk. ChatGPT coordinates, monitors and maintains main documentation. Dot is optional for supplementary QA/research only; its report or automatic activation is never a mandatory acceptance or release gate. Do not duplicate the hourly tracker or wait for Dot. Required functional, security and data-integrity verification remains unchanged.

## Task lifecycle
1. Read PROJECT_STATE.md on main and live issue. Confirm branch, dependency and owner.
2. Claim work in an issue comment (agent, scope, branch, expected files). If already claimed, do not edit overlapping files; coordinate first.
3. Work on a task-specific branch based on the current integration branch named in PROJECT_STATE.md (currently axo-0.3); use separate worktrees locally if needed. Never work on main application code. Do not reset another agent's uncommitted changes.
4. Verify with existing relevant checks. Report exact commands and results, including skipped checks. Avoid broad audits and new frameworks.
5. Push branch, open PR against the current integration branch if appropriate, post handoff on issue. No auto-merge or production switch.
6. Review only changed code and affected behavior; Iris accepts when required. Mark done only with evidence. Stop at task boundary.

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
Use Codex Cloud with irisKaX/AXO-App, select the current integration branch from PROJECT_STATE.md as base (currently axo-0.3), use existing package scripts and dependency lockfile. Claude can use its connected GitHub environment or separate local worktree. Check actual connectivity and permissions on both computers; do not bypass employer controls. Cloud tasks may not exercise native extension APIs; distinguish preview tests from actual Chrome tests.
