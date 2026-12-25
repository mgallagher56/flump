import { describe, expect, test } from "bun:test";
import {
  buildCopyMap,
  buildImportGraph,
  copyMapCsv,
  MANY_PAGES,
  MANY_PAGES_TITLE,
  parseModule,
  reach,
} from "./lib/copy-map";
import type { MapPageInput, ModuleInfo } from "./lib/copy-map";
import { extractCopyStrings } from "./lib/copy-strings";
import type { CopyString } from "./lib/copy-strings";

/** Parses a little source tree and maps it, as generate-copy-map.ts does. */
function mapOf(sources: Record<string, string>, pages: Array<MapPageInput>) {
  const modules = new Map<string, ModuleInfo>();
  const strings = new Map<string, Array<CopyString>>();
  for (const [file, source] of Object.entries(sources)) {
    modules.set(file, parseModule(source, file));
    const found = extractCopyStrings(source, file);
    if (found.length) {
      strings.set(file, found);
    }
  }
  const graph = buildImportGraph(modules);
  return {
    map: buildCopyMap({ commit: "abc1234", pages, modules, graph, strings }),
    graph,
    modules,
  };
}

/** Where a text landed, as "app/page/section" strings. */
function placesOf(map: ReturnType<typeof mapOf>["map"], text: string): Array<string> {
  const t = map.texts.find((x) => x.text === text);
  if (!t) {
    throw new Error(`no string ${text}`);
  }
  return t.uses.flatMap((u) =>
    (map.occurrences[u]?.places ?? []).map(([p, s]) => `${map.pages[p]?.key}/${s}`),
  );
}

const page = (
  app: MapPageInput["app"],
  id: string,
  routeFile: string,
  sections: Array<[string, string]> = [],
): MapPageInput => ({
  id,
  app,
  route: `/${id}`,
  title: id,
  routeFile,
  sections: sections.map(([sid, component]) => ({ id: sid, component })),
});

describe("parseModule", () => {
  test("keeps runtime imports with their names and drops type-only ones", () => {
    const info = parseModule(
      `import { A, type B } from "./a";
       import type { C } from "./c";
       import D from "./d";
       import * as E from "./e";
       export { F } from "./f";
       export * from "./g";
       export const H = "Hello there friend";`,
      "x.ts",
    );
    expect(info.edges).toEqual([
      { source: "./a", bindings: [{ local: "A", imported: "A" }], reexport: false },
      { source: "./d", bindings: [{ local: "D", imported: "default" }], reexport: false },
      { source: "./e", bindings: [{ local: "E", imported: "*" }], reexport: false },
      { source: "./f", bindings: [{ local: "F", imported: "F" }], reexport: true },
      { source: "./g", bindings: [{ local: "*", imported: "*" }], reexport: true },
    ]);
    expect(info.decls.map((d) => [d.name, d.start, d.end])).toEqual([["H", 7, 7]]);
  });

  test("records what each top-level declaration uses", () => {
    const info = parseModule(
      `const inner = "x";\nexport function Outer() { return inner + helper(); }`,
      "x.ts",
    );
    expect(info.decls.find((d) => d.name === "Outer")?.refs).toEqual(
      expect.arrayContaining(["inner", "helper"]),
    );
  });
});

describe("buildImportGraph", () => {
  test("links a declaration only to the names it imports, not the whole copy file", () => {
    const { graph } = mapOf(
      {
        "apps/mobile/src/copy/pay.ts": `export const PAY = { title: "Your take-home pay today" };\nexport const OTHER = { title: "Something else entirely here" };`,
        "apps/mobile/src/screens/A.tsx": `import { PAY } from "../copy/pay";\nexport const A = () => PAY.title;`,
      },
      [],
    );
    expect([...(graph.get("apps/mobile/src/screens/A.tsx#A") ?? [])]).toEqual([
      "apps/mobile/src/screens/A.tsx#",
      "apps/mobile/src/copy/pay.ts#PAY",
    ]);
  });

  test("follows a name through a barrel's export * and a package root to its file", () => {
    const { graph } = mapOf(
      {
        "packages/ui/src/index.tsx": `export * from "./patterns/Note";`,
        "packages/ui/src/patterns/Note.tsx": `export const Note = () => "A short note for you";`,
        "apps/web/app/routes/a.tsx": `import { Note } from "@repo/ui";\nimport { Local } from "./lib";\nexport default function A() { return [Note, Local]; }`,
        "apps/web/app/routes/lib/index.ts": `export { Local } from "./Local";`,
        "apps/web/app/routes/lib/Local.ts": `export const Local = "Words from a local file";`,
      },
      [],
    );
    const out = [...(graph.get("apps/web/app/routes/a.tsx#default") ?? [])];
    expect(out).toContain("packages/ui/src/patterns/Note.tsx#Note");
    expect(out).toContain("apps/web/app/routes/lib/Local.ts#Local");
  });

  test("takes a package subpath import from that file, not every file declaring the name", () => {
    const { graph } = mapOf(
      {
        "packages/copy/src/brand.ts": `export const TAGLINE = "Finance without the fog";`,
        "packages/copy/src/other.ts": `export const TAGLINE = "Another file's own words";`,
        "apps/mobile/src/a.tsx": `import { TAGLINE } from "@flump/copy/brand";\nexport const A = () => TAGLINE;`,
      },
      [],
    );
    expect([...(graph.get("apps/mobile/src/a.tsx#A") ?? [])]).toEqual([
      "apps/mobile/src/a.tsx#",
      "packages/copy/src/brand.ts#TAGLINE",
    ]);
  });

  test("keeps enums, which hold runtime words, as declarations", () => {
    const info = parseModule(`export enum Tone { Calm = "Calm words here" }`, "x.ts");
    expect(info.decls.map((d) => d.name)).toEqual(["Tone"]);
  });

  test("resolves ~/ to apps/web/app for web files only", () => {
    const { graph } = mapOf(
      {
        "apps/web/app/utils/x.ts": `export const X = "Web words for a page";`,
        "apps/web/app/routes/a.tsx": `import { X } from "~/utils/x";\nexport default function A() { return X; }`,
        "apps/mobile/src/a.tsx": `import { X } from "~/utils/x";\nexport const A = () => X;`,
      },
      [],
    );
    expect(graph.get("apps/web/app/routes/a.tsx#default")).toContain("apps/web/app/utils/x.ts#X");
    expect(graph.get("apps/mobile/src/a.tsx#A")).not.toContain("apps/web/app/utils/x.ts#X");
  });
});

describe("reach", () => {
  test("counts hops and never enters a stop file", () => {
    const { graph, modules } = mapOf(
      {
        "a.ts": `import { B } from "./b";\nexport const A = () => B;`,
        "b.ts": `import { C } from "./c";\nexport const B = () => C;`,
        "c.ts": `export const C = "Deep words down here";`,
      },
      [],
    );
    expect(reach(graph, modules, "a.ts").get("c.ts#C")).toBe(2);
    expect(reach(graph, modules, "a.ts", new Set(["b.ts"])).has("c.ts#C")).toBe(false);
  });
});

describe("buildCopyMap", () => {
  const sources = {
    "apps/web/app/routes/debt.tsx": `import { DebtSummary } from "../features/DebtSummary";\nimport { Shared } from "../features/Shared";\nexport default function Debt() { return [DebtSummary, Shared]; }`,
    "apps/web/app/routes/budget.tsx": `import { Shared } from "../features/Shared";\nexport default function Budget() { return Shared; }`,
    "apps/web/app/features/DebtSummary.tsx": `export const DebtSummary = () => <p>What you owe in total</p>;`,
    "apps/web/app/features/Shared.tsx": `export const Shared = () => <p>Words on more than one page</p>;`,
    "apps/web/app/features/Orphan.tsx": `export const Orphan = () => <p>Nobody imports these words</p>;`,
    "apps/mobile/src/copy/debt.ts": `export const DEBT = { title: "What you owe in total" };`,
  };
  const pages = [
    page("web", "debt", "apps/web/app/routes/debt.tsx", [
      ["summary", "apps/web/app/features/DebtSummary.tsx"],
    ]),
    page("web", "budget", "apps/web/app/routes/budget.tsx"),
  ];

  test("puts a string on the closest section of every page that shows it", () => {
    const { map } = mapOf(sources, pages);
    expect(placesOf(map, "Words on more than one page")).toEqual([
      "web/debt/page",
      "web/budget/page",
    ]);
    // The route file reaches DebtSummary too, but the named section wins the tie.
    expect(placesOf(map, "What you owe in total")).toContain("web/debt/summary");
  });

  test("links the same words written in two files, and keeps strings no page shows", () => {
    const { map } = mapOf(sources, pages);
    const owed = map.texts.find((t) => t.text === "What you owe in total");
    expect(owed?.uses.map((u) => map.files[map.occurrences[u]?.file ?? -1])).toEqual([
      "apps/mobile/src/copy/debt.ts",
      "apps/web/app/features/DebtSummary.tsx",
    ]);
    const orphan = map.texts.find((t) => t.text === "Nobody imports these words");
    expect(orphan && map.occurrences[orphan.uses[0] ?? -1]?.places).toEqual([]);
  });

  test("names the top-level declaration that holds each string", () => {
    const { map } = mapOf(sources, pages);
    const owed = map.texts.find((t) => t.text === "What you owe in total");
    expect(owed?.uses.map((u) => map.occurrences[u]?.name)).toEqual(["DEBT", "DebtSummary"]);
  });

  test("leaves a screen's words to its own page when a host page reaches it further away", () => {
    const host = {
      "apps/mobile/app/debt.tsx": `import { Debt } from "../src/Debt";\nexport default function R() { return Debt; }`,
      "apps/mobile/app/page.tsx": `import { REGISTRY } from "../src/registry";\nexport default function R() { return REGISTRY; }`,
      "apps/mobile/src/registry.ts": `import { Debt } from "./Debt";\nexport const REGISTRY = { debt: Debt };`,
      "apps/mobile/src/Debt.tsx": `export const Debt = () => <p>Your debts at a glance</p>;`,
    };
    const { map } = mapOf(host, [
      page("mobile", "debt", "apps/mobile/app/debt.tsx", [["hero", "apps/mobile/src/Debt.tsx"]]),
      page("mobile", "more", "apps/mobile/app/page.tsx", [["debt", "apps/mobile/src/Debt.tsx"]]),
    ]);
    expect(placesOf(map, "Your debts at a glance")).toEqual(["mobile/debt/hero"]);
  });

  test(`lists words more than ${MANY_PAGES} pages of one app show once, under "${MANY_PAGES_TITLE}"`, () => {
    const routes = Array.from(
      { length: MANY_PAGES + 1 },
      (_, i) => `apps/web/app/routes/p${i}.tsx`,
    );
    const many = Object.fromEntries([
      ["apps/web/app/Frame.tsx", `export const Frame = () => <p>Words around every page</p>;`],
      ...routes.map((r) => [
        r,
        `import { Frame } from "../Frame";\nexport default function P() { return Frame; }`,
      ]),
    ]);
    const manyPages = routes.map((r, i) => page("web", `p${i}`, r));
    const { map } = mapOf(many, manyPages);
    expect(placesOf(map, "Words around every page")).toEqual([
      `web/many-pages/${MANY_PAGES + 1} pages`,
    ]);
    // One page fewer and each page lists the words itself.
    const { map: fewer } = mapOf(many, manyPages.slice(1));
    expect(placesOf(fewer, "Words around every page")).toHaveLength(MANY_PAGES);
  });
});

describe("copyMapCsv", () => {
  test("quotes commas and quotes, and stops a leading = running as a formula", () => {
    const { map } = mapOf(
      {
        "apps/web/app/a.tsx": `export const A = () => <p>=SUM(A1) "quoted", then more</p>;`,
      },
      [],
    );
    const line = copyMapCsv(map).split("\n")[1];
    expect(line).toBe(
      `Web app,Not on a mapped page,,,"'=SUM(A1) ""quoted"", then more",1,apps/web/app/a.tsx,1,A,,`,
    );
  });
});
