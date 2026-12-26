import { posix } from "node:path";
import { parse } from "@babel/parser";

export interface SourceFile {
  readonly path: string;
  readonly source: string;
}

export interface AppWords {
  readonly exact: ReadonlySet<string>;
  readonly templates: ReadonlyArray<RegExp>;
}

const SHARED_IMPORT = /["']@flump\/(copy|finance-engine)\/([^"']+)["']/g;
const NEVER_ON_SCREEN = /^(?:aria-.*|data-.*|accessibility.*|testID|id|key|className|name)$/;

const NEVER_IN_AN_OBJECT = /^(?:aria-.*|accessibility.*|testID)$/;
const HOLDS_A_VALUE = new Set(["TSAsExpression", "TSSatisfiesExpression", "TSNonNullExpression"]);

type AstNode = { type: string; name?: unknown; key?: unknown; value?: unknown; quasis?: unknown };

const isNode = (value: unknown): value is AstNode =>
  typeof value === "object" && value !== null && "type" in value && typeof value.type === "string";

const wordsOf = (value: unknown): string =>
  typeof value === "string" ? value.replaceAll(/\s+/g, " ").trim() : "";

const nameOf = (node: unknown): string =>
  isNode(node) ? wordsOf(node.type === "StringLiteral" ? node.value : node.name) : "";

const escaped = (text: string) => text.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);

function templateOf(node: AstNode): RegExp | undefined {
  const quasis: ReadonlyArray<unknown> = Array.isArray(node.quasis) ? node.quasis : [];
  const pieces = quasis.map((quasi) => {
    const value = isNode(quasi) ? quasi.value : undefined;
    return typeof value === "object" && value !== null && "raw" in value ? String(value.raw) : "";
  });
  return pieces.length > 1 && /[A-Za-z]{3}/.test(pieces.join(""))
    ? new RegExp(`^${pieces.map(escaped).join("(.+)")}$`)
    : undefined;
}

export function wordsInFiles(files: Iterable<SourceFile>): AppWords {
  const exact = new Set<string>();
  const templates = new Map<string, RegExp>();
  const visit = (value: unknown): void => {
    if (Array.isArray(value)) {
      for (const item of value) {
        visit(item);
      }
      return;
    }
    if (!isNode(value) || value.type === "ImportDeclaration") {
      return;
    }
    if (value.type.startsWith("TS") && !HOLDS_A_VALUE.has(value.type)) {
      return;
    }
    if (value.type === "ObjectProperty") {
      if (!NEVER_IN_AN_OBJECT.test(nameOf(value.key))) {
        visit(value.value);
      }
      return;
    }
    if (value.type === "JSXAttribute" && NEVER_ON_SCREEN.test(nameOf(value.name))) {
      return;
    }
    if (value.type === "StringLiteral" || value.type === "JSXText") {
      exact.add(wordsOf(value.value));
    }
    if (value.type === "TemplateLiteral") {
      const template = templateOf(value);
      if (template) {
        templates.set(template.source, template);
      }
    }
    for (const [key, child] of Object.entries(value)) {
      if (typeof child === "object" && !/Comments$|^loc$|^extra$/.test(key)) {
        visit(child);
      }
    }
  };
  for (const { path, source } of files) {
    visit(
      parse(source, {
        sourceType: "module",
        errorRecovery: true,
        plugins: path.endsWith("x") ? ["typescript", "jsx"] : ["typescript"],
      }).program,
    );
  }
  exact.delete("");
  return { exact, templates: [...templates.values()] };
}

export const shows = (words: AppWords, label: string): boolean =>
  words.exact.has(label) ||
  words.templates.some((template) => {
    const values = template.exec(label)?.slice(1);
    return values?.every((value) => words.exact.has(value)) ?? false;
  });

export function sharedFilesUsedBy(
  app: ReadonlyArray<SourceFile>,
  shared: ReadonlyArray<SourceFile>,
): Array<SourceFile> {
  const byPath = new Map(shared.map((file) => [file.path, file]));
  const used = new Set<SourceFile>();
  const follow = (path: string) => {
    const file = byPath.get(path);
    if (!file || used.has(file)) {
      return;
    }
    used.add(file);
    for (const match of file.source.matchAll(/from "(\.[^"]+)\.js"/g)) {
      follow(posix.join(posix.dirname(path), `${match[1] ?? ""}.ts`));
    }
    followPackages(file.source);
  };
  const followPackages = (source: string) => {
    for (const [, name = "", entry = ""] of source.matchAll(SHARED_IMPORT)) {
      for (const ending of [".ts", "-entry.ts"]) {
        follow(`packages/${name}/src/${entry}${ending}`);
      }
    }
  };
  for (const { source } of app) {
    followPackages(source);
  }
  return [...used];
}
