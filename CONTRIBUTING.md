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

Run `npm run demo` and open [the SDK showcase](http://127.0.0.1:4327/showcase). The showcase contains the SDK examples, React Router workspaces and the React Admin catalog. Its interface uses the shadcn/ui New York component source under `experiments/compatibility/ui`.

Use `npm run test:acceptance` for the Chromium and WebKit regression used by CI. It builds the same showcase, serves it on isolated ports and exercises the connected, cross-origin and same-origin catalog cases. The preview fixture serves the in-memory catalog API and internal diagnostic routes used by the tests. [Compatibility evidence](docs/compatibility/README.md)
