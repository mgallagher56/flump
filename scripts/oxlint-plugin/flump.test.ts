/**
 * The local Oxlint plugin's rules, each with cases that must fail and cases that must pass.
 * The eight Biome rules' cases were run through Biome 2.6.9 when the plugin was written; each matches Biome on
 * them except the three "looser than Biome" cases below, where Biome rejected valid markup.
 * Fixtures are written to a temp folder and linted by `vp lint` with only the plugin enabled.
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";

const repoRoot = resolve(import.meta.dir, "../..");
const pluginPath = join(import.meta.dir, "flump.mts");

const RULES = [
  "no-react-native-raw-text",
  "react-native-platform-components",
  "no-component-hook-factories",
  "no-svg-without-title",
  "no-string-case-mismatch",
  "playwright-valid-describe-callback",
  "no-assign-in-expressions",
  "no-script-url",
  "no-weak-test",
  "no-bare-skip",
  "no-effect-outside-hooks",
] as const;
type RuleName = (typeof RULES)[number];

interface Case {
  file: string;
  source: string;
}

const FAILING: Record<RuleName, Array<Case>> = {
  "no-react-native-raw-text": [
    { file: "raw-view.tsx", source: "export const A = () => <View>Hi</View>;" },
    { file: "raw-fragment.tsx", source: "export const A = () => <>Hi</>;" },
    { file: "raw-literal.tsx", source: 'export const A = () => <View>{"Hi"}</View>;' },
    { file: "raw-template.tsx", source: "export const A = () => <View>{`a${b}`}</View>;" },
    {
      file: "raw-button.tsx",
      source: "export const A = () => <View><Button>Save</Button></View>;",
    },
    { file: "raw-other-text.tsx", source: "export const A = () => <Foo.Text>Hi</Foo.Text>;" },
    { file: "raw-spaces.tsx", source: "export const A = () => <View>   </View>;" },
  ],
  "react-native-platform-components": [
    { file: "plain.tsx", source: 'import { ProgressBarAndroid } from "react-native";' },
    { file: "ios-plain.tsx", source: 'import { ActivityIndicatorIOS } from "react-native";' },
    {
      file: "mixed.android.tsx",
      source: 'import { ProgressBarAndroid, ActivityIndicatorIOS } from "react-native";',
    },
  ],
  "no-component-hook-factories": [
    {
      file: "factory-return.tsx",
      source: "function make() { return function Comp() { return null; }; }",
    },
    {
      file: "factory-nested.tsx",
      source: "function Parent() { function Child() { return null; } return Child; }",
    },
    {
      file: "factory-hook.tsx",
      source: "function make() { const useThing = () => 1; return useThing; }",
    },
    { file: "factory-property.tsx", source: "function f() { return { Link: () => null }; }" },
    {
      file: "factory-assign.tsx",
      source: "function f() { let Comp; Comp = () => null; return Comp; }",
    },
    {
      file: "factory-class.tsx",
      source:
        "function outer() { class A { m() { function Comp() { return null; } return Comp; } } return A; }",
    },
    { file: "factory-callback.tsx", source: "foo(() => ({ Link: () => null }));" },
  ],
  "no-svg-without-title": [
    { file: "svg-bare.tsx", source: "export const A = () => <svg><path /></svg>;" },
    {
      file: "svg-shown.tsx",
      source: 'export const A = () => <svg aria-hidden="false"><path /></svg>;',
    },
    {
      file: "svg-image-role.tsx",
      source: 'export const A = () => <svg role="img"><path /></svg>;',
    },
    {
      file: "svg-dynamic-role.tsx",
      source: "export const A = () => <svg role={r}><path /></svg>;",
    },
    { file: "svg-spread.tsx", source: "export const A = () => <svg {...p}><path /></svg>;" },
    { file: "svg-empty-title.tsx", source: "export const A = () => <svg><title></title></svg>;" },
  ],
  "no-string-case-mismatch": [
    { file: "case-upper.ts", source: 'export const a = (s: string) => s.toUpperCase() === "abc";' },
    { file: "case-left.ts", source: 'export const a = (s: string) => "Abc" === s.toLowerCase();' },
    { file: "case-loose.ts", source: "export const a = (s: string) => s.toUpperCase() == `abc`;" },
    {
      file: "case-chain.ts",
      source: 'export const a = (s?: string) => s?.toUpperCase() === "abc";',
    },
    {
      file: "case-switch.ts",
      source: 'export function a(s: string) { switch (s.toLowerCase()) { case "ABC": return 1; } }',
    },
  ],
  "playwright-valid-describe-callback": [
    { file: "d-async.spec.ts", source: 'test.describe("x", async () => {});' },
    { file: "d-params.spec.ts", source: 'test.describe("x", (a) => {});' },
    { file: "d-missing.spec.ts", source: 'test.describe("x");' },
    { file: "d-none.spec.ts", source: "test.describe();" },
    { file: "d-reference.spec.ts", source: 'test.describe("x", cb);' },
    { file: "d-last.spec.ts", source: 'test.describe("x", () => {}, 1);' },
    { file: "d-serial.spec.ts", source: 'test.describe.parallel.only("x", async () => {});' },
    { file: "d-bare.spec.ts", source: 'describe("x", async () => {});' },
  ],
  "no-assign-in-expressions": [
    { file: "init.ts", source: "let a = 0; let b = 0; export const c = (a = b);" },
    { file: "condition.ts", source: "let a = 0; if ((a = 1)) {}" },
    { file: "while.ts", source: "let a = 0; while ((a = next())) {}" },
    { file: "argument.ts", source: "let a = 0; foo((a = 1));" },
    { file: "property.ts", source: "let a = 0; export const o = { x: (a = 1) };" },
    { file: "logical.ts", source: "let b = 0; export const c = (b ||= 2);" },
    { file: "void.ts", source: "let a = 0; void (a = 1);" },
  ],
  "no-script-url": [
    { file: "href.tsx", source: 'export const A = () => <a href="javascript:void(0)">x</a>;' },
    { file: "braces.tsx", source: 'export const A = () => <a href={"javascript:x"}>x</a>;' },
    { file: "template.tsx", source: "export const A = () => <a href={`javascript:x`}>x</a>;" },
    { file: "case.tsx", source: 'export const A = () => <a href="JavaScript:x">x</a>;' },
    { file: "space.tsx", source: 'export const A = () => <a href=" javascript:x">x</a>;' },
    { file: "vbscript.tsx", source: 'export const A = () => <a href="VBScript:x">x</a>;' },
    { file: "data.tsx", source: 'export const A = () => <a href="data:text/html,x">x</a>;' },
  ],
  "no-weak-test": [
    { file: "defined.test.ts", source: 'it("a", () => { expect(f()).toBeDefined(); });' },
    { file: "truthy.test.ts", source: 'test("a", () => { expect(f()).toBeTruthy(); });' },
    { file: "throws.test.ts", source: 'it("a", () => { expect(() => f()).not.toThrow(); });' },
    { file: "snapshot.test.ts", source: 'it("a", () => { expect(f()).toMatchSnapshot(); });' },
    {
      file: "resolves.test.ts",
      source: 'it("a", async () => { await expect(f()).resolves.toBeDefined(); });',
    },
    {
      file: "two-weak.test.ts",
      source: 'it("a", () => { expect(a).toBeDefined(); expect(b).toBeTruthy(); });',
    },
    {
      file: "each.test.ts",
      source: 'it.each([1, 2])("a %s", (n) => { expect(f(n)).toBeDefined(); });',
    },
    {
      file: "repository.test.ts",
      source: 'it("a", async () => { expect(await repo.findByEmail("x")).toBeDefined(); });',
    },
    {
      file: "code-under-test.test.ts",
      source: 'it("a", () => { expect(() => assertSafe(x)).not.toThrow(); });',
    },
    {
      file: "verify.test.ts",
      source: 'it("a", () => { const t = verifyToken(x); expect(t).toBeTruthy(); });',
    },
    {
      file: "other-to-method.test.ts",
      source: 'it("a", () => { const s = f().toString(); expect(s).toBeDefined(); });',
    },
    {
      file: "not-undefined.test.ts",
      source: 'it("a", () => { expect(f()).not.toBeUndefined(); });',
    },
    {
      file: "throws-error.test.ts",
      source: 'it("a", () => { expect(() => f()).not.toThrowError(); });',
    },
    {
      file: "file-snapshot.test.ts",
      source: 'it("a", async () => { await expect(f()).toMatchFileSnapshot("a.txt"); });',
    },
    {
      file: "null-is-defined.test.ts",
      source: 'it("a", () => { expect(screen.queryByText("x")).toBeDefined(); });',
    },
    {
      file: "empty-list.test.ts",
      source:
        'it("a", () => { const all = screen.queryAllByText("x"); expect(all).toBeTruthy(); });',
    },
    { file: "soft.test.ts", source: 'it("a", () => { expect.soft(f()).toBeDefined(); });' },
    {
      file: "short-body.test.ts",
      source: 'it("a", () => expect(f()).toBeTruthy());',
    },
  ],
  "no-bare-skip": [
    { file: "it.test.ts", source: 'it.skip("a", () => {});' },
    { file: "describe.test.ts", source: 'describe.skip("a", () => {});' },
    { file: "template.test.ts", source: "test.skip(`a ${b}`, () => {});" },
    { file: "each.test.ts", source: 'it.skip.each([1])("a", () => {});' },
    { file: "xit.test.ts", source: 'xit("a", () => {});' },
    { file: "xit-each.test.ts", source: 'xit.each([1])("a", () => {});' },
    { file: "name.test.ts", source: "it.skip(NAME, () => {});" },
    { file: "concurrent.test.ts", source: 'it.concurrent.skip("a", () => {});' },
    { file: "nested-describe.spec.ts", source: 'test.describe.skip("a", () => {});' },
    { file: "table.test.ts", source: 'it.skip.each`a\n${1}`("a", () => {});' },
    { file: "xit-table.test.ts", source: 'xit.each`a\n${1}`("a", () => {});' },
    { file: "for.test.ts", source: 'it.skip.for([1])("a", () => {});' },
    { file: "handler.test.ts", source: "it.skip(NAME, handler);" },
    { file: "described-name.spec.ts", source: "test.describe.skip(NAME, handler);" },
    { file: "untitled.spec.ts", source: "test.describe.skip(() => {});" },
    { file: "fixme.spec.ts", source: 'test.fixme("a", () => {});' },
    { file: "always.spec.ts", source: 'test("a", () => { test.skip(true, "later"); });' },
    { file: "empty.spec.ts", source: 'test("a", () => { test.skip(); });' },
  ],
  "no-effect-outside-hooks": [
    { file: "Page.tsx", source: 'import { useEffect } from "react"; useEffect(() => {}, []);' },
    {
      file: "Layout.tsx",
      source: 'import { useLayoutEffect } from "react"; useLayoutEffect(() => {});',
    },
    {
      file: "Insertion.tsx",
      source: 'import { useInsertionEffect } from "react"; useInsertionEffect(() => {});',
    },
    {
      file: "Isomorphic.tsx",
      source:
        'import { useIsomorphicLayoutEffect } from "../hooks/x"; useIsomorphicLayoutEffect(() => {});',
    },
    {
      file: "Focus.tsx",
      source: 'import { useFocusEffect } from "expo-router"; useFocusEffect(() => {});',
    },
    {
      file: "Renamed.tsx",
      source: 'import { useEffect as run } from "react"; run(() => {}, []);',
    },
    {
      file: "Namespace.tsx",
      source: 'import * as React from "react"; React.useEffect(() => {}, []);',
    },
    {
      file: "InlineHook.tsx",
      source:
        'import { useEffect } from "react"; export function useTitle() { useEffect(() => {}); }',
    },
    { file: "user.ts", source: 'import { useEffect } from "react"; useEffect(() => {});' },
    { file: "short.tsx", source: 'import * as R from "react"; R.useEffect(() => {}, []);' },
    { file: "default.tsx", source: 'import R from "react"; R.useEffect(() => {}, []);' },
    {
      file: "taken.tsx",
      source: 'import React from "react"; const { useEffect: run } = React; run(() => {});',
    },
    { file: "useThing.tsx", source: 'import { useEffect } from "react"; useEffect(() => {});' },
    { file: "hooks/Thing.tsx", source: 'import { useEffect } from "react"; useEffect(() => {});' },
  ],
};

const PASSING: Record<RuleName, Array<Case>> = {
  "no-react-native-raw-text": [
    { file: "text.tsx", source: "export const A = () => <Text>Hi</Text>;" },
    { file: "animated.tsx", source: "export const A = () => <Animated.Text>Hi</Animated.Text>;" },
    { file: "nested.tsx", source: "export const A = () => <Text><Strong>Hi</Strong></Text>;" },
    { file: "tspan.tsx", source: "export const A = () => <TSpan>Hi</TSpan>;" },
    { file: "variable.tsx", source: "export const A = () => <View>{x}</View>;" },
    { file: "ternary.tsx", source: 'export const A = () => <View>{c ? "a" : "b"}</View>;' },
    {
      file: "lines.tsx",
      source: "export const A = () => (\n  <View>\n    <Text>a</Text>\n  </View>\n);",
    },
  ],
  "react-native-platform-components": [
    { file: "bar.android.tsx", source: 'import { ProgressBarAndroid } from "react-native";' },
    { file: "spinner.ios.tsx", source: 'import { ActivityIndicatorIOS } from "react-native";' },
    { file: "view.tsx", source: 'import { View } from "react-native";' },
  ],
  "no-component-hook-factories": [
    { file: "top.tsx", source: "export function Comp() { return null; }" },
    { file: "memo.tsx", source: "export const Comp = memo(function Comp() { return null; });" },
    { file: "handler.tsx", source: "function f() { const handler = () => 1; return handler; }" },
    {
      file: "method.tsx",
      source: "class A { m() { function Comp() { return null; } return Comp; } }",
    },
    {
      file: "private.tsx",
      source: "function f() { function _Comp() { return null; } return _Comp; }",
    },
    {
      file: "use-word.tsx",
      source: "function f() { function useful() {} function use1() {} return [useful, use1]; }",
    },
    { file: "hook-prop.tsx", source: "function f() { return { useX: () => null }; }" },
    { file: "mock.test.tsx", source: 'vi.mock("x", async () => ({ Link: () => null }));' },
    {
      file: "jest-mock.test.tsx",
      source: 'jest.mock("x", () => { return { Link: () => null }; });',
    },
    {
      file: "mock-deep.test.tsx",
      source: 'vi.mock("x", () => ({ useF: () => ({ Form: () => null }) }));',
    },
    { file: "hoc.tsx", source: "foo((Story: any) => ({ Form: () => null }));" },
  ],
  "no-svg-without-title": [
    {
      file: "title.tsx",
      source: "export const A = () => (\n  <svg>\n    <title>X</title>\n  </svg>\n);",
    },
    {
      file: "hidden.tsx",
      source: 'export const A = () => <svg aria-hidden="true"><path /></svg>;',
    },
    { file: "hidden-bare.tsx", source: "export const A = () => <svg aria-hidden><path /></svg>;" },
    {
      file: "hidden-true.tsx",
      source: "export const A = () => <svg aria-hidden={true}><path /></svg>;",
    },
    {
      file: "label.tsx",
      source: 'export const A = () => <svg role="img" aria-label="X"><path /></svg>;',
    },
    {
      file: "label-only.tsx",
      source: 'export const A = () => <svg aria-label="X"><path /></svg>;',
    },
    {
      file: "presentation.tsx",
      source: 'export const A = () => <svg role="presentation"><path /></svg>;',
    },
    { file: "self-closing.tsx", source: 'export const A = () => <svg data-testid="a" />;' },
    {
      file: "dynamic.tsx",
      source: "export const A = () => <svg role={r} aria-label={l}><path /></svg>;",
    },
    // Looser than Biome, which rejects these three valid patterns.
    {
      file: "loose-first-title.tsx",
      source: "export const A = () => <svg><title>X</title><path /></svg>;",
    },
    {
      file: "loose-expression-title.tsx",
      source: "export const A = () => <svg><title>{label}</title></svg>;",
    },
    {
      file: "loose-labelledby.tsx",
      source: 'export const A = () => <svg aria-labelledby="t"><path /></svg>;',
    },
  ],
  "no-string-case-mismatch": [
    { file: "same.ts", source: 'export const a = (s: string) => s.toUpperCase() === "ABC";' },
    { file: "symbols.ts", source: 'export const a = (s: string) => s.toLowerCase() === "a-1_b";' },
    { file: "not-equal.ts", source: 'export const a = (s: string) => s.toLowerCase() !== "Abc";' },
    {
      file: "locale.ts",
      source: 'export const a = (s: string) => s.toLocaleUpperCase() === "abc";',
    },
    {
      file: "switch.ts",
      source: 'export function a(s: string) { switch (s.toLowerCase()) { case "abc": return 1; } }',
    },
  ],
  "playwright-valid-describe-callback": [
    { file: "plain.spec.ts", source: 'test.describe("x", () => {});' },
    { file: "function.spec.ts", source: 'test.describe("x", function () {});' },
    { file: "details.spec.ts", source: 'test.describe("x", { tag: "@a" }, () => {});' },
    { file: "anonymous.spec.ts", source: "test.describe(() => {});" },
    { file: "only.spec.ts", source: 'test.describe.only("x", () => {});' },
    { file: "configure.spec.ts", source: 'test.describe.configure({ mode: "serial" });' },
    { file: "each.spec.ts", source: 'describe.each([1])("x", async () => {});' },
    { file: "other.spec.ts", source: 'foo.describe("x", async () => {});' },
  ],
  "no-assign-in-expressions": [
    { file: "statement.ts", source: "let a = 0; let b = 0; a = b;" },
    { file: "chain.ts", source: "let a = 0; let b = 0; a = b = 1;" },
    { file: "arrow.ts", source: "let a = 0; export const f = () => (a = 1);" },
    { file: "for.ts", source: "let i = 0, j = 0; for (i = 0, j = 0; i < 3; i++, j++) {}" },
    { file: "destructure.ts", source: "let x; ({ x } = { x: 1 });" },
    { file: "sequence.ts", source: "let a = 0; let b = 0; (a = 1), (b = 2);" },
    { file: "nullish.ts", source: "let a; a ??= 1;" },
  ],
  "no-script-url": [
    { file: "https.tsx", source: 'export const A = () => <a href="https://example.test">x</a>;' },
    { file: "other-attr.tsx", source: 'export const A = () => <div data-x="javascript:x" />;' },
    { file: "string.ts", source: 'export const u = "javascript:void(0)";' },
    { file: "variable.tsx", source: "export const A = () => <a href={url}>x</a>;" },
  ],
  "no-weak-test": [
    { file: "value.test.ts", source: 'it("a", () => { expect(f()).toBe(2); });' },
    {
      file: "weak-and-strong.test.ts",
      source: 'it("a", () => { expect(x).toBeDefined(); expect(x.n).toBe(2); });',
    },
    { file: "throws.test.ts", source: 'it("a", () => { expect(() => f()).toThrow(); });' },
    { file: "not-defined.test.ts", source: 'it("a", () => { expect(f()).not.toBeDefined(); });' },
    {
      file: "query.test.ts",
      source: 'it("a", () => { expect(screen.getByRole("button")).toBeTruthy(); });',
    },
    {
      file: "query-defined.test.ts",
      source: 'it("a", () => { expect(screen.getByRole("button")).toBeDefined(); });',
    },
    {
      file: "query-null.test.ts",
      source: 'it("a", () => { expect(screen.queryByText("x")).toBeTruthy(); });',
    },
    { file: "soft-value.test.ts", source: 'it("a", () => { expect.soft(f()).toBe(2); });' },
    {
      file: "query-name.test.ts",
      source:
        'it("a", () => { const save = screen.getByRole("button"); expect(save).toBeTruthy(); });',
    },
    {
      file: "helper.test.ts",
      source: 'it("a", () => { expect(x).toBeDefined(); expectSaved(x); });',
    },
    {
      file: "inline-snapshot.test.ts",
      source: "it('a', () => { expect(f()).toMatchInlineSnapshot(`2`); });",
    },
    { file: "helper-only.test.ts", source: 'it("a", () => { ownPage(); });' },
    {
      file: "assert.test.ts",
      source: 'it("a", () => { expect(x).toBeDefined(); assert.equal(x.n, 2); });',
    },
    {
      file: "bare-assert.test.ts",
      source: 'it("a", () => { expect(x).toBeDefined(); assert(x.n === 2); });',
    },
    {
      file: "supertest.spec.ts",
      source:
        'it("a", async () => { const res = await request(app).get("/x").expect(401); expect(res.body.m).toBeDefined(); });',
    },
    {
      file: "by-id.test.ts",
      source: 'it("a", () => { expect(document.getElementById("x")).toBeTruthy(); });',
    },
    {
      file: "hook.spec.ts",
      source: "test.beforeEach(() => { expect(process.env.URL).toBeTruthy(); });",
    },
    { file: "outside.test.ts", source: "function helper() { expect(x).toBeDefined(); }" },
  ],
  "no-bare-skip": [
    { file: "skip-if.test.ts", source: 'it.skipIf(!db)("a", () => {});' },
    {
      file: "playwright.spec.ts",
      source: 'test("a", () => { test.skip(width > 375, "phones only"); });',
    },
    {
      file: "playwright-function.spec.ts",
      source: 'test.skip(({ browserName }) => browserName === "webkit", "not on WebKit");',
    },
    { file: "other-skip.test.ts", source: 'reader.skip("a");' },
  ],
  "no-effect-outside-hooks": [
    { file: "useTitle.ts", source: 'import { useEffect } from "react"; useEffect(() => {});' },
    { file: "hooks/timing.ts", source: 'import { useEffect } from "react"; useEffect(() => {});' },
    { file: "device/back.ts", source: 'import { useEffect } from "react"; useEffect(() => {});' },
    { file: "Page.test.tsx", source: 'import { useEffect } from "react"; useEffect(() => {});' },
    { file: "Page.stories.tsx", source: 'import { useEffect } from "react"; useEffect(() => {});' },
    { file: "Handler.tsx", source: 'import { useState } from "react"; useState(0);' },
    { file: "OwnName.tsx", source: 'import { useEffect } from "./game"; game.useEffect();' },
  ],
};

const caseName = (kind: "fail" | "pass", rule: RuleName, file: string) =>
  `${kind}--${rule}/${file}`;

/** File name (rule/file) to the plugin rules it broke. */
let findings = new Map<string, Set<string>>();
let root = "";

beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), "oxlint-flump-"));
  const all = (["fail", "pass"] as const).flatMap((kind) =>
    RULES.flatMap((rule) =>
      (kind === "fail" ? FAILING : PASSING)[rule].map((c) => ({ ...c, rule, kind })),
    ),
  );
  for (const c of all) {
    const path = join(root, caseName(c.kind, c.rule, c.file));
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, `${c.source}\n`);
  }
  const config = join(root, "oxlintrc.json");
  writeFileSync(
    config,
    JSON.stringify({
      jsPlugins: [{ name: "flump", specifier: pluginPath }],
      categories: { correctness: "off" },
      rules: Object.fromEntries(RULES.map((rule) => [`flump/${rule}`, "error"])),
    }),
  );
  const proc = Bun.spawnSync(
    [join(repoRoot, "node_modules/.bin/vp"), "lint", "-c", config, "-f", "json", root],
    { cwd: repoRoot, stdout: "pipe", stderr: "pipe" },
  );
  const report = JSON.parse(proc.stdout.toString()) as {
    diagnostics: Array<{ code: string; filename: string }>;
  };
  findings = new Map();
  for (const d of report.diagnostics) {
    const name = /(?:fail|pass)--.*$/.exec(d.filename)?.[0] ?? "";
    const set = findings.get(name) ?? new Set<string>();
    set.add(d.code.replace(/^flump\((.*)\)$/, "$1"));
    findings.set(name, set);
  }
});

afterAll(() => {
  if (root) {
    rmSync(root, { recursive: true, force: true });
  }
});

function rulesBroken(kind: "fail" | "pass", rule: RuleName, file: string): Array<string> {
  return [...(findings.get(caseName(kind, rule, file)) ?? [])].sort();
}

describe.each(RULES)("flump/%s", (rule) => {
  test.each(FAILING[rule].map((c) => [c.file, c] as const))("%s fails", (_name, c) => {
    expect(rulesBroken("fail", rule, c.file)).toContain(rule);
  });

  test.each(PASSING[rule].map((c) => [c.file, c] as const))("%s passes", (_name, c) => {
    expect(rulesBroken("pass", rule, c.file)).not.toContain(rule);
  });
});

test("every rule has at least one failing and one passing case", () => {
  for (const rule of RULES) {
    expect(FAILING[rule].length).toBeGreaterThan(0);
    expect(PASSING[rule].length).toBeGreaterThan(0);
  }
});
