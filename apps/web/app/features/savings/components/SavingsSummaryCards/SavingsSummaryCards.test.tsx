import { SUMMARY } from "@flump/copy/savings";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vite-plus/test";
import { SavingsSummaryCards } from "./SavingsSummaryCards";

const interest = (isa: number, outsideIsa: number, accountsWithoutRate = 0) => ({
  total: isa + outsideIsa,
  isa,
  outsideIsa,
  accountsCounted: 2,
  accountsWithoutRate,
  working: {
    kind: "sum" as const,
    figureLabel: "interest earned over the next year",
    parts: [
      { labelKey: "s1", label: "Saver", sign: "+" as const, amount: Math.round(isa + outsideIsa) },
    ],
    total: Math.round(isa + outsideIsa),
  },
});

describe("SavingsSummaryCards", () => {
  it("shows the hero and up to 3 real KPIs", () => {
    const { container } = render(
      <SavingsSummaryCards
        accountCount={2}
        interest={interest(126.83, 123.36)}
        hasIsaAccount
        isaUsed={2400}
        monthlySaving={300}
        totalSavingsBalance={21_000}
      />,
    );
    expect(container.querySelectorAll('[data-tone="hero"]')).toHaveLength(1);
    expect(screen.getByText("Total savings")).toBeDefined();
    expect(screen.getByText("£21,000")).toBeDefined();
    expect(screen.getByText("Saved each month")).toBeDefined();
    // Owner, 20 December 2026 (S3): the label is "Interest earned over the next year".
    expect(screen.getByText("Interest earned over the next year")).toBeDefined();
    // 126.83 + 123.36 = 250.19, shown to the pound.
    expect(screen.getByText("£250")).toBeDefined();
    expect(screen.getByText("Paid into ISAs this tax year")).toBeDefined();
    // S4: no captions under the cards.
    const text = container.textContent ?? "";
    expect(text).not.toContain("ISA interest is tax-free");
    expect(text).not.toContain("Across your accounts");
    expect(text).not.toContain("From what you save each month, since 6 April");
    // A fact from saved figures, so no Estimate chip.
    expect(screen.queryByText("Estimate")).toBeNull();
    expect(screen.queryByText("Weighted by balance (AER)")).toBeNull();
  });

  it("hides cards without a real value instead of showing £0 or 0%", () => {
    const { container } = render(
      <SavingsSummaryCards
        accountCount={1}
        interest={interest(0, 0)}
        hasIsaAccount
        isaUsed={null}
        monthlySaving={250}
        totalSavingsBalance={5000}
      />,
    );
    expect(screen.queryByText(SUMMARY.interestEarned)).toBeNull();
    // An ISA with no saving is stated as a fact in words, never as £0.
    expect(screen.getByText("Paid into ISAs this tax year")).toBeDefined();
    expect(screen.getByText("None")).toBeDefined();
    expect(container.textContent).not.toMatch(/£0(?![\d,])|0\.00%/);
  });

  it("says what went into ISAs is not known, and why, after one closed this tax year", () => {
    render(
      <SavingsSummaryCards
        accountCount={1}
        interest={interest(0, 0)}
        hasIsaAccount
        isaClosedThisTaxYear
        isaUsed={null}
        monthlySaving={250}
        totalSavingsBalance={5000}
      />,
    );
    expect(screen.getByText("Not known")).toBeDefined();
    expect(screen.getByText("You closed an ISA this tax year")).toBeDefined();
    expect(screen.queryByText("None")).toBeNull();
  });

  it("leaves out the ISA card when no account is an ISA, with no caption under the interest", () => {
    const { container } = render(
      <SavingsSummaryCards
        accountCount={1}
        interest={interest(0, 144)}
        hasIsaAccount={false}
        isaUsed={null}
        monthlySaving={150}
        totalSavingsBalance={3200}
      />,
    );
    expect(screen.queryByText("Paid into ISAs this tax year")).toBeNull();
    expect(screen.getByText("£144")).toBeDefined();
    expect(container.textContent).not.toContain("An estimate, before tax.");
    // One account: no "Into your account" caption either.
    expect(container.textContent).not.toContain("Into your account");
    expect(screen.queryByText(/%/)).toBeNull();
  });

  it("shows one prompt when nothing is set", () => {
    render(
      <SavingsSummaryCards
        accountCount={1}
        interest={null}
        hasIsaAccount={false}
        isaUsed={null}
        monthlySaving={null}
        totalSavingsBalance={5000}
      />,
    );
    expect(screen.getByText(SUMMARY.promptTitle)).toBeDefined();
    expect(screen.queryByText("Not set")).toBeNull();
  });

  it("hides the interest card when the total rounds to £0", () => {
    // 0.20 + 0.19 = 0.39, which rounds to £0: no card rather than a £0 figure.
    const { container } = render(
      <SavingsSummaryCards
        accountCount={2}
        interest={interest(0.2, 0.19)}
        hasIsaAccount={false}
        isaUsed={null}
        monthlySaving={100}
        totalSavingsBalance={50}
      />,
    );
    expect(screen.queryByText(SUMMARY.interestEarned)).toBeNull();
    expect(container.textContent).not.toMatch(/£0(?![\d,])/);
  });

  it("renders FigureWorking buttons for Total savings and all 3 KPI cards when workings are provided", () => {
    const est = interest(126.83, 123.36);
    render(
      <SavingsSummaryCards
        accountCount={2}
        interest={est}
        hasIsaAccount
        isaUsed={2400}
        monthlySaving={300}
        totalSavingsBalance={21_000}
        workings={{
          total: {
            kind: "sum",
            figureLabel: "total savings",
            parts: [{ labelKey: "s1", label: "Saver", sign: "+", amount: 21_000 }],
            total: 21_000,
          },
          monthly: {
            kind: "sum",
            figureLabel: "saved each month",
            parts: [{ labelKey: "s1", label: "Saver", sign: "+", amount: 300 }],
            total: 300,
          },
          interest: est.working,
          isa: {
            kind: "formula",
            figureLabel: "paid into ISAs this tax year",
            sentence: "£300 a month × 8 months since 6 April = £2,400 paid into adult ISAs.",
          },
        }}
      />,
    );
    expect(screen.getByRole("button", { name: "How total savings is worked out" })).toBeDefined();
    expect(
      screen.getByRole("button", { name: "How saved each month is worked out" }),
    ).toBeDefined();
    expect(
      screen.getByRole("button", { name: "How interest earned over the next year is worked out" }),
    ).toBeDefined();
    expect(
      screen.getByRole("button", { name: "How paid into ISAs this tax year is worked out" }),
    ).toBeDefined();
  });

  it("opens the hero's working on Enter and on Space, with real keys, under its own id", async () => {
    const user = userEvent.setup();
    render(
      <SavingsSummaryCards
        accountCount={2}
        hasIsaAccount={false}
        interest={null}
        isaUsed={null}
        monthlySaving={null}
        totalSavingsBalance={21_000}
        workings={{
          total: {
            kind: "sum",
            figureLabel: "total savings",
            parts: [
              { labelKey: "a", label: "Saver", sign: "+", amount: 15_000 },
              { labelKey: "b", label: "Cash ISA", sign: "+", amount: 6000 },
            ],
            total: 21_000,
            resultLabel: "in savings in total",
          },
        }}
      />,
    );
    const trigger = screen.getByRole("button", { name: "How total savings is worked out" });
    expect(trigger.getAttribute("data-working-id")).toBe("savings-total-working");

    for (const key of ["{Enter}", " "]) {
      trigger.focus();
      await user.keyboard(key);
      const dialog = await screen.findByRole("dialog", { name: "How this is worked out" });
      expect(dialog.textContent).toContain("Saver £15,000");
      expect(screen.getByTestId("savings-total-working")).toBeDefined();
      await user.keyboard("{Escape}");
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    }
  });
});
