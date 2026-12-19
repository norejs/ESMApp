# @norejs/esmapp

ESMApp runs trusted first-party applications as server-rendered workspaces. The host owns its page shell, entry authorization and browser history. An application serves an SSR fragment, browser assets and business endpoints from one Fetch handler.

| Entry point | Purpose |
| --- | --- |
| `@norejs/esmapp/app` | Create the application Fetch handler |
| `@norejs/esmapp/server` | Register applications and prepare a fragment for a host response |
| `@norejs/esmapp/client` | Activate the workspace and connect host navigation |
| `@norejs/esmapp/react` | Mount in a React host using `FragmentMount` |
| `@norejs/esmapp/node` | Serve a Fetch handler over Node HTTP |

[Quickstart](https://github.com/norejs/ESMApp/blob/main/docs/ssr-extension-quickstart.md) · [Protocol and deployment](https://github.com/norejs/ESMApp/blob/main/docs/ssr-extension-spec.md) · [Node example](https://github.com/norejs/ESMApp/tree/main/examples/node-host) · [Next.js example](https://github.com/norejs/ESMApp/tree/main/examples/next-host)
