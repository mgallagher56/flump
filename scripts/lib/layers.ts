import { dirname, join } from "node:path";
import { parse } from "@babel/parser";
import { LABELLED_PARENTS, LAYER_PATHS, PRODUCT_SETTINGS } from "./layer-map";
import type { Layer } from "./layer-map";
import { stripComments } from "./style-literals";

const RANK: Readonly<Record<Layer, number>> = { base: 0, money: 1, product: 2 };

/**
 * Not shipped, or history: tests, samples, fixtures, generated code, old migrations and the tools'
 * own settings at the top of a package. A `*.config.ts` inside `src` ships, so it is covered.
 */
const NOT_COVERED =
  /\.(?:test|spec|stories|states)\.tsx?$|\.d\.ts$|\.generated\.ts$|TestData\.tsx?$|^(?:apps|packages)\/[^/]+\/[^/]+\.config\.ts$|\/(?:__fixtures__|__tests__|evals|fixtures|foundations|migrations|staged-migrations|styled-system|test|testing|testUtils|test-vectors)\//;

export function isCovered(file: string): boolean {
  return /\.tsx?$/.test(file) && !NOT_COVERED.test(file);
}

export type LayerPaths = Readonly<Record<Layer, ReadonlyArray<string>>>;

/** The layer of a file: its own label, or that of its nearest labelled folder. */
export function makeLayerOf(paths: LayerPaths = LAYER_PATHS): (file: string) => Layer | null {
  const labels = new Map<string, Layer>();
  for (const layer of ["base", "money", "product"] as const) {
    for (const path of paths[layer]) {
      labels.set(path, layer);
    }
  }
  return (file) => {
    for (let at = file; at !== "." && at !== "/"; at = dirname(at)) {
      const layer = labels.get(at);
      if (layer) {
        return layer;
      }
    }
    return null;
  };
}

/** Faults in the labels themselves: a path twice, a path that is gone, a child with no label. */
export function labelProblems(
  files: ReadonlyArray<string>,
  paths: LayerPaths = LAYER_PATHS,
  parents: typeof LABELLED_PARENTS = LABELLED_PARENTS,
): Array<string> {
  const problems: Array<string> = [];
  const seen = new Set<string>();
  const known = new Set<string>();
  for (const file of files) {
    for (let at = file; at !== "." && !known.has(at); at = dirname(at)) {
      known.add(at);
    }
  }
  for (const path of [...paths.base, ...paths.money, ...paths.product]) {
    if (seen.has(path)) {
      problems.push(`${path} has two labels`);
    }
    if (!known.has(path)) {
      problems.push(`${path} has a label but does not exist: remove or rename the label`);
    }
    seen.add(path);
  }
  for (const { dir, files: alsoFiles } of parents) {
    const children = new Set<string>();
    for (const file of files) {
      if (!file.startsWith(`${dir}/`)) {
        continue;
      }
      const [child = "", ...rest] = file.slice(dir.length + 1).split("/");
      if (rest.length > 0 || (alsoFiles && isCovered(file))) {
        children.add(`${dir}/${child}`);
      }
    }
    for (const child of [...children].sort()) {
      if (!seen.has(child) && !NOT_COVERED.test(`${child}/`)) {
        problems.push(`${child} has no label: add it to scripts/lib/layer-map.ts`);
      }
    }
  }
  return problems;
}

/** One import, export-from, dynamic import or import type. `names` null means the whole module. */
interface ModuleImport {
  spec: string;
  names: Array<string> | null;
}

interface ModuleShape {
  imports: Array<ModuleImport>;
  /** Exported name to where it comes from: this file (null) or another module's name. */
  exports: Map<string, { spec: string; name: string } | null>;
  /** Specifiers of `export * from`. */
  stars: Array<string>;
}

/** The fields of an object (parsed JSON or a syntax node), or none for anything else. */
const fieldsOf = (value: unknown): Array<[string, unknown]> =>
  typeof value === "object" && value !== null ? Object.entries(value) : [];

interface Node {
  type: string;
}

const isNode = (value: unknown): value is Node =>
  typeof value === "object" && value !== null && "type" in value && typeof value.type === "string";

const asNodes = (value: unknown): Array<Node> =>
  Array.isArray(value) ? value.filter(isNode) : isNode(value) ? [value] : [];

/** The nodes in one field of a node: a list, a single node, or none. */
const nodesAt = (node: Node | undefined, key: string): Array<Node> =>
  asNodes(fieldsOf(node).find(([name]) => name === key)?.[1]);

/** The text of the identifier or string literal in one field of a node, or "". */
function textAt(node: Node | undefined, key: string): string {
  const [target] = nodesAt(node, key);
  const holds = target?.type === "Identifier" ? "name" : "value";
  const text = fieldsOf(target).find(([name]) => name === holds)?.[1];
  return typeof text === "string" ? text : "";
}

/** The names a top-level declaration gives: `const a = 1, b = 2`, `function f`, `type T`. */
function declaredNames(node: Node): Array<string> {
  const [declaration] = nodesAt(node, "declaration");
  if (!declaration) {
    return [];
  }
  const holders =
    declaration.type === "VariableDeclaration"
      ? nodesAt(declaration, "declarations")
      : [declaration];
  return holders.map((holder) => textAt(holder, "id")).filter((name) => name !== "");
}

/** Reads a module's imports and exports. JSX only in a `.tsx` file: a `.ts` file may write `<T>x`. */
export function readModule(source: string, file = "module.ts"): ModuleShape {
  const ast = parse(source, {
    sourceType: "module",
    plugins: ["typescript", "decorators-legacy", ...(file.endsWith("x") ? (["jsx"] as const) : [])],
  });
  const shape: ModuleShape = { imports: [], exports: new Map(), stars: [] };
  /** Local name to the import it came from, for `import { a } from "x"; export { a }`. */
  const imported = new Map<string, { spec: string; name: string }>();

  const visit = (node: Node): void => {
    const spec = textAt(node, "source");
    if (node.type === "ImportDeclaration") {
      const specifiers = nodesAt(node, "specifiers");
      const whole = specifiers.length === 0 || specifiers.some((s) => s.type !== "ImportSpecifier");
      shape.imports.push({
        spec,
        names: whole ? null : specifiers.map((s) => textAt(s, "imported")),
      });
      for (const s of specifiers) {
        if (s.type === "ImportSpecifier") {
          imported.set(textAt(s, "local"), { spec, name: textAt(s, "imported") });
        }
      }
      return;
    }
    if (node.type === "ExportAllDeclaration") {
      shape.imports.push({ spec, names: null });
      shape.stars.push(spec);
      return;
    }
    if (node.type === "ExportNamedDeclaration") {
      const specifiers = nodesAt(node, "specifiers");
      if (spec) {
        shape.imports.push({ spec, names: specifiers.map((s) => textAt(s, "local")) });
      }
      for (const s of specifiers) {
        const local = textAt(s, "local");
        shape.exports.set(
          textAt(s, "exported"),
          spec ? { spec, name: local } : (imported.get(local) ?? null),
        );
      }
      for (const name of declaredNames(node)) {
        shape.exports.set(name, null);
      }
    }
    // `import("x")`, `require("x")` and the type `import("x").Y`.
    const [callee] = nodesAt(node, "callee");
    if (
      node.type === "CallExpression" &&
      (callee?.type === "Import" || textAt(node, "callee") === "require")
    ) {
      const target = textAt(node, "arguments");
      if (target) {
        shape.imports.push({ spec: target, names: null });
      }
    }
    if (node.type === "ImportExpression" && spec) {
      shape.imports.push({ spec, names: null });
    }
    if (node.type === "TSImportType") {
      const [argument] = nodesAt(node, "argument");
      const target = textAt(node, "argument") || textAt(argument, "literal") || spec;
      if (target) {
        shape.imports.push({ spec: target, names: null });
      }
    }
    for (const [key, value] of fieldsOf(node)) {
      if (key !== "loc" && !key.endsWith("Comments")) {
        asNodes(value).forEach(visit);
      }
    }
  };
  // Imports first: an `export { a }` may stand above the import it passes on.
  const body = asNodes(ast.program.body);
  body.filter((node) => node.type === "ImportDeclaration").forEach(visit);
  body.filter((node) => node.type !== "ImportDeclaration").forEach(visit);
  return shape;
}

/** What the checks read from, so the tests can hand in a small made-up repo. */
export interface Sources {
  files: ReadonlySet<string>;
  read: (file: string) => string;
}

/** Path aliases, by app. */
const ALIASES: ReadonlyArray<{ within: string; prefix: string; to: string }> = [
  { within: "apps/web/", prefix: "~/", to: "apps/web/app/" },
  { within: "apps/marketing/", prefix: "@/", to: "apps/marketing/src/" },
];

/** The first path in an `exports` entry, reading `dist/x.js` as `src/x.ts`. */
function sourceTarget(entry: unknown): string | null {
  if (typeof entry === "string") {
    return entry.replace(/^\.\/dist\//, "./src/").replace(/(?:\.d\.ts|\.jsx?)$/, ".ts");
  }
  const first = fieldsOf(entry)[0];
  return first ? sourceTarget(first[1]) : null;
}

/** Follows imports through packages, aliases and barrels to the file that defines each name. */
function makeResolver({ files, read }: Sources) {
  /** Package name to its folder and the source file each `exports` subpath names. */
  const packages = new Map<string, { dir: string; exports: ReadonlyMap<string, string> }>();
  for (const file of files) {
    if (/^(?:apps|packages)\/[^/]+\/package\.json$/.test(file)) {
      const manifest = new Map(fieldsOf(JSON.parse(read(file))));
      const name = manifest.get("name");
      const exports = new Map<string, string>();
      for (const [subpath, entry] of fieldsOf(manifest.get("exports"))) {
        const target = sourceTarget(entry);
        if (target) {
          exports.set(subpath, target);
        }
      }
      if (typeof name === "string") {
        packages.set(name, { dir: dirname(file), exports });
      }
    }
  }
  const shapes = new Map<string, ModuleShape>();
  const shapeOf = (file: string): ModuleShape => {
    const known = shapes.get(file) ?? readModule(read(file), file);
    shapes.set(file, known);
    return known;
  };

  const existing = (path: string): string | null => {
    const bare = path.replace(/\.[jt]sx?$/, "");
    const candidates = [`${bare}.ts`, `${bare}.tsx`, `${path}.ts`, `${path}.tsx`];
    return (
      [...candidates, `${path}/index.ts`, `${path}/index.tsx`].find((c) => files.has(c)) ?? null
    );
  };

  /** The repo file a specifier names, or null for an outside package or generated code. */
  const fileOf = (from: string, spec: string): string | null => {
    if (spec.startsWith(".")) {
      return existing(join(dirname(from), spec));
    }
    const alias = ALIASES.find((a) => from.startsWith(a.within) && spec.startsWith(a.prefix));
    if (alias) {
      return existing(alias.to + spec.slice(alias.prefix.length));
    }
    const [scope = "", name = "", ...rest] = spec.split("/");
    const pkg = packages.get(`${scope}/${name}`);
    if (!pkg) {
      return null;
    }
    const sub = rest.length > 0 ? `./${rest.join("/")}` : ".";
    const target =
      pkg.exports.get(sub) ?? pkg.exports.get("./*")?.replaceAll("*", () => rest.join("/")) ?? sub;
    return existing(join(pkg.dir, target));
  };

  /** The file that defines `name`, as `file` exports it. Null when `file` does not export it. */
  const definer = (file: string, name: string, seen = new Set<string>()): string | null => {
    if (seen.has(file)) {
      return null;
    }
    seen.add(file);
    const shape = shapeOf(file);
    const own = shape.exports.get(name);
    if (own === null) {
      return file;
    }
    if (own) {
      const next = fileOf(file, own.spec);
      return next ? (definer(next, own.name, seen) ?? next) : file;
    }
    for (const spec of shape.stars) {
      const next = fileOf(file, spec);
      const found = next && definer(next, name, seen);
      if (found) {
        return found;
      }
    }
    return null;
  };

  /** Every repo file `file` depends on by an import. */
  return (file: string): Array<string> => {
    const targets = new Set<string>();
    for (const { spec, names } of shapeOf(file).imports) {
      const target = fileOf(file, spec);
      if (!target) {
        continue;
      }
      if (names === null) {
        targets.add(target);
        continue;
      }
      for (const name of names) {
        targets.add(definer(target, name) ?? target);
      }
    }
    return [...targets].sort();
  };
}

export interface Crossing {
  from: string;
  to: string;
  fromLayer: Layer;
  toLayer: Layer;
}

/** Imports that point up: base to money or product, money to product. */
export function findCrossings(
  sources: Sources,
  layerOf: (file: string) => Layer | null = makeLayerOf(),
): Array<Crossing> {
  const importsOf = makeResolver(sources);
  const crossings: Array<Crossing> = [];
  for (const from of [...sources.files].sort()) {
    const fromLayer = layerOf(from);
    if (!fromLayer || fromLayer === "product" || !isCovered(from)) {
      continue;
    }
    for (const to of importsOf(from)) {
      const toLayer = layerOf(to);
      if (toLayer && isCovered(to) && RANK[toLayer] > RANK[fromLayer]) {
        crossings.push({ from, to, fromLayer, toLayer });
      }
    }
  }
  return crossings;
}

/** The product's name, in any case. The internal package scope is not the product. */
const PRODUCT_NAME = /flump/gi;
const PACKAGE_SCOPE = /@flump\//g;
/** What only a UK product, or one about money, may take for granted. */
const UK_ONLY: ReadonlyArray<RegExp> = [
  /£/g,
  /["'`]GBP["'`]/g,
  /\ben-GB\b/g,
  /Europe\/London/g,
  /\bHMRC\b/g,
];

/**
 * How often a file says something its layer may not know, comments aside. The settings folder may
 * name the product, which is what it is for, and nothing else.
 */
export function countProductWords(source: string, layer: Layer, file = ""): number {
  if (layer === "product") {
    return 0;
  }
  const code = stripComments(source).replaceAll(PACKAGE_SCOPE, "@");
  const names = file.startsWith(`${PRODUCT_SETTINGS}/`) ? [] : [PRODUCT_NAME];
  const patterns = layer === "base" ? [...names, ...UK_ONLY] : names;
  return patterns.reduce((n, pattern) => n + (code.match(pattern)?.length ?? 0), 0);
}
