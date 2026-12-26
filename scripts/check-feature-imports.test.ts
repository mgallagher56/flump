import { describe, expect, test } from "bun:test";
import { resolve } from "node:path";
import {
  checkApps,
  checkFeatures,
  findCycle,
  importedFeatures,
  PHONE_FEATURES,
  WEB_FEATURES,
} from "./check-feature-imports";

const names = (file: string, source: string, alias: string | null = "~/features/") =>
  importedFeatures(file, source, alias).map(({ feature }) => feature);

describe("importedFeatures", () => {
  test.each([
    ["an import", 'import { a } from "~/features/tax/a";'],
    ["a type import over several lines", 'import type {\n  A,\n} from "~/features/tax/a";'],
    ["an import for its effect", 'import "~/features/tax/a";'],
    ["an export", 'export { a } from "~/features/tax/a";'],
    ["a late import", 'const a = () => import("~/features/tax/a");'],
    ["a late import over two lines", 'import(\n  "~/features/tax/a"\n);'],
    ["a require", 'const a = require("~/features/tax/a");'],
    ["a relative path", 'import { a } from "../../../tax/a";'],
    ["a late import with a note to the bundler", 'import(/* @vite-ignore */ "~/features/tax/a");'],
    ["a folder of files", 'import.meta.glob("~/features/tax/*.ts");'],
    ["a relative path out of the features folder", 'import "../../../../features/tax/a";'],
    ["a feature's own index", 'import { a } from "~/features/tax";'],
  ])("reads %s", (_name, source) => {
    expect(names("debt/components/Debt/Debt.tsx", source)).toEqual(["tax"]);
  });

  test("leaves out the feature itself, shared folders and packages", () => {
    const source = `
      import { a } from "~/features/debt/a";
      import { b } from "../../b";
      import { c } from "~/components/c";
      import { d } from "../../../../components/d";
      import { e } from "@repo/ui";
    `;
    expect(names("debt/components/Debt/Debt.tsx", source)).toEqual([]);
  });

  test("passes over a commented-out import and one inside a string", () => {
    const source = `// import { a } from "~/features/tax/a";\nconst b = 'from "~/features/tax/a"';`;
    expect(names("debt/a.ts", source)).toEqual([]);
  });

  test("gives the line", () => {
    expect(importedFeatures("debt/a.ts", '\n\nimport { b } from "../tax/b";', null)).toEqual([
      { feature: "tax", line: 3 },
    ]);
  });
});

describe("findCycle", () => {
  test("finds a pair, a longer circle and a circle not reached from the first name", () => {
    expect(findCycle({ a: ["b"], b: ["a"] })).toEqual(["a", "b", "a"]);
    expect(findCycle({ a: ["b"], b: ["c"], c: ["a"] })).toEqual(["a", "b", "c", "a"]);
    expect(findCycle({ a: [], b: ["c"], c: ["b"] })).toEqual(["b", "c", "b"]);
  });

  test("passes two ways to the same feature", () => {
    expect(findCycle({ a: ["b", "c"], b: ["d"], c: ["d"], d: [] })).toBeNull();
  });
});

describe("checkFeatures", () => {
  const taxFile = { file: "debt/a.ts", source: 'import { b } from "~/features/tax/b";' };
  const check = (
    map: Record<string, Array<string>>,
    files = [taxFile],
    folders = ["debt", "tax"],
  ) => checkFeatures("MAP", map, folders, files, "~/features/");

  test("passes an import the map allows", () => {
    expect(check({ debt: ["tax"], tax: [] })).toEqual([]);
  });

  test("refuses one it does not, naming the file and line", () => {
    expect(check({ debt: [], tax: [] })).toEqual([
      expect.stringMatching(/^debt\/a\.ts:1 imports tax, which MAP does not allow for debt/),
    ]);
  });

  test("refuses a folder with no line, a line with no folder and a line nothing uses", () => {
    expect(check({ debt: ["tax"] })).toEqual([expect.stringContaining("tax has no line in MAP")]);
    expect(check({ debt: ["tax"], tax: [], old: [] })).toEqual([
      expect.stringContaining("MAP names old, which has no folder"),
    ]);
    expect(check({ debt: ["tax"], tax: [] }, [])).toEqual([
      expect.stringContaining("MAP lets debt import tax, which it no longer does"),
    ]);
  });

  test("refuses a map that goes in a circle, even when each import is allowed", () => {
    const back = { file: "tax/b.ts", source: 'import { a } from "../debt/a";' };
    expect(check({ debt: ["tax"], tax: ["debt"] }, [taxFile, back])).toEqual([
      expect.stringContaining("debt > tax > debt"),
    ]);
  });
});

test("today's web and phone features match their maps", () => {
  expect(checkApps(resolve(import.meta.dir, ".."))).toEqual([]);
  expect(Object.keys(WEB_FEATURES).length).toBeGreaterThan(20);
  expect(Object.keys(PHONE_FEATURES).length).toBeGreaterThan(20);
});

test("a features folder that is not there fails, so the check never passes on nothing", () => {
  expect(checkApps("/nowhere")).toHaveLength(2);
});
