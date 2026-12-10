# Backstage

## Plugin settings

Each cluster can have its own HTTP or HTTPS Backstage base URL. The settings
schema describes the cluster-keyed object for administrator validation. The
existing cluster selector UI is retained because schema-generated forms do not
render dynamic cluster maps. On schema-capable hosts it consumes the same
experimental/preview effective administrator or cluster value; managed
clusters are hidden or read-only as configured. Older hosts retain ConfigStore
behavior.

Invalid URLs are rejected in the schema and at runtime and never become
redirect targets. This configuration selects an external link only; it does
not grant Kubernetes or Backstage permissions.

The Backstage plugin adds a Open with Backstage button to the resource detail view. If
the plugin detects that the page is inside a Backstage iframe, it will send a
message to the parent page to open the resource in the Backstage UI.

## Steps to run in dev mode

1. Install the dependencies

```bash
npm install
```

2. Run the plugin

```bash
npm run start
```

## Steps to build the plugin

1. Install the dependencies

```bash
npm install
```

2. Build the plugin

```bash
npm run build
```

**IMPORTANT:** This plugin is in early development and is not yet ready for production use. Using it may incur
in costs from the AI provider! Use at your own risk.
