# node v22 bookworm based
FROM --platform=${BUILDPLATFORM} node:22@sha256:a9d1a8d55c021ed343f07bf360b214da01a663c00e1ea1ab925e64b296611a31 AS builder

# Set the working directory inside the container
WORKDIR /headlamp-plugins

# Add a build argument for the desired plugin to be built
ARG PLUGIN

# Validate that PLUGIN is a single safe plugin directory name
RUN case "$PLUGIN" in \
      ''|.*|-*|*/*|*..*|*[!A-Za-z0-9._-]*) \
        echo "Error: PLUGIN must be a valid plugin directory name" >&2; \
        exit 1 ;; \
    esac

# Create a directory for the plugin build
RUN mkdir -p "/headlamp-plugins/build/${PLUGIN}"

# Copy the plugin source code into the container
COPY ${PLUGIN} /headlamp-plugins/${PLUGIN}

# Install dependencies for the specified plugin
RUN echo "Installing deps for plugin $PLUGIN..." && \
    cd "/headlamp-plugins/$PLUGIN" && \
    npm ci

# Build the specified plugin
RUN echo "Building plugin $PLUGIN..." && \
    cd "/headlamp-plugins/$PLUGIN" && \
    npm run build

# Extract the built plugin to the build directory
RUN echo "Extracting plugin $PLUGIN..." && \
    cd "/headlamp-plugins/$PLUGIN" && \
    npx --no-install headlamp-plugin extract . "/headlamp-plugins/build/${PLUGIN}"

FROM alpine:3.25.1@sha256:deacde40308b959536d03736c06b3d40e090189155a25fe244ec5c606cf9dc2e AS final

# Create a non-root user and group
RUN addgroup -S headlamp && adduser -S headlamp -G headlamp

# Copy the built plugin files from the builder stage to the /plugins directory in the final image
COPY --from=builder --chown=headlamp:headlamp /headlamp-plugins/build/ /plugins/

# Set appropriate ownership and permissions (755 dirs, 644 files)
RUN chown -R headlamp:headlamp /plugins && \
    find /plugins -type d -exec chmod 755 {} + && \
    find /plugins -type f -exec chmod 644 {} +

LABEL org.opencontainers.image.source=https://github.com/headlamp-k8s/plugins
LABEL org.opencontainers.image.licenses=Apache-2.0

# Switch to non-root user
USER headlamp

# Set the default command to list the installed plugins
CMD ["sh", "-c", "echo Plugins installed at /plugins/:; ls /plugins/"]
