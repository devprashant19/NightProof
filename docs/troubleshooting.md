# Troubleshooting

Issues observed during development and CI verification, with exact causes and fixes.

## 1. `next build` fails fetching Google Fonts offline in CI

- **Symptom:** `nextFontGoogleFontLoader` throws `TypeError: Cannot read properties of null (reading '1')` during `npm run build` in GitHub Actions.
- **Cause:** Online Google Fonts fetches inside Next.js font loader failed in isolated build runners.
- **Fix:** `packages/web/src/app/layout.tsx` imports local `@fontsource/outfit`, `@fontsource/ibm-plex-sans`, `@fontsource/ibm-plex-mono`, and `@fontsource/caveat` stylesheets directly.

## 2. Missing `@next/swc-win32-x64-msvc` binary after Windows `npm install`

- **Symptom:** Local `npx next build` on Windows tries querying npm for `@next/swc` after an install pass clears `next-swc-fallback`.
- **Fix:** Re-extract `@next/swc-win32-x64-msvc@15.5.31` into `packages/web/node_modules/@next/swc-win32-x64-msvc` and `node_modules/next/next-swc-fallback/@next/swc-win32-x64-msvc`.

## 3. `tirion vortex status` returns `"phase": "disabled"` outside Linux container

- **Cause:** Vortex daemon settings default to off on unconfigured Windows developer workstations unless enabled locally, whereas Linux CI runs SonarCloud Quality Gate scanning directly.
- **Verification:** Run `npm run judge:verify` and inspect SonarCloud project status (`devprashant19_NightProof`).
