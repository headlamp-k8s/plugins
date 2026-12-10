# Plugin Catalog

This plugin enhances Headlamp by adding a plugin catalog powered by ArtifactHub.

## Settings

Open **Settings > Plugins > plugin-catalog** to choose whether the catalog shows
only official plugins or only verified plugins. Both filters are enabled by default.
Changes are saved automatically when a switch is toggled; there is no Save or
Cancel step.

With the `aks-desktop` plugin enabled and compatible, the catalog defaults to
**AKS optimized** plugins. Turning the filter off shows only Headlamp
organization plugins after confirmation. Disabling the AKS plugin restores
the stock filters; each mode keeps its saved preferences.

These filters are declared in `headlamp.settingsSchema`. The custom page is
retained because it selects only the controls relevant to Headlamp or AKS
Desktop, while consuming effective experimental/preview administrator and
cluster values. Hidden filters are omitted and disabled filters are read-only.

## Developing Headlamp Plugins

### Setting up the Environment

1. Run the Headlamp app from the main branch:

   ```bash
   cd headlamp-k8s/headlamp/app
   npm install
   npm start
   ```

2. Set up the Plugin Catalog:

   ```bash
   cd headlamp-k8s/plugins/plugin-catalog
   npm install
   npm start
   ```

After completing these steps, you'll see the Plugin Catalog link in the sidebar.

### Additional Resources

For comprehensive information on developing Headlamp plugins, explore the following resources:

- [Getting Started Guide](https://headlamp.dev/docs/latest/development/plugins/): Learn how to create a new Headlamp plugin.
- [API Reference](https://headlamp.dev/docs/latest/development/api/): Detailed documentation of available APIs.
- [UI Component Storybook](https://headlamp.dev/docs/latest/development/frontend/#storybook): Discover pre-existing components for your plugin.
- [Plugin Examples](https://github.com/headlamp-k8s/headlamp/tree/main/plugins/examples): Explore real-world plugin implementations.

## Contributing

We welcome contributions! If you have ideas for improvements or encounter any issues, please open an issue or submit a pull request on our [GitHub repository](https://github.com/headlamp-k8s/plugins).
