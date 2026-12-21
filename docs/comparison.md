# MFrame compared with other approaches

[简体中文](comparison.zh-CN.md) · [Quickstart](quickstart.md)

MFrame is a React integration SDK for independently deployed Web applications. A host renders `<MFrame src="…" />` and the browser opens the child's existing URL in an iframe. The child keeps its own document, build, router and APIs. A team can start with URL-only embedding and add host integration as requirements grow.

## What MFrame adds to an iframe

| Need | Native iframe | MFrame |
| --- | --- | --- |
| Embed an existing application | The browser loads the application's document at `src`. | `MFrame` starts with the same document boundary and manages the frame in the React tree. |
| Share a deep link | The child has its own browsing context. The host maps its URL to the child's URL when it needs a shareable host address. | Trusted same-origin apps can synchronize their native routes. Connected apps can delegate navigation to the host, including across origins. |
| Exchange state or actions | Applications can write their own `postMessage` protocol. | The SDK provides per-instance state snapshots, events, host capability calls and automatic height. Both sides opt into the connection when these features are needed. |
| Handle failure | `load` reports a browser event. A host supplies any application-specific readiness and recovery. | Connected mode has a handshake deadline, status snapshots and a retry entry. Business readiness remains an application signal. |
| Show an overlay | The child renders its own dialog inside the frame. | The child can keep its dialog inside the frame, ask the host to render its own overlay, or opt into a React Portal for a trusted same-origin child. |

The browser supplies the browsing-context boundary and origin rules. A fixed-size report that needs no host coordination can use a native iframe. MFrame fits a workspace that needs host navigation, session-aware menus, shared theme or language, and coordinated application actions. [MDN iframe element](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/iframe) · [MDN postMessage](https://developer.mozilla.org/en-US/docs/Web/API/Window/postMessage)

## How other frameworks integrate applications

| Approach | Where the child runs and renders | What the child delivers | When to evaluate it |
| --- | --- | --- | --- |
| **MFrame** | The browser loads the child document in its iframe. A trusted same-origin React child can explicitly Portal selected UI into a host outlet. | A deployed Web URL. Connected features use an optional child SDK. | Existing consoles and independently deployed apps that should keep their normal entry, router and APIs. [MFrame guide](mframe.md) |
| **Wujie** | Its standard mode runs JavaScript in an iframe environment and bridges the child DOM into a Web Component's Shadow Root. | A Web application entry loaded by Wujie. Its guide also describes integration APIs and degradation modes. | A team wants a runtime that handles moving child DOM into a host-owned container. Test the application's routing, overlays and component libraries against the chosen mode. [Wujie architecture](https://wujie-micro.github.io/doc/en/guide/) |
| **qiankun 3** | The HTML Entry loader renders into a host container. The 3.x runtime supports ESM sandboxing and optional CSS scoping with `@scope`. | An HTML entry and lifecycle exports in the official getting-started setup, with a bundler plugin for its Vite example. | A team wants host-container rendering and can integrate the loader and lifecycle contract into the child build. [qiankun 3 architecture](https://www.qiankunjs.com/blog/qiankun-3.0) · [qiankun getting started](https://www.qiankunjs.com/guide/getting-started) |
| **ESMApp** | The host composes an SSR fragment and the browser activates it with the child's ESM entry. | A full-stack app implementing the fragment, browser assets and activation contract. | An integrated SSR first paint and same-document rendering are requirements for trusted first-party extensions. [ESMApp](https://github.com/norejs/ESMApp) |

The table compares integration models. MFrame's browser results cover its own fixtures. The linked upstream documentation describes the other frameworks, and app-specific compatibility depends on the chosen integration. [MFrame acceptance evidence](compatibility/README.md)

A cross-origin child can share history through connected controlled routing. Its overlays can stay in the iframe or be rendered by the host in response to a capability request. Session policies and embedding headers still apply. On same-origin deployments, opt into Portal only when the host and child are trusted to share a document. [Deployment guide](deployment.md)
