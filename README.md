# ESMApp

[简体中文](README.zh-CN.md)

Embed a trusted first-party application as a server-rendered workspace. The application serves its SSR fragment, browser ESM, static assets and business API from one Fetch handler. The host owns the page shell, entry authorization and browser history. The application hydrates its workspace in place and can be deployed independently.

![ESMApp architecture](docs/architecture.en.svg)

[Quickstart](docs/ssr-extension-quickstart.md) · [React Router and Next.js migration](docs/react-router.md) · [Child author guide](docs/child-author-guide.md) · [Host integration guide](docs/host-integration-guide.md) · [Troubleshooting](docs/troubleshooting.md) · [Sandbox experiment](docs/sandbox-experiment.md) · [Published protocol](docs/ssr-extension-spec.md) · [ESMApp Integration Spec](docs/esmapp-integration-spec.md) · [Workspace Integration Spec](docs/workspace-integration-spec.md) · [Next optimization requirements](docs/next-optimization-requirements.zh-CN.md) · [Optimization spec](docs/next-optimization-spec.md) · [Illustrated architecture](docs/architecture.en.html) · [Changelog](CHANGELOG.md)

## Create an application from npm

Use Node.js 22.12 or later. The generated starter uses React Router 7 Data Mode.

```sh
npm exec --package=@norejs/esmapp-build@0.1.0-beta.10 -- esmapp init workspace
cd workspace
npm install
npm run dev
```

Open the generated workspace at [http://127.0.0.1:4173/](http://127.0.0.1:4173/). The preview uses local in-memory data. The repository acceptance fixture uses the optional `--template catalog` template.

## Add ESMApp to a host

```sh
npm install @norejs/esmapp@0.1.0-beta.10
```

The React host consumes the prepared plan with `ESMApp` and `ESMAppProvider`. Next.js hosts can use `prepareNextESMApp` from `@norejs/esmapp/next` and `NextESMApp` from `@norejs/esmapp/next-react`. Other hosts provide the same location snapshot through `createHostNavigationPort` from `@norejs/esmapp/host-navigation`. Custom hosts can use the lower-level `prepareFragment`, `FragmentMount`, or `mountFragment` APIs. The application receives scoped request, navigation and asset helpers through `activate(context)`.

| npm package | Purpose |
| --- | --- |
| [`@norejs/esmapp`](https://www.npmjs.com/package/@norejs/esmapp) | Application, host, browser, React and Node entry points |
| [`@norejs/esmapp-contract`](https://www.npmjs.com/package/@norejs/esmapp-contract) | Transport types and platform helpers |
| [`@norejs/esmapp-build`](https://www.npmjs.com/package/@norejs/esmapp-build) | CLI, Vite build and React Router template |
| `@norejs/esmapp-sandbox` | Experimental opt-in build-time global virtualization |

See the [Node host](examples/node-host/host.mjs), [Next.js host](examples/next-host/) and [browser tests](tests/). The activation code runs with the host page's browser permissions. Use ESMApp for trusted applications and verify production sessions, CSP and rollout in the target deployment. [Minister Frame](https://github.com/norejs/next-microapp) provides a separate iframe integration path for existing Web applications.

[Contributing](CONTRIBUTING.md) · [Security](SECURITY.md) · [MIT license](LICENSE)
