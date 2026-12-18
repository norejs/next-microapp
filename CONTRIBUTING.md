# Contributing

Use Node.js 22 or later. Install dependencies and Chromium/WebKit browsers:

```sh
npm ci
npx playwright install chromium webkit
npm test
npm run test:package
```

For SDK changes, describe the user-facing behavior, affected public entry points and expected compatibility. Keep framework-specific integration in the adapter modules. Use the iframe example to cover a concrete regression in layering, routing or communication when changing those contracts.

The release artifact is built with `npm run pack:release`. The command verifies the packed SDK in an isolated consumer before making it available under `dist/`. Record support changes and migration notes in [CHANGELOG.md](CHANGELOG.md).
