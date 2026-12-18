# Contributing to NightProof

Pull requests and issues are welcome. Keep changes scoped, tested, and clean against SonarQube rules.

## Workflow

1. Fork or branch from `main`.
2. Install dependencies (`npm install`) and copy `.env.example` to `.env` if testing live API or LLM calls.
3. Make changes and add or update unit tests under the matching `packages/*/src/*.test.ts(x)` file.
4. Run verification before pushing:

```bash
npm run typecheck
npm run build
npm test
npm run judge:verify
```

See [Development Guide](docs/development.md) for package structure and local tooling setup, and [Testing Guide](TESTING.md) for the full 8-layer suite.
