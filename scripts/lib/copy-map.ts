import { parse } from "@babel/parser";
import type { CopyString } from "./copy-strings";

/**
 * The copy map (`bun run copy-map`): every user-facing string on the website, the web app and the
 * phone app, placed on the page and section that shows it, with strings used in more than one place
 * linked to each other. Pages and sections come from the functionality map
 * (docs/system/functionality-map). A string belongs to a section when the section's component
 * reaches the top-level declaration that holds the string, following runtime imports name by name.
 * Going by name, not by file, matters: one label taken from a phone copy file such as
 * `src/copy/pay.ts` must not put every Pay sentence on the importing page. Pure: callers supply
 * every source.
 */

export type CopySurface = "marketing" | "web" | "mobile" | "shared";

export const SURFACE_LABELS: Record<CopySurface, string> = {
  marketing: "Website",
  web: "Web app",
  mobile: "Phone app",
  shared: "Shared parts",
};

function surfaceOf(file: string): CopySurface {
  if (file.startsWith("apps/marketing/")) {
    return "marketing";
  }
  if (file.startsWith("apps/web/")) {
    return "web";
  }
  if (file.startsWith("apps/mobile/")) {
    return "mobile";
  }
  return "shared";
}

/** One runtime import or re-export: the specifier and, per binding, the local and imported name. */
interface ImportEdge {
  source: string;
  /** `imported` is `"*"` for a namespace import or `export *`, `"default"` for a default import. */
  bindings: Array<{ local: string; imported: string }>;
  /** A re-export (`export ... from`): the bindings are this module's own exported names. */
  reexport: boolean;
}

/** A top-level declaration: its lines and the identifiers its body uses. */
interface TopDecl {
  name: string;
  start: number;
  end: number;
  refs: Array<string>;
}

export interface ModuleInfo {
  edges: Array<ImportEdge>;
  decls: Array<TopDecl>;
}

// @babel/parser's own node types are not installed, so its output is parsed once, at the
// boundary, into this small typed tree.

/** A Babel AST node: its type, its lines and its other fields. */
interface AstNode {
  readonly type: string;
  readonly start: number;
  readonly end: number;
  readonly fields: ReadonlyMap<string, AstField>;
}
type AstField = AstNode | ReadonlyArray<AstField> | string | number | boolean | null | undefined;

function lineAt(loc: unknown, end: "start" | "end"): number {
  if (typeof loc !== "object" || loc === null) {
    return 0;
  }
  const at: unknown = Object.getOwnPropertyDescriptor(loc, end)?.value;
  if (typeof at !== "object" || at === null) {
    return 0;
  }
  const line: unknown = Object.getOwnPropertyDescriptor(at, "line")?.value;
  return typeof line === "number" ? line : 0;
}

/** Parses Babel's untyped output into the typed tree. Comments and source extras are left out. */
function toAst(value: unknown): AstField {
  if (Array.isArray(value)) {
    const items: Array<AstField> = [];
    for (const item of value) {
      items.push(toAst(item));
    }
    return items;
  }
  if (typeof value === "object" && value !== null) {
    const fields = new Map<string, AstField>();
    let type = "";
    let loc: unknown;
    for (const key of Object.keys(value)) {
      const field: unknown = Object.getOwnPropertyDescriptor(value, key)?.value;
      if (key === "type" && typeof field === "string") {
        type = field;
      } else if (key === "loc") {
        loc = field;
      } else if (key !== "extra" && !key.endsWith("Comments") && key !== "comments") {
        fields.set(key, toAst(field));
      }
    }
    return { type, start: lineAt(loc, "start"), end: lineAt(loc, "end"), fields };
  }
  return typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean" ||
    value === null
    ? value
    : undefined;
}

const isAstNode = (v: AstField): v is AstNode =>
  typeof v === "object" && v !== null && !Array.isArray(v) && "fields" in v;

function prop(node: AstField, key: string): AstField {
  return isAstNode(node) ? node.fields.get(key) : undefined;
}

function text(node: AstField, key: string): string | undefined {
  const value = prop(node, key);
  return typeof value === "string" ? value : undefined;
}

const isList = (v: AstField): v is ReadonlyArray<AstField> => Array.isArray(v);

function list(node: AstField, key: string): ReadonlyArray<AstField> {
  const value = prop(node, key);
  return isList(value) ? value : [];
}

const typeOf = (node: AstField): string => (isAstNode(node) ? node.type : "");

/** An identifier's name, or a string literal's value (as in `export { x as "y" }`). */
function nameOf(node: AstField): string | undefined {
  const type = typeOf(node);
  return type === "Identifier"
    ? text(node, "name")
    : type === "StringLiteral"
      ? text(node, "value")
      : undefined;
}

/** Every identifier name used anywhere under `node`. */
function identifiers(node: AstField): Array<string> {
  const out = new Set<string>();
  const walk = (n: AstField) => {
    if (isList(n)) {
      n.forEach(walk);
      return;
    }
    if (!isAstNode(n)) {
      return;
    }
    const name = text(n, "name");
    if ((n.type === "Identifier" || n.type === "JSXIdentifier") && name) {
      out.add(name);
    }
    for (const value of n.fields.values()) {
      walk(value);
    }
  };
  walk(node);
  return [...out];
}

/** Runtime imports, re-exports and top-level declarations of one module. Type-only ones are dropped. */
export function parseModule(source: string, fileName: string): ModuleInfo {
  const ast = toAst(
    parse(source, {
      sourceType: "module",
      sourceFilename: fileName,
      errorRecovery: true,
      plugins: /\.tsx$/.test(fileName) ? ["typescript", "jsx"] : ["typescript"],
    }),
  );
  const edges: Array<ImportEdge> = [];
  const decls: Array<TopDecl> = [];
  const addDecl = (name: string, body: AstField, stmt: AstField) => {
    const at = isAstNode(stmt) ? stmt : undefined;
    decls.push({ name, start: at?.start ?? 0, end: at?.end ?? 0, refs: identifiers(body) });
  };
  const declare = (decl: AstField, stmt: AstField) => {
    // Types are erased; an enum is the one TS declaration that holds runtime values.
    const type = typeOf(decl);
    if (!decl || (type.startsWith("TS") && type !== "TSEnumDeclaration")) {
      return;
    }
    const id = nameOf(prop(decl, "id"));
    if (id) {
      addDecl(id, decl, stmt);
    }
    for (const d of list(decl, "declarations")) {
      const v = nameOf(prop(d, "id"));
      if (v) {
        addDecl(v, d, stmt);
      }
    }
  };
  for (const stmt of list(prop(ast, "program"), "body")) {
    if ((text(stmt, "importKind") ?? text(stmt, "exportKind")) === "type") {
      continue;
    }
    const type = typeOf(stmt);
    const src = text(prop(stmt, "source"), "value");
    const specifiers = list(stmt, "specifiers");
    if (type === "ImportDeclaration" && src) {
      const bindings = specifiers
        .filter((s) => text(s, "importKind") !== "type")
        .map((s) => ({
          local: nameOf(prop(s, "local")) ?? "",
          imported:
            typeOf(s) === "ImportNamespaceSpecifier"
              ? "*"
              : typeOf(s) === "ImportDefaultSpecifier"
                ? "default"
                : (nameOf(prop(s, "imported")) ?? ""),
        }));
      if (bindings.length) {
        edges.push({ source: src, bindings, reexport: false });
      }
    } else if (type === "ExportAllDeclaration" && src) {
      edges.push({ source: src, bindings: [{ local: "*", imported: "*" }], reexport: true });
    } else if (type === "ExportNamedDeclaration" && src) {
      const bindings = specifiers
        .filter((s) => text(s, "exportKind") !== "type")
        .map((s) => ({
          local: nameOf(prop(s, "exported")) ?? "",
          imported: nameOf(prop(s, "local")) ?? "",
        }));
      if (bindings.length) {
        edges.push({ source: src, bindings, reexport: true });
      }
    } else if (type === "ExportNamedDeclaration") {
      declare(prop(stmt, "declaration"), stmt);
      for (const s of specifiers) {
        const exported = nameOf(prop(s, "exported")) ?? "";
        const local = nameOf(prop(s, "local")) ?? "";
        if (exported !== local) {
          decls.push({ name: exported, start: 0, end: 0, refs: [local] });
        }
      }
    } else if (type === "ExportDefaultDeclaration") {
      const decl = prop(stmt, "declaration");
      addDecl("default", decl, stmt);
      declare(decl, stmt);
    } else {
      declare(stmt, stmt);
    }
  }
  return { edges, decls };
}

/** Where a bare package specifier's source lives, for the packages whose copy is mapped. */
const PACKAGE_ROOTS: Array<[RegExp, string]> = [
  [/^@repo\/ui(\/.*)?$/, "packages/ui/src/"],
  [/^@flump\/finance-engine(\/.*)?$/, "packages/finance-engine/src/"],
  [/^@flump\/copy(\/.*)?$/, "packages/copy/src/"],
  [/^@flump\/api-contract(\/.*)?$/, "packages/api-contract/src/"],
];

const EXTENSIONS = ["", ".ts", ".tsx", "/index.ts", "/index.tsx"];

function normalise(path: string): string {
  const out: Array<string> = [];
  for (const part of path.split("/")) {
    if (part === "..") {
      out.pop();
    } else if (part !== "." && part !== "") {
      out.push(part);
    }
  }
  return out.join("/");
}

function dirOf(file: string): string {
  return file.slice(0, file.lastIndexOf("/") + 1);
}

/** A graph node: `file#name` for a top-level declaration, `file#` for the rest of the file. */
const node = (file: string, name = ""): string => `${file}#${name}`;
const fileOfNode = (id: string): string => id.slice(0, id.lastIndexOf("#"));

/**
 * The declaration graph. A declaration links to the declarations it uses in its own file and to the
 * names it imports, followed through barrels and package roots to the file that declares them.
 * Every declaration also links to its file's `file#` node, which holds strings outside any
 * declaration.
 */
export function buildImportGraph(modules: Map<string, ModuleInfo>): Map<string, Set<string>> {
  const files = new Set(modules.keys());
  const declaredIn = new Map<string, Array<string>>();
  const declNames = new Map<string, Set<string>>();
  for (const [file, info] of modules) {
    const names = new Set(info.decls.map((d) => d.name));
    declNames.set(file, names);
    for (const name of names) {
      declaredIn.set(name, [...(declaredIn.get(name) ?? []), file]);
    }
  }
  const resolveFile = (from: string, spec: string): string | undefined => {
    let base: string | undefined;
    if (spec.startsWith(".")) {
      base = normalise(dirOf(from) + spec);
    } else if (spec.startsWith("~/") && from.startsWith("apps/web/")) {
      base = `apps/web/app/${spec.slice(2)}`;
    } else {
      // A package subpath that names a source file (`@flump/copy/brand`) is that file.
      const pkg = PACKAGE_ROOTS.find(([re]) => re.test(spec));
      const sub = pkg ? (/^@[^/]+\/[^/]+\/(.+)$/.exec(spec)?.[1] ?? "") : "";
      base = pkg && sub ? pkg[1] + sub : undefined;
    }
    if (base === undefined) {
      return undefined;
    }
    const stripped = base.replace(/\.js$/, "");
    return EXTENSIONS.map((ext) => stripped + ext).find((p) => files.has(p));
  };
  // What each file re-exports: `export { X as Y } from` by name, `export * from` by source.
  const reexports = new Map<string, Map<string, { spec: string; imported: string }>>();
  const starSources = new Map<string, Array<string>>();
  for (const [file, info] of modules) {
    for (const edge of info.edges.filter((e) => e.reexport)) {
      for (const b of edge.bindings) {
        if (b.imported === "*") {
          starSources.set(file, [...(starSources.get(file) ?? []), edge.source]);
        } else {
          const map = reexports.get(file) ?? new Map<string, { spec: string; imported: string }>();
          map.set(b.local, { spec: edge.source, imported: b.imported });
          reexports.set(file, map);
        }
      }
    }
  }
  /** The nodes that `imported`, taken from `spec` by `from`, stands for. */
  const targets = (from: string, spec: string, imported: string, depth = 0): Array<string> => {
    const file = resolveFile(from, spec);
    if (!file) {
      const root = PACKAGE_ROOTS.find(([re]) => re.test(spec))?.[1];
      return root && imported !== "*"
        ? (declaredIn.get(imported) ?? [])
            .filter((f) => f.startsWith(root))
            .map((f) => node(f, imported))
        : [];
    }
    if (imported === "*") {
      return [node(file), ...[...(declNames.get(file) ?? [])].map((n) => node(file, n))];
    }
    if (declNames.get(file)?.has(imported)) {
      return [node(file, imported)];
    }
    if (depth > 8) {
      return [];
    }
    const named = reexports.get(file)?.get(imported);
    if (named) {
      return targets(file, named.spec, named.imported, depth + 1);
    }
    return (starSources.get(file) ?? []).flatMap((src) => targets(file, src, imported, depth + 1));
  };

  const graph = new Map<string, Set<string>>();
  const link = (from: string, to: string) => {
    if (from !== to) {
      const set = graph.get(from) ?? new Set();
      set.add(to);
      graph.set(from, set);
    }
  };
  for (const [file, info] of modules) {
    const imported = new Map<string, Array<string>>();
    for (const edge of info.edges.filter((e) => !e.reexport)) {
      for (const b of edge.bindings) {
        imported.set(b.local, targets(file, edge.source, b.imported));
      }
    }
    const own = declNames.get(file) ?? new Set();
    for (const d of info.decls) {
      const self = node(file, d.name);
      link(self, node(file));
      for (const ref of d.refs) {
        if (own.has(ref)) {
          link(self, node(file, ref));
        }
        for (const t of imported.get(ref) ?? []) {
          link(self, t);
        }
      }
    }
  }
  return graph;
}

/**
 * Shortest distance from the `start` file's declarations to every node they reach. Nodes in a
 * `stop` file are neither counted nor walked through, so a host page that imports every screen
 * does not take on the words of screens that have pages of their own.
 */
export function reach(
  graph: Map<string, Set<string>>,
  modules: ReadonlyMap<string, ModuleInfo>,
  start: string,
  stop: ReadonlySet<string> = new Set(),
): Map<string, number> {
  const seeds = [node(start), ...(modules.get(start)?.decls ?? []).map((d) => node(start, d.name))];
  const dist = new Map<string, number>(seeds.map((s) => [s, 0]));
  let frontier = seeds;
  while (frontier.length) {
    const next: Array<string> = [];
    for (const f of frontier) {
      for (const g of graph.get(f) ?? []) {
        if (!dist.has(g) && !stop.has(fileOfNode(g))) {
          dist.set(g, (dist.get(f) ?? 0) + 1);
          next.push(g);
        }
      }
    }
    frontier = next;
  }
  return dist;
}

/** The node a string sits in: the innermost top-level declaration around its line, else the file. */
export function nodeOfString(file: string, info: ModuleInfo | undefined, line: number): string {
  const d = (info?.decls ?? [])
    .filter((x) => x.start <= line && line <= x.end && x.name !== "default")
    .sort((a, b) => a.end - a.start - (b.end - b.start))[0];
  if (d) {
    return node(file, d.name);
  }
  return (info?.decls ?? []).some((x) => x.name === "default" && x.start <= line && line <= x.end)
    ? node(file, "default")
    : node(file);
}

export interface MapPageInput {
  id: string;
  app: "web" | "marketing" | "mobile";
  route: string;
  title: string;
  routeFile: string;
  sections: Array<{ id: string; component: string }>;
}

/** More pages of one app than this reaching a string puts it under "Used on many pages". */
export const MANY_PAGES = 8;
export const MANY_PAGES_TITLE = "Used on many pages";
export const FRAME_TITLE = "Around every page: header, menus and footer";

export interface CopyMap {
  generatedFrom: string;
  files: Array<string>;
  pages: Array<{ key: string; surface: CopySurface; route: string; title: string }>;
  /** Distinct texts; `uses` index into `occurrences`. */
  texts: Array<{ text: string; uses: Array<number>; claims?: Array<number> }>;
  claims?: Array<{ fact: string; proof: Array<string> }>;
  occurrences: Array<{
    text: number;
    file: number;
    line: number;
    /** The top-level name that holds the string, when there is one. */
    name: string;
    kind: CopyString["kind"];
    /** `[page index, section id]` pairs: the closest sections on each page that show it. */
    places: Array<[number, string]>;
  }>;
}

/**
 * Places every string. `strings` maps a file to the strings in it. A string no mapped page reaches
 * still appears, with no places, so nothing is hidden from review.
 */
export function buildCopyMap(input: {
  commit: string;
  pages: Array<MapPageInput>;
  modules: ReadonlyMap<string, ModuleInfo>;
  graph: Map<string, Set<string>>;
  strings: Map<string, Array<CopyString>>;
}): CopyMap {
  const pages: CopyMap["pages"] = input.pages.map((p) => ({
    key: `${p.app}/${p.id}`,
    surface: p.app as CopySurface,
    route: p.route,
    title: p.title,
  }));
  // A section component that several pages list belongs to the pages whose route files reach it
  // most directly. The phone's generic "A More page" lists the Debt screen too, but reaches it one
  // step further (through a registry of every screen) than the Debt tab does, so Debt's words stay
  // on the Debt page; a component both website pages render directly stays on both.
  const fileDistance = input.pages.map((page) => {
    const out = new Map<string, number>();
    for (const [n, d] of reach(input.graph, input.modules, page.routeFile)) {
      const f = fileOfNode(n);
      out.set(f, Math.min(d, out.get(f) ?? d));
    }
    return out;
  });
  const claimedBy = new Map<string, Array<number>>();
  input.pages.forEach((page, i) => {
    for (const s of page.sections) {
      claimedBy.set(s.component, [...new Set([...(claimedBy.get(s.component) ?? []), i])]);
    }
  });
  const owns = (component: string, i: number): boolean => {
    const list = claimedBy.get(component) ?? [];
    const far = (j: number) => fileDistance[j]?.get(component) ?? Number.POSITIVE_INFINITY;
    return far(i) <= Math.min(...list.map(far));
  };
  const rootsOf = input.pages.map((page) => [
    { id: "page", component: page.routeFile },
    ...page.sections.filter((s) => s.component),
  ]);
  // node -> page index -> { distance, sections }
  const placesByNode = new Map<string, Map<number, { d: number; sections: Set<string> }>>();
  rootsOf.forEach((roots, pageIndex) => {
    const own = input.pages[pageIndex];
    if (!own) {
      return;
    }
    // Stop at other pages' route files, and at sections this page lists but another page owns.
    const stop = new Set([
      ...input.pages.filter((p) => p.routeFile !== own.routeFile).map((p) => p.routeFile),
      ...own.sections.map((s) => s.component).filter((c) => !owns(c, pageIndex)),
    ]);
    const kept = roots.filter((r) => !stop.has(r.component));
    const sectionReach = new Map<string, Map<string, number>>();
    for (const section of kept) {
      sectionReach.set(
        `${section.id}\u0000${section.component}`,
        reach(input.graph, input.modules, section.component, stop),
      );
    }
    for (const [key, dist] of sectionReach) {
      const id = key.slice(0, key.indexOf("\u0000"));
      for (const [n, d] of dist) {
        const perPage =
          placesByNode.get(n) ?? new Map<number, { d: number; sections: Set<string> }>();
        placesByNode.set(n, perPage);
        const current = perPage.get(pageIndex);
        // The route file reaches everything; a named section wins any tie with it.
        const dd = id === "page" ? d + 0.5 : d;
        if (!current || dd < current.d) {
          perPage.set(pageIndex, { d: dd, sections: new Set([id]) });
        } else if (dd === current.d) {
          current.sections.add(id);
        }
      }
    }
  });

  // Words that many pages of one app reach (the app's frame, shared forms, error messages) are
  // listed once under that app's "Used on many pages" rather than on every page.
  const manyPage = new Map<CopySurface, number>();
  const manyPageOf = (surface: CopySurface): number => {
    let i = manyPage.get(surface);
    if (i === undefined) {
      i = pages.length;
      pages.push({ key: `${surface}/many-pages`, surface, route: "", title: MANY_PAGES_TITLE });
      manyPage.set(surface, i);
    }
    return i;
  };
  const placesCache = new Map<string, Array<[number, string]>>();
  const placesOf = (n: string): Array<[number, string]> => {
    const cached = placesCache.get(n);
    if (cached) {
      return cached;
    }
    const perPage = placesByNode.get(n);
    const places: Array<[number, string]> = [];
    const perSurface = new Map<CopySurface, Array<number>>();
    for (const pageIndex of perPage?.keys() ?? []) {
      if (pageIndex < input.pages.length) {
        const s = pages[pageIndex]?.surface ?? "shared";
        perSurface.set(s, [...(perSurface.get(s) ?? []), pageIndex]);
      }
    }
    for (const [surface, list] of perSurface) {
      if (list.length > MANY_PAGES) {
        places.push([manyPageOf(surface), `${list.length} pages`]);
        continue;
      }
      for (const pageIndex of list) {
        for (const s of [...(perPage?.get(pageIndex)?.sections ?? [])].sort()) {
          places.push([pageIndex, s]);
        }
      }
    }
    places.sort((a, b) => a[0] - b[0] || a[1].localeCompare(b[1]));
    placesCache.set(n, places);
    return places;
  };

  const files = [...input.strings.keys()].sort();
  const textIndex = new Map<string, number>();
  const texts: CopyMap["texts"] = [];
  const occurrences: CopyMap["occurrences"] = [];
  files.forEach((file, fileIndex) => {
    const info = input.modules.get(file);
    for (const s of input.strings.get(file) ?? []) {
      let t = textIndex.get(s.text);
      if (t === undefined) {
        t = texts.length;
        textIndex.set(s.text, t);
        texts.push({ text: s.text, uses: [] });
      }
      const n = nodeOfString(file, info, s.line);
      texts[t]?.uses.push(occurrences.length);
      occurrences.push({
        text: t,
        file: fileIndex,
        line: s.line,
        name: n.slice(n.lastIndexOf("#") + 1),
        kind: s.kind,
        places: placesOf(n),
      });
    }
  });
  return { generatedFrom: input.commit, files, pages, texts, occurrences };
}

/**
 * One spreadsheet cell. A leading = + - @, tab or carriage return could run as a formula, so it
 * gets a quote mark.
 */
function csvCell(v: string | number): string {
  const s = String(v);
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

/** One row per string use and place, for a spreadsheet. */
export function copyMapCsv(map: CopyMap): string {
  const rows = [
    [
      "Surface",
      "Page",
      "Route",
      "Section",
      "Text",
      "Used in places",
      "File",
      "Line",
      "Name",
      "Claim",
      "Proof",
    ],
  ];
  for (const o of map.occurrences) {
    const text = map.texts[o.text]?.text ?? "";
    const uses = map.texts[o.text]?.uses.length ?? 0;
    const claims = (map.texts[o.text]?.claims ?? []).flatMap((c) => map.claims?.[c] ?? []);
    const file = map.files[o.file] ?? "";
    const places = o.places.length ? o.places : [[-1, ""] as [number, string]];
    for (const [p, section] of places) {
      const page = map.pages[p];
      rows.push([
        SURFACE_LABELS[page?.surface ?? surfaceOf(file)],
        page?.title ?? "Not on a mapped page",
        page?.route ?? "",
        section,
        text,
        String(uses),
        file,
        String(o.line),
        o.name,
        claims.map(({ fact }) => fact).join("\n"),
        claims.flatMap(({ proof }) => proof).join("\n"),
      ]);
    }
  }
  return `${rows.map((r) => r.map(csvCell).join(",")).join("\n")}\n`;
}
