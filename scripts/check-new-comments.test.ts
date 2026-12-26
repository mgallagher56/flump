import { afterEach, describe, expect, test } from "bun:test";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { commentChange, commentsIn, readsComments } from "./lib/new-comments";

const kinds = (path: string, source: string) => commentsIn(path, source).map((c) => c.kind);
const APP = "apps/web/app/page.tsx";
const APP_TEST = "apps/web/app/page.test.ts";
const SHARED = "packages/format/src/date.ts";

describe("commentsIn finds every comment and nothing else", () => {
  test("line, block, trailing, JSX and end-of-file comments, each with its line", () => {
    const source = [
      "// top",
      "const a = 1; // trailing",
      "/* block */",
      "const b = <p>{/* inside */}</p>;",
      "// last",
    ].join("\n");
    expect(commentsIn(APP, source).map((c) => [c.line, c.text])).toEqual([
      [1, "// top"],
      [2, "// trailing"],
      [3, "/* block */"],
      [4, "/* inside */"],
      [5, "// last"],
    ]);
  });

  test("text that looks like a comment in a string, a template, a regex or JSX is not one", () => {
    const source =
      'const a = "// no"; const b = `/* no */ ${a} // no`; const c = /\\/\\/ no/; const d = <p>// no /* no */</p>;';
    expect(commentsIn(APP, source)).toEqual([]);
  });

  test("neighbouring // lines are one comment, and a blank line parts them", () => {
    expect(commentsIn(APP, "// a\n// b\n\n// c\nlet x;").map((c) => c.text)).toEqual([
      "// a\n// b",
      "// c",
    ]);
  });

  test("a comment alone in empty brackets is found once", () => {
    const source = "try { a(); } catch { /* fine */ }\nb(/* none */);\nconst c = [/* empty */];";
    expect(commentsIn(APP, source).map((c) => c.text)).toEqual([
      "/* fine */",
      "/* none */",
      "/* empty */",
    ]);
  });

  test("a doc comment at the end of the file is found", () => {
    expect(commentsIn(APP, "let a;\n/** A hack. */").map((c) => c.line)).toEqual([2]);
  });

  test("words under a tool's instruction are a comment of their own", () => {
    expect(kinds(APP_TEST, "// @vitest-environment node\n// Why not.\nlet x;")).toEqual([
      "tool",
      "refused",
    ]);
  });
});

describe("the four allowed kinds", () => {
  test.each([
    `// ${"oxlint"}-disable-next-line no-console -- the command line prints`,
    `// ${"@ts"}-expect-error -- a wrong call on purpose`,
    `// ${"gitleaks"}:allow`,
    "/* @__PURE__ */",
    "// @vitest-environment node",
    "/**\n * @jest-environment node\n */",
    "/**\n * @deprecated Use the rules for the year.\n */",
    '/// <reference types="vite/client" />',
  ])("a tool reads %s", (comment) => {
    expect(kinds(APP, `${comment}\nlet x;`)).toEqual(["tool"]);
  });

  test("a sentence that names a tool's instruction is not one", () => {
    expect(kinds(APP, "// We need oxlint-disable here.\nlet x;")).toEqual(["refused"]);
  });

  test.each([
    "// https://www.gov.uk/income-tax-rates",
    "// ITA 2007 s.35",
    "// IHTA 1984 s.8",
    "// Income Tax Regulations 2003",
    "// SI 2023/237 reg 5: 21.80 -> 24.00",
    "/** Finance Act 2026 s.6. */",
    '// Source: GOV.UK "Income Tax rates and Personal Allowances", 2025/26.',
    "// Rounded down to the pound (HMRC SDLTM00050).",
  ])("a tax figure's source: %s", (comment) => {
    expect(kinds("apps/backend/src/tax.ts", `${comment}\nlet x;`)).toEqual(["tax source"]);
  });

  test.each([
    "// 12,570 + 100 = 12,670",
    "// 60 divided by 12 is 5",
    "// 100 minus 20 is 80",
    "// By hand at £60 an hour: 1.5 h is £90 and 2 h is £120, so £210 together.",
    "// 37,430 x 20%",
    "// £1,000 at 20% is £200.",
    "// 30 x 38 = 1,140",
    "// 25% of 20,000 = 5,000",
    "// 5% of £861.90 is £43.10",
    "// 4,000 x 1.25 x 12 is exactly 60,000.",
    "// Tax: £50,000 less the allowance = £37,430.",
    "// £100\n// + 20",
    "// 100 months x 12 = 1,200",
    "// 20% on 10,000 = 2,000",
    "// 12,570 less 2,000 = 10,570",
    "// 1000/12 = 83.33",
    "// 295 months = 24 years (288) and 7 months.",
    "// £1,000 a month for 12 months is £12,000",
    "// Credit base min(6,000, 20,000, 52,430) = 6,000; x 24% = 1,440.",
    "// 50,000 saved + 5,000 bonus = 55,000.",
    "// Pension 1,200,000 over 10 years: 120,000 a year, 25% = 30,000 tax-free.",
    "// 1,150 a month from 6 April 2026, open-ended: 12 payments in 2026/27 = 13,800.",
  ])("hand working in a test: %s", (comment) => {
    expect(kinds(APP_TEST, `${comment}\nlet x;`)).toEqual(["hand working"]);
  });

  test.each(["// retries = 3", "// The 390 x 844 viewport.", "// PR 12 - 14 fix this."])(
    "numbers in a test that work nothing out: %s",
    (comment) => {
      expect(kinds(APP_TEST, `${comment}\nlet x;`)).toEqual(["refused"]);
    },
  );

  test("a long comment full of figures is read quickly", () => {
    const line = "// The person pays £1,200 a month for 12 months at 5% on the balance of £300.\n";
    const start = performance.now();
    expect(kinds(APP_TEST, `${line.repeat(20)}let x;`)).toEqual(["refused"]);
    expect(performance.now() - start).toBeLessThan(1000);
  });

  test("the word act before a year is not a law", () => {
    expect(kinds(APP, "// We act 2026 style.\nlet x;")).toEqual(["refused"]);
  });

  test("the same working outside a test is refused, and a date in a test is not working", () => {
    expect(kinds(APP, "// 12,570 + 100 = 12,670\nlet x;")).toEqual(["refused"]);
    expect(kinds(APP_TEST, "// Seen on 2026-04-05.\nlet x;")).toEqual(["refused"]);
  });

  test("one line on what a shared package exports, and on its members", () => {
    const source = [
      "/** YYYY-MM-DD. */",
      "export type Day = string;",
      "export interface Row {",
      "  /** Pounds a month. */",
      "  amount: number;",
      "}",
      "export const LIMITS = {",
      "  /** Percent. */",
      "  rate: 4,",
      "};",
    ].join("\n");
    expect(kinds(SHARED, source)).toEqual(["shared export", "shared export", "shared export"]);
  });

  test.each([
    ["two lines", "/**\n * Pounds.\n */\nexport const a = 1;"],
    ["a // comment", "// Pounds.\nexport const a = 1;"],
    ["something not exported", "/** Pounds. */\nconst a = 1;"],
    ["a line inside an exported function", "export function f() {\n  /** Pounds. */\n  let a;\n}"],
  ])("a shared package's comment is refused on %s", (_, source) => {
    expect(kinds(SHARED, source)).toEqual(["refused"]);
  });

  test.each([APP, "packages/ui/src/Row/Row.stories.tsx", "packages/ui/src/Row/Row.test.tsx"])(
    "%s is not a shared package's source",
    (path) => {
      expect(kinds(path, "/** Pounds. */\nexport const a = 1;")).toEqual(["refused"]);
    },
  );
});

test("code files are read; documents, skills and generated files are not", () => {
  expect(["scripts/a.ts", "apps/web/b.tsx", "vite.config.mts"].every(readsComments)).toBe(true);
  expect(
    [
      "README.md",
      "docs/design/a.js",
      ".agents/skills/a/b.ts",
      "packages/ui/styled-system/css.mjs",
    ].some(readsComments),
  ).toBe(false);
});

describe("commentChange", () => {
  test("a new comment is a rise, and it is named", () => {
    expect(commentChange([{ path: APP, before: "let x;", after: "let y;\n// New.\n" }])).toEqual({
      added: [{ path: APP, line: 2, text: "// New." }],
      rise: 1,
    });
  });

  test("a comment moved to another file is not a rise", () => {
    expect(
      commentChange([
        { path: "scripts/a.ts", before: "// Why.\nlet x;", after: "" },
        { path: "scripts/b.ts", before: "", after: "/* Why. */\nlet x;" },
      ]),
    ).toEqual({ added: [], rise: 0 });
  });

  test("more lines on an old comment are a rise, and fewer are a fall", () => {
    const short = "// Why.\nlet x;";
    const long = "// Why.\n// And a hack.\nlet x;";
    expect(commentChange([{ path: APP, before: short, after: long }])).toEqual({
      added: [{ path: APP, line: 1, text: "// Why.\n// And a hack." }],
      rise: 1,
    });
    expect(commentChange([{ path: APP, before: long, after: short }]).rise).toBe(-1);
  });

  test("the bare first and last lines of a block are not counted", () => {
    expect(
      commentChange([{ path: APP, before: "// Why.\nlet x;", after: "/*\n * Why.\n */\nlet x;" }]),
    ).toEqual({ added: [], rise: 0 });
  });

  test("a comment wrapped onto one more line is named", () => {
    expect(
      commentChange([
        { path: APP, before: "// Why it is.\nlet x;", after: "// Why\n// it is.\nlet x;" },
      ]),
    ).toEqual({ added: [{ path: APP, line: 1, text: "// Why\n// it is." }], rise: 1 });
  });

  test("a second copy of a comment is a rise", () => {
    const { added, rise } = commentChange([
      { path: APP, before: "// Why.\nlet x;", after: "// Why.\nlet x;\n// Why.\nlet y;" },
    ]);
    expect(rise).toBe(1);
    expect(added.map((a) => a.line)).toEqual([3]);
  });
});

test("names only the new comment when old copies are wrapped differently", () => {
  const source = "// a\n// b\nlet x;\n// a b\nlet y;\n";
  const { added, rise } = commentChange([
    { path: APP, before: source, after: `${source}// New.\nlet z;` },
  ]);
  expect(rise).toBe(1);
  expect(added.map((a) => a.text)).toEqual(["// New."]);
});

describe("the check, run on a branch", () => {
  const roots: Array<string> = [];
  afterEach(() => {
    for (const root of roots.splice(0)) {
      rmSync(root, { recursive: true, force: true });
    }
  });

  const branch = (files: Record<string, string>) => {
    const root = mkdtempSync(join(tmpdir(), "flump-new-comments-"));
    roots.push(root);
    const git = (...args: Array<string>) => execFileSync("git", args, { cwd: root });
    const write = (path: string, text: string) => {
      mkdirSync(dirname(join(root, path)), { recursive: true });
      writeFileSync(join(root, path), text);
    };
    git("init", "-q");
    git("config", "user.email", "test@example.com");
    git("config", "user.name", "Test");
    git("config", "commit.gpgsign", "false");
    for (const [path, text] of Object.entries(files)) {
      write(path, text);
    }
    git("add", ".");
    git("commit", "-qm", "main");
    git("update-ref", "refs/remotes/origin/main", "HEAD");
    const run = (env: Record<string, string> = {}) =>
      spawnSync("bun", [join(import.meta.dir, "check-new-comments.ts")], {
        encoding: "utf8",
        env: { ...process.env, CI: "", NEW_COMMENTS_ROOT: root, ...env },
      });
    return { root, git, write, run };
  };

  test("fails on a new comment in an uncommitted new file, and says where it is", () => {
    const { write, run } = branch({ "a.ts": "// Old.\nlet a;\n" });
    write("b.ts", "let b;\n// A hack.\n");
    const { status, stderr } = run();
    expect(status).toBe(1);
    expect(stderr).toContain("b.ts:2 // A hack.");
  });

  test("passes when a file moves with its comments, and counts a deleted one", () => {
    const { root, git, run } = branch({
      "a.ts": "// Old.\nexport const value = 1;\nexport const other = 2;\n",
      "gone.ts": "// Gone.\nlet c;\n",
    });
    renameSync(join(root, "a.ts"), join(root, "moved.ts"));
    rmSync(join(root, "gone.ts"));
    git("add", "-A");
    git("commit", "-qm", "move");
    const { status, stdout } = run();
    expect(status).toBe(0);
    expect(stdout).toContain("OK, 1 fewer line(s) than main");
  });

  test("a comment main removed after the branch was cut is not held against the branch", () => {
    const { git, write, run } = branch({ "a.ts": "// Old.\nlet a;\n" });
    git("checkout", "-qb", "work");
    git("checkout", "-q", "-");
    write("a.ts", "let a;\n");
    git("commit", "-qam", "tidy");
    git("update-ref", "refs/remotes/origin/main", "HEAD");
    git("checkout", "-q", "work");
    expect(run().status).toBe(0);
  });

  test("a new link to a folder with a code file's name is passed over", () => {
    const { root, run } = branch({ "a.ts": "let a;\n" });
    mkdirSync(join(root, "folder"));
    symlinkSync(join(root, "folder"), join(root, "link.ts"));
    expect(run().status).toBe(0);
  });

  test("--list names the refused comments in the files given and no others", () => {
    const { root } = branch({
      "a.ts": "// Old.\nlet a;\n// https://www.gov.uk/income-tax\nlet b;\n",
      "b.ts": "// Other.\nlet c;\n",
    });
    const { status, stdout } = spawnSync(
      "bun",
      [join(import.meta.dir, "check-new-comments.ts"), "--list", "gone.ts", "a.ts"],
      { encoding: "utf8", env: { ...process.env, NEW_COMMENTS_ROOT: root } },
    );
    expect(status).toBe(0);
    expect(stdout).toBe("a.ts:1 // Old.\n");
  });

  test("with no main to compare with, CI fails and a local run says it skipped", () => {
    const { git, run } = branch({ "a.ts": "let a;\n" });
    git("update-ref", "-d", "refs/remotes/origin/main");
    expect(run({ CI: "true" }).status).toBe(1);
    const local = run();
    expect(local.status).toBe(0);
    expect(local.stdout).toContain("Skipped");
  });
});
