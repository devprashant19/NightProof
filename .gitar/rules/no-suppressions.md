# Rule: No Lint, Type, or Scanner Suppressions

Do not introduce `// @ts-ignore`, `// @ts-expect-error`, `eslint-disable`, `NOSONAR`, or broad catch-and-swallow blocks in PR diffs without explicit justification.

Fix underlying type safety, cognitive complexity (`S3776`), command injection (`S4036`), and secret redaction (`createMemoryWriteGate()`) issues directly at the source.
