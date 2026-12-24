import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { defineConfig, devices } from "@playwright/test";
import { quarantinePattern } from "./quarantine";
import { clientAddressHeaders } from "./support/client-address";
import { WEB_URL } from "./support/env";
import { BACKEND_LOG } from "./support/read-budget";
import { webServers } from "./support/servers";
import { WEBGL_PROJECT, WEBGL_TAG } from "./support/webglLane";

const isCI = Boolean(process.env.CI);
// The smoke suite (this config only) retries a seeding call once after a 429 within one minute's
// Retry-After (support/rate-limit-retry.ts). Set here so the runner and its workers both see it.
process.env.E2E_RATE_LIMIT_RETRY = "1";
mkdirSync(dirname(BACKEND_LOG), { recursive: true });
// The new-user project's specs: the journey (it clears the one user and sets it up again), then
// new-user-then-adds-accounts.spec.ts on the state the journey left, then
// new-user-then-loads-with-ai.spec.ts, which clears the user again. One worker, files in name
// order ("new-user-journey" sorts before "new-user-then-…"), so the journey always runs first.
const NEW_USER_SPEC = /new-user-[^/]*\.spec\.ts$/;
// Cross-page link tests (docs/system/generated/links.md). They change the one user's saved data
// and put it back, so they run one at a time, after the read-only persona specs. Files run in name
// order: the homeowner specs ("L…", the persona global setup leaves) first, then the renter specs
// ("renter-…"), so the project switches persona, and spends a reset, once.
const LINK_SPECS = /tests\/links\/.*\.spec\.ts$/;
// The journeys of a person outside the UK (plan "Opening Flump beyond the UK", step 10).
const OUTSIDE_UK_SPEC = /outside-uk\.spec\.ts$/;

// The CI smoke job runs in three shards, split by spec file because the links project depends on
// the whole chromium project, which Playwright's --shard would run in each shard (coordinator,
// 1 Dec 2026; marketing split out 4 Dec 2026, when marketing-pages.spec.ts was about 11 of the
// rest shard's 16 minutes of chromium test time). E2E_SPECS=home runs the home page spec alone,
// E2E_SPECS=marketing the other marketing pages spec alone, and E2E_SPECS=rest every other spec,
// defined as everything but those two so no spec can fall between them. Unset, everything runs.
export const SOLO_SPECS = {
  home: /tests\/marketing-home\.spec\.ts$/,
  marketing: /tests\/marketing-pages\.spec\.ts$/,
} as const;
const specs = process.env.E2E_SPECS;
if (specs !== undefined && specs !== "rest" && !Object.hasOwn(SOLO_SPECS, specs)) {
  throw new Error(`E2E_SPECS must be "home", "marketing", "rest" or unset, not "${specs}"`);
}
const soloSpec = specs === "home" || specs === "marketing" ? SOLO_SPECS[specs] : undefined;

// Known-flaky tests (quarantine.ts) are left out of the gating run and named in the CI summary.
// E2E_QUARANTINE=only runs just those, to check whether one is still flaky.
const quarantined = quarantinePattern();
const onlyQuarantined = process.env.E2E_QUARANTINE === "only";
if (onlyQuarantined && !quarantined) {
  throw new Error("E2E_QUARANTINE=only: nothing is quarantined");
}

// The marketing pages spec's WebGL lane (support/webglLane.ts): its tagged tests run in their own
// project, one at a time after the chromium project, so a software-drawn scene never runs beside
// another test. Only where that spec runs: the marketing shard, or everything.
const webgl = new RegExp(WEBGL_TAG);
const withWebglLane = specs === undefined || specs === "marketing";
// Playwright tests `grep` against "<project> <file> <titles> <tags>"; a lookahead pair makes "tagged
// and quarantined" for the quarantine-only run.
const webglAndQuarantined =
  quarantined && new RegExp(`^(?=.*${webgl.source})(?=.*(?:${quarantined.source}))`);

export default defineConfig({
  testDir: process.env.E2E_DIR ?? "./tests",
  outputDir: "./test-results",
  globalSetup: "./support/global-setup.ts",
  // Counts the seeding calls retried after a 429 and fails above the allowance (rate-limit-retry.ts).
  globalTeardown: "./support/rate-limit-teardown.ts",
  fullyParallel: true,
  forbidOnly: isCI,
  // No retries (finding L10): a pass on retry hides a flaky spec. A spec that cannot be fixed
  // straight away goes in quarantine.ts with a reason, never behind a retry.
  retries: 0,
  grep: onlyQuarantined ? quarantined : undefined,
  grepInvert: onlyQuarantined ? undefined : quarantined,
  // Two on CI. Three (PR 991) starved the 4 vCPU runner: tests waiting on motion to settle timed
  // out while the backend, web, marketing and Postgres shared the same cores.
  workers: isCI ? 2 : undefined,
  timeout: 30_000,
  expect: { timeout: 10_000 },
  reporter: isCI
    ? [["list"], ["html", { open: "never", outputFolder: "playwright-report" }]]
    : [["list"]],
  use: {
    baseURL: WEB_URL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  // Each project reports its own client address, so the backend's per-IP ceiling counts the
  // new-user journey apart from the persona specs that ran just before it (client-address.ts).
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"], extraHTTPHeaders: clientAddressHeaders("chromium") },
      // A project's grepInvert replaces the config's, so the quarantine is repeated here.
      grepInvert: onlyQuarantined ? webgl : [webgl, ...(quarantined ? [quarantined] : [])],
      ...(soloSpec
        ? { testMatch: soloSpec }
        : {
            testIgnore: [
              NEW_USER_SPEC,
              LINK_SPECS,
              OUTSIDE_UK_SPEC,
              ...(specs === "rest" ? Object.values(SOLO_SPECS) : []),
            ],
          }),
    },
    ...(withWebglLane
      ? [
          {
            name: WEBGL_PROJECT,
            use: {
              ...devices["Desktop Chrome"],
              extraHTTPHeaders: clientAddressHeaders("chromium"),
            },
            testMatch: SOLO_SPECS.marketing,
            grep: onlyQuarantined ? webglAndQuarantined || undefined : webgl,
            grepInvert: onlyQuarantined ? undefined : quarantined,
            fullyParallel: false,
            workers: 1,
            dependencies: ["chromium"],
          },
        ]
      : []),
    // The home and marketing shards run their one spec only: no links or new-user specs.
    ...(soloSpec
      ? []
      : [
          {
            name: "links",
            use: { ...devices["Desktop Chrome"], extraHTTPHeaders: clientAddressHeaders("links") },
            testMatch: LINK_SPECS,
            fullyParallel: false,
            workers: 1,
            dependencies: ["chromium"],
          },
          // The suite has one user. The journey clears it, so the project runs alone, after the persona
          // and link specs, one file at a time in name order: the journey, the spec that
          // builds on it, then the load through an AI app, which clears the user again.
          {
            name: "new-user",
            use: {
              ...devices["Desktop Chrome"],
              extraHTTPHeaders: clientAddressHeaders("new-user"),
            },
            testMatch: NEW_USER_SPEC,
            fullyParallel: false,
            workers: 1,
            dependencies: ["links"],
          },
          // The person outside the UK. It moves the one user to Ireland, so it runs alone and last; it
          // moves them back at the end, and the next run's persona sends its own country anyway.
          {
            name: "outside-uk",
            use: {
              ...devices["Desktop Chrome"],
              extraHTTPHeaders: clientAddressHeaders("outside-uk"),
            },
            testMatch: OUTSIDE_UK_SPEC,
            fullyParallel: false,
            workers: 1,
            dependencies: ["new-user"],
          },
        ]),
  ],
  webServer: webServers(
    {},
    // Ireland is open here only, so a persona can live there. It stays closed everywhere else until
    // the owner opens it.
    { OPEN_COUNTRIES: "IE" },
    // A timestamped copy of the backend's output, for the read budget and its 429s.
    { backendLog: BACKEND_LOG },
  ),
});
