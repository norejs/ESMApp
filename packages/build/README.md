# @norejs/esmapp-build

This package provides the `esmapp` CLI and a React Router 7 Data Mode template. It builds the server handler, browser ESM, resources and application manifest as one deployable application.

```sh
npm exec --package=@norejs/esmapp-build@0.1.0-beta.0 -- esmapp init catalog
cd catalog
npm install
npm run build
npm run check
npm start
```

Run `npm run dev` for a local build and preview. Deploy `dist/app` with the project's runtime dependencies, then run `node dist/app/server/start.mjs`. The CLI is a development dependency of the generated application.

[Source and tarball installation](https://github.com/norejs/ESMApp/blob/main/docs/ssr-extension-quickstart.md) · [Application contract](https://github.com/norejs/ESMApp/blob/main/docs/ssr-extension-spec.md)
