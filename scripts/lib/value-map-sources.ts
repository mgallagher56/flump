/**
 * What the value-map check reads from the code: entity columns, the user-data registry's value-map
 * tie, browser storage keys, and arithmetic that may be a second formula for a shared figure.
 *
 * Entities and the registry are read with the TypeScript 6 parser (the compiler API; TypeScript 7
 * has none yet), not by loading the backend, so the check needs no database libraries and stays
 * fast. user-data-registry.spec.ts checks the same tie against TypeORM's real metadata, so a gap in
 * this parser cannot hide a column for long.
 */
import { posix } from "node:path";
import ts from "@typescript/typescript6";

// ---------------------------------------------------------------------------------------------
// Entities
// ---------------------------------------------------------------------------------------------

interface EntityColumn {
  /** The TypeScript property. */
  property: string;
  /** The database column name (the decorator's `name`, else the property). */
  column: string;
}
export interface EntityInfo {
  className: string;
  table: string;
  columns: Array<EntityColumn>;
}

const COLUMN_DECORATOR =
  /^(?:Column|PrimaryColumn|PrimaryGeneratedColumn|CreateDateColumn|UpdateDateColumn|DeleteDateColumn|VersionColumn)$/;

const parse = (file: string, source: string) =>
  ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);

interface DecoratorCall {
  name: string;
  args: ReadonlyArray<ts.Expression>;
}

const decoratorCall = (node: ts.Node): Array<DecoratorCall> =>
  (ts.canHaveDecorators(node) ? (ts.getDecorators(node) ?? []) : []).flatMap(
    (d): Array<DecoratorCall> => {
      const e = d.expression;
      if (ts.isCallExpression(e) && ts.isIdentifier(e.expression)) {
        return [{ name: e.expression.text, args: e.arguments }];
      }
      if (ts.isIdentifier(e)) {
        return [{ name: e.text, args: [] }];
      }
      return [];
    },
  );

const stringProp = (obj: ts.ObjectLiteralExpression, key: string): string | undefined => {
  for (const p of obj.properties) {
    if (
      ts.isPropertyAssignment(p) &&
      propName(p.name) === key &&
      ts.isStringLiteralLike(p.initializer)
    ) {
      return p.initializer.text;
    }
  }
  return undefined;
};

const propName = (name: ts.PropertyName): string | undefined =>
  ts.isIdentifier(name) || ts.isStringLiteralLike(name) ? name.text : undefined;

interface ColumnClass {
  file: string;
  table: string | null;
  parent: string | undefined;
  columns: Array<EntityColumn>;
}

function columnsOf(node: ts.ClassDeclaration): Array<EntityColumn> {
  const columns: Array<EntityColumn> = [];
  for (const member of node.members) {
    if (!ts.isPropertyDeclaration(member)) {
      continue;
    }
    const property = propName(member.name);
    const col = decoratorCall(member).find((d) => COLUMN_DECORATOR.test(d.name));
    if (!property || !col) {
      continue;
    }
    let column = property;
    for (const arg of col.args) {
      if (ts.isObjectLiteralExpression(arg)) {
        column = stringProp(arg, "name") ?? column;
      }
    }
    columns.push({ property, column });
  }
  return columns;
}

export function readEntities(
  files: ReadonlyArray<{ file: string; source: string }>,
): Array<EntityInfo> {
  const classes = new Map<string, ColumnClass>();
  for (const { file, source } of files) {
    const visit = (node: ts.Node) => {
      if (ts.isClassDeclaration(node) && node.name) {
        const entity = decoratorCall(node).find((d) => d.name === "Entity");
        const first = entity?.args[0];
        const named = first && ts.isStringLiteralLike(first) ? first.text : node.name.text;
        const parent = node.heritageClauses?.find((h) => h.token === ts.SyntaxKind.ExtendsKeyword)
          ?.types[0]?.expression;
        if (classes.has(node.name.text)) {
          throw new Error(`Two entity files declare ${node.name.text}: ${file} is the second`);
        }
        classes.set(node.name.text, {
          file,
          table: entity ? named : null,
          parent: parent?.getText(),
          columns: columnsOf(node),
        });
      }
      ts.forEachChild(node, visit);
    };
    visit(parse(file, source));
  }
  const allColumns = ({ file, parent, columns }: ColumnClass): Array<EntityColumn> => {
    if (parent === undefined) {
      return columns;
    }
    const inherited = classes.get(parent);
    if (!inherited) {
      throw new Error(`${file} extends ${parent}, which is in none of the entity files`);
    }
    return [...allColumns(inherited), ...columns];
  };
  return [...classes].flatMap(([className, found]) =>
    found.table === null ? [] : [{ className, table: found.table, columns: allColumns(found) }],
  );
}

// ---------------------------------------------------------------------------------------------
// The user-data registry's value-map tie
// ---------------------------------------------------------------------------------------------

export interface RegistryValueMap {
  /** The file the entry is in. */
  file: string;
  /** The entity class named by `entity:`. */
  entity: string;
  /** Property -> fact id. */
  facts: Map<string, string>;
  /**
   * Properties that hold no fact (ids, timestamps, operational columns), with the reason when it
   * is a string literal or a string constant this check can follow. For a `noUserFacts` table these
   * are its listed `columns`, with the table's reason.
   */
  notFacts: Map<string, string | undefined>;
  /** Set when the whole table holds no fact about the user, with the reason. */
  noUserFacts?: string;
  /** False for a `noUserFacts` table that does not list its columns. */
  listsColumns: boolean;
  /** False when the entry has no `valueMap` at all. */
  present: boolean;
}

/**
 * Reads the `valueMap` of every `table({ entity, ..., valueMap })` entry in
 * one `user-data.ts` file. A spread (`...TECHNICAL_COLUMNS`) of a top-level object constant in the
 * same file is followed, and so is a string constant of that file or of `sharedSource`, the file
 * the common reasons are imported from.
 */
export function readRegistry(
  file: string,
  source: string,
  sharedSource = "",
): Array<RegistryValueMap> {
  const sf = parse(file, source);
  const constants = new Map<string, ts.ObjectLiteralExpression>();
  for (const stmt of sf.statements) {
    if (!ts.isVariableStatement(stmt)) {
      continue;
    }
    for (const decl of stmt.declarationList.declarations) {
      let init = decl.initializer;
      while (init && (ts.isAsExpression(init) || ts.isSatisfiesExpression(init))) {
        init = init.expression;
      }
      if (ts.isIdentifier(decl.name) && init && ts.isObjectLiteralExpression(init)) {
        constants.set(decl.name.text, init);
      }
    }
  }
  const strings = new Map<string, string>();
  for (const stmt of [...parse("shared.ts", sharedSource).statements, ...sf.statements]) {
    if (!ts.isVariableStatement(stmt)) {
      continue;
    }
    for (const decl of stmt.declarationList.declarations) {
      if (
        ts.isIdentifier(decl.name) &&
        decl.initializer &&
        ts.isStringLiteralLike(decl.initializer)
      ) {
        strings.set(decl.name.text, decl.initializer.text);
      }
    }
  }
  const stringValue = (e: ts.Expression): string | undefined =>
    ts.isStringLiteralLike(e) ? e.text : ts.isIdentifier(e) ? strings.get(e.text) : undefined;
  const keysOf = (obj: ts.ObjectLiteralExpression, into: Map<string, string | undefined>) => {
    for (const p of obj.properties) {
      if (ts.isSpreadAssignment(p) && ts.isIdentifier(p.expression)) {
        const target = constants.get(p.expression.text);
        if (target) {
          keysOf(target, into);
        }
      } else if (ts.isPropertyAssignment(p)) {
        const key = propName(p.name);
        if (key) {
          into.set(key, stringValue(p.initializer));
        }
      } else if (ts.isShorthandPropertyAssignment(p)) {
        into.set(p.name.text, undefined);
      }
    }
  };

  const out: Array<RegistryValueMap> = [];
  const visit = (node: ts.Node) => {
    if (
      ts.isCallExpression(node) &&
      ts.isIdentifier(node.expression) &&
      node.expression.text === "table" &&
      node.arguments[0] &&
      ts.isObjectLiteralExpression(node.arguments[0])
    ) {
      const obj = node.arguments[0];
      let entity: string | undefined;
      let valueMap: ts.ObjectLiteralExpression | undefined;
      for (const p of obj.properties) {
        if (!ts.isPropertyAssignment(p)) {
          continue;
        }
        const key = propName(p.name);
        if (key === "entity" && ts.isIdentifier(p.initializer)) {
          entity = p.initializer.text;
        }
        if (key === "valueMap" && ts.isObjectLiteralExpression(p.initializer)) {
          valueMap = p.initializer;
        }
      }
      if (entity) {
        const entry: RegistryValueMap = {
          file,
          entity,
          facts: new Map(),
          notFacts: new Map(),
          present: valueMap !== undefined,
          listsColumns: true,
        };
        let columns: Array<string> | undefined;
        for (const p of valueMap?.properties ?? []) {
          if (!ts.isPropertyAssignment(p)) {
            continue;
          }
          const key = propName(p.name);
          if (key === "noUserFacts" && ts.isStringLiteralLike(p.initializer)) {
            entry.noUserFacts = p.initializer.text;
          }
          if (key === "columns" && ts.isArrayLiteralExpression(p.initializer)) {
            columns = p.initializer.elements.filter(ts.isStringLiteralLike).map((e) => e.text);
          }
          if (
            (key === "facts" || key === "notFacts") &&
            ts.isObjectLiteralExpression(p.initializer)
          ) {
            const keys = new Map<string, string | undefined>();
            keysOf(p.initializer, keys);
            for (const [prop, value] of keys) {
              if (key === "notFacts") {
                entry.notFacts.set(prop, value);
              } else {
                entry.facts.set(prop, value ?? "");
              }
            }
          }
        }
        if (entry.noUserFacts !== undefined) {
          entry.listsColumns = columns !== undefined;
          for (const column of columns ?? []) {
            entry.notFacts.set(column, entry.noUserFacts);
          }
        }
        out.push(entry);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return out;
}

// ---------------------------------------------------------------------------------------------
// Comments
// ---------------------------------------------------------------------------------------------

/**
 * Blanks out comments but keeps every newline and the length of each line, so offsets and line
 * numbers in the result match the source. Comments are found by the TypeScript parser (every
 * token's leading and trailing trivia), so a `//` inside a string, an apostrophe in JSX text or a
 * regular expression literal cannot confuse it.
 */
export function blankComments(file: string, source: string): string {
  const kind = file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const sf = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, kind);
  const ranges = new Map<number, number>();
  const collect = (pos: number) => {
    for (const r of ts.getLeadingCommentRanges(source, pos) ?? []) {
      ranges.set(r.pos, r.end);
    }
    for (const r of ts.getTrailingCommentRanges(source, pos) ?? []) {
      ranges.set(r.pos, r.end);
    }
  };
  const visit = (node: ts.Node) => {
    collect(node.getFullStart());
    collect(node.getEnd());
    for (const child of node.getChildren(sf)) {
      visit(child);
    }
  };
  visit(sf);
  const chars = source.split("");
  for (const [from, to] of ranges) {
    for (let i = from; i < to; i++) {
      if (chars[i] !== "\n") {
        chars[i] = " ";
      }
    }
  }
  return chars.join("");
}

/**
 * The names a file defines, from its syntax tree: function, class, variable, type, interface and
 * enum declarations (destructured names too), methods, properties and object keys, the names in an
 * `export { ... } from`, and every string literal (an AI tool's `name: "get_debt_overview"`).
 * A bare use or an import is not a definition, so a deleted function that is still imported is
 * not found.
 */
export function declaredNames(file: string, source: string): Set<string> {
  const kind = file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const sf = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, kind);
  const names = new Set<string>();
  const addName = (name: ts.Node | undefined) => {
    if (!name) {
      return;
    }
    if (ts.isIdentifier(name) || ts.isStringLiteralLike(name) || ts.isPrivateIdentifier(name)) {
      names.add(name.text);
    } else if (ts.isObjectBindingPattern(name) || ts.isArrayBindingPattern(name)) {
      for (const el of name.elements) {
        if (ts.isBindingElement(el)) {
          addName(el.name);
        }
      }
    }
  };
  const visit = (node: ts.Node) => {
    if (
      ts.isFunctionDeclaration(node) ||
      ts.isClassDeclaration(node) ||
      ts.isVariableDeclaration(node) ||
      ts.isTypeAliasDeclaration(node) ||
      ts.isInterfaceDeclaration(node) ||
      ts.isEnumDeclaration(node) ||
      ts.isMethodDeclaration(node) ||
      ts.isPropertyDeclaration(node) ||
      ts.isPropertyAssignment(node) ||
      ts.isShorthandPropertyAssignment(node) ||
      ts.isGetAccessorDeclaration(node) ||
      ts.isSetAccessorDeclaration(node) ||
      ts.isPropertySignature(node) ||
      ts.isMethodSignature(node)
    ) {
      addName(node.name);
    }
    if (
      ts.isExportDeclaration(node) &&
      node.moduleSpecifier &&
      node.exportClause &&
      ts.isNamedExports(node.exportClause)
    ) {
      for (const el of node.exportClause.elements) {
        addName(el.name);
      }
    }
    if (ts.isStringLiteralLike(node)) {
      names.add(node.text);
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return names;
}

const lineAt = (text: string, offset: number) => text.slice(0, offset).split("\n").length;

// ---------------------------------------------------------------------------------------------
// Browser storage keys
// ---------------------------------------------------------------------------------------------

/** Files that touch browser storage or cookies, or the mobile app's secure store. */
const STORAGE_API =
  /\b(?:localStorage|sessionStorage)\b|document\.cookie|[Ss]et-[Cc]ookie|createCookie|[Cc]ookie|COOKIE|\b(?:get|set|delete)ItemAsync\b/;
/**
 * A key as Flump names them: `flump` (or the WorkOS session cookie `wos`), then `-`, `_` or `.`,
 * optionally behind a `__Host-` or `__Secure-` cookie prefix. A whole string literal with no
 * interpolation.
 */
const KEY_LITERAL = /(["'`])((?:__Host-|__Secure-)?(?:flump|wos)[-_.][A-Za-z0-9_.-]*)\1/g;

export interface FoundKey {
  key: string;
  file: string;
  line: number;
}

/**
 * The source with each `COOKIES.signIn` or `STORAGE_KEYS.theme` written as the name it stands for.
 * Those names are in the product's settings (packages/product), and a key counts as used where a
 * file reads it, not where the settings list it.
 */
export function inlineSettingsNames(
  source: string,
  groups: Readonly<Record<string, Readonly<Record<string, string>>>>,
): string {
  return source.replaceAll(/\b([A-Z][A-Z_]*)\.(\w+)\b/g, (text, group: string, name: string) => {
    const value = groups[group]?.[name];
    return value === undefined ? text : JSON.stringify(value);
  });
}

/** `const NAME = "literal"` (exported or not) in one file: the names a storage call may use. */
export function stringConstants(source: string): Map<string, Array<string>> {
  const out = new Map<string, Array<string>>();
  for (const m of source.matchAll(
    /\bconst\s+([A-Za-z_$][\w$]*)\s*(?::\s*string\s*)?=\s*(["'`])([^"'`$\\\n]*)\2/g,
  )) {
    // Groups 1 and 3 always take part in a match; the `?? ""` fallbacks never apply.
    const name = m[1] ?? "";
    out.set(name, [...(out.get(name) ?? []), m[3] ?? ""]);
  }
  return out;
}

/** `import { a, b } from "path"`: the names and the path. */
const IMPORT_NAMED = /import\s*(?:type\s*)?\{([^}]*)\}\s*from\s*["']([^"']+)["']/g;

/** A string constant exported from a file under the storage roots. */
export interface SharedConstant {
  file: string;
  value: string;
}

const stem = (path: string) => path.replace(/\.tsx?$/, "").replace(/\/index$/, "");

/**
 * The values `name` may have when this file imports it: the exporting file's value when the import
 * path can be resolved (relative, or `~/` for apps/web/app), else every exported constant of that
 * name, so a package import is still followed by name.
 */
function importedValues(
  file: string,
  code: string,
  name: string,
  shared: ReadonlyMap<string, Array<SharedConstant>>,
): Array<string> {
  const candidates = shared.get(name) ?? [];
  let spec: string | undefined;
  for (const m of code.matchAll(IMPORT_NAMED)) {
    // Group 1 always takes part in a match; the `?? ""` fallback never applies.
    if ((m[1] ?? "").split(",").some((part) => part.trim().replace(/^type\s+/, "") === name)) {
      spec = m[2];
    }
  }
  let target: string | undefined;
  if (spec?.startsWith(".")) {
    target = posix.normalize(posix.join(posix.dirname(file), spec));
  } else if (spec?.startsWith("~/")) {
    target = `apps/web/app/${spec.slice(2)}`;
  }
  if (!target) {
    return candidates.map((c) => c.value);
  }
  return candidates.filter((c) => stem(c.file) === stem(target)).map((c) => c.value);
}

/** The first argument of a Storage call: a literal, a template with a literal start, or a name. */
const STORAGE_CALL =
  /\b(?:getItem|setItem|removeItem|getItemAsync|setItemAsync|deleteItemAsync)\(\s*(?:`\$\{\s*([A-Za-z_$][\w$]*)\s*\}|(["'`])([^"'`$\\\n]*)(\$\{)?|([A-Za-z_$][\w$]*)\s*(\+)?)/g;

/**
 * The storage and cookie keys in one file, or none when the file touches no storage API. Two
 * signals:
 *
 * - any whole string literal named as Flump names its keys (`flump` or the WorkOS cookie `wos`,
 *   then `-`, `_` or `.`, optionally behind `__Host-` or `__Secure-`), wherever it is defined;
 * - the first argument of every `getItem`, `setItem` and `removeItem` call, whatever its name: a
 *   literal, a template that starts with a literal (`flump-draft-${id}` is the prefix
 *   `flump-draft-*`), or a constant defined in this file or exported from another file under the
 *   same roots (`shared`), resolved through the file's import of it when the import path is
 *   relative or `~/`. `PREFIX + id` is the prefix `PREFIX*`.
 *
 * A key built at run time from a parameter (`setItem(key, ...)` with `key` passed in) cannot be
 * followed; its caller's literal or constant is what gets found.
 */
export function findStorageKeys(
  file: string,
  source: string,
  shared: ReadonlyMap<string, Array<SharedConstant>> = new Map(),
): Array<FoundKey> {
  if (!STORAGE_API.test(source)) {
    return [];
  }
  const code = blankComments(file, source);
  if (!STORAGE_API.test(code)) {
    return [];
  }
  const local = stringConstants(code);
  const found = new Map<string, FoundKey>();
  const add = (key: string, offset: number) => {
    if (!key || key === "*") {
      return;
    }
    const line = lineAt(code, offset);
    found.set(`${key}\u0000${line}`, { key, file, line });
  };
  for (const m of code.matchAll(KEY_LITERAL)) {
    add(m[2] ?? "", m.index ?? 0); // group 2 always takes part in a match
  }
  for (const m of code.matchAll(STORAGE_CALL)) {
    const at = m.index ?? 0;
    if (m[2] !== undefined) {
      // Group 3 sits in group 2's alternative, so it is set whenever group 2 is.
      add(m[4] ? `${m[3] ?? ""}*` : (m[3] ?? ""), at);
    }
    const name = m[1] ?? m[5];
    if (!name) {
      continue;
    }
    const prefix = m[1] !== undefined || m[6] !== undefined;
    for (const value of local.get(name) ?? importedValues(file, code, name, shared)) {
      add(prefix ? `${value}*` : value, at);
    }
  }
  return [...found.values()];
}

const bare = (key: string) => (key.endsWith("*") ? key.slice(0, -1) : key);

/** True when a key listed in the map (a trailing `*` is a prefix) covers a key found in code. */
export const keyCovers = (listed: string, found: string): boolean => {
  if (listed.endsWith("*")) {
    return bare(found).startsWith(bare(listed));
  }
  return listed === found;
};

// ---------------------------------------------------------------------------------------------
// Second formulas (warning only)
// ---------------------------------------------------------------------------------------------

/**
 * Patterns that mean a figure is being worked out from saved rows outside the engine. Each names
 * the figures it can produce and the engine function to call instead. They are deliberately
 * narrow: scenario tools do sums on what-if inputs, so these only warn (decision 11).
 */
export const SECOND_FORMULA_RULES = [
  {
    id: "sum-of-saved-amounts",
    pattern:
      /\.reduce\(\s*\(?\s*\w+\s*,\s*(\w+)[^)]*\)?\s*=>[^;]{0,160}?\b\1\??\.(?:balance|amount|monthlyContribution|minimumPayment|monthlyPayment)\w*\b|\+=\s*(?:Number\()?[\w.?]*\.(?:balance|amount|monthlyContribution|minimumPayment|monthlyPayment)\w*\b/g,
    figures: ["net-worth", "total-debts", "savings-total", "left-over"],
    hint: "sums balances, amounts, payments or monthly contributions of saved rows",
  },
  {
    id: "share-arithmetic",
    pattern:
      /[*/]\s*\(?\s*(?:[\w$.?]+\.)?sharePercent\b|\bsharePercent\b\s*\)?\s*(?:\?\?\s*\d+\s*\)?\s*)?[*/]/g,
    figures: ["net-worth", "total-debts", "savings-total"],
    hint: "applies a joint share by hand; call applyAccountShare in packages/finance-engine/src/joint-share.ts",
  },
  {
    id: "monthly-yearly",
    pattern:
      /\b\w*(?:[Ss]alary|[Aa]mount|[Cc]ontribution|[Bb]alance|[Pp]ayment|[Rr]ent|[Ii]ncome|[Cc]ost)\w*\)?\s*[*/]\s*12\b|\b12\s*\*\s*\(?\s*[\w.?]*(?:[Ss]alary|[Aa]mount|[Cc]ontribution|[Bb]alance|[Pp]ayment|[Rr]ent|[Ii]ncome|[Cc]ost)/g,
    figures: ["take-home", "left-over"],
    hint: "converts a saved amount between monthly and yearly",
  },
] as const;
type SecondFormulaRuleId = (typeof SECOND_FORMULA_RULES)[number]["id"];

export interface SecondFormulaHit {
  file: string;
  line: number;
  rule: SecondFormulaRuleId;
  text: string;
}

/** Every second-formula pattern in one file, with line numbers. */
export function findSecondFormulas(file: string, source: string): Array<SecondFormulaHit> {
  // Most files match nothing: test the raw text first and parse only the files that might.
  if (!SECOND_FORMULA_RULES.some((rule) => source.search(rule.pattern) !== -1)) {
    return [];
  }
  const code = blankComments(file, source);
  const hits: Array<SecondFormulaHit> = [];
  for (const rule of SECOND_FORMULA_RULES) {
    for (const m of code.matchAll(rule.pattern)) {
      const offset = m.index ?? 0;
      hits.push({
        file,
        line: lineAt(code, offset),
        rule: rule.id,
        text: m[0].replaceAll(/\s+/g, " ").slice(0, 80),
      });
    }
  }
  return hits.sort((a, b) => a.line - b.line);
}
