import { describe, expect, test } from "bun:test";
import { addedSuppressions, weakenedLintRules } from "./lib/suppressions";

/** Sample directives are built here, so this file adds no suppression comment of its own. */
const SCANNER = ["nosem", "grep"].join("");
const LINT = ["oxlint", "disable-next-line"].join("-");
const TS = ["@ts", "expect-error"].join("-");

/** A one-hunk diff of `file`, as `git diff --unified=0` writes it. */
const diffOf = (file: string, removed: Array<string>, added: Array<string>) =>
  [
    `diff --git a/${file} b/${file}`,
    `--- a/${file}`,
    `+++ b/${file}`,
    `@@ -1,${removed.length} +1,${added.length} @@`,
    ...removed.map((l) => `-${l}`),
    ...added.map((l) => `+${l}`),
  ].join("\n");
const added = (file: string, line: string) => addedSuppressions(diffOf(file, [], [line]));

const weakened = (before: object, after: object) =>
  weakenedLintRules(JSON.stringify(before), JSON.stringify(after), [
    "x/a.ts",
    "x/b.ts",
    "y/a.ts",
  ]).map((s) => s.text);

describe("addedSuppressions", () => {
  test("names the kind and keeps the rules, without the reason", () => {
    expect(added("a.ts", `  // ${SCANNER}: rule.x -- a reason`)).toEqual([
      { file: "a.ts", name: SCANNER, text: `${SCANNER} rule.x` },
    ]);
    expect(added("a.tsx", `  {/* ${LINT} jsx-a11y/x -- why */}`)).toEqual([
      { file: "a.tsx", name: "oxlint-disable", text: `${LINT} jsx-a11y/x` },
    ]);
    expect(added("a.ts", `// ${TS}: the test passes a bad value`)).toEqual([
      { file: "a.ts", name: TS, text: TS },
    ]);
    expect(added("Dockerfile", `# ${SCANNER}: rule.x`)).toHaveLength(1);
    // HTML ends a comment with either.
    for (const end of ["-->", "--!>"]) {
      expect(added("a.html", `<!-- ${SCANNER}: rule.x${end}<p>text</p>`)).toEqual([
        { file: "a.html", name: SCANNER, text: `${SCANNER} rule.x` },
      ]);
    }
  });

  test("a comment after code counts; a sentence, a string or a document does not", () => {
    expect(added("a.ts", `run(x); // ${SCANNER}`)).toHaveLength(1);
    expect(added("a.ts", `// never add ${LINT} here`)).toEqual([]);
    expect(added("a.ts", `const word = "${SCANNER}";`)).toEqual([]);
    expect(added("a.md", `// ${SCANNER}`)).toEqual([]);
  });

  test("one that moved or had its reason reworded is not new; a second copy is", () => {
    const before = `// ${LINT} no-console -- old reason`;
    const after = `    // ${LINT} no-console -- new reason`;
    const moved = [diffOf("old.ts", [before], []), diffOf("new.ts", [], [after])].join("\n");
    expect(addedSuppressions(moved)).toEqual([]);
    expect(addedSuppressions(diffOf("a.ts", [before], [after, after]))).toEqual([
      { file: "a.ts", name: "oxlint-disable", text: `${LINT} no-console` },
    ]);
  });

  test("another rule on the same line is new", () => {
    const swap = diffOf("a.ts", [`// ${LINT} no-console`], [`// ${LINT} no-eval`]);
    expect(addedSuppressions(swap).map((s) => s.text)).toEqual([`${LINT} no-eval`]);
  });

  test("an entry in a scanner's own list counts by the file's name, a comment there does not", () => {
    expect(added(".gitleaksignore", "abc123:a.ts:generic-api-key:1")).toEqual([
      { file: ".gitleaksignore", name: ".gitleaksignore", text: "abc123:a.ts:generic-api-key:1" },
    ]);
    expect(added(".gitleaksignore", "# a note")).toEqual([]);
    expect(added("audit-allowlist.json", "]")).toEqual([]);
  });

  test("the scanners' own words count wherever the scanner reads them", () => {
    expect(added("a.ts", `// safe input ${SCANNER}: rule.x`).map((s) => s.text)).toEqual([
      `${SCANNER} rule.x`,
    ]);
    expect(added("a.ts", `x(); // ${SCANNER.slice(0, 5)}`).map((s) => s.name)).toEqual([SCANNER]);
    const gitleaks = ["gitleaks", "allow"].join(":");
    expect(added("docs/a.md", `token ${gitleaks}`).map((s) => s.name)).toEqual([gitleaks]);
  });

  test("two on one line are both named", () => {
    const line = `/* oxlint-${"disable-line"} no-eval */ // ${SCANNER}: rule.x`;
    expect(added("a.ts", line).map((s) => s.name)).toEqual(["oxlint-disable", SCANNER]);
  });

  test("Windows line ends and a path with a space are read", () => {
    expect(added("a.ts", `// ${LINT} no-eval\r`).map((s) => s.text)).toEqual([`${LINT} no-eval`]);
    expect(added("my file.ts\t", `// ${LINT} no-eval`).map((s) => s.file)).toEqual(["my file.ts"]);
  });

  test("a removed line that reads like a file header does not change the file", () => {
    const diff = diffOf("a.ts", ["-- a/other.md"], [`// ${SCANNER}`]);
    expect(addedSuppressions(diff).map((s) => s.file)).toEqual(["a.ts"]);
  });
});

const rules = { a: "error" };
const on = (...files: Array<string>) => ({ files, rules });
const off = (...files: Array<string>) => ({ files, rules: { a: "off" } });

describe("weakenedLintRules", () => {
  test("a rule turned off, turned down or deleted is weaker; one turned up or added is not", () => {
    const old = { a: "error", b: ["error", { max: 1 }], c: "error", d: "warn", e: "error" };
    const now = { a: "allow", b: ["warn"], d: "error", e: 2, f: "warn" };
    expect(weakened({ rules: old }, { rules: now })).toEqual([
      "a weaker for x/a.ts and 2 more",
      "b weaker for x/a.ts and 2 more",
      "c weaker for x/a.ts and 2 more",
    ]);
  });

  test("an override that turns a rule off counts for the files it reaches, and only new ones", () => {
    const one = { rules, overrides: [off("x/a.ts")] };
    expect(weakened({ rules }, one)).toEqual(["a weaker for x/a.ts"]);
    expect(weakened(one, { rules, overrides: [off("x/**")] })).toEqual(["a weaker for x/b.ts"]);
    expect(weakened(one, { rules })).toEqual([]);
    expect(weakened({ rules }, { rules, overrides: [off("b.ts")] })).toEqual([
      "a weaker for x/b.ts",
    ]);
  });

  test("a strict override that reaches more files is not weaker; a later one that undoes it is", () => {
    const strict = { rules: {}, overrides: [on("x/**")] };
    expect(weakened(strict, { rules: {}, overrides: [on("x/**", "y/**")] })).toEqual([]);
    expect(weakened(strict, { rules: {}, overrides: [on("x/**"), off("**/b.ts")] })).toEqual([
      "a weaker for x/b.ts",
    ]);
  });

  test("files the linter stops reading, and a rule only the base config sets, count", () => {
    expect(weakened({ rules }, { rules, ignorePatterns: ["y/**"] })).toEqual([
      "a weaker for y/a.ts",
    ]);
    expect(weakened({ rules: {} }, { rules: { base: "off" } })).toEqual([
      "base weaker for x/a.ts and 2 more",
    ]);
  });
});
