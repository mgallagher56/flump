import { describe, expect, test } from "bun:test";
import { copyOwner } from "./lib/copy-owners";
import { COPY_RULES, findCopyHits, isAllCaps, isTitleCase } from "./lib/copy-rules";
import { extractCopyStrings, extractJsonStrings, looksLikeProse } from "./lib/copy-strings";

const texts = (source: string, file = "x.tsx") =>
  extractCopyStrings(source, file).map((s) => s.text);
const rules = (source: string, file = "x.tsx") => findCopyHits(source, file).map((h) => h.rule);

describe("extractCopyStrings", () => {
  test("keeps JSX text, copy props and copy-shaped object values", () => {
    const source = `
      import { Thing } from "Some Module Path";
      const tool = { title: "Debt", slug: "debt-payoff", description: "See when a debt is paid off." };
      export const A = () => (
        <Thing label="Add account" className="Flex Row here" data-testid="Save Button here">
          Paid off in {months} months
        </Thing>
      );`;
    expect(texts(source)).toEqual([
      "Debt",
      "See when a debt is paid off.",
      "Add account",
      "Paid off in",
      "months",
    ]);
  });

  test("shows interpolations as a placeholder and reports the line", () => {
    const template = ["`You owe $", "{total} across $", "{n} debts`"].join("");
    const [s] = extractCopyStrings(`const a = 1;\nconst m = ${template};`);
    expect(s).toMatchObject({ line: 2, text: "You owe {…} across {…} debts" });
  });

  test("writes out a name from the product's settings, and no other", () => {
    const template = [
      "`Your $",
      "{PRODUCT.paidPlan.name} plan in $",
      "{PRODUCT.name} for $",
      "{plan.name}`",
    ];
    expect(texts(`const m = ${template.join("")};`)).toEqual([
      "Your Flump Plus plan in Flump for {…}",
    ]);
  });

  test("drops types, style calls, console output and thrown developer errors", () => {
    const source = `
      type Mode = "Some Mode Here" | "Other mode here";
      const c = css({ transition: "All 0.2s ease here" });
      console.log("Loaded the page for you");
      throw new Error("Loader data was missing here");`;
    expect(texts(source, "x.ts")).toEqual([]);
  });

  test("looksLikeProse rejects code values", () => {
    expect(looksLikeProse("1px solid red")).toBe(false);
    expect(looksLikeProse("flex-start")).toBe(false);
    expect(looksLikeProse("Add your first account")).toBe(true);
  });

  test("reads locale JSON values", () => {
    expect(extractJsonStrings('{\n  "a": "Net worth",\n  "b": "Say \\"hi\\""\n}')).toEqual([
      { line: 2, text: "Net worth", kind: "property" },
      { line: 3, text: 'Say "hi"', kind: "property" },
    ]);
  });
});

describe("copy rules", () => {
  test("every rule cites a guide section and a replacement", () => {
    for (const rule of COPY_RULES) {
      expect(rule.guide).toMatch(/^\d+\.\d+$/);
      expect(rule.use.length).toBeGreaterThan(0);
    }
    expect(new Set(COPY_RULES.map((r) => r.id)).size).toBe(COPY_RULES.length);
  });

  test("title case is flagged; sentence case and statutory names are not", () => {
    expect(isTitleCase("Full Repayment Schedule")).toBe(true);
    expect(isTitleCase("Mobile Bottom Navigation")).toBe(true);
    expect(isTitleCase("Add your first account")).toBe(false);
    expect(isTitleCase("Income Tax and National Insurance this year")).toBe(false);
    expect(isTitleCase("Budget saved. Add your next account")).toBe(false);
    expect(isTitleCase("Stocks and Shares ISA allowance")).toBe(false);
  });

  test("block capitals are flagged; acronyms and date formats are not", () => {
    expect(isAllCaps("HOW IT WORKS HERE")).toBe(true);
    expect(isAllCaps("HMRC and PAYE")).toBe(false);
    expect(isAllCaps("Use YYYY-MM")).toBe(false);
  });

  test.each([
    ["<p>Copied to clipboard!</p>", "exclamation"],
    ["<p>Total liabilities</p>", "liability"],
    ["<p>Show or hide widgets</p>", "module-widget"],
    ["<p>Discretionary allowance</p>", "discretionary"],
    ["<p>Something went wrong. Try again.</p>", "vague-error"],
    ["<p>Simply add your accounts</p>", "minimiser"],
    ["<p>You have only £200 saved</p>", "judgement"],
    ["<p>Escape the tax trap</p>", "tax-trap"],
    ["<p>Tax & NI this year</p>", "ampersand"],
    ["<p>Savings, e.g. a Cash ISA</p>", "latin"],
    ["<p>Your spending is categorized here</p>", "us-spelling"],
    ["<p>Supercharge your savings</p>", "hype"],
    ["<p>Net worth — this month</p>", "em-dash"],
    ["<p>Keep your 3-month streak going</p>", "no-shaming"],
    ["<p>Check the monthly leaderboard</p>", "no-shaming"],
    ["<p>Your financial score is 72</p>", "no-shaming"],
    ["<p>See your money score</p>", "no-shaming"],
    ["<p>People like you save £200 a month</p>", "no-shaming"],
    ["<p>You are ahead of peers this year</p>", "no-shaming"],
    ["<p>Your savings are behind peers</p>", "no-shaming"],
    ["<p>Choose the costs you share, and see them together</p>", "clipped-pair"],
    ["<p>Every account in one clear view, added up into your net worth</p>", "clipped-pair"],
    ["<p>Self Assessment, with an estimate of the bill</p>", "clipped-pair"],
    ["<p>Your own figures, typed in. No bank login is needed</p>", "clipped-pair"],
    ["<p>What you owe each month, split by the kind of debt.</p>", "clipped-pair"],
    ["<p>Your take-home pay, ready to plan with</p>", "clipped-pair"],
    ["<p>See your balances, compare rates, and track your goals.</p>", "clipped-pair"],
    ["<p>Choose the costs you share, see them together</p>", "clipped-pair"],
    ["<p>What you earn, what you owe</p>", "clipped-pair"],
    ["<p>Your tax bill, estimated from your figures.</p>", "clipped-pair"],
    ["<p>Pay each month, after tax</p>", "clipped-pair"],
    ["<p>Every pound, every account, every month</p>", "clipped-pair"],
  ])("%s -> %s", (jsx, rule) => {
    expect(rules(`export const A = () => ${jsx};`)).toContain(rule);
  });

  test.each([
    "Choose the costs you share to see them together",
    "If you have a mortgage, add its balance and rate.",
    "Add a credit card, loan or overdraft to see when it would be paid off.",
    "Accounts, budget, income, savings and retirement, and debt and borrowing",
    "The assumptions are listed, and you can change them.",
    "This invoice is no longer a draft, so it cannot be changed here.",
    "Check your connection, then try again.",
    "Enter an email address, such as name@example.com.",
    "Illustration: paid off in {…}, {…} interest, paying the smallest first.",
    "Less fog, wherever you go.",
    "Compare fixed, capped and tracker rates",
    "Add savings, pensions, lending and cards",
    "Enter your salary, not your take-home pay.",
    "Your lender decides the rate, not Flump.",
    "Interest builds up daily, not monthly.",
    "The calculator rounds down, as HMRC does.",
    "Open Settings, then Security, and turn on two-step sign-in.",
    "Your balance fell, leaving £200.",
    "Save your work, as this page will close.",
    "Your retirement target, estimated yearly income in today's prices and housing",
  ])("a full sentence, a list or the owner's line is not a clipped pair: %s", (text) => {
    expect(rules(`export const A = { text: ${JSON.stringify(text)} };`, "x.ts")).not.toContain(
      "clipped-pair",
    );
  });

  test("the clipped pair rule leaves the legal pages alone", () => {
    const source = `export const A = { text: "Session storage, on this site" };`;
    expect(rules(source, "packages/copy/src/pay.ts")).toContain("clipped-pair");
    expect(rules(source, "packages/copy/src/legalTerms.ts")).not.toContain("clipped-pair");
  });

  test("allows E35 Set 1 warm confirmations that acknowledge the action without grading amounts", () => {
    const source = `export const A = () => (
      <section aria-label="Check-in summary">
        <p>November is checked in.</p>
        <p>Net worth changed by +£1,150 since October 2026.</p>
        <p>Budget added.</p>
        <p>Setup is finished. Everything on your dashboard now uses your own figures.</p>
        <p>Your first account is in.</p>
      </section>);`;
    expect(rules(source)).toEqual([]);
  });

  test.each([
    ["<p>Flump is MTD-compliant</p>", "mtd-claim"],
    ["<p>MTD ready records</p>", "mtd-claim"],
    ["<p>Making Tax Digital compatible</p>", "mtd-claim"],
    ["<p>Works with Making Tax Digital</p>", "mtd-claim"],
    ["<p>HMRC-recognised software</p>", "mtd-claim"],
    ["<p>Approved by HMRC</p>", "mtd-claim"],
    ["<p>Accredited by HMRC</p>", "mtd-claim"],
    ["<p>Submit your quarterly update to HMRC</p>", "mtd-submit"],
    ["<p>Flump submits to HMRC for you</p>", "mtd-submit"],
    ["<p>Submit to HMRC</p>", "mtd-submit"],
    ["<p>Submitted to HMRC</p>", "mtd-submit"],
    ["<p>Submit your return to HMRC</p>", "mtd-submit"],
    ["<p>We'll submit your return to HMRC</p>", "mtd-submit"],
    ["<p>Flump can submit your figures to HMRC</p>", "mtd-submit"],
    ["<p>Your figures are submitted to HMRC automatically</p>", "mtd-submit"],
    ["<p>Submit your Self Assessment tax return online to HMRC</p>", "mtd-submit"],
    [
      "<p>Submit your quarterly updates for each business, every three months, to HMRC</p>",
      "mtd-submit",
    ],
    ["<p>Quarterly submission to HMRC</p>", "mtd-submit"],
    ["<p>Submit your self-employment figures to HMRC</p>", "mtd-submit"],
    ["<p>Submit your 2025–26 return to HMRC</p>", "mtd-submit"],
    ["<p>Submit your return (the SA100) to HMRC</p>", "mtd-submit"],
    ["<p>Your submission, made quarterly, to HMRC</p>", "mtd-submit"],
    ["<p>Resubmit to HMRC</p>", "mtd-submit"],
    ["<p>Submit it to the HMRC</p>", "mtd-submit"],
    ["<p>Submit your figures with HMRC</p>", "mtd-submit"],
    ["<p>Submissions to HM Revenue and Customs are handled for you</p>", "mtd-submit"],
    ["<p>Flump lets you submit your return to HMRC</p>", "mtd-submit"],
    ["<p>Flump helps you submit your quarterly updates to HMRC</p>", "mtd-submit"],
    ["<p>You can now submit to HMRC from Flump</p>", "mtd-submit"],
    ["<p>So you can submit to HMRC without leaving the app</p>", "mtd-submit"],
    ["<p>You submit your quarterly update to HMRC</p>", "mtd-submit"],
    ["<p>Makes it easy for you to submit to HMRC</p>", "mtd-submit"],
    ["<p>You are able to submit to HMRC in one tap</p>", "mtd-submit"],
    ["<p>You still submit your Self Assessment return to HMRC yourself</p>", "mtd-submit"],
    ["<p>Compliant with Making Tax Digital</p>", "mtd-claim"],
    ["<p>MTDready records</p>", "mtd-claim"],
    ["<p>Approved by HM Revenue and Customs</p>", "mtd-claim"],
    ["<p>Recognised by His Majesty's Revenue and Customs</p>", "mtd-claim"],
    ["<p>Flump sends your figures straight to HMRC</p>", "mtd-claim"],
    ["<p>Send your quarterly updates to HMRC from here</p>", "mtd-claim"],
    ["<p>We'll send your figures to HMRC</p>", "mtd-claim"],
    ["<p>Compatible with FreeAgent</p>", "mtd-compatible-product"],
    ["<p>Export compatible with Google Sheets</p>", "mtd-compatible-product"],
  ])("E28 A2: %s -> %s, and the hit is strict", (jsx, rule) => {
    const hits = findCopyHits(`export const A = () => ${jsx};`, "x.tsx");
    expect(hits.find((h) => h.rule === rule)?.strict).toBe(true);
  });

  test("E28 A2: the approved Making Tax Digital notice wording has no hits", () => {
    const source = `export const A = () => (
      <section aria-label="Tax notice">
        <p>Making Tax Digital for Income Tax may apply to you from 6 April 2027.</p>
        <p>From 6 April 2027, HMRC expects people over its threshold to keep digital records and send quarterly updates using compatible software.</p>
        <p>Flump does not send anything to HMRC and is not compatible software for this.</p>
        <p>HMRC works this out from your Self Assessment tax return, not from Flump.</p>
        <p>Paid to HMRC</p>
        <p>Export your records as a spreadsheet.</p>
        <p>Send your Self Assessment tax return to HMRC by 31 January.</p>
      </section>);`;
    expect(rules(source)).toEqual([]);
    // Title case is a separate rule; only the E28 rules matter for this phrase.
    expect(rules("export const A = () => <p>Get ready for Making Tax Digital.</p>;")).not.toContain(
      "mtd-claim",
    );
  });

  test("plain, neutral copy has no hits", () => {
    const source = `export const A = () => (
      <section aria-label="Your debts">
        <h2>What you owe</h2>
        <p>Estimate: paid off in Mar 2030, if payments stay at £320 a month.</p>
        <p>Easy access savings account at 4.1% AER</p>
        <button>Add debt</button>
      </section>);`;
    expect(rules(source)).toEqual([]);
  });
});

describe("copyOwner", () => {
  test.each<[string, ReturnType<typeof copyOwner>]>([
    ["apps/web/app/features/dashboard/components/HomeDashboard/HomeDashboard.tsx", "PR 4"],
    ["apps/web/app/routes/app._index.tsx", "PR 4"],
    [
      "apps/web/app/features/snapshot/components/SnapshotHistoryPage/SnapshotHistoryPage.tsx",
      "PR 5",
    ],
    ["apps/web/app/containers/debt/DebtContainer.tsx", "PR 6"],
    ["apps/web/app/features/pension/components/PensionSummary/PensionSummary.tsx", "PR 7"],
    ["apps/web/app/routes/app.self-assessment.tsx", "PR 8"],
    ["apps/web/app/components/dialogs/addDebt/AddDebt.tsx", "PR 9"],
    ["packages/ui/src/calculators/Section24Calculator/Section24Calculator.tsx", "PR 10"],
    ["apps/web/app/routes/tools.$slug.tsx", "PR 11"],
    ["apps/marketing/src/pages/ToolsIndexPage.tsx", "PR 11"],
    ["apps/marketing/src/pages/HomePage.tsx", "PR 12"],
    ["packages/mcp/src/tools/read/listAccounts.ts", "shared"],
    ["packages/ui/src/patterns/ConfirmDialog/ConfirmDialog.tsx", "shared"],
  ])("%s -> %s", (file, owner) => {
    expect(copyOwner(file)).toBe(owner);
  });
});
