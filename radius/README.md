# Radius

The Radius plugin provides a way to visualize and manage Radius applications. It builds upon the work of [Radius](https://radapp.io/) .

Radius is a cloud-native application platform that enables developers to collaborate with platform engineers to deliver and manage cloud-native applications across public clouds and private infrastructure.

The Radius Headlamp plugin provides comprehensive views in Headlamp for Radius applications, environments and other Radius resources.
The plugin adds a new item (Radius) to the sidebar to give the user an overview of the Radius installation on the cluster.

## Plugin settings

**UCP API Version** selects the Radius date-based API version used for UCP
requests. It defaults to `2023-10-01-preview`.

On Headlamp hosts with the experimental/preview schema settings API, the
generated form and effective administrator or cluster values are used. Older
hosts keep the custom form, ConfigStore behavior, and the historical
localStorage fallback. Invalid values never enter request paths and fall back
to the default.

## Radius Installation

Please refer to the [official installation guide](https://docs.radapp.io/tutorials/install-radius/) for Radius to learn how to install it.

## Plugin Installation in Headlamp for Desktop

Go to the Plugin Catalog, search for the Radius plugin, and click the Install button. Reload the UI (Navigation menu > Reload, or use the notification after installing the plugin) to see the new Radius item in the sidebar.

## Resources

- [Radius Documentation](https://docs.radapp.io/)
- [Radius GitHub Repository](https://github.com/radius-project/radius)
- [Headlamp Documentation](https://headlamp.dev/)
- [Headlamp GitHub Repository](https://github.com/headlamp-k8s/headlamp)
