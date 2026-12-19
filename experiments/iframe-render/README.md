# Iframe rendering reference

[简体中文](README.zh-CN.md)

This contributor fixture compares two ways to render an overlay from a child application. Open the demo with `npm run demo` from the repository root and visit [the reference host](http://127.0.0.1:4311/). The browser tests start temporary servers on independent ports. [Contributor setup](../../CONTRIBUTING.md)

| Mode | Rendering |
| --- | --- |
| Cross-origin capability | The child on port 4312 calls the host. The host renders a picker and returns the result to the calling iframe. |
| Trusted same-origin Portal | The child on port 4311 owns the view and state. React portals into a host Shadow Root and removes the overlay when the child unmounts. |

Both paths use adapted shadcn Dialog and Select components based on Radix and Tailwind. Nesting uses the designated overlay container. The case handles WebKit's Tab order explicitly, checks Escape closing the Select before the Dialog, verifies return focus and removes both overlays on unmount.

The child measures a content root with ResizeObserver. Growth and shrinkage are reported to the host and bounded at 235–1500 px. The overlay opens without changing the workspace height.

## Route and lifecycle checks

Visit `/apps/message/items/sku-101?tag=one&tag=two#details` for the cross-origin case or replace `message` with `portal` for the same-origin case. The child sees `/frame/<mode>/items/sku-101` with the same query and hash. The controlled adapter delegates navigation to the host, preserves one top-level history step and replays browser POP. In-app route changes reuse the frame.

The fixture also covers event round-trips, capability cancellation when a frame unmounts, isolated instances, shared state, startup retry, session authorization and A → B → A with a fixed host build. See the [npm integration guide](../../docs/integration.md) to use these APIs in another project.
