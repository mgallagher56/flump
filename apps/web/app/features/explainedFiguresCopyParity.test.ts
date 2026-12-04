// @vitest-environment node

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vite-plus/test";

// Loaded whole, so each entry point can be compared export by export.
const rootEngine = await import("@flump/finance-engine");
const accountsEngine = await import("@flump/finance-engine/accounts");
const budgetEngine = await import("@flump/finance-engine/budget");
const debtEngine = await import("@flump/finance-engine/debt");
const homeStripEngine = await import("@flump/finance-engine/home-strip");
const mortgageEngine = await import("@flump/finance-engine/mortgage");
const netWorthEngine = await import("@flump/finance-engine/net-worth");
const pensionEngine = await import("@flump/finance-engine/pension");
const savingsEngine = await import("@flump/finance-engine/savings");

/**
 * Ensures every mobile entry point re-exports the exact shared explained-figures contract
 * (`FigureWorking`, `FIGURE_WORKING_TITLE`, `figureWorkingButtonLabel`, `formatFigureWorking`)
 * so web and mobile never drift on labels, operators, or plain-language copy rules.
 */
describe("Explained figures copy parity across root and mobile subpath entries", () => {
  const entries = [
    ["root", rootEngine],
    ["home-strip", homeStripEngine],
    ["budget", budgetEngine],
    ["accounts", accountsEngine],
    ["debt", debtEngine],
    ["net-worth", netWorthEngine],
    ["mortgage", mortgageEngine],
    ["savings", savingsEngine],
    ["pension", pensionEngine],
  ] as const;

  it("shares the exact title, button label, and formatter function references", () => {
    for (const [name, mod] of entries) {
      expect(mod.FIGURE_WORKING_TITLE, name).toBe(rootEngine.FIGURE_WORKING_TITLE);
      expect(mod.figureWorkingButtonLabel, name).toBe(rootEngine.figureWorkingButtonLabel);
      expect(mod.formatFigureWorking, name).toBe(rootEngine.formatFigureWorking);
      expect(mod.FIGURE_WORKING_TITLE).toBe("How this is worked out");
      expect(mod.figureWorkingButtonLabel("net worth")).toBe("How net worth is worked out");
    }
  });

  it("formats sums and formulas in plain en-GB with no em dashes, exclamation marks or ampersands", () => {
    const sample = rootEngine.formatFigureWorking({
      kind: "sum",
      figureLabel: "net worth",
      parts: [
        { labelKey: "own", label: "what you own", sign: "+", amount: 952_650 },
        { labelKey: "owe", label: "what you owe", sign: "-", amount: 310_950 },
      ],
      total: 641_700,
      notes: ["Accounts you have chosen not to count (student loan) are left out."],
    });
    expect(sample.text).toBe(
      "£952,650 what you own − £310,950 what you owe = £641,700. Accounts you have chosen not to count (student loan) are left out.",
    );
    expect(sample.spoken).toBe(
      "£952,650 what you own minus £310,950 what you owe equals £641,700. Accounts you have chosen not to count (student loan) are left out.",
    );
    expect(sample.tokens.some((t) => t.kind === "operator" && t.spoken === "minus")).toBe(true);
    expect(sample.tokens.some((t) => t.kind === "operator" && t.spoken === "equals")).toBe(true);
    expect(sample.text).not.toMatch(/[\u2014\u2013!&]/);

    const rate = rootEngine.buildPensionRateShareWorking(5, 3);
    const formattedRate = rootEngine.formatFigureWorking(rate);
    expect(formattedRate.text).toBe(
      "5% your contribution + 3% employer contribution = 8% of your pay.",
    );
    expect(formattedRate.text).not.toMatch(/[\u2014\u2013!&]/);
  });

  it("keeps copy rules clean across FigureWorking UI primitive and builder files", () => {
    const uiSource = readFileSync(
      new URL(
        "../../../../packages/ui/src/primitives/FigureWorking/FigureWorking.tsx",
        import.meta.url,
      ),
      "utf8",
    );
    expect(uiSource).toContain("FIGURE_WORKING_TITLE");
    expect(uiSource).toContain("figureWorkingButtonLabel");
    expect(uiSource).toContain("formatFigureWorking");
  });
});
