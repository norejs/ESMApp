# @norejs/esmapp-contract

ESMApp v1 request, fragment, and activation contracts.

The package exposes TypeScript types and platform-only helpers for child
addresses, fragment query encoding, target matching, and scoped mount plans.
It also defines `NavigationPort` for the child router and `HostNavigationPort`
for the host location stream used while an SSR plan is being replaced. The host
and application runtime are provided by `@norejs/esmapp`.

Run the repository's `npm run test:contract` and `npm run test:protocol`
commands to verify the state model and the compiled transport behavior.

[React Router integration and migration](https://github.com/norejs/ESMApp/blob/main/docs/react-router.md)
