# Rule: Do Not Change or Weaken the SonarQube Quality Gate

Never modify `.github/workflows/sonar.yml` (`SonarSource/sonarqube-scan-action`), `sonar-project.properties` exclusions, or organization Quality Gate thresholds to mask failures.

All fixes on feature and remediation branches must satisfy the unmodified **Sonar way** Quality Gate (`0` new bugs, `0` new vulnerabilities, `0` new code smells, `>= 80%` new-code coverage).
