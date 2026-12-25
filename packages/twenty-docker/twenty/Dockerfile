# syntax=docker/dockerfile:1

# ===========================================================================
# Shared runtime base (Alpine + apk tools + UID/GID 1000 writable dirs)
# ===========================================================================

FROM node:24.15.0-alpine3.23@sha256:d1b3b4da11eefd5941e7f0b9cf17783fc99d9c6fc34884a665f40a06dbdfc94f AS runtime-base

RUN apk add --no-cache \
    'curl>=8.19.0-r0' \
    'nghttp2-libs>=1.69.0-r0' \
    'postgresql18-client>=18.4-r0' \
    jq

COPY ./packages/twenty-docker/twenty/entrypoint.sh /app/entrypoint.sh
RUN chmod +x /app/entrypoint.sh && \
    mkdir -p /app/.yarn \
             /app/.local-storage \
             /app/packages/twenty-server/.local-storage \
             /app/packages/twenty-shared \
             /app/packages/twenty-emails \
             /app/packages/twenty-client-sdk \
             /home/node/.yarn/berry/cache && \
    chown -R 1000:1000 /app /home/node/.yarn


# ===========================================================================
# Production dependency stage (runs directly as USER 1000:1000 — zero COPY --chown)
# ===========================================================================

FROM runtime-base AS server-prod-deps

WORKDIR /app
ENV YARN_ENABLE_TELEMETRY=0 \
    YARN_ENABLE_GLOBAL_CACHE=true \
    YARN_GLOBAL_FOLDER=/home/node/.yarn/berry \
    YARN_ENABLE_HARDENED_MODE=false \
    NX_DAEMON=false \
    NX_NO_CLOUD=true

COPY --chown=1000:1000 ./package.json ./yarn.lock ./.yarnrc.yml ./tsconfig.base.json ./nx.json /app/
COPY --chown=1000:1000 ./.yarn/releases /app/.yarn/releases
COPY --chown=1000:1000 ./.yarn/patches /app/.yarn/patches

COPY --chown=1000:1000 ./packages/twenty-emails/package.json /app/packages/twenty-emails/
COPY --chown=1000:1000 ./packages/twenty-server/package.json /app/packages/twenty-server/
COPY --chown=1000:1000 ./packages/twenty-server/patches /app/packages/twenty-server/patches
COPY --chown=1000:1000 ./packages/twenty-shared/package.json /app/packages/twenty-shared/
COPY --chown=1000:1000 ./packages/twenty-client-sdk/package.json /app/packages/twenty-client-sdk/

USER 1000:1000

RUN --mount=type=cache,id=yarn-prod,target=/home/node/.yarn/berry/cache,uid=1000,gid=1000 \
    yarn workspaces focus --production twenty-emails twenty-shared twenty-client-sdk twenty-server


# ===========================================================================
# Target: twenty-prebuilt (thin CI target — host-built dist/ + build/)
#   docker build --target twenty-prebuilt -f packages/twenty-docker/twenty/Dockerfile .
# ===========================================================================

FROM server-prod-deps AS twenty-prebuilt

WORKDIR /app/packages/twenty-server

ARG APP_VERSION
ENV APP_VERSION=$APP_VERSION
ENV TELEMETRY_ENABLED=false \
    ALLOW_REQUESTS_TO_TWENTY_ICONS=false \
    ANALYTICS_ENABLED=false \
    EMAIL_FROM_NAME=CRM \
    ENTERPRISE_API_URL=""

# Host-built workspace libraries, server dist, and frontend static build
# (--chown=1000:1000 on dist/front is required because generateFrontConfig() rewrites index.html on startup)
COPY --chown=1000:1000 ./packages/twenty-shared/dist /app/packages/twenty-shared/dist
COPY --chown=1000:1000 ./packages/twenty-emails/dist /app/packages/twenty-emails/dist
COPY --chown=1000:1000 ./packages/twenty-client-sdk/dist /app/packages/twenty-client-sdk/dist
COPY --chown=1000:1000 ./packages/twenty-server/dist /app/packages/twenty-server/dist
COPY --chown=1000:1000 ./packages/twenty-front/build /app/packages/twenty-server/dist/front

LABEL org.opencontainers.image.description="Self-hosted CRM"

USER 1000:1000

CMD ["node", "dist/main"]
ENTRYPOINT ["/app/entrypoint.sh"]


# ===========================================================================
# Standalone local build stages (for building without host prebuild)
# ===========================================================================

FROM node:24.15.0-alpine3.23@sha256:d1b3b4da11eefd5941e7f0b9cf17783fc99d9c6fc34884a665f40a06dbdfc94f AS front-deps

WORKDIR /app
ENV YARN_ENABLE_TELEMETRY=0 \
    YARN_ENABLE_GLOBAL_CACHE=true \
    YARN_GLOBAL_FOLDER=/root/.yarn/berry \
    NX_DAEMON=false \
    NX_NO_CLOUD=true \
    DOCKER_BUILD=1

COPY ./package.json ./yarn.lock ./.yarnrc.yml ./tsconfig.base.json ./nx.json /app/
COPY ./.yarn/releases /app/.yarn/releases
COPY ./.yarn/patches /app/.yarn/patches

COPY ./packages/twenty-ui/package.json /app/packages/twenty-ui/
COPY ./packages/twenty-shared/package.json /app/packages/twenty-shared/
COPY ./packages/twenty-front/package.json /app/packages/twenty-front/
COPY ./packages/twenty-front-component-renderer/package.json /app/packages/twenty-front-component-renderer/
COPY ./packages/twenty-sdk/package.json /app/packages/twenty-sdk/
COPY ./packages/twenty-client-sdk/package.json /app/packages/twenty-client-sdk/

RUN --mount=type=cache,id=yarn-front,target=/root/.yarn/berry/cache \
    yarn workspaces focus twenty twenty-front twenty-front-component-renderer twenty-ui twenty-shared twenty-sdk twenty-client-sdk


FROM node:24.15.0-alpine3.23@sha256:d1b3b4da11eefd5941e7f0b9cf17783fc99d9c6fc34884a665f40a06dbdfc94f AS server-deps

WORKDIR /app
ENV YARN_ENABLE_TELEMETRY=0 \
    YARN_ENABLE_GLOBAL_CACHE=true \
    YARN_GLOBAL_FOLDER=/root/.yarn/berry \
    NX_DAEMON=false \
    NX_NO_CLOUD=true \
    DOCKER_BUILD=1

COPY ./package.json ./yarn.lock ./.yarnrc.yml ./tsconfig.base.json ./nx.json /app/
COPY ./.yarn/releases /app/.yarn/releases
COPY ./.yarn/patches /app/.yarn/patches

COPY ./packages/twenty-emails/package.json /app/packages/twenty-emails/
COPY ./packages/twenty-server/package.json /app/packages/twenty-server/
COPY ./packages/twenty-server/patches /app/packages/twenty-server/patches
COPY ./packages/twenty-shared/package.json /app/packages/twenty-shared/
COPY ./packages/twenty-client-sdk/package.json /app/packages/twenty-client-sdk/

RUN --mount=type=cache,id=yarn-server,target=/root/.yarn/berry/cache \
    yarn workspaces focus twenty twenty-server twenty-emails twenty-shared twenty-client-sdk


FROM server-deps AS twenty-server-build

# Build workspace libraries in their own cached layers BEFORE copying twenty-server
COPY ./packages/twenty-shared /app/packages/twenty-shared
RUN cd /app/packages/twenty-shared && npx vite build

COPY ./packages/twenty-client-sdk /app/packages/twenty-client-sdk
RUN cd /app/packages/twenty-client-sdk && npx vite build

COPY ./packages/twenty-emails /app/packages/twenty-emails
RUN cd /app/packages/twenty-emails && \
    npx lingui extract --overwrite --clean && \
    npx lingui compile --typescript && \
    npx vite build

# Now copy and build twenty-server (edits here do NOT rebuild libs or prod node_modules)
COPY ./packages/twenty-server /app/packages/twenty-server

RUN cd /app/packages/twenty-server && \
    npx lingui extract --overwrite --clean && \
    npx lingui compile --typescript && \
    node -e "const fs=require('fs'),p='.swcrc',j=JSON.parse(fs.readFileSync(p,'utf8'));j.sourceMaps=false;fs.writeFileSync(p,JSON.stringify(j,null,2))" && \
    npx rimraf dist && \
    npx nest build --path ./tsconfig.build.json && \
    mkdir -p dist/assets/twenty-client-sdk && \
    cp ../twenty-client-sdk/package.json dist/assets/twenty-client-sdk/ && \
    cp -r ../twenty-client-sdk/dist dist/assets/twenty-client-sdk/dist && \
    rm -rf dist/packages/twenty-server/test


FROM front-deps AS twenty-front-build

# Build workspace libraries in their own cached layers BEFORE copying twenty-front
COPY ./packages/twenty-shared /app/packages/twenty-shared
RUN cd /app/packages/twenty-shared && npx vite build

COPY ./packages/twenty-ui /app/packages/twenty-ui
RUN cd /app/packages/twenty-ui && npx vite build

COPY ./packages/twenty-sdk /app/packages/twenty-sdk
RUN cd /app/packages/twenty-sdk && npx vite build -c vite.config.browser.ts

COPY ./packages/twenty-front-component-renderer /app/packages/twenty-front-component-renderer
RUN cd /app/packages/twenty-front-component-renderer && npx vite build -c vite.config.ts

# Now copy and build twenty-front (edits here do NOT rebuild upstream libs)
COPY ./packages/twenty-front /app/packages/twenty-front

RUN cd /app/packages/twenty-front && \
    npx lingui extract --overwrite --clean && \
    npx lingui compile --typescript

# To skip the memory-intensive frontend build, pre-build on the host:
#   npx vite build
# The check below will use packages/twenty-front/build/ if it already exists.
RUN if [ -d /app/packages/twenty-front/build ]; then \
      echo "Using pre-built frontend from host"; \
    else \
      cd /app/packages/twenty-front && NODE_OPTIONS="--max-old-space-size=8192" npx vite build; \
    fi

# Copy local Monaco editor assets and remove dev mock service worker
RUN rm -rf /app/packages/twenty-front/build/monaco && \
    mkdir -p /app/packages/twenty-front/build/monaco && \
    if [ -d /app/node_modules/monaco-editor/min/vs ]; then \
      cp -r /app/node_modules/monaco-editor/min/vs /app/packages/twenty-front/build/monaco/vs; \
    elif [ -d /app/packages/twenty-front/node_modules/monaco-editor/min/vs ]; then \
      cp -r /app/packages/twenty-front/node_modules/monaco-editor/min/vs /app/packages/twenty-front/build/monaco/vs; \
    else \
      echo "ERROR: monaco-editor/min/vs not found" >&2; \
      exit 1; \
    fi && \
    rm -f /app/packages/twenty-front/build/mockServiceWorker.js


# ===========================================================================
# Target: twenty-server (standalone server only, no frontend)
#   docker build --target twenty-server -f packages/twenty-docker/twenty/Dockerfile .
# ===========================================================================

FROM server-prod-deps AS twenty-server

WORKDIR /app/packages/twenty-server

ARG APP_VERSION
ENV APP_VERSION=$APP_VERSION
ENV TELEMETRY_ENABLED=false \
    ALLOW_REQUESTS_TO_TWENTY_ICONS=false \
    ANALYTICS_ENABLED=false \
    EMAIL_FROM_NAME=CRM \
    ENTERPRISE_API_URL=""

# Compiled workspace library + server dist (node_modules already live in server-prod-deps)
COPY --chown=1000:1000 --from=twenty-server-build /app/packages/twenty-shared/dist /app/packages/twenty-shared/dist
COPY --chown=1000:1000 --from=twenty-server-build /app/packages/twenty-emails/dist /app/packages/twenty-emails/dist
COPY --chown=1000:1000 --from=twenty-server-build /app/packages/twenty-client-sdk/dist /app/packages/twenty-client-sdk/dist
COPY --chown=1000:1000 --from=twenty-server-build /app/packages/twenty-server/dist /app/packages/twenty-server/dist

LABEL org.opencontainers.image.description="Self-hosted CRM"

USER 1000:1000

CMD ["node", "dist/main"]
ENTRYPOINT ["/app/entrypoint.sh"]


# ===========================================================================
# Target: twenty-server-aws (server only + aws-cli, no frontend)
#   docker build --target twenty-server-aws -f packages/twenty-docker/twenty/Dockerfile .
# ===========================================================================

FROM twenty-server AS twenty-server-aws

USER root
RUN apk add --no-cache aws-cli
USER 1000:1000


# ===========================================================================
# Target: twenty (standalone server + frontend)
#   docker build --target twenty -f packages/twenty-docker/twenty/Dockerfile .
# ===========================================================================

FROM twenty-server AS twenty

COPY --chown=1000:1000 --from=twenty-front-build /app/packages/twenty-front/build /app/packages/twenty-server/dist/front

LABEL org.opencontainers.image.description="Self-hosted CRM"


# ===========================================================================
# Target: twenty-aws (server + frontend + aws-cli)
#   docker build --target twenty-aws -f packages/twenty-docker/twenty/Dockerfile .
# ===========================================================================

FROM twenty AS twenty-aws

USER root
RUN apk add --no-cache aws-cli
USER 1000:1000


# ===========================================================================
# Target: twenty-app-dev (all-in-one with Postgres + Redis)
#   docker build --target twenty-app-dev -f packages/twenty-docker/twenty/Dockerfile .
# ===========================================================================

FROM alpine:3.20 AS s6-fetch
ARG S6_OVERLAY_VERSION=3.2.0.2
ARG TARGETARCH
RUN if [ "$TARGETARCH" = "arm64" ]; then echo "aarch64" > /tmp/s6arch; \
    else echo "x86_64" > /tmp/s6arch; fi
RUN S6_ARCH=$(cat /tmp/s6arch) && \
    wget -O /tmp/s6-overlay-noarch.tar.xz \
      "https://github.com/just-containers/s6-overlay/releases/download/v${S6_OVERLAY_VERSION}/s6-overlay-noarch.tar.xz" && \
    wget -O /tmp/s6-overlay-noarch.tar.xz.sha256 \
      "https://github.com/just-containers/s6-overlay/releases/download/v${S6_OVERLAY_VERSION}/s6-overlay-noarch.tar.xz.sha256" && \
    wget -O /tmp/s6-overlay-arch.tar.xz \
      "https://github.com/just-containers/s6-overlay/releases/download/v${S6_OVERLAY_VERSION}/s6-overlay-${S6_ARCH}.tar.xz" && \
    wget -O /tmp/s6-overlay-arch.tar.xz.sha256 \
      "https://github.com/just-containers/s6-overlay/releases/download/v${S6_OVERLAY_VERSION}/s6-overlay-${S6_ARCH}.tar.xz.sha256" && \
    cd /tmp && \
    NOARCH_SUM=$(awk '{print $1}' s6-overlay-noarch.tar.xz.sha256) && \
    ARCH_SUM=$(awk '{print $1}' s6-overlay-arch.tar.xz.sha256) && \
    echo "$NOARCH_SUM  s6-overlay-noarch.tar.xz" | sha256sum -c - && \
    echo "$ARCH_SUM  s6-overlay-arch.tar.xz" | sha256sum -c -

FROM node:24.15.0-alpine3.23@sha256:d1b3b4da11eefd5941e7f0b9cf17783fc99d9c6fc34884a665f40a06dbdfc94f AS twenty-app-dev

# s6-overlay
COPY --from=s6-fetch /tmp/s6-overlay-noarch.tar.xz /tmp/
COPY --from=s6-fetch /tmp/s6-overlay-arch.tar.xz /tmp/
RUN tar -C / -Jxpf /tmp/s6-overlay-noarch.tar.xz \
 && tar -C / -Jxpf /tmp/s6-overlay-arch.tar.xz \
 && rm /tmp/s6-overlay-*.tar.xz

RUN apk add --no-cache \
    postgresql18 postgresql18-contrib \
    redis \
    curl jq su-exec

# Workspace root config + production node_modules
COPY --from=server-prod-deps /app/package.json /app/yarn.lock /app/.yarnrc.yml /app/
COPY --from=server-prod-deps /app/tsconfig.base.json /app/nx.json /app/
COPY --from=server-prod-deps /app/.yarn /app/.yarn
COPY --from=server-prod-deps /app/node_modules /app/node_modules

# Server package (compiled dist + package.json only, no src/)
COPY --from=twenty-server-build /app/packages/twenty-server/package.json /app/packages/twenty-server/
COPY --from=twenty-server-build /app/packages/twenty-server/dist /app/packages/twenty-server/dist
COPY --from=twenty-server-build /app/packages/twenty-server/patches /app/packages/twenty-server/patches

# Workspace packages (dist + package.json; node_modules symlinks resolve to these)
COPY --from=twenty-server-build /app/packages/twenty-shared/package.json /app/packages/twenty-shared/
COPY --from=twenty-server-build /app/packages/twenty-shared/dist /app/packages/twenty-shared/dist
COPY --from=twenty-server-build /app/packages/twenty-emails/package.json /app/packages/twenty-emails/
COPY --from=twenty-server-build /app/packages/twenty-emails/dist /app/packages/twenty-emails/dist
COPY --from=twenty-server-build /app/packages/twenty-client-sdk/package.json /app/packages/twenty-client-sdk/
COPY --from=twenty-server-build /app/packages/twenty-client-sdk/dist /app/packages/twenty-client-sdk/dist

# Frontend static build
COPY --from=twenty-front-build /app/packages/twenty-front/build /app/packages/twenty-server/dist/front

# Source maps are not needed in the dev image (no Sentry)
RUN find /app/packages/twenty-server/dist -name '*.js.map' -delete

# s6 service definitions
COPY packages/twenty-docker/twenty-app-dev/rootfs/ /

RUN mkdir -p /data/postgres /data/redis /app/packages/twenty-server/.local-storage \
 && chown -R postgres:postgres /data/postgres \
 && chown 1000:1000 /data/redis /app/packages/twenty-server/.local-storage

ARG APP_VERSION=0.0.0

ENV S6_KEEP_ENV=1
ENV PG_DATABASE_URL=postgres://twenty:twenty@localhost:5432/default \
    SERVER_URL=http://localhost:2020 \
    REDIS_URL=redis://localhost:6379 \
    STORAGE_TYPE=local \
    APP_SECRET=twenty-app-dev-secret-not-for-production \
    APP_VERSION=$APP_VERSION \
    NODE_ENV=development \
    NODE_PORT=2020 \
    DISABLE_DB_MIGRATIONS=true \
    DISABLE_CRON_JOBS_REGISTRATION=true \
    IS_BILLING_ENABLED=false \
    SIGN_IN_PREFILLED=true \
    APPLICATION_LOG_DRIVER=CONSOLE

EXPOSE 2020
VOLUME ["/data/postgres", "/app/packages/twenty-server/.local-storage"]

LABEL org.opencontainers.image.description="Self-hosted CRM"

ENTRYPOINT ["/init"]
