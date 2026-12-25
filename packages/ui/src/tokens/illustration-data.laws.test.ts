// @vitest-environment node
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vite-plus/test";

/*
 * CROSS-PLATFORM X2 exception (slice F3, coordinator, 27 Nov 2026): the mobile app may read the
 * document pictures' shape lists, and nothing else, from @repo/ui. Widened on 20 Dec 2026 (thread
 * sign-off under the owner's 17 Dec standing rule) to the money guides' words, `learnGuides.ts`,
 * on the same terms. Widened on 21 Dec 2026 (thread sign-off under the owner's 17 Dec standing
 * rule) to the visit counting files, `analytics/umami.ts` and `analytics/appEvents.ts`, and the
 * guide slugs `appEvents.ts` checks against, `learn/learnSlugs.ts`, on the same terms. Widened on
 * 25 Dec 2026 (signed by the independent decider) to the drawings of the charts on Home,
 * `homeCharts/shapes.ts` and the `scene.ts` it reaches, which may also import two exact subpaths of
 * packages the app depends on itself. If either file ever needs React, the DOM or Panda, move the
 * files out of here: do not widen this again. This law
 * keeps that safe:
 * 1. Each allowed data file stays pure data: a runtime import or require may name only another
 *    allowed data file below (by relative path), or one of the listed import-free package subpaths,
 *    whose own source must have no runtime import at all, or one of the listed subpaths of the app's
 *    own dependencies, which must not lead to React or @repo/ui. Nothing else, so no chain can ever pull
 *    React, the DOM or Panda into the app. A type-only import is allowed.
 * 2. Every `@repo/ui` specifier in apps/mobile is one of the allowed subpaths, and the app's
 *    package.json takes no dependency on @repo/ui.
 */

const REPO = path.resolve(__dirname, "../../../..");
const MOBILE = path.join(REPO, "apps/mobile");
const ALLOWED_SPECIFIER = "@repo/ui/illustration-data";
/** Each subpath mobile may name, and the pure-data file it maps to (tsconfig "paths", jest). */
const ALLOWED_DATA_FILES = {
  [ALLOWED_SPECIFIER]: "packages/ui/src/primitives/Illustration/Illustration.documents.ts",
  "@repo/ui/learn": "packages/ui/src/learn/learnGuides.ts",
  "@repo/ui/analytics": "packages/ui/src/analytics/umami.ts",
  "@repo/ui/analytics/app-events": "packages/ui/src/analytics/appEvents.ts",
  "@repo/ui/home-charts": "packages/ui/src/charts/homeCharts/shapes.ts",
} as const;
/** Pure-data files mobile never names, reached only by an allowed data file's relative import. */
const REACHED_DATA_FILES = [
  "packages/ui/src/learn/learnSlugs.ts",
  "packages/ui/src/charts/homeCharts/scene.ts",
] as const;
/** Every pure-data file: those mobile names and those they reach. */
const PURE_DATA_FILES: ReadonlyArray<string> = [
  ...Object.values(ALLOWED_DATA_FILES),
  ...REACHED_DATA_FILES,
];
/**
 * Package subpaths an allowed data file may import at run time, each with the source file its
 * package.json maps it to. Each must import nothing at run time itself (checked below).
 */
const IMPORT_FREE_SUBPATHS = {
  "@flump/finance-engine/onboarding-steps": "packages/finance-engine/src/onboarding-steps.ts",
} as const;

/** Exact subpaths of the app's own dependencies that an allowed data file may import, and whose. */
const APP_SUBPATHS = {
  "@flump/copy/homeCharts": "@flump/copy",
  "@flump/format": "@flump/format",
} as const;

/** The packages a workspace names in the given fields of its package.json. */
function namesIn(dir: string, fields: ReadonlyArray<string>): Array<string> {
  const manifest = JSON.parse(fs.readFileSync(path.join(REPO, dir, "package.json"), "utf8"));
  return fields.flatMap((field) => Object.keys(manifest[field] ?? {}));
}

/** Drops comments, keeping string contents, so a word in a comment is never read as code. */
function stripComments(source: string): string {
  return source.replaceAll(
    /("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`)|\/\*[\s\S]*?\*\/|\/\/[^\n]*/g,
    (_match: string, quoted: string | undefined) => quoted ?? "",
  );
}

/**
 * Module specifiers the source loads at run time: value imports, side-effect imports, re-exports,
 * import() and require(). `import type`, `export type` and imports whose every name is marked
 * `type` load nothing and are let through. (TypeScript 7 has no JavaScript compiler API to parse
 * with, so this reads the statements; the first test pins each form.)
 */
function runtimeImports(source: string): Array<string> {
  const code = stripComments(source);
  const found: Array<{ at: number; specifier: string }> = [];
  const statements = /(^|[;\n])\s*(import|export)\s+([^;]*?)\s*from\s*["']([^"']+)["']/g;
  for (const match of code.matchAll(statements)) {
    const clause = (match[3] ?? "").trim();
    const typeOnly =
      clause.startsWith("type ") ||
      clause.startsWith("type{") ||
      (/^\{[^}]*\}$/.test(clause) &&
        clause
          .slice(1, -1)
          .split(",")
          .map((name) => name.trim())
          .filter(Boolean)
          .every((name) => name.startsWith("type ")));
    if (!typeOnly) {
      found.push({ at: match.index ?? 0, specifier: match[4] ?? "" });
    }
  }
  for (const match of code.matchAll(/(^|[;\n])\s*import\s*["']([^"']+)["']/g)) {
    found.push({ at: match.index ?? 0, specifier: match[2] ?? "" });
  }
  for (const match of code.matchAll(/\b(?:import|require)\s*\(\s*(["'`]([^"'`]+)["'`])?/g)) {
    found.push({ at: match.index ?? 0, specifier: match[2] ?? "<computed>" });
  }
  return found.sort((a, b) => a.at - b.at).map((entry) => entry.specifier);
}

/** The repo-relative file a relative specifier names from `fromFile`, trying `.ts` and `.tsx`. */
function resolveRelative(fromFile: string, specifier: string): string {
  const base = path.join(path.dirname(fromFile), specifier.replace(/\.js$/, ""));
  const found = [base, `${base}.ts`, `${base}.tsx`].find((candidate) =>
    fs.existsSync(path.join(REPO, candidate)),
  );
  return path.normalize(found ?? base);
}

/**
 * The runtime imports of a data file (repo-relative path) that rule 1 does not allow: anything but
 * another pure-data file by relative path, or a listed import-free package subpath.
 */
function disallowedImports(file: string, source: string): Array<string> {
  return runtimeImports(source).filter((specifier) => {
    if (specifier in IMPORT_FREE_SUBPATHS || specifier in APP_SUBPATHS) {
      return false;
    }
    if (specifier.startsWith("./") || specifier.startsWith("../")) {
      return !PURE_DATA_FILES.includes(resolveRelative(file, specifier));
    }
    return true;
  });
}

/** Every quoted `@repo/ui...` specifier in a file's text. */
function repoUiSpecifiers(text: string): Array<string> {
  return [...text.matchAll(/["'`](@repo\/ui(?:\/[^"'`]*)?)["'`]/g)].map((match) => match[1] ?? "");
}

const SKIP = new Set(["node_modules", "dist", ".expo", "android", "ios", "coverage"]);

function mobileFiles(dir: string): Array<string> {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (SKIP.has(entry.name)) {
      return [];
    }
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      return mobileFiles(full);
    }
    return /\.(ts|tsx|js|jsx|mjs|cjs|json)$/.test(entry.name) ? [full] : [];
  });
}

describe("the pure data mobile reads from @repo/ui (CROSS-PLATFORM X2)", () => {
  it("finds value imports, re-exports, import() and require(), and lets type-only imports through", () => {
    expect(
      runtimeImports(`
        import type { A } from "type-only";
        import { type B, type C } from "inline-types";
        export type { D } from "type-reexport";
        import React from "react";
        import { css } from "../styled-system/css";
        import { type E, f } from "mixed";
        import "side-effect";
        export { g } from "reexport";
        export * from "star";
        const h = require("required");
        const i = await import("dynamic");
        // import { j } from "in-a-comment";
        const k = "import { l } from 'in-a-string'";
      `),
    ).toEqual([
      "react",
      "../styled-system/css",
      "mixed",
      "side-effect",
      "reexport",
      "star",
      "required",
      "dynamic",
    ]);
  });

  it("lets a data file import only another data file or a listed import-free subpath", () => {
    const appEvents = ALLOWED_DATA_FILES["@repo/ui/analytics/app-events"];
    expect(
      disallowedImports(
        appEvents,
        `
        import { isLearnGuideSlug } from "../learn/learnSlugs";
        import { isLearnGuideSlug as again } from "../learn/learnSlugs.js";
        import { STEP_IDS } from "@flump/finance-engine/onboarding-steps";
        import { parseUmamiConfig } from "./umami";
        import type { LearnSlug } from "../learn/learnGuides";
        import React from "react";
        import { css } from "../../styled-system/css";
        import { Button } from "../primitives/Button/Button";
        import { LEARN_ICONS } from "../learn/learnIcons";
        import { homeChartWords } from "@flump/copy/homeCharts";
        import { formatCurrency } from "@flump/format";
        import { HOME } from "@flump/copy/home";
        import { onServer } from "@flump/format/server";
        import { buildPlan } from "@flump/finance-engine";
        import { STEP_IDS as other } from "@flump/finance-engine/onboarding";
        const dom = require("react-dom");
        `,
      ),
    ).toEqual([
      "react",
      "../../styled-system/css",
      "../primitives/Button/Button",
      "../learn/learnIcons",
      "@flump/copy/home",
      "@flump/format/server",
      "@flump/finance-engine",
      "@flump/finance-engine/onboarding",
      "react-dom",
    ]);
  });

  it.each(PURE_DATA_FILES.map((file) => [file]))(
    "keeps %s pure data, importing only other data files or import-free subpaths",
    (file) => {
      expect(disallowedImports(file, fs.readFileSync(path.join(REPO, file), "utf8"))).toEqual([]);
    },
  );

  it.each(Object.entries(IMPORT_FREE_SUBPATHS))(
    "keeps %s (%s) free of any runtime import, and its package maps it there",
    (specifier, file) => {
      expect(runtimeImports(fs.readFileSync(path.join(REPO, file), "utf8"))).toEqual([]);
      const [scope = "", name = "", ...rest] = specifier.split("/");
      const packageDir = path.join(path.dirname(file), "..");
      const manifest = JSON.parse(
        fs.readFileSync(path.join(REPO, packageDir, "package.json"), "utf8"),
      );
      expect(manifest.name).toBe(`${scope}/${name}`);
      expect(manifest.exports[`./${rest.join("/")}`].default).toBe(
        `./${path.relative(packageDir, file)}`,
      );
    },
  );

  it.each(Object.entries(APP_SUBPATHS))(
    "allows %s only while apps/mobile depends on %s, and it leads to no React and no @repo/ui",
    (_specifier, name) => {
      expect(namesIn("apps/mobile", ["dependencies"])).toContain(name);
      const seen = new Set<string>();
      const queue: Array<string> = [name];
      for (const next of queue) {
        if (seen.has(next)) {
          continue;
        }
        seen.add(next);
        const needs = namesIn(next.replace("@flump/", "packages/"), [
          "dependencies",
          "devDependencies",
          "optionalDependencies",
          "peerDependencies",
        ]);
        expect(
          needs.filter((need) => /^(react(-dom)?|@repo\/ui)$/.test(need)),
          next,
        ).toEqual([]);
        queue.push(...needs.filter((need) => need.startsWith("@flump/")));
      }
    },
  );

  it("maps each allowed subpath to its data file in the app's tsconfig paths and Jest", () => {
    const tsconfig = fs.readFileSync(path.join(MOBILE, "tsconfig.json"), "utf8");
    const jest = fs.readFileSync(path.join(MOBILE, "jest.config.js"), "utf8");
    for (const [specifier, file] of Object.entries(ALLOWED_DATA_FILES)) {
      expect([
        specifier,
        tsconfig.includes(`"${specifier}"`),
        tsconfig.includes(`../../${file}`),
        jest.includes(`/../../${file}`),
      ]).toEqual([specifier, true, true, true]);
    }
  });

  it("finds every @repo/ui specifier in a file's text", () => {
    expect(
      repoUiSpecifiers(`import { a } from "@repo/ui"; import b from '@repo/ui/illustration-data';
        jest.mock(\`@repo/ui/styled-system/css\`); "@repo/uikit-other";`),
    ).toEqual(["@repo/ui", ALLOWED_SPECIFIER, "@repo/ui/styled-system/css"]);
  });

  it("lets apps/mobile name @repo/ui only as an allowed data subpath", () => {
    const offending = mobileFiles(MOBILE).flatMap((file) =>
      repoUiSpecifiers(fs.readFileSync(file, "utf8"))
        .filter((specifier) => !(specifier in ALLOWED_DATA_FILES))
        .map((specifier) => `${path.relative(REPO, file)}: ${specifier}`),
    );
    expect(offending).toEqual([]);
  });

  it("gives apps/mobile no package dependency on @repo/ui", () => {
    const manifest = JSON.parse(fs.readFileSync(path.join(MOBILE, "package.json"), "utf8"));
    for (const field of [
      "dependencies",
      "devDependencies",
      "peerDependencies",
      "optionalDependencies",
    ]) {
      expect(Object.keys(manifest[field] ?? {}), field).not.toContain("@repo/ui");
    }
  });
});
