# Punah White-Label Twenty CRM (`kushagra0304/punah-twenty`)

Clean-room **AGPLv3** integration of **Twenty CRM** (pinned to upstream `v2.9.0` at tag `upstream-v2.9.0`) with **Punah Platform** (`../punah/`).

## Clean-Room & Licensing Invariant

- **Strict rule:** Never inspect, copy, modify, or depend on any Enterprise-licensed file.
- Enforced automatically on every non-doc push by [.github/workflows/punah-build-image.yml](.github/workflows/punah-build-image.yml) (`clean-room-check` runs in parallel with `build-front` and `build-server`, diffs `upstream-v2.9.0...HEAD`, and gates `assemble-and-push` so no Enterprise-licensed file can ever be shipped).
- Published publicly under **AGPLv3**; container images publish to `ghcr.io/kushagra0304/punah-twenty:latest` (`linux/amd64`).

## Product & Tenant Model (Model B + Option 1)

- **Model B (Isolated Workspace per Business Owner):** Every Direct End-User (`crm.meenainfotech.in`) and every Reseller Business Customer (`crm.<reseller-domain>`) gets a dedicated Twenty `WorkspaceEntity` (isolated `workspace_<id>` Postgres schema) bound to `(punahPartnerId, punahOwnerUserId, punahHostDomain)`. Multiple businesses under the same reseller share `crm.<reseller-domain>` with zero cross-business or `meenainfotech.in` visibility.
- **Option 1 (Native Team Invites for 100+ Sales Reps):** Business Owners launch via Punah SSO (`app.<domain>/x` → `/sso/authorize?app=crm` → `crm.<domain>/auth/callback?code=...`), which provisions/fetches their workspace and redirects to `/verify?loginToken=...`. Owners invite reps via `https://crm.<domain>/invite/<inviteHash>`; reps sign in directly on `https://crm.<domain>`.
- **Live Revocation:** Every authenticated request and token refresh enforces host ownership (`workspace.punahPartnerId === hostPartner.id`) and live Punah entitlement (45s Redis cache):
  - **Business Owner:** verified with `mode: "user"` + `credentialVersion` (owner password reset revokes only the owner's sessions).
  - **Invited Sales Reps:** verified with `mode: "workspace_owner"` against `workspace.punahOwnerUserId` (disabling/expiring the business's subscription or reseller locks out the owner **and all invited reps** within ≤45s, while owner password resets leave reps unaffected).

## Punah Touchpoints (SSO, White-Label & Customizations)

- **Core migration & entities:**
  - [1776000000000-add-punah-sso-fields.ts](packages/twenty-server/src/database/typeorm/core/migrations/common/1776000000000-add-punah-sso-fields.ts)
  - [workspace.entity.ts](packages/twenty-server/src/engine/core-modules/workspace/workspace.entity.ts), [from-workspace-entity-to-flat.util.ts](packages/twenty-server/src/engine/core-modules/workspace/utils/from-workspace-entity-to-flat.util.ts)
  - [user.entity.ts](packages/twenty-server/src/engine/core-modules/user/user.entity.ts), [from-user-entity-to-flat.util.ts](packages/twenty-server/src/engine/core-modules/user/utils/from-user-entity-to-flat.util.ts)
- **Isolated `punah-sso` NestJS module (`packages/twenty-server/src/engine/core-modules/punah-sso/`):**
  - [punah-platform-client.service.ts](packages/twenty-server/src/engine/core-modules/punah-sso/punah-platform-client.service.ts) — Redis-cached `/api/internal/hosts/resolve`, `/api/internal/sso/exchange`, `/api/internal/entitlements/verify`.
  - [punah-entitlement.service.ts](packages/twenty-server/src/engine/core-modules/punah-sso/punah-entitlement.service.ts) — Host isolation, live entitlement checks (`user` vs `workspace_owner`), and host-scoped workspace filtering.
  - [punah-sso.service.ts](packages/twenty-server/src/engine/core-modules/punah-sso/punah-sso.service.ts) — Idempotent Business Owner workspace provisioning with cross-workspace email-merge protection, PostgreSQL `23505` race recovery, and post-transaction cache invalidation.
  - [punah-sso.controller.ts](packages/twenty-server/src/engine/core-modules/punah-sso/punah-sso.controller.ts) — `GET /auth/callback` (strict `http`/`https` proto allowlist), `GET /auth/punah/launch`, `GET /auth/punah/host-branding` (minimal branding fields).
  - [punah-sso-core.module.ts](packages/twenty-server/src/engine/core-modules/punah-sso/punah-sso-core.module.ts) — `@Global()` core module imported in [core-engine.module.ts](packages/twenty-server/src/engine/core-modules/core-engine.module.ts) (and wired into [auth.module.ts](packages/twenty-server/src/engine/core-modules/auth/auth.module.ts)).
- **Minimal server hooks:**
  - [jwt.auth.strategy.ts](packages/twenty-server/src/engine/core-modules/auth/strategies/jwt.auth.strategy.ts), [access-token.service.ts](packages/twenty-server/src/engine/core-modules/auth/token/services/access-token.service.ts), [renew-token.service.ts](packages/twenty-server/src/engine/core-modules/auth/token/services/renew-token.service.ts) — Pass `requestHost` and enforce Punah entitlement on every JWT (`ACCESS`, `PLAYGROUND`, `APPLICATION_ACCESS`), API-key, and refresh check.
  - [auth.resolver.ts](packages/twenty-server/src/engine/core-modules/auth/auth.resolver.ts), [user.resolver.ts](packages/twenty-server/src/engine/core-modules/user/user.resolver.ts) — Host-scope `signIn`, `availableWorkspaces`, `checkWorkspaceInviteHashIsValid`, `findWorkspaceFromInviteHash`, `getLoginTokenFromCredentials`, `verifyEmailAndGetLoginToken`, `verifyEmailAndGetWorkspaceAgnosticToken`, `signUpInWorkspace`, and `getAuthTokensFromLoginToken` (passing user so `credentialVersion` is enforced on token exchange); block self-serve `signUp` and `signUpInNewWorkspace`.
  - [workspace-domains.service.ts](packages/twenty-server/src/engine/core-modules/domain/workspace-domains/services/workspace-domains.service.ts), [workspace-domain-config.type.ts](packages/twenty-server/src/engine/core-modules/domain/workspace-domains/types/workspace-domain-config.type.ts), [generate-front-config.ts](packages/twenty-server/src/utils/generate-front-config.ts), [client-config.service.ts](packages/twenty-server/src/engine/core-modules/client-config/services/client-config.service.ts), [client-config.entity.ts](packages/twenty-server/src/engine/core-modules/client-config/client-config.entity.ts), [config-variables.ts](packages/twenty-server/src/engine/core-modules/twenty-config/config-variables.ts) — Return `punahHostDomain` URLs, keep browser API calls same-origin (`window._env_ = {}`), and expose `isPunahSharedHostMode`.
- **Frontend (`packages/twenty-front`):**
  - States, types & JWT helper: `isPunahSharedHostModeState.ts`, `punahHostBrandingState.ts`, [ClientConfig.ts](packages/twenty-front/src/modules/client-config/types/ClientConfig.ts), `isWorkspaceAccessToken.ts` (checks `exp`), `useClientConfig.ts` (fetches host branding in parallel with `/client-config`).
  - Shared-host domain hooks: `useIsCurrentLocationOnAWorkspace.ts`, `useIsCurrentLocationOnDefaultDomain.ts`, `useGetPublicWorkspaceDataByDomain.ts`, `useRedirectToDefaultDomain.ts`, `useLastAuthenticatedWorkspaceDomain.ts`, `WorkspaceProviderEffect.tsx`, `useAuth.ts`.
  - White-label UI: `index.html`, `PageTitle.tsx`, `SignInUp.tsx`, `SignInUpGlobalScopeForm.tsx` (**Sign in via App Portal**), `NavigationDrawerOtherSection.tsx` (**Back to apps**), `useSettingsNavigationItems.tsx`.
- **Upstream build & metadata fixes:** Bumped unpublished `node-ical@0.20.1` → `0.21.0` in `packages/twenty-server/package.json` & `yarn.lock` (matching upstream Twenty), and set neutral `"description": "Self-hosted CRM"` in root `package.json`.

## Privacy & Zero-Phone-Home Hardening

- **Telemetry & Analytics Disabled:** Outbound telemetry and analytics calls are removed/disabled at runtime (`TELEMETRY_ENABLED=false`, `ANALYTICS_ENABLED=false`).
- **External Lookups Removed:** Requests to upstream icons, companies, and help-search services are removed/disabled (`ALLOW_REQUESTS_TO_TWENTY_ICONS=false`).
- **Background Crons Disabled:** Background npm version-check and enterprise API crons are disabled (`ENTERPRISE_API_URL=""`).
- **Email Hardening:** Outbound email tracking pixels and upstream branding are removed, with neutral default sender name (`EMAIL_FROM_NAME=CRM`).
- **Self-Hosted Assets:** Fonts and Monaco editor assets (`/monaco/vs`) are bundled locally instead of loaded from third-party CDNs; dev `mockServiceWorker.js` is stripped from production builds.
- **Third-Party Integrations & Headers Removed:** Removed `Sentry.init`, `OTLPMetricExporter`, FrontChat, captcha script loader, Vimeo embeds, Cal.com embed, `models.dev` fetch, `AutoTypings` (`unpkg.com`), ungated Google Maps, and Microsoft Office online document previews in `DocumentViewer`; disabled `x-powered-by` in [main.ts](packages/twenty-server/src/main.ts); replaced `manifest.json`, `robots.txt`, and favicon/branding (`crm-icon.svg`).
- **Default Dashboard & Iframe Hardening:** Removed the default `Stock market (Iframe)` (TradingView) demo widget from [compute-my-first-dashboard-widgets.util.ts](packages/twenty-server/src/engine/workspace-manager/twenty-standard-application/utils/page-layout-widget/compute-my-first-dashboard-widgets.util.ts). [IframeWidget.tsx](packages/twenty-front/src/modules/page-layout/widgets/iframe/components/IframeWidget.tsx) sets `referrerPolicy="no-referrer"`, while user-added HTTPS iframe widgets remain allowed via Caddy CSP `frame-src 'self' https:`.
- **Host-Scoped Client Config:** `/client-config` responses are scoped to the requesting host and omit unnecessary upstream metadata; server `*.js.map` source maps are stripped from the build output.
- **Build Telemetry & Neutral Metadata:** Yarn telemetry is disabled in `.yarnrc.yml` (`enableTelemetry: false`) and Docker build stages (`YARN_ENABLE_TELEMETRY=0 NX_DAEMON=false NX_NO_CLOUD=true`). CI builds with neutral `APP_VERSION=2.9.0` and neutral OCI image description (`Self-hosted CRM`).
- **Network Egress Lock-Down:** Production Caddy and Docker Compose `extra_hosts` lock down remaining upstream domains at the network layer (see `../punah/docs/deployment.md`).

## Build & Deployment

- **CI/CD:** Pushing to `main` runs a 4-job parallel pipeline (`clean-room-check` || `build-front` || `build-server` → `assemble-and-push`) in [.github/workflows/punah-build-image.yml](.github/workflows/punah-build-image.yml), with `concurrency` cancelling stale `main` runs (never tags). Host Ubuntu jobs compute deterministic pre-mutation SHA-256 `actions/cache@v4` keys (excluding tests/stories/mocks) and hand off `tar --zstd` artifacts (`retention-days: 1`, `compression-level: 0`). `assemble-and-push` builds the thin Alpine target `--target twenty-prebuilt` (`USER 1000:1000`, Docker cache on GHCR `:buildcache` with `mode=min,compression=zstd,compression-level=1,image-manifest=true,oci-mediatypes=true`). Verified wall times on free `ubuntu-latest`: **`~1m 44s`** server-only, **`~3m 05s`** front-only, **`~4m 51s`** dep change, **`0s`** doc-only (`paths-ignore: ['**.md']`). Standalone `--target twenty` / `--target twenty-server` remain available for local Docker-only builds.
- **Production rollout (AWS EC2 `ap-south-1` `i-0101e9d3fd9010b1c`):** See `../punah/docs/deployment.md` for EC2 stack, Caddy `on_demand_tls`, `tls-ask.py`, env vars, and backup cron.

### Build & Runtime Invariants (Do Not Break)

- **English-only (`en`) localization:** All 3 `lingui.config.ts` files (`twenty-front`, `twenty-server`, `twenty-emails`), runtime loaders (`dynamicActivate.ts`, `i18n.service.ts`, `i18n.utils.ts`), and `twenty-emails/vite.config.ts` are pinned to `en` only (no `twenty-shared/translations` import in `lingui.config.ts`). Keep `lingui extract` + `compile` in builds so new UI strings never render as hashed IDs.
- **`@wyw-in-js` (Linaria) build constraints:** `packages/twenty-ui/vite.config.ts` skips `dts`, `checker`, and `reportCompressedSize` when `DOCKER_BUILD=1`, **but `format: 'cjs'` must stay enabled** (`@wyw-in-js` evaluates `twenty-ui` via Node `require()`). `packages/twenty-front/vite.config.ts` sets `reportCompressedSize: false`, **but `vite-tsconfig-paths` must stay enabled** for `@wyw-in-js` Babel resolution.
- **Node & Yarn pinning:** Node `24.15.0` (matches `node:24.15.0-alpine3.23` and `yarn.config.cjs` `^24.5.0`) + vendored Yarn `4.13.0` (`enableScripts: false`, `YARN_ENABLE_GLOBAL_CACHE=true` + step-level `YARN_GLOBAL_FOLDER`). Do not flip `YARN_ENABLE_GLOBAL_CACHE=false` (changes global zip filenames).
- **Alpine runtime permissions:** `server-prod-deps` runs `yarn workspaces focus --production` as `USER 1000:1000`; `/app`, `/app/.yarn`, `/app/packages/twenty-*`, and `/home/node/.yarn/berry/cache` must be owned by `1000:1000` beforehand, and `dist/front` must be copied with `--chown=1000:1000` so `generateFrontConfig()` can rewrite `index.html` at startup.
