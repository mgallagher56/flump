# The functionality map

One folder answers "which routes exist, what is each page for, and which values does each part of it read": `docs/system/functionality-map/`.

The map is for AI agents. It complements [the value map](../README.md): the value map tracks where each fact and figure is stored and computed, while the functionality map lists each route and its sections with the facts and figures they read. It stops at section level. It has no per-control entries (buttons, links, inputs, labels), because hand-kept control lists go stale; read the component for those (owner decision, 22 November 2026).

Pages are sharded into one YAML file per page under `pages/{web|marketing|mobile}/<page-id>.yaml` so feature PRs do not collide on a single file and agents only read the page they need. The `generated/` folder holds read-only Markdown views built by `bun run functionality-map`.

## Use it

| Question                                      | Open                                             |
| --------------------------------------------- | ------------------------------------------------ |
| Which pages and sections exist?               | [generated/overview.md](./generated/overview.md) |
| Which sections read a fact or show a figure?  | [generated/by-fact.md](./generated/by-fact.md)   |
| Which routes are excluded (non-UI endpoints)? | [index.yaml](./index.yaml)                       |

## The format

### `index.yaml`

- `version: 1`
- `excluded_routes`: non-UI routes (API proxies, file exports, health checks, redirects, the mobile sign-in callback, Expo Router's link hook and development-only mobile screens) with `route_file` and a one-line `reason`.
- 100% route coverage: every discovered route must be mapped in `pages/` or listed in `excluded_routes`. Routes are discovered from `apps/web/app/routes`, the pages `apps/marketing/src/App.tsx` imports, and every file under `apps/mobile/app` (the Expo Router app) except `_layout` files and tests. `unmapped_allowlist` is retired.

### Page files (`pages/{web|marketing|mobile}/<page-id>.yaml`)

- **Page:** `id` (kebab-case matching the filename), `app` (`web`, `marketing` or `mobile`, matching the folder), `route`, `title`, `auth` (`required | public | anonymous-only | admin`), `purpose`, `route_file`, `sections`. Write a `purpose` of over 300 characters as a block (`purpose: |-`) with one sentence per line: two PRs then clash only when they change the same sentence or its neighbour.
- **Mobile pages:** `route` is the Expo Router path without its groups (`app/(app)/(tabs)/pay.tsx` is `/pay`, `app/(app)/page/[key].tsx` is `/page/:key`), the same path a `flump://` link opens. `title` is the page's heading, which the app's header hands to the page. One route file can host several screens (`/page/:key` holds every More page, and `/` holds the session gate's screens and Home), so its sections cover each screen (on `/page/:key`, each section id starts with the page it belongs to). `auth: required` means inside `SessionGate` (`app/(app)`); `public` is the signed-out group (`app/(signed-out)`) and the first route, which shows sign-in when nobody is signed in.
- **Section:** `id` (kebab-case, unique within the page), `component` (repo-relative path), optional `facts_read` and `figures_shown` (validated against `docs/system/value-map.yaml`).

Any other key is rejected, including the retired `entry_points`, `name`, `kind`, `when`, `capabilities` and `actions`.

## Update it

Update the page file (or `excluded_routes` in `index.yaml`) when a route is added or removed, or when a section changes which facts or figures it reads. Then run:

```sh
bun run functionality-map
```

`bun run check:laws` runs `scripts/check-functionality-map.ts`, which fails on invalid schema, duplicate IDs, dead file paths, unknown `value-map.yaml` fact or figure IDs, stale generated views (`overview.md`, `by-fact.md`) or unmapped routes.
