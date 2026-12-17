---
name: sonar-hotspot-remediator
description: Remediate SonarQube Cloud bugs, vulnerabilities, security hotspots, and cognitive complexity issues using exact Sonar rule keys.
---

# Sonar Hotspot Remediator Playbook

1. Query SonarQube MCP (`vortex`, `rules`, `issues`) for exact rule keys (e.g. `typescript:S*`).
2. Read the official Sonar rule remediation guidance before modifying code.
3. Prefer extracting small helpers with early returns over nested conditionals.
4. Re-verify modified files until zero new findings remain and all existing tests pass.
