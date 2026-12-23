/**
 * Guard for docs/system/functionality-map/ (E43, part of check:laws).
 *
 * Fails when:
 * - index.yaml or any pages/{web|marketing}/*.yaml is malformed (including retired per-control
 *   keys such as capabilities or entry_points) or has duplicate IDs;
 * - a route_file, component, or excluded path does not exist in the repo;
 * - any section's facts_read or figures_shown references an unknown ID in
 *   docs/system/value-map.yaml;
 * - any discovered route is unmapped (not in pages/ or excluded_routes), or retired
 *   unmapped_allowlist is present in index.yaml.
 *
 * The views in docs/system/functionality-map/generated/ are made on demand and never committed.
 */
import { resolve } from "node:path";
import { validateFunctionalityMap } from "./lib/functionality-map";
import {
  createRepoView,
  discoverAllRoutes,
  loadFunctionalityMap,
} from "./lib/functionality-map-fs";

const repoRoot = resolve(import.meta.dir, "..");
const repo = createRepoView(repoRoot);
const { index, pages, valueMap } = loadFunctionalityMap(repoRoot);
const discoveredRoutes = discoverAllRoutes(repoRoot, repo);

const problems = validateFunctionalityMap({
  index,
  pages,
  repo,
  valueMap,
  discoveredRoutes,
});

const warnings = problems.filter((p) => p.severity === "warn");
const errors = problems.filter((p) => p.severity === "error");

for (const w of warnings) {
  console.warn(`WARN [${w.rule}] ${w.message}`);
}
for (const e of errors) {
  console.error(`FAIL [${e.rule}] ${e.message}`);
}

if (errors.length > 0) {
  process.exit(1);
}

console.log(
  `Functionality map ok: ${pages.length} page(s), ${index.excluded_routes.length} excluded route(s), ${discoveredRoutes.length} discovered route(s).`,
);
