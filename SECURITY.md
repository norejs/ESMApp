# Security policy

Report vulnerabilities through [GitHub private vulnerability reporting](https://github.com/norejs/ESMApp/security/advisories/new). If private reporting is unavailable, contact a maintainer privately before disclosing details. Include the relevant package version, host and child topology, and a reproduction with synthetic data. Keep live credentials and personal data out of the report.

ESMApp's SSR fragments and ESM run with the trust of the host page. Register only trusted applications. The host authorizes entry and the application authorizes its own business operations. See the [trust and deployment contract](docs/ssr-extension-spec.md#assets-styles-and-trust).
