/// <reference types="vite-plus/test" />
/// <reference types="vite-plus/client" />

import { appendFileSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { relative, resolve, sep } from "node:path";
import pandacss from "@pandacss/dev/postcss";
import { reactRouter } from "@react-router/dev/vite";
import { storybookTest } from "@storybook/addon-vitest/vitest-plugin";
import react from "@vitejs/plugin-react";
import autoprefixer from "autoprefixer";
import { visualizer } from "rollup-plugin-visualizer";
import checker from "vite-plugin-checker";
import { defineConfig, loadEnv, lazyPlugins } from "vite-plus";
import { defineBrowserCommand, playwright } from "vite-plus/test/browser-playwright";
import { resolveAppVersion } from "../../scripts/lib/app-version";
import { oneStyledSystem } from "../../scripts/lib/one-styled-system";
import { sentrySourceMaps } from "./server/sentrySourceMaps";
import { shortClassNames, shortSelectors } from "./server/shortClassNames";

/**
 * A Storybook test's forced colours: Playwright emulates `forced-colors` on the test page, which
 * also turns on Chromium's forced colours rendering. See packages/ui/src/testing/forcedColours.ts.
 */
const setForcedColours = defineBrowserCommand<["active" | "none"]>(async ({ page }, mode) => {
  await page.emulateMedia({ forcedColors: mode });
});

// Story screenshots (STORYBOOK_VISUAL=1, from scripts/visual-docker.sh): only stories tagged `visual`, compared with the
// baselines in apps/e2e/visual/__stories__/<theme>/<area>--<story file>--<story>.png.
const storyVisual = process.env.STORYBOOK_VISUAL === "1";
const repoRoot = resolve(import.meta.dirname, "../..");
/**
 * `<dir>/<theme>/<area>--<story file stem>--<story>.png`, for baselines and diffs, one flat folder
 * per theme. `<area>` is the app or package that holds the story (web, marketing, ui), because two
 * story files may share a name (Header). A story file named the same twice in one area would share
 * its shots: give it a distinct name.
 */
function storyShotPath(
  dir: string,
  data: {
    root: string;
    testFileDirectory: string;
    testFileName: string;
    testName: string;
    arg: string;
    ext: string;
  },
): string {
  const area = relative(repoRoot, resolve(data.root, data.testFileDirectory)).split(sep)[1] ?? "";
  const stem = data.testFileName.replace(/\.stories\.tsx$/, "");
  const shot = dir.endsWith("__stories__") ? data.testName : `${data.testName}-${data.arg}`;
  return resolve(
    repoRoot,
    dir,
    process.env.VITE_SB_THEME || "light",
    `${area}--${stem}--${shot}${data.ext}`,
  );
}

/**
 * The baseline path for a story shot. When scripts/visual-docker.sh sets STORY_SHOT_MANIFEST, each
 * path is also listed there, so the script can find baselines no story takes any more (a removed
 * or renamed story leaves its picture behind otherwise).
 */
function storyBaselinePath(data: Parameters<typeof storyShotPath>[1]): string {
  const path = storyShotPath("apps/e2e/visual/__stories__", data);
  const manifest = process.env.STORY_SHOT_MANIFEST;
  if (manifest) {
    appendFileSync(manifest, `${relative(repoRoot, path)}\n`);
  }
  return path;
}

const marketingRequire = createRequire(`${import.meta.dirname}/../marketing/package.json`);
const configDir = import.meta.dirname;

// Release string for feedback mails, e.g. "1.29.1+a1b2c3d" (package version + Railway commit sha).
const appVersion = resolveAppVersion({
  packageVersion: (
    JSON.parse(readFileSync(`${configDir}/package.json`, "utf8")) as { version?: string }
  ).version,
  env: process.env,
});

export default defineConfig(({ command, mode }) => {
  const shortNames = command === "build" && !process.env.VITEST && !process.env.STORYBOOK;
  // Hidden browser source maps uploaded to Sentry and then deleted (BE-07, L14). Without
  // SENTRY_AUTH_TOKEN, SENTRY_ORG and SENTRY_PROJECT (local, CI) this is a silent no-op.
  const sentry =
    process.env.VITEST || process.env.STORYBOOK
      ? { sourcemap: false as const, plugins: [] }
      : sentrySourceMaps({ ...loadEnv(mode, configDir, "SENTRY_"), ...process.env });
  return {
    server: {
      port: 5173,
      watch: {
        ignored: [
          "**/coverage/**",
          "**/.turbo/**",
          "**/build/**",
          "**/storybook-static/**",
          "**/.react-router/**",
        ],
      },
    },
    define: process.env.VITEST
      ? {}
      : { "import.meta.env.VITE_APP_VERSION": JSON.stringify(appVersion) },
    css: {
      postcss: {
        plugins: [
          pandacss,
          ...(shortNames ? [shortSelectors()] : []),
          // A browser without cascade layers ignores the components' styles, so it needs no prefixes.
          autoprefixer({ overrideBrowserslist: "defaults and supports css-cascade-layers" }),
        ],
      },
    },
    plugins: lazyPlugins(() => [
      oneStyledSystem(configDir),
      ...(shortNames ? [shortClassNames()] : []),
      !process.env.VITEST && !process.env.STORYBOOK ? reactRouter() : react(),
      visualizer({ emitFile: true }),
      ...(mode === "development"
        ? [
            checker({
              oxlint: {
                lintCommand: "vp lint",
                watchPath: "./app",
                dev: {
                  logLevel: ["error"],
                  debounceMs: 500,
                },
              },
              enableBuild: false,
            }),
          ]
        : []),
      ...sentry.plugins,
    ]),
    // Maps for the browser build only. React Router 8 builds client and server in one Vite build,
    // so a top-level `build.sourcemap` reaches the server bundle too. Off at the top level, said
    // outright: the Sentry plugin turns hidden maps on for every environment when it is unset.
    environments: { client: { build: { sourcemap: sentry.sourcemap } } },
    build: {
      target: "esnext",
      sourcemap: false,
      // Fonts are always emitted as hashed files under /assets (immutable for a year), never inlined
      // as `data:` URIs: the CSP is `font-src 'self'` and must not need `data:` (E20-N11 follow-up).
      // Returning undefined keeps Vite's default 4 kB inline limit for everything else.
      assetsInlineLimit: (filePath: string) =>
        /\.(woff2?|ttf|otf|eot)$/i.test(filePath) ? false : undefined,
    },
    // tsconfig `paths` (`~/*`), resolved by Vite itself (the vite-tsconfig-paths plugin before).
    resolve: { tsconfigPaths: true },
    // Dependencies are pre-bundled by Rolldown: Vite 8 ignores `esbuildOptions.target`.
    optimizeDeps: {
      rolldownOptions: {
        transform: { target: "esnext" },
      },
    },
    ssr: {
      external: ["path-browserify"],
    },
    test: {
      // For the unit project's VM contexts: their memory is not all given back, so a worker that
      // passes this is replaced. Without it the 600 files used more than 14 GB. Vitest reads it
      // here only, not from a project.
      vmMemoryLimit: "1200MB",
      coverage: {
        exclude: [
          "app/**/*.test.{js,ts,jsx,tsx}",
          "app/**/*.stories.{js,ts,jsx,tsx}",
          "app/*.*",
          "app/**/*.config.{js,ts,jsx,tsx}",
          "app/**/types.ts",
          "app/**/*.d.ts",
          "app/components/ui/**/*.{js,mjs,cjs,ts,mts,cts,jsx,tsx}",
        ],
        include: ["app/**/*.{js,mjs,cjs,ts,mts,cts,jsx,tsx}"],
        provider: "v8",
        reporter: ["text", "html", "lcov", "clover", "json", "json-summary"],
        reportOnFailure: true,
        // Floors = floor(measured) - 1 (owner decision D6-a), measured after E5 with routes included.
        thresholds: { statements: 82, branches: 69, functions: 70, lines: 84 },
      },
      outputFile: "sonar-report.xml",
      reporters: [
        "vitest-sonar-reporter",
        ...(process.env.GITHUB_ACTIONS
          ? ["default", "github-actions", "../../scripts/vitest/stuckFileReporter.ts"]
          : ["default"]),
      ],
      watchExclude: [
        String.raw`.*\/node_modules\/.*`,
        String.raw`.*\/build\/.*`,
        String.raw`.*\/postgres-data\/.*`,
      ],
      // Two projects. `unit` is the mandatory gate (no browser). `storybook` runs every story in
      // headless chromium with the a11y addon (E8 gate); it is opt-in via `--project storybook`.
      projects: [
        {
          extends: true,
          test: {
            name: "unit",
            onConsoleLog: (message: string): false | undefined => {
              if (
                message.includes(
                  "Warning: Function components cannot be given refs. Attempts to access this ref will fail. Did you mean to use React.forwardRef()?",
                )
              ) {
                return false;
              }
            },
            env: loadEnv("test", process.cwd(), ""),
            environment: "happy-dom",
            // A VM context per file keeps the files apart as a process per file does, but reuses the
            // worker, so it does not start happy-dom and load every module from cold each time
            // (E41, 23 December 2026).
            pool: "vmForks",
            globals: true,
            include: [
              "./app/**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts,jsx,tsx}",
              "./server/**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts,jsx,tsx}",
            ],
            setupFiles: [
              "./test/restore-env.setup.ts",
              "../../scripts/vitest/restore-dom.setup.ts",
              "./test/setup-test-env.ts",
              "./test/vitest.setup.ts",
            ],
            useAtomics: true,
          },
        },
        {
          extends: true,
          resolve: {
            alias: [
              // Only a dependency of apps/marketing, so it cannot be resolved by bare name from here.
              {
                find: "react-helmet-async",
                replacement: marketingRequire.resolve("react-helmet-async"),
              },
            ],
          },
          plugins: [
            storybookTest({
              configDir: `${configDir}/.storybook`,
              tags: storyVisual ? { include: ["visual"] } : undefined,
            }),
          ],
          // Axe must see one theme tree. With VITE_SB_THEME unset (a bare `bunx vitest run
          // --project storybook <path>`) the preview fell back to side-by-side, which renders every
          // story twice and fails landmark-unique and scrollable-region-focusable locally while
          // CI (test:storybook, VITE_SB_THEME=light|dark) passed. Default to light here.
          define: {
            "import.meta.env.VITE_SB_THEME": JSON.stringify(process.env.VITE_SB_THEME || "light"),
          },
          // Pre-bundle deps up front; otherwise Vite re-optimises mid-run and reloads the page,
          // failing suites on a cold cache. Add to this list if the "optimized dependencies
          // changed. reloading" warning reappears.
          optimizeDeps: {
            entries: [
              `${configDir}/app/**/*.stories.tsx`,
              `${configDir}/../../packages/ui/src/**/*.stories.tsx`,
              `${configDir}/../marketing/src/**/*.stories.tsx`,
            ],
            include: [
              "@storybook/test",
              "@repo/ui > @radix-ui/react-slot",
              "i18next",
              "react-i18next",
              "recharts",
              "react-helmet-async",
            ],
          },
          test: {
            name: "storybook",
            setupFiles: storyVisual ? ["./.storybook/visual.setup.ts"] : [],
            browser: {
              enabled: true,
              headless: true,
              // Story shots run with reduced motion, as the page shots do, so a scene's settle
              // animation (which runs once per visit) never depends on the order stories ran in.
              provider: playwright(
                storyVisual ? { contextOptions: { reducedMotion: "reduce" } } : undefined,
              ),
              instances: [{ browser: "chromium" }],
              // Storybook 11's Vitest addon turns the browser API's file writes off unless the
              // project says otherwise, and toMatchScreenshot writes through it: without this a
              // story that differs (or has no baseline yet) fails with "Couldn't write file to fs"
              // and leaves no diff or new baseline. The server listens on localhost only.
              api: { allowWrite: true },
              // Forced colours for stories that set `forcedColors: "active"` (Chromatic is off):
              // .storybook/preview.tsx calls it through @repo/ui/testing's emulateForcedColours.
              commands: { setForcedColours },
              // The same budget as the page shots (apps/e2e/playwright.visual.config.ts).
              expect: {
                toMatchScreenshot: {
                  comparatorName: "pixelmatch",
                  comparatorOptions: { threshold: 0.015, allowedMismatchedPixels: 100 },
                  resolveScreenshotPath: storyBaselinePath,
                  // Diffs and actual shots, copied out by scripts/visual-docker.sh.
                  resolveDiffPath: (data) => storyShotPath("apps/e2e/test-results-stories", data),
                },
              },
            },
          },
        },
      ],
    },
  };
});
