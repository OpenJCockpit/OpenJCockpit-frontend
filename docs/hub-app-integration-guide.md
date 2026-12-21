# Adding a federated app

The dashboard (`apps/dashboard`) is the host. It reads `public/federation.manifest.json` at startup,
registers each entry with Module Federation at runtime and loads `<name>/app`. A remote that is down, slow
(5 s) or exports something that is not an `AppDefinition` is skipped and listed in the "Some apps are
unavailable" notice. No host code changes to add an app.

## Steps

1. Create `libs/<name>-hub` (tag `type:feature`) exporting an `AppDefinition` and its relative routes. See `libs/skills-hub`.
2. Copy `apps/remote-skills-hub` to `apps/remote-<name>` (tag `type:remote`): set `name` and `exposes['./app']` in `vite.config.ts`, a fixed dev port (4403+), and re-export the definition plus `contractVersion` in `src/app-entry.ts`.
3. Add the lib alias to `tsconfig.base.json` and the remote to the `start:hub` / `build:hub` scripts.
4. Add `"<name>": "<origin>/mf-manifest.json"` to the host manifest.

### A remote with several apps

A remote may export `apps` (an `AppDefinition[]`) instead of `app`; the host accepts either and every entry must pass `isAppDefinition`. `remote-specs` does this: `src/app-entry.ts` re-exports `specsApps as apps`, and `src/specsApps.ts` defines workflow, spec-files and spec-queue, each with its own `route`, `order` and `loadRoutes`. Use it when several apps share one bundle; otherwise use one remote per app.

### An app found at run time

An agent runtime serves its own management frontend, so the host cannot list it in its manifest. `libs/runtimes-hub` (`apps/remote-runtimes`, Runtime Management) lists the runtimes that registered with the platform and mounts the chosen one under `/runtime-management/<id>` with `useRemoteAppLoader()`. The platform relays that frontend under `/api/agent-runtimes/<id>/ui/`, so it has the dashboard's origin: its code is as trusted as the dashboard itself. The frontend lives in the [OpenJCockpit-Agent-Runtime](https://github.com/OpenJCockpit/OpenJCockpit-Agent-Runtime) repository (`frontend/`) and builds against this repository's `ui`, `api`, `i18n` and `hub-contract` libraries and `module-federation.shared.ts`. A runtime may be older than the dashboard, so keep changes to those additive.

## Shell contexts

The host provides these; a remote reads them through hooks from `@openjcockpit/hub-contract` and never takes them as props (the host only mounts the remote's routes):

| Hook                                       | Gives                                                                                                                                   |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------- |
| `useHubSession()`                          | User, permissions (realm roles).                                                                                                        |
| `useHubProject()` / `useSelectedProject()` | Projects, the selected one, `select(id)`. Wrap pages that need one in `<RequireProject>`, which sends the user to `/projects` and back. |
| `useHubHeader()`                           | The host's header element to render in the remote's layout; undefined in a standalone harness. Link back with `DASHBOARD_PATH`.         |
| `useRemoteAppLoader()`                     | Loads an app that is not in the manifest, by its manifest URL, with the same origin check, validation and timeout. See below. |
| `useHubTheme()`                            | `preference`, `resolved`, `setPreference`; the host sets `data-theme` on `<html>`. Style with tokens, not hard-coded colours.           |
| `useAppRegistry()` / `useBadgeFor(id)`     | Host side: the loaded apps and their badge counts.                                                                                      |

HTTP goes through the shared `@openjcockpit/api` singleton (host token, 401 refresh, error translation); the contract has no separate client. `api`, i18n, react-query and `@openjcockpit/ui` are shared singletons, so a remote registers its strings on the host's i18n instance.

## Rules

- `shared` comes from `module-federation.shared.ts` (react, react-dom, react-router, react-query, i18next, react-i18next, `@openjcockpit/api`, `@openjcockpit/i18n`, `@openjcockpit/ui`, `@openjcockpit/hub-contract`). A private copy of any of them breaks hooks or the session context.
- Remotes read the session with `useHubSession()` and never import `keycloak-js` or `@openjcockpit/auth` (lint rule).
- Gate pages with `<RequirePermission any={[...]}>`; permissions are Keycloak realm roles.
- The contract is additive only. Bump `HUB_CONTRACT_VERSION` only when a host must understand the change; the host rejects a remote with a higher version.
- Manifest origins must be the host origin, listed in `/config.json` `federation.allowedOrigins` (or `VITE_FEDERATION_ALLOWED_ORIGINS`), or localhost in dev.

## Settings sections

An app contributes forms to the host's Settings page through `AppDefinition.settings` (contract version 2). The host owns the URL (`/settings/<id>`, or `/project-settings/<id>` for sections with `screen: 'project'`), the sub-navigation, the heading (`titleKey`/`descriptionKey`, resolved in the host's `dashboard` namespace under `settings.sections.*`, like widget titles) and the "select a project" guard (`requiresProject`).

- `component` is lazy and content only: no `AppShell`, header, back button or `<h1>`. Its default export wraps itself in the remote's translation provider.
- `requiredPermissions` is any-of; a section the session may not open is hidden and its URL answers 403. Ids must be unique across apps (the first wins, the rest are ignored with a warning).
- Order sections with `order` (bands: Workspace 10-99, Integrations 100-199, Project integrations 200-299) and group them with `groupKey`.
- `screen` (`'settings'`, the default, or `'project'`) picks the screen: global Settings or the selected project's settings, each with its own sidebar entry and sub-navigation. Put sections that configure a project (or need one) on `'project'`.
- `groupKey` is the typed `SettingsGroupKey` union (`settings.groups.general`, `.integrations`, `.project`, `.projectIntegrations`, `.other`), so a typo fails `tsc`.
- An app that only contributes settings sets `showInNav: false`.

### Building the section body

Build the body from the `@openjcockpit/ui` settings blocks, not your own page chrome:

- `SettingsGroup` for each concern (titled block, optional description; its id is a deep-link anchor), `SettingsRow` for a single toggle or select that applies immediately, `SettingsForm` for anything with an explicit Save (it supplies the grid, error summary, sticky Save/Reset footer and reports its dirty state to the host's unsaved-changes guard), `SettingsStatus` for connection health, `DangerZone` for destructive actions.
- Load and save with `useSettingsResource` from `@openjcockpit/settings` (draft, dirty, saving, saved, error, reset) and take the button labels from `useSettingsFormLabels`.
- No `<h1>`, no `Panel`, no own Save styling. ESLint enforces this on section body files (`*Settings*.tsx`, `*Settings/**`, `*Section.tsx`): `<h1>` and importing `Panel` from `@openjcockpit/ui` are errors, as are inline styles.
- The guard covers the nav, `SettingsLink` and tab close. It does not cover the browser back button (the host uses `<BrowserRouter>`, not a data router). `e2e/specs/settings-unsaved-guard.spec.ts` proves the nav path.
- A remote at contract version 1 keeps working but contributes no settings.

## Deployment

One image per deployable. The host (`apps/dashboard/Dockerfile`) and each remote (`deploy/remote/Dockerfile`, `--build-arg REMOTE=remote-<name>`) are built from ``.

Host env, rendered by nginx at container start (all `no-store`):

| Variable                          | Default | Effect                                                                                            |
| --------------------------------- | ------- | ------------------------------------------------------------------------------------------------- |
| `FEDERATION_MANIFEST`             | `{}`    | JSON object served as `/federation.manifest.json`: name to a URL: `/remotes/<name>/mf-manifest.json` or `https://<origin>/mf-manifest.json`. |
| `FEDERATION_ALLOWED_ORIGINS_JSON` | `[]`    | Served as `/config.json` `federation.allowedOrigins`; the host drops manifest entries outside it. |
| `FEDERATION_ALLOWED_ORIGINS`      | empty   | Space-separated origins added to the CSP `script-src`, `style-src` and `connect-src`.             |

Keep the last two in step. Entries on the host's own origin (`/remotes/<name>/...`) need neither. The host's nginx proxies `/remotes/<name>/` to `http://<REMOTE_HOST_PREFIX><name>:<REMOTE_PORT>` (defaults `remote-` and `8080`), and the remote image is built with base `/remotes/<name>/` (`remote-specs` serves `/remotes/specs/`). The remote serves `mf-manifest.json` and `remoteEntry.js` as `no-store`, `/assets/` as immutable, and answers a missing file with a plain 404 (no HTML fallback).

`docker-compose.yml` runs the host on port 4000 and the remotes internally, reached through the host at `/remotes/<name>/`.

An app whose backend is a separate service that also serves `/api` needs its own same-origin prefix in `nginx.conf.template` and the Vite dev proxy, with requests through `apiRequest` so the host token and 401 handling still apply. ControlTower no longer needs one: its API is part of `ai-control-service` under `/api`. Mock mode serves it from `apps/dashboard/mock/controltowerRoutes/`.

A remote is optional: leave it out of `FEDERATION_MANIFEST` (compose: set the variable in `.env` and do not start its container) and the host runs without it, with no notice. A remote that is in the manifest but down, slow or invalid is listed in the "Some apps are unavailable" notice on Home. In dev, `npm run start:hub:core` drops `controltower` from the served manifest (`HUB_WITHOUT=<name>,<name>` does the same for any remote).

Adding an app to a deployed hub: build its image with base `/remotes/<name>/`, run it as `remote-<name>` next to the host, then add `"<key>":"/remotes/<name>/mf-manifest.json"` to `FEDERATION_MANIFEST` and restart the host. No allow-list change and no host rebuild.

Governance gates in CI (`frontend-ci.yml`): `scripts/check-remotes.mjs` (each remote exposes `./app`, shares the singletons, bundles no identity SDK, and its `app-entry` reaches the contract only through the shared scope, never a private copy); the image jobs smoke-test the endpoints above and `single-origin` checks every remote through the host; the host's contract version gate rejects a remote with a higher `HUB_CONTRACT_VERSION` at runtime.
