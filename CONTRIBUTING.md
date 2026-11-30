# Contributing to Headlamp Plugins

Contributions to this repository are accepted under the [Apache 2.0 license](./LICENSE). For general guidelines—including the Code of Conduct, Kinvolk Git/commit practices, Community Monthly Call, and PR expectations—see the main [Headlamp Contribution Guidelines](https://headlamp.dev/docs/latest/contributing/).

## Filing Issues and Security Reports

- **Bugs and feature requests:** Search [existing issues](https://github.com/headlamp-k8s/plugins/issues) first, then open a new issue with the affected plugin name, reproduction steps, and relevant logs or screenshots.
- **Security issues:** Please follow [SECURITY.md](./SECURITY.md) rather than opening a public issue.
- **Questions / complex changes:** Discuss new plugins or major changes in [#headlamp](https://kubernetes.slack.com/messages/headlamp) on Kubernetes Slack.

## Submitting a Pull Request

1. **Build, typecheck, lint, format, and test** from the directory of each plugin you modify:

   ```bash
   cd <plugin-directory>
   npm ci
   npm run build
   npm run tsc
   npm run lint
   npm run format -- --check
   npm run test
   ```

2. **Use atomic, signed-off commits** prefixed with the plugin name:

   ```bash
   git commit -s -m "<plugin>: <description of changes>"
   ```

   All commits require a `Signed-off-by` trailer (Developer Certificate of Origin).
