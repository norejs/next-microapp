# Contributing

Use Node.js 22 or later. Install dependencies and Chromium/WebKit browsers:

```sh
npm ci
npx playwright install chromium webkit
npm test
npm run test:package
```

For SDK changes, describe the user-facing behavior, affected public entry points and expected compatibility. Keep framework-specific integration in the adapter modules. Use the iframe example to cover a concrete regression in layering, routing or communication when changing those contracts.

## Verify a release candidate

Run `npm test` and `npm run test:acceptance`. Then run `npm run pack:release` to verify the package in an isolated consumer and create a tarball with its checksum under `dist/`. Install that tarball in a host outside the repository when checking a new public export or migration.

Record changes in [CHANGELOG.md](CHANGELOG.md). When publishing, align the Git tag, npm version and quickstart. Verify a clean install from the registry after publication.

## Naming

| Surface | Name |
| --- | --- |
| Project, documentation titles, showcase and logo | MFrame |
| npm package and import namespace | `@norejs/mframe` |
| GitHub repository | `norejs/mframe` |
| Product-level identifiers | `MFrame` in PascalCase, `mframe` for slugs and filenames, and names such as `mframeLogo` for local variables |
| React entry component and SDK symbols | `MFrame` is the host component. SDK-specific APIs use names such as `MFrameProvider`, `connectMFrame` and `useMFrameNavigate`. |
| Wire protocol | `minister:iframe` is the stable protocol identifier. |

Use the [same logo asset](docs/brand/mframe.svg) across the showcase and documentation. Reserve `iframe` for the browser element that runs the child application. Use the scoped package name because the unscoped `mframe` name belongs to another project. The [published beta.3](https://github.com/norejs/mframe/tree/v0.1.0-beta.3) uses the former npm package name `@norejs/next-microapp`.

## Reference projects

Run `npm run demo` and open [the SDK showcase](http://127.0.0.1:4327/showcase). The showcase contains the SDK examples, React Router workspaces and the React Admin catalog. Its interface uses the shadcn/ui New York component source under `experiments/compatibility/ui`.

Use `npm run test:acceptance` for the Chromium and WebKit regression used by CI. It builds the same showcase, serves it on isolated ports and exercises the connected, cross-origin and same-origin catalog cases. The preview fixture serves the in-memory catalog API and internal diagnostic routes used by the tests. [Compatibility evidence](docs/compatibility/README.md)
