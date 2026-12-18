# Security policy

Report potential vulnerabilities through GitHub's private vulnerability reporting when it is available. If it is unavailable, contact a repository maintainer privately before sharing reproduction details or credentials.

Describe the affected package version, deployment topology, origins, and expected permissions. Test credentials and synthetic application data are sufficient for a report.

The SDK's message boundary assumes an explicitly configured host and child origin. Same-origin Portal is for trusted applications and shares the host document. Host registration, session management, server-side business authorization, and browser embedding policies belong to the consuming deployment. See the [deployment guide](docs/deployment.md).
