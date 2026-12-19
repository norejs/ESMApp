# Router comparison

[简体中文](README.zh-CN.md)

One Node HTTP host mounts two catalog workspaces. The router variants share the same React interface, API, SSR data model and host history bridge. The experiment pins React 19.3.1, React Router 7.18.8 and TanStack Router 1.171.0.

| Variant | In-place hydration | Initial browser loader runs / API GETs | Detail → back → forward GETs | Production JS, gzip |
| --- | --- | ---: | ---: | ---: |
| React Router Data Mode with `hydrationData` | Both roots retained | 0 / 0 | 3 | 100,757 B |
| TanStack Router with direct `RouterProvider` and snapshot | Two hydration mismatches, roots rebuilt | 2 / 0 | 1 with 30 s cache | 97,828 B |
| TanStack Router with explicit workspace view | Both roots retained | 2 / 0 | 1 with 30 s cache | 95,952 B |
| Explicit TanStack workspace with immediately stale data | Both roots retained | 2 / 0 | 3 | Same bundle |

TanStack loaders consume a server snapshot during activation, so re-running the loader does not cause an API fetch. With equivalent staleness settings the variants issue the same GET count in this navigation sequence. The benchmark includes React, React DOM and the shared interface. The smaller explicit workspace implements a narrower set of behaviors.

**React Router remains the default.** Its public hydration data API matches instance-scoped SSR, keeps the router's own React tree and supports loaders, actions and forms. The TanStack memory router can power an explicit workspace view, with application-owned snapshot injection, view mapping and cleanup. The direct `RouterProvider` result applies to this fragment experiment. Whole-document TanStack SSR and TanStack Start are separate integration paths.

This experiment uses one level of catalog detail, synthetic data and a Node HTTP host. It does not establish broader routing, authentication or deployment parity.

To reproduce from a repository checkout, install dependencies and Playwright browsers as described in [Contributing](../../CONTRIBUTING.md), then run `npm run test:browser`.
