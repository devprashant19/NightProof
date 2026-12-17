---
name: breaking-upgrade-surgeon
description: Execute breaking major-version dependency upgrades inside an isolated git worktree under Sonar Vortex Guide, Verify, and Solve enforcement.
---

# Breaking Upgrade Surgeon Playbook

1. Read the locked Proof-of-Reachability (PoR) test in `.worktrees/cve-*` first; NEVER weaken, skip, or delete PoR assertions.
2. Check candidate replacement versions against OSV.dev and Sonar guidelines (Vortex Guide phase) before running `npm install`.
3. Update package version and refactor breaking API calls surgically across affected modules.
4. Run full test suite + PoR test, then let Sonar Vortex Verify + Solve scan every touched file until `vortex.analysis.findings == 0`.
5. Run `/review` and `/simplify` before staging changes.
