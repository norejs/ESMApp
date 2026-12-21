# @norejs/esmapp-build

This package provides the `esmapp` CLI and a general React Router 7 Data Mode starter template. It builds the server handler, browser ESM, resources and application manifest as one deployable application. A catalog template is available for repository acceptance tests.

```sh
npm exec --package=@norejs/esmapp-build@0.1.0-beta.10 -- esmapp init workspace
cd workspace
npm install
npm run build
npm run check
npm start
```

Use the optional catalog template for the local fixture.

```sh
npm exec --package=@norejs/esmapp-build@beta -- esmapp init catalog-demo --template catalog
```

Run `npm run dev` for a local build and preview. Deploy `dist/app` with the project's runtime dependencies, then run `node dist/app/server/start.mjs`. The CLI is a development dependency of the generated application.

Sandbox virtualization is opt-in. Install `@norejs/esmapp-sandbox` separately
and add `esmappSandboxPlugin()` to `clientPlugins` when the application has
completed its compatibility checks. Generated applications leave it disabled.

[npm quickstart](https://github.com/norejs/ESMApp/blob/main/docs/ssr-extension-quickstart.md) · [Application contract](https://github.com/norejs/ESMApp/blob/main/docs/ssr-extension-spec.md)

[React Router integration and migration](https://github.com/norejs/ESMApp/blob/main/docs/react-router.md)
