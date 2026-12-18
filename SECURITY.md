# Security Policy

NightProof enforces fail-closed security controls across sandboxed agent execution, memory writes, binary resolution, and proof receipts. See [Threat Model & Controls](docs/security.md) for full architecture details.

## Supported Versions

Only the `main` branch and latest tagged commit are actively maintained.

## Reporting a Vulnerability

Do not open public GitHub issues for suspected vulnerabilities or exposed credentials. Instead, contact the repository maintainer (`@devprashant19`) directly via GitHub private vulnerability reporting (`Security -> Report a vulnerability`) with:

- Affected package path and commit SHA.
- Minimal reproduction steps or failing test case.
- Impact assessment (sandbox escape, secret leakage, or ledger forgery).
