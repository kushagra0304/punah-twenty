# Punah White-Label Twenty CRM (`kushagra0304/punah-twenty`)

Clean-room **AGPLv3** integration of **Twenty CRM** (pinned to upstream `v2.9.0` at tag `upstream-v2.9.0`) with **Punah Platform** (`../punah/`).

## Clean-Room & Licensing Invariant

- **Strict rule:** Never inspect, copy, modify, or depend on any Enterprise-licensed file.
- Enforced automatically on every push by [.github/workflows/punah-build-image.yml](.github/workflows/punah-build-image.yml) (`clean-room-check` diffs `upstream-v2.9.0...HEAD` and fails if any Enterprise-licensed file was touched).
- Published publicly under **AGPLv3**; container images publish to `ghcr.io/kushagra0304/punah-twenty:latest` (`linux/amd64`).

## Product & Tenant Model (Model B + Option 1)

- **Model B (Isolated Workspace per Business Owner):** Every Direct End-User (`crm.meenainfotech.in`) and every Reseller Business Customer (`crm.<reseller-domain>`) gets a dedicated Twenty `WorkspaceEntity` (isolated `workspace_<id>` Postgres schema) bound to `(punahPartnerId, punahOwnerUserId, punahHostDomain)`. Multiple businesses under the same reseller share `crm.<reseller-domain>` with zero cross-business or `meenainfotech.in` visibility.
- **Option 1 (Native Team Invites for 100+ Sales Reps):** Business Owners launch via Punah SSO (`app.<domain>/x` → `/sso/authorize?app=crm` → `crm.<domain>/auth/callback?code=...`), which provisions/fetches their workspace and redirects to `/verify?loginToken=...`. Owners invite reps via `https://crm.<domain>/invite/<inviteHash>`; reps sign in directly on `https://crm.<domain>`.
- **Live Revocation:** Every authenticated request and token refresh enforces host ownership (`workspace.punahPartnerId === hostPartner.id`) and live Punah entitlement (45s Redis cache):
  - **Business Owner:** verified with `mode: "user"` + `credentialVersion` (owner password reset revokes only the owner's sessions).
  - **Invited Sales Reps:** verified with `mode: "workspace_owner"` against `workspace.punahOwnerUserId` (disabling/expiring the business's subscription or reseller locks out the owner **and all invited reps** within ≤45s, while owner password resets leave reps unaffected).

## Punah Touchpoints (Everything Else Is Untouched Upstream `v2.9.0`)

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
- **Upstream build fix:** Bumped unpublished `node-ical@0.20.1` → `0.21.0` in `packages/twenty-server/package.json` & `yarn.lock` (matching upstream Twenty).

## Build & Deployment

- **CI/CD:** Pushing to `main` builds and pushes `ghcr.io/kushagra0304/punah-twenty:latest` via GitHub Actions (use `[skip ci]` in commit message for doc-only commits).
- **Production rollout (AWS EC2 `ap-south-1` `i-0101e9d3fd9010b1c`):** See `../punah/docs/deployment.md` for EC2 stack, Caddy `on_demand_tls`, `tls-ask.py`, env vars, and backup cron.
