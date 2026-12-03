import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vite-plus/test";
import { INTEREST_LABEL, KPI_PROMPT_TITLE, SavingsSummaryCards } from "./SavingsSummaryCards";

const interest = (isa: number, outsideIsa: number, accountsWithoutRate = 0) => ({
  total: isa + outsideIsa,
  isa,
  outsideIsa,
  accountsCounted: 2,
  accountsWithoutRate,
  working: {
    kind: "sum" as const,
    figureLabel: "interest over the next 12 months",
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
    expect(screen.getByText(INTEREST_LABEL)).toBeDefined();
    // 126.83 + 123.36 = 250.19, shown to the pound.
    expect(screen.getByText("£250")).toBeDefined();
    expect(screen.getByText("An estimate, before tax. ISA interest is tax-free.")).toBeDefined();
    expect(screen.getByText("Paid into ISAs this tax year")).toBeDefined();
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
    expect(screen.queryByText(INTEREST_LABEL)).toBeNull();
    // An ISA with no saving is stated as a fact in words, never as £0.
    expect(screen.getByText("Paid into ISAs this tax year")).toBeDefined();
    expect(screen.getByText("None")).toBeDefined();
    expect(container.textContent).not.toMatch(/£0(?![\d,])|0\.00%/);
  });

  it("leaves out the ISA card when no account is an ISA, and says interest outside an ISA is before tax", () => {
    render(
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
    expect(screen.getByText("An estimate, before tax.")).toBeDefined();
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
    expect(screen.getByText(KPI_PROMPT_TITLE)).toBeDefined();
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
    expect(screen.queryByText(INTEREST_LABEL)).toBeNull();
    expect(container.textContent).not.toMatch(/£0(?![\d,])/);
  });

  it("says an ISA-only estimate is tax-free without saying before tax", () => {
    render(
      <SavingsSummaryCards
        accountCount={1}
        interest={interest(80, 0)}
        hasIsaAccount
        isaUsed={1200}
        monthlySaving={100}
        totalSavingsBalance={4000}
      />,
    );
    expect(screen.getByText("An estimate. ISA interest is tax-free.")).toBeDefined();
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
      screen.getByRole("button", { name: "How interest over the next 12 months is worked out" }),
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
      expect(dialog.textContent).toContain("£15,000 Saver");
      expect(screen.getByTestId("savings-total-working")).toBeDefined();
      await user.keyboard("{Escape}");
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    }
  });
});
