# Contributing to ESMApp

Use Node.js 22.12 or later and install Chromium and WebKit for the browser checks.

```sh
npm ci
npx playwright install chromium webkit
npm test
npm run pack:verified
```

Describe the public entry points or protocol fields affected by a change and how existing hosts and applications behave. A wire change should include the compatibility rule in the [specification](docs/ssr-extension-spec.md) and a protocol regression test. For changes to SSR, navigation or activation, use the reference application and the affected Node or Next.js host.

The install smoke test must use packed artifacts outside the monorepo. Include the commands and browser results in the pull request. Keep [CHANGELOG.md](CHANGELOG.md) current for user-facing changes.

## Run the reference hosts

After using the [npm quickstart](docs/ssr-extension-quickstart.md) to create the catalog, stop the preview. Build it and start it with a demo service identity.

```sh
npm run build
ESMAPP_DEMO_KEY=local-catalog-demo npm start
```

In the ESMApp checkout, run either reference host after installing its repository dependencies.

```sh
ESMAPP_DEMO_KEY=local-catalog-demo node examples/node-host/host.mjs
```

```sh
NEXT_TELEMETRY_DISABLED=1 npm run build --workspace @norejs/esmapp-next-example
ESMAPP_DEMO_KEY=local-catalog-demo npm run start --workspace @norejs/esmapp-next-example -- --hostname 127.0.0.1 --port 4181
```

Open the [Node sign-in page](http://127.0.0.1:4180/demo/sign-in/editor) or the [Next.js sign-in page](http://127.0.0.1:4181/demo/sign-in/editor). Use the viewer route to check read-only access.
