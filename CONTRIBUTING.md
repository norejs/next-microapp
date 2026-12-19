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

## Reference projects

Run `npm run demo` to start the host at `http://127.0.0.1:4311/`. It demonstrates cross-origin messaging and trusted same-origin Portal.

Run `npm run demo:compatibility` for the React Admin and MUI case. Use `npm run test:compatibility -- --local-only` to verify the production bundle without an external application, or `npm run test:compatibility -- --native-only` to focus on native iframe routing. [Compatibility evidence](docs/compatibility/README.md)
