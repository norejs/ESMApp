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
