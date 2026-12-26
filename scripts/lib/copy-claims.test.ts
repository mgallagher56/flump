import { describe, expect, test } from "bun:test";
import {
  appLineIsPromise,
  isHelpStep,
  parseClaims,
  proofText,
  siteLineNeedsSorting,
  unsortedLines,
  validateClaims,
  withProof,
} from "./copy-claims";
import type { ClaimsRepoView } from "./copy-claims";

const LINE = "Flump never moves your money.";

const claimsYaml = (proof: string, lines = `["${LINE}"]`) =>
  `- id: no-payments\n  fact: No payments.\n  proof:\n${proof}\n  lines: ${lines}\n`;

const TEST_PROOF = `    - test: a.test.ts\n      has: "makes no payment"`;

function repoOf(files: Record<string, string>): ClaimsRepoView {
  return {
    read: (path) => files[path] ?? null,
    sourceFiles: (path) => Object.keys(files).filter((file) => file.startsWith(path)),
  };
}

const GOOD_REPO = { "a.test.ts": `it("makes no payment", () => {});` };

function check(
  yaml: string,
  options: { files?: Record<string, string>; copy?: Array<string>; notClaims?: string } = {},
) {
  const { record, problems } = parseClaims([
    ["money.yaml", yaml],
    ["not-claims.yaml", options.notClaims ?? "[]"],
  ]);
  const copy = options.copy ?? [LINE];
  return [
    ...problems,
    ...validateClaims({
      record,
      copy: new Set(copy),
      toSort: copy.map((text, index) => ({ file: "page.tsx", line: index + 1, text })),
      repo: repoOf(options.files ?? GOOD_REPO),
    }),
  ];
}

const rules = (...args: Parameters<typeof check>) => check(...args).map(({ rule }) => rule);

const pageRules = (url: string, checked: string) =>
  rules(claimsYaml(`    - outside: ${url}\n      checked: ${checked}`));

describe("the claims check", () => {
  test("passes a claim whose proof is there", () => {
    expect(check(claimsYaml(TEST_PROOF))).toEqual([]);
  });

  test("fails a claim with no proof", () => {
    expect(rules(`- id: a\n  fact: A.\n  proof: []\n  lines: ["${LINE}"]\n`)).toEqual(["no-proof"]);
    expect(rules(`- id: a\n  fact: A.\n  lines: ["${LINE}"]\n`)).toEqual(["no-proof"]);
  });

  test("fails a line that nobody has sorted, and says where it is", () => {
    const [problem] = check(claimsYaml(TEST_PROOF), { copy: [LINE, "Flump is free forever."] });
    expect(problem?.rule).toBe("unsorted");
    expect(problem?.message).toStartWith(`page.tsx:2 "Flump is free forever."`);
  });

  test("fails a reworded line, and names the line it may now be", () => {
    const now = "Flump never moves any of your money.";
    const problems = check(claimsYaml(TEST_PROOF), { copy: [now] });
    expect(problems.map(({ rule }) => rule)).toEqual(["stale-line", "unsorted"]);
    expect(problems[0]?.message).toContain(`It may now read: "${now}"`);
  });

  test("fails when the test that proves it is gone, renamed or skipped", () => {
    const yaml = claimsYaml(TEST_PROOF);
    expect(rules(yaml, { files: {} })).toEqual(["proof-missing"]);
    expect(rules(yaml, { files: { "a.test.ts": `it("pays", () => {});` } })).toEqual([
      "proof-missing",
    ]);
    for (const call of ["it.skip", "it.todo", "describe.skip", "test.fixme"]) {
      const files = { "a.test.ts": `${call}("makes no payment", () => {});` };
      expect(check(yaml, { files })[0]?.message).toContain("is skipped");
    }
  });

  test("fails when the test sits in a skipped group or a comment", () => {
    const group = `describe.skip("money", () => {\n  describe("in", () => {\n    it("makes no payment", () => {});\n  });\n});`;
    const comment = `/*\nit("makes no payment", () => {});\n*/`;
    const after = `describe.skip("old", () => {\n  it("x", () => {});\n});\n${GOOD_REPO["a.test.ts"]}`;
    const yaml = claimsYaml(TEST_PROOF);
    expect(check(yaml, { files: { "a.test.ts": group } })[0]?.message).toContain("is skipped");
    expect(rules(yaml, { files: { "a.test.ts": comment } })).toEqual(["proof-missing"]);
    expect(check(yaml, { files: { "a.test.ts": after } })).toEqual([]);
  });

  test("does not take a title quoted somewhere else for a test", () => {
    const files = { "a.test.ts": `it("other", () => { say("makes no payment"); });` };
    expect(rules(claimsYaml(TEST_PROOF), { files })).toEqual(["proof-missing"]);
  });

  test("finds a title after the rows of an each, or after a condition", () => {
    const conditional = { "a.test.ts": `it.skipIf(!database)("makes no payment", () => {});` };
    expect(check(claimsYaml(TEST_PROOF), { files: conditional })).toEqual([]);
    const files = { "a.test.ts": `it.each([\n  ["a"],\n])("makes no payment", () => {});` };
    expect(check(claimsYaml(TEST_PROOF), { files })).toEqual([]);
  });

  test("fails when the quoted text has gone, whatever the line breaks", () => {
    const yaml = claimsYaml(`    - legal: terms.ts\n      has: "never holds money"`);
    expect(check(yaml, { files: { "terms.ts": "It never\n  holds money." } })).toEqual([]);
    expect(rules(yaml, { files: { "terms.ts": "It holds money." } })).toEqual(["proof-missing"]);
  });

  test("fails when a word said to be absent turns up, and when there is nothing to read", () => {
    const yaml = claimsYaml(`    - absent: src/pay\n      word: payment`);
    expect(check(yaml, { files: { "src/pay/a.ts": "read only" } })).toEqual([]);
    expect(rules(yaml, { files: { "src/pay/a.ts": "createPayment()" } })).toEqual([
      "proof-missing",
    ]);
    expect(rules(yaml, { files: {} })).toEqual(["proof-missing"]);
  });

  test("needs a secure address and a date for a web page, quoted or not", () => {
    expect(pageRules("https://www.gov.uk/a", `"2026-12-24"`)).toEqual([]);
    expect(pageRules("https://www.gov.uk/a", "2026-12-24")).toEqual([]);
    expect(pageRules("https://www.gov.uk/a", "yesterday")).toEqual(["bad-entry", "no-proof"]);
    expect(pageRules("http://www.gov.uk/a", `"2026-12-24"`)).toEqual(["bad-entry", "no-proof"]);
  });

  test("fails two facts with one id, and a fact with no lines", () => {
    const one = claimsYaml(TEST_PROOF);
    expect(rules(one + one)).toEqual(["duplicate-id"]);
    expect(rules(claimsYaml(TEST_PROOF, "[]"), { copy: [] })).toEqual(["no-lines"]);
  });

  test("fails a line listed both as a claim and as claiming nothing", () => {
    const notClaims = `- reason: A label.\n  lines: ["${LINE}"]\n`;
    expect(rules(claimsYaml(TEST_PROOF), { notClaims })).toEqual(["sorted-twice"]);
  });

  test("fails a file it cannot read as a list of entries", () => {
    expect(rules("id: a", { copy: [] })).toEqual(["bad-entry"]);
    expect(rules("- id: a\n  fact: A.\n", { copy: [] })).toEqual(["bad-entry"]);
    expect(check("- id: [", { copy: [] })[0]?.message).toStartWith("money.yaml cannot be read");
    expect(rules(claimsYaml(TEST_PROOF), { notClaims: "- lines: []\n" })).toEqual(["bad-entry"]);
  });
});

describe("which lines need sorting", () => {
  test("on the site, three words or more that are not a question", () => {
    expect(siteLineNeedsSorting("Free to use")).toBe(true);
    expect(siteLineNeedsSorting("Sign in")).toBe(false);
    expect(siteLineNeedsSorting("{…} a month")).toBe(false);
    expect(siteLineNeedsSorting("Is Flump free to use?")).toBe(false);
    expect(siteLineNeedsSorting("Flump is always free. Why wait?")).toBe(true);
  });

  test("in the apps, promises about privacy, security and price", () => {
    for (const line of [
      "Nothing of yours is deleted.",
      "Saved figures on this phone are encrypted.",
      "Flump does not tell the other person.",
      "You can cancel at any time.",
      "Flump Plus has no limit.",
    ]) {
      expect(appLineIsPromise(line)).toBe(true);
    }
    expect(appLineIsPromise("Add an account to see your net worth.")).toBe(false);
  });
});

test("lists a line written in two places once", () => {
  const { record } = parseClaims([]);
  const twice = [1, 2].map((line) => ({ file: "page.tsx", line, text: LINE }));
  expect(unsortedLines(record, twice)).toEqual([{ file: "page.tsx", line: 1, text: LINE }]);
});

test("puts each fact and its proof beside its lines in the copy map", () => {
  const { record } = parseClaims([["money.yaml", claimsYaml(TEST_PROOF)]]);
  const map = withProof(
    {
      generatedFrom: "abc1234",
      files: [],
      pages: [],
      occurrences: [],
      texts: [
        { text: "Add", uses: [] },
        { text: LINE, uses: [] },
      ],
    },
    record.claims,
  );
  expect(map.texts.map(({ claims }) => claims)).toEqual([[], [0]]);
  expect(map.claims).toEqual([
    { fact: "No payments.", proof: [`Test: "makes no payment" (a.test.ts)`] },
  ]);
  expect(proofText({ kind: "absent", path: "src/pay", word: "payment" })).toBe(
    `Code: nothing in src/pay has "payment"`,
  );
});

describe("isHelpStep", () => {
  const FILE = "packages/copy/src/help/budgetArticles.ts";
  const claims = [
    "Flump is regulated by the FCA.",
    "The Budget page, which HMRC has approved.",
    "It costs £4.99 a month.",
    "Your figures have bank-level security.",
  ];
  const steps = ["Open **Budget**.", ...claims];
  const pictures = { 1: "Budget is marked." };
  const articles = [{ web: { open: { label: "Open", path: "/" }, steps, pictures } }];
  const isStep = (text: string, file = FILE) => isHelpStep(articles, { file, text });

  test("leaves the steps and their pictures to the help check", () => {
    expect(isStep("Open **Budget**.")).toBe(true);
    expect(isStep("Budget is marked.")).toBe(true);
  });

  test("asks for proof of a step that makes a claim", () => {
    expect(claims.filter((text) => isStep(text))).toEqual([]);
  });

  test("asks for proof of an answer, and of the same words in another file", () => {
    expect(isStep("Your budget is kept for ten years.")).toBe(false);
    expect(isStep("Open **Budget**.", "packages/copy/src/budget.ts")).toBe(false);
  });
});
