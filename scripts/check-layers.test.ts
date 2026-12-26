import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { LAYER_PATHS, PRODUCT_SETTINGS } from "./lib/layer-map";
import {
  countProductWords,
  findCrossings,
  isCovered,
  labelProblems,
  makeLayerOf,
  readModule,
} from "./lib/layers";
import { repoRoot, trackedFiles } from "./lib/scan";

const LABELS = {
  base: ["packages/ui", "apps/backend/src/privacy"],
  money: ["packages/engine", "packages/ui/src/calculators"],
  product: ["apps/backend", "apps/web", "apps/backend/src/privacy/registry.ts", "packages/copy"],
};
const layerOf = makeLayerOf(LABELS);

/** A small repo: file path to source. */
function crossingsIn(repo: Record<string, string>): Array<string> {
  const files = {
    "packages/engine/package.json": JSON.stringify({
      name: "@flump/engine",
      exports: {
        ".": { types: "./dist/index.d.ts", default: "./src/index.ts" },
        "./tax": { types: "./dist/tax.d.ts", import: "./dist/tax.js" },
      },
    }),
    "packages/copy/package.json": JSON.stringify({
      name: "@flump/copy",
      exports: { "./*": { types: "./dist/*.d.ts" } },
    }),
    "packages/ui/package.json": JSON.stringify({
      name: "@repo/ui",
      exports: { ".": "./src/index.tsx" },
    }),
    ...repo,
  };
  const sources = {
    files: new Set(Object.keys(files)),
    read: (file: string) => new Map(Object.entries(files)).get(file) ?? "",
  };
  return findCrossings(sources, layerOf).map((c) => `${c.from} -> ${c.to}`);
}

describe("makeLayerOf", () => {
  test("the longest label wins, for a folder and for a single file", () => {
    expect(layerOf("packages/ui/src/primitives/Button/Button.tsx")).toBe("base");
    expect(layerOf("packages/ui/src/calculators/Tax/Tax.tsx")).toBe("money");
    expect(layerOf("apps/backend/src/privacy/export.ts")).toBe("base");
    expect(layerOf("apps/backend/src/privacy/registry.ts")).toBe("product");
    expect(layerOf("apps/backend/src/main.ts")).toBe("product");
  });

  test("a folder that only starts the same is not a match", () => {
    expect(layerOf("packages/ui-kit/src/a.ts")).toBeNull();
  });
});

describe("findCrossings", () => {
  const target = {
    "packages/engine/src/index.ts": 'export * from "./tax.js";',
    "packages/engine/src/tax.ts": "export const rate = 0.2;",
    "packages/copy/src/home.ts": 'export const title = "Hello";',
  };

  test("base may not import money or product, and money may not import product", () => {
    expect(
      crossingsIn({
        ...target,
        "packages/ui/src/a.ts": 'import { rate } from "@flump/engine/tax";',
        "packages/ui/src/b.ts": 'import { title } from "@flump/copy/home";',
        "packages/engine/src/c.ts": 'import { title } from "@flump/copy/home";',
      }),
    ).toEqual([
      "packages/engine/src/c.ts -> packages/copy/src/home.ts",
      "packages/ui/src/a.ts -> packages/engine/src/tax.ts",
      "packages/ui/src/b.ts -> packages/copy/src/home.ts",
    ]);
  });

  test("imports that point down or stay level are fine", () => {
    expect(
      crossingsIn({
        ...target,
        "packages/ui/src/index.tsx": "export const Button = () => <b />;",
        "packages/ui/src/d.ts": 'import { Button } from "./index";',
        "packages/engine/src/e.ts": 'import { Button } from "@repo/ui";',
        "apps/web/app/f.ts": 'import { rate } from "@flump/engine";',
      }),
    ).toEqual([]);
  });

  test("a name is followed through barrels to the file that defines it", () => {
    const barrel = {
      "packages/ui/src/index.tsx": [
        'export { Button } from "./Button";',
        'import { Tax } from "./calculators/Tax";',
        "export { Tax as TaxCalculator };",
      ].join("\n"),
      "packages/ui/src/Button.tsx": "export const Button = () => <b />;",
      "packages/ui/src/calculators/Tax.tsx": "export function Tax() { return null; }",
    };
    const imports = (name: string) =>
      crossingsIn({
        ...barrel,
        "apps/backend/src/privacy/g.ts": `import { ${name} } from "@repo/ui";`,
      }).filter((c) => c.startsWith("apps/backend"));
    expect(imports("Button")).toEqual([]);
    expect(imports("TaxCalculator")).toEqual([
      "apps/backend/src/privacy/g.ts -> packages/ui/src/calculators/Tax.tsx",
    ]);
  });

  test("an app's own alias leads to the file, in that app only", () => {
    const repo = {
      "apps/web/app/thing.ts": "export const thing = 1;",
      "apps/marketing/src/page.ts": "export const page = 1;",
      "apps/web/app/shared/a.ts": 'import { thing } from "~/thing"; import { page } from "@/page";',
      "apps/marketing/src/shared/b.ts": 'import { page } from "@/page";',
    };
    const files = new Set(Object.keys(repo));
    const read = (file: string) => new Map(Object.entries(repo)).get(file) ?? "";
    const layers = makeLayerOf({
      base: ["apps/marketing/src/shared", "apps/web/app/shared"],
      money: [],
      product: ["apps/marketing", "apps/web"],
    });
    expect(findCrossings({ files, read }, layers).map((c) => `${c.from} -> ${c.to}`)).toEqual([
      "apps/marketing/src/shared/b.ts -> apps/marketing/src/page.ts",
      "apps/web/app/shared/a.ts -> apps/web/app/thing.ts",
    ]);
  });

  test("a folder import leads to its index.ts or index.tsx", () => {
    expect(
      crossingsIn({
        "packages/ui/src/a.ts": [
          'import { Tax } from "./calculators";',
          'import { Pay } from "./calculators/pay";',
        ].join("\n"),
        "packages/ui/src/calculators/index.ts": "export const Tax = 1;",
        "packages/ui/src/calculators/pay/index.tsx": "export const Pay = () => <b />;",
      }),
    ).toEqual([
      "packages/ui/src/a.ts -> packages/ui/src/calculators/index.ts",
      "packages/ui/src/a.ts -> packages/ui/src/calculators/pay/index.tsx",
    ]);
  });

  test("a name the module does not export counts against the module itself", () => {
    expect(
      crossingsIn({ ...target, "packages/ui/src/a.ts": 'import { gone } from "@flump/engine";' }),
    ).toEqual(["packages/ui/src/a.ts -> packages/engine/src/index.ts"]);
  });

  test("a circle of barrels ends", () => {
    expect(
      crossingsIn({
        "packages/ui/src/one.ts": 'export * from "./two";',
        "packages/ui/src/two.ts": 'export * from "./one";',
        "packages/ui/src/h.ts": 'import { gone } from "./one";',
      }),
    ).toEqual([]);
  });

  test("the same file imported twice counts once", () => {
    expect(
      crossingsIn({
        ...target,
        "packages/ui/src/a.ts": [
          'import { title } from "@flump/copy/home";',
          'export { title as heading } from "@flump/copy/home";',
        ].join("\n"),
      }),
    ).toEqual(["packages/ui/src/a.ts -> packages/copy/src/home.ts"]);
  });

  test("a migration is history, so importing a name from one is not a crossing", () => {
    expect(
      crossingsIn({
        "apps/backend/src/migrations/AddThing1.ts": 'export const INDEX = "thing_index";',
        "apps/backend/src/privacy/a.ts": 'import { INDEX } from "../migrations/AddThing1";',
      }),
    ).toEqual([]);
  });

  test("tests, stories and test helpers may import anything", () => {
    const source = 'import { title } from "@flump/copy/home";';
    expect(
      crossingsIn({
        ...target,
        "packages/ui/src/a.test.ts": source,
        "packages/ui/src/a.stories.tsx": source,
        "packages/ui/src/testing/a.ts": source,
      }),
    ).toEqual([]);
  });
});

describe("readModule", () => {
  test("reads every form of import", () => {
    const { imports } = readModule(
      [
        'import a from "default";',
        'import * as b from "namespace";',
        'import { c as d } from "named";',
        'import type { E } from "type";',
        'import "side-effect";',
        'const f = await import("dynamic");',
        'const g = require("required");',
        'type H = import("import-type").H;',
        'export { i as j } from "re-export";',
        'export * from "star";',
      ].join("\n"),
    );
    expect(Object.fromEntries(imports.map((i) => [i.spec, i.names]))).toEqual({
      default: null,
      namespace: null,
      named: ["c"],
      type: ["E"],
      "side-effect": null,
      dynamic: null,
      required: null,
      "import-type": null,
      "re-export": ["i"],
      star: null,
    });
  });
});

describe("countProductWords", () => {
  const source = [
    'import { Money } from "@flump/format";',
    "// Flump writes £5 here.",
    'const name = "Flump";',
    'const key = "flump_theme";',
    'const price = "£5";',
    'const code = "GBP";',
    'const day = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London" });',
    'const office = "HMRC";',
  ].join("\n");

  test("base counts the name and the UK words, not comments or the package scope", () => {
    expect(countProductWords(source, "base")).toBe(7);
  });

  test("the settings folder may name the product, and nothing else", () => {
    expect(countProductWords(source, "base", `${PRODUCT_SETTINGS}/src/index.ts`)).toBe(5);
    expect(countProductWords(source, "base", `${PRODUCT_SETTINGS}-other/src/index.ts`)).toBe(7);
  });

  test("money counts the name only, and product counts nothing", () => {
    expect(countProductWords(source, "money")).toBe(2);
    expect(countProductWords(source, "product")).toBe(0);
  });
});

describe("labelProblems", () => {
  const parents = [{ dir: "packages" }, { dir: "apps/entities", files: true }];
  const paths = { base: ["packages/ui"], money: ["apps/entities/account.ts"], product: [] };
  const files = ["packages/ui/src/a.ts", "apps/entities/account.ts"];

  test("nothing to say when each child has one label", () => {
    expect(labelProblems([...files, "packages/README.md"], paths, parents)).toEqual([]);
  });

  test("a child with no label, a label with no path and a path with two labels", () => {
    expect(
      labelProblems(
        [...files, "packages/new/src/a.ts", "apps/entities/user.ts", "apps/entities/user.spec.ts"],
        { ...paths, product: ["packages/ui", "packages/old"] },
        parents,
      ),
    ).toEqual([
      "packages/ui has two labels",
      "packages/old has a label but does not exist: remove or rename the label",
      "packages/new has no label: add it to scripts/lib/layer-map.ts",
      "apps/entities/user.ts has no label: add it to scripts/lib/layer-map.ts",
    ]);
  });
});

test("each layer's entries stay in alphabetical order, folder by folder", () => {
  for (const [layer, list] of Object.entries(LAYER_PATHS)) {
    const byFolder = Map.groupBy(list, (path) => path.slice(0, path.lastIndexOf("/")));
    for (const [folder, group] of byFolder) {
      expect({ layer, folder, group }).toEqual({ layer, folder, group: group.toSorted() });
    }
  }
});

test("shipped source is covered; tests, samples and old migrations are not", () => {
  expect(isCovered("packages/ui/src/primitives/Button/Button.tsx")).toBe(true);
  expect(isCovered("apps/backend/src/migrations/AddThing1.ts")).toBe(false);
  expect(isCovered("apps/mobile/src/components/Card/Card.states.ts")).toBe(false);
  expect(isCovered("packages/ui/package.json")).toBe(false);
});

test("a server's settings file is covered; a tool's at the top of a package is not", () => {
  expect(isCovered("apps/backend/src/mail/mail.config.ts")).toBe(true);
  expect(isCovered("packages/ui/vitest.config.ts")).toBe(false);
});

test("the settings folder holds plain values and imports nothing from the repo", () => {
  const files = trackedFiles(repoRoot, [PRODUCT_SETTINGS]).filter(isCovered);
  expect(files.length).toBeGreaterThan(0);
  for (const file of files) {
    const source = readFileSync(resolve(repoRoot, file), "utf8");
    const { imports } = readModule(source);
    expect(imports.filter(({ spec }) => !/^\.\/[\w.]+$/.test(spec) || spec.includes(".."))).toEqual(
      [],
    );
    expect(source).not.toMatch(/=>|\bfunction\b/);
  }
});
