# Forever Logs Helper

[Website](https://avanice.github.io/forever-raid-gear/) · [Releases](https://github.com/AvaNice/forever-raid-gear/releases) · [Contributing](CONTRIBUTING.md) · [Releases and rollbacks](docs/releases.md)

Analyze public **WoW Forever** logs in your browser. You can use the app and develop the interface without running WoW.

## Features

- **Top 20** — Explore gear by slot, item popularity, in-game icons and tooltips, talents, and consumables. Rankings use HPS for healers and DPS for everyone else.
- **Consumables planner** — Select bosses, the number of attempts, and raid duration. The planner shows how top players use consumables and estimates minimum quantities. These figures are for reference only.
- **I SHO** — Find players and review their roles, raid cooldowns, parse and item level history, gear, talents, consumables, deaths, and mechanics.
- **Fights** — Select a report within a raid week, then explore its attempts, including results, damage taken, healing, dispels, the timeline, player actions, mechanics, and damage by target. Reports from different raid groups stay separate. Raid effect icons show uptime, account for the fight roster, alternative debuffs, curse choices, and Thorns on each tank; see [effect checks](docs/raid-effects.md).
- **Logs and comparisons** — Open a public report by URL and compare two fights on one page. Use each section’s header to stack A and B vertically or place them side by side. The timelines share a zoom level, while player selections and filters work independently. Your browser saves “My requests” locally. I SHO logs have a separate label.
- Switch between English and Russian. The URL preserves the current page settings.

## Quick start

You need **Node.js 22.13+**. The project has no external npm dependencies. The interface and tests require no API keys.

```sh
git clone https://github.com/AvaNice/forever-raid-gear.git
cd forever-raid-gear
npm test
npm run dev
```

Open [http://127.0.0.1:4173](http://127.0.0.1:4173). The development server serves the local interface and fetches missing `data/*.json` files from the published site’s public cache. **It makes no requests to the WCL API.** Set the `PORT` environment variable to use a different port.

If you have Node.js installed without npm, run these equivalent commands instead.

```sh
node scripts/check.mjs
node scripts/dev-server.mjs
```

You can select previously collected reports locally. Only the production domain accepts new report URLs. The `npm test` command includes queue tests.

Run `npm run build` to assemble the browser files and any available local data in `public/`. If you have no local cache, use the development server. GitHub Actions automatically restores the data before building. There’s no need to open `index.html` via `file:`.

## Project structure

| Path | Purpose |
| --- | --- |
| `index.html`, `style.css`, `app.js` | Static interface, overall rankings, and navigation |
| `router.js`, `app-routes.js` | Hash-based routing for GitHub Pages |
| `guild-*.js` | I SHO players, fights, and mechanics |
| `report-view.js` | Public report imports and A/B comparisons |
| `battle-timeline.js`, `player-actions.js`, `combat-details.js` | Timeline and event analysis |
| `collector/` | WCL API, quotas, queue, data normalization, and cache |
| `service/` | Report URL queue Worker and D1 schema, plus a separate Sites server |
| `locales/`, `i18n.js` | Interface and game data translations |
| `scripts/` | Local server, checks, builds, and releases |
| `*.test.cjs`, `collector/*.test.mjs`, `scripts/*.test.mjs` | Tests that run without WoW or API keys |

The client uses plain JavaScript without React or a bundler. See the [architecture guide](docs/architecture.md) for details about the data and processing rules.

## Contributing

Fork the repository, create a branch, and open a pull request against `main`. Run `npm test` and `npm run build` before opening the PR. Include screenshots for visual changes. Add translations and preserve page parameters in routes. See [CONTRIBUTING.md](CONTRIBUTING.md) for full instructions.

Pull requests and pushes to `main` trigger **Contributor checks**. These checks run without secrets and do not publish the site. Only tags trigger new app releases.

## Releases and rollbacks

Use the version format `vMAJOR.MINOR.PATCH`, for example `v0.1.2`.

```sh
git switch main
git pull --ff-only
npm test
git tag -a v0.1.2 -m "Release v0.1.2"
git push origin v0.1.2
```

The **Publish raid equipment explorer** workflow validates the tag, builds the site, creates a GitHub Release with an archive of the interface, and publishes the version. Releases use cached data and consume no WCL quota.

**To roll back**, go to Actions → **Rollback release** → Run workflow and enter a previously published tag. Monitor **Publish raid equipment explorer** until it finishes. You can also start the rollback from the CLI.

```sh
gh workflow run republish.yml --repo AvaNice/forever-raid-gear --ref main -f release_tag=v0.1.0
```

A rollback restores the site and collector code while preserving collected logs and the queue. Subsequent data updates use the selected tag, so they won’t automatically undo the rollback. Check [version.json](https://avanice.github.io/forever-raid-gear/version.json) for the current version.

See [docs/releases.md](docs/releases.md) for step-by-step instructions and compatibility limits.

## Production and data

- The project lives in the personal repository `AvaNice/forever-raid-gear`. GitHub Pages hosts the interface.
- Development happens on `main`. Tags identify app versions. The `codex/production` branch points to the published version, and `codex/data` stores the persistent cache and queue.
- I SHO data lives in `data/guild`, reports imported by URL in `data/imports`, and overall rankings in `data/snapshots`.
- Checks for new logs run on a five-minute schedule and whenever queue processing resumes. Actual timing depends on GitHub Actions and available quota.
- Logs take priority. The Top 20 uses at most 40% of each of the two hourly WCL budgets. At least 50% remains reserved for logs. Usage tracking persists across runs.

### Settings for deployment owners

| Type | Name | Purpose |
| --- | --- | --- |
| Actions secret | `WCL_CLIENT_ID` | WCL OAuth for the collector only |
| Actions secret | `WCL_CLIENT_SECRET` | WCL OAuth for the collector only |
| Actions secret | `IMPORT_QUEUE_TOKEN` | Internal report URL queue endpoints |
| Actions variable | `IMPORT_QUEUE_URL` | Queue server URL |
| Sites secret | `QUEUE_TOKEN` | The same service token on the Worker |

Interface contributors don’t need any of these secrets. Keep them out of browser files, URLs, test fixtures, and commits. The project never fills gaps with invented players or items or substitutes zeros for unknown values.

## Sources and notices

Warcraft Logs Forever provides public reports and rankings. [wowsims/forever](https://github.com/wowsims/forever) supplies client-side data for items, talents, and consumables. Talent tables come from wago.tools, and TheWoWDB provides fallback item information. Icons and links point to the corresponding game resources. The project retains the wowsims MIT license notice in [LICENSES/wowsims-MIT.txt](LICENSES/wowsims-MIT.txt).

The ForeverMyBIS addon inspired the visual design. This project is developed independently.

## DPS mentor

The shared header opens `#/mentor`. Select a class, DPS specialization, player and EU lockout; no character is selected on first use. All 20 DPS specializations have separate initial Forever profiles, sorted by Russian class/spec labels. This is partial coverage, not a complete rotation auditor: observed effect gaps and proc expiry do not establish resource readiness or lost DPS. Unsealed Wrath retains its detailed seal, priority and enchant checks; Holy Shock does not inherit them. See the [alphabetical checklist for all 20 DPS specializations](docs/mentor-checklist.md) and [rule coverage, sources, limitations and contribution requirements](docs/mentor.md). Fury has a separate [small set of basic checks with I SHO examples](docs/mentor-fury.md); rage-dependent timing checks remain disabled.

Build and consumable comparisons use the selected specialization's cached Top 20. Talent samples are deduplicated and common choices use similar builds. Enchant data stays unknown when missing; Retri-specific recommendations never apply to other classes. The interface hides empty finding sections and has no manual feedback buttons. Data comes from the existing public cache without WCL API calls or quota changes. The mentor interface currently uses Russian. Local `lab/` experiments and evidence files are not shipped.

Top equipment enchants are merged from the exact fight details, matching actor, item and inventory slot. Historical snapshots are enriched from existing report cache first, then up to four additional report references per collector run within the Top 20 quota bucket. Missing fields remain unknown.
