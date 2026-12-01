# Headlamp Plugins Architecture

This repository contains the official Headlamp plugins. Each top-level
plugin directory is an independent npm package with its own source, tests,
dependencies, and README.

Plugins use the `@kinvolk/headlamp-plugin` SDK to register UI and Kubernetes
extensions, including routes, sidebar entries, resource views, and detail
sections. The SDK and Headlamp APIs remain the shared boundary; plugin-specific
behavior belongs in the plugin package.

Pull request CI discovers changed plugin directories and runs each plugin's
build, typecheck, lint, format, and test commands. Plugin releases are packaged,
signed, and attested by `.github/workflows/prepare-plugin-release.yml`.

See [CONTRIBUTING.md](../CONTRIBUTING.md) for development commands and
[docs/releases.md](releases.md) for the release process.
