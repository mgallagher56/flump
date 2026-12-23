import { HOUSEHOLD_INCOME_COMPARISON, HOUSEHOLD_SHARING } from "@flump/copy/household";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { OutsideUk } from "~/testUtils/outsideUk";
import { SHARE_SWITCH_LABEL, WhatIShareSection } from "./WhatIShareSection";

const renderSection = (
  sharesJointSummary: boolean,
  extra: {
    pending?: boolean;
    error?: string;
    sharesRetirementEstimate?: boolean;
    retirementPending?: boolean;
    sharesIncomeComparison?: boolean;
    incomeComparisonPending?: boolean;
  } = {},
) => {
  const onChange = vi.fn();
  const onRetirementShareChange = vi.fn();
  const onIncomeComparisonChange = vi.fn();
  render(
    <WhatIShareSection
      error={extra.error ?? null}
      incomeComparisonPending={extra.incomeComparisonPending ?? false}
      pending={extra.pending ?? false}
      retirementPending={extra.retirementPending ?? false}
      sharesJointSummary={sharesJointSummary}
      sharesIncomeComparison={extra.sharesIncomeComparison}
      sharesRetirementEstimate={extra.sharesRetirementEstimate}
      onChange={onChange}
      onIncomeComparisonChange={onIncomeComparisonChange}
      onRetirementShareChange={onRetirementShareChange}
    />,
  );
  return {
    onChange,
    onRetirementShareChange,
    onIncomeComparisonChange,
    incomeToggle: screen.getByRole<HTMLInputElement>("switch", {
      name: HOUSEHOLD_INCOME_COMPARISON.label,
    }),
    toggle: screen.getByRole<HTMLInputElement>("switch", { name: SHARE_SWITCH_LABEL }),
    retirementToggle: screen.getByRole<HTMLInputElement>("switch", {
      name: HOUSEHOLD_SHARING.label,
    }),
  };
};

describe("<WhatIShareSection />", () => {
  it("shows joint summary and retirement switches, both off by default, and toggling sends true", () => {
    const { onChange, onRetirementShareChange, toggle, retirementToggle } = renderSection(false);
    expect(screen.getAllByRole("switch")).toHaveLength(3);
    expect(toggle.checked).toBe(false);
    expect(retirementToggle.checked).toBe(false);
    fireEvent.click(toggle);
    expect(onChange).toHaveBeenCalledWith(true);
    fireEvent.click(retirementToggle);
    expect(onRetirementShareChange).toHaveBeenCalledWith(true);
  });

  it("says by the account switches that past monthly balances are shared too", () => {
    render(
      <WhatIShareSection
        accounts={[
          {
            id: "a1",
            name: "Bills",
            type: "Current",
            ownership: "sole",
            balance: 10,
            shared: false,
          },
        ]}
        error={null}
        pending={false}
        sharesJointSummary={false}
        onChange={vi.fn()}
      />,
    );
    expect(
      screen.getByText(
        "Sharing an account also shares its saved monthly balances, including those from before you joined.",
      ),
    ).toBeDefined();
  });

  it("shows retirement estimate switch on when shared, and turning it off sends false", () => {
    const { onRetirementShareChange, retirementToggle } = renderSection(false, {
      sharesRetirementEstimate: true,
    });
    expect(retirementToggle.checked).toBe(true);
    fireEvent.click(retirementToggle);
    expect(onRetirementShareChange).toHaveBeenCalledWith(false);
  });

  it("says the retirement age is shared and may give away roughly how old the person is", () => {
    renderSection(false);
    const hint = screen.getByText(/roughly how old you are/);
    expect(hint.textContent).toBe(
      "Shows your retirement age while it is ahead, your estimated yearly income after tax and your State Pension. The other person may be able to work out roughly how old you are from your retirement age. Never your accounts or budget.",
    );
    expect(screen.queryByText(/never your age/i)).toBeNull();
  });

  it("shows the income comparison switch off by default, and toggling sends true", () => {
    const { onIncomeComparisonChange, incomeToggle } = renderSection(false);
    expect(incomeToggle.checked).toBe(false);
    fireEvent.click(incomeToggle);
    expect(onIncomeComparisonChange).toHaveBeenCalledWith(true);
  });

  it("shows the income comparison switch on when shared, and turning it off sends false", () => {
    const { onIncomeComparisonChange, incomeToggle } = renderSection(false, {
      sharesIncomeComparison: true,
    });
    expect(incomeToggle.checked).toBe(true);
    fireEvent.click(incomeToggle);
    expect(onIncomeComparisonChange).toHaveBeenCalledWith(false);
  });

  it("says the answer is checked at most once every 30 days, what the other member could still learn, and that no amounts show", () => {
    renderSection(false);
    expect(screen.getByText(/narrow yours down/).textContent).toBe(
      "Flump tells each of you only who has the higher income, checked at most once every 30 days. The other member can tell whether your income is higher or lower than theirs. Over many months, they could narrow yours down by changing their own saved salary. No amounts are shown.",
    );
  });

  it("disables the income comparison switch while saving", () => {
    const { incomeToggle } = renderSection(false, { incomeComparisonPending: true });
    expect(incomeToggle.disabled).toBe(true);
  });

  it("disables the retirement estimate switch while saving", () => {
    const { retirementToggle } = renderSection(false, { retirementPending: true });
    expect(retirementToggle.disabled).toBe(true);
  });

  it("shows it on when the person shares, and turning it off sends false", () => {
    const { onChange, toggle } = renderSection(true);
    expect(toggle.checked).toBe(true);
    fireEvent.click(toggle);
    expect(onChange).toHaveBeenCalledWith(false);
  });

  it("is disabled while saving", () => {
    const { toggle } = renderSection(false, { pending: true });
    expect(toggle.disabled).toBe(true);
  });

  it("shows a save error as an alert, and none without one", () => {
    renderSection(false, { error: "We could not save that. Check the details and try again." });
    expect(screen.getByRole("alert").textContent).toContain(
      "We could not save that. Check the details and try again.",
    );
  });

  it("shows no alert without an error", () => {
    renderSection(false);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("lists each of the person's own accounts with a share switch, pensions included, off by default", () => {
    const onAccountShareChange = vi.fn();
    render(
      <WhatIShareSection
        accounts={[
          {
            id: "a1",
            name: "Current account",
            type: "Current",
            ownership: "sole",
            balance: 1200.5,
            currency: "GBP",
            shared: false,
          },
          {
            id: "a2",
            name: "Workplace pension",
            type: "Pension",
            ownership: "sole",
            balance: 34_000,
            currency: "GBP",
            shared: false,
          },
        ]}
        error={null}
        pending={false}
        sharesJointSummary={false}
        onAccountShareChange={onAccountShareChange}
        onChange={vi.fn()}
      />,
    );
    const currentToggle = screen.getByRole<HTMLInputElement>("switch", {
      name: "Share Current account",
    });
    const pensionToggle = screen.getByRole<HTMLInputElement>("switch", {
      name: "Share Workplace pension",
    });
    expect(currentToggle.checked).toBe(false);
    expect(pensionToggle.checked).toBe(false);
    expect(screen.getByText(/side by side in the household view, never merged/i)).toBeDefined();

    fireEvent.click(pensionToggle);
    expect(onAccountShareChange).toHaveBeenCalledWith("a2", true);
  });

  it("shows a neutral empty message when the person has no accounts", () => {
    render(
      <WhatIShareSection
        accounts={[]}
        error={null}
        pending={false}
        sharesJointSummary={false}
        onAccountShareChange={vi.fn()}
        onChange={vi.fn()}
      />,
    );
    expect(screen.getByText("You have no accounts to share yet.")).toBeDefined();
  });

  it("shows a status message when accounts could not be loaded", () => {
    render(
      <WhatIShareSection
        accounts={null}
        error={null}
        pending={false}
        sharesJointSummary={false}
        onAccountShareChange={vi.fn()}
        onChange={vi.fn()}
      />,
    );
    expect(screen.getByRole("status").textContent).toContain("We could not load your accounts.");
  });
});

describe("<WhatIShareSection /> outside the UK", () => {
  it("does not offer the retirement or Child Benefit switch, which work from UK rules", () => {
    render(
      <WhatIShareSection
        error={null}
        pending={false}
        sharesJointSummary={false}
        onChange={vi.fn()}
      />,
      { wrapper: OutsideUk },
    );
    expect(screen.getByRole("switch", { name: SHARE_SWITCH_LABEL })).toBeDefined();
    expect(screen.queryByRole("switch", { name: HOUSEHOLD_SHARING.label })).toBeNull();
    expect(screen.queryByText(/State Pension/)).toBeNull();
    expect(screen.queryByRole("switch", { name: HOUSEHOLD_INCOME_COMPARISON.label })).toBeNull();
    expect(screen.queryByText(/Child Benefit/)).toBeNull();
  });

  it("keeps a switch left on from before the move, so it can be switched off", () => {
    const onRetirementShareChange = vi.fn();
    const onIncomeComparisonChange = vi.fn();
    render(
      <WhatIShareSection
        error={null}
        pending={false}
        sharesIncomeComparison
        sharesJointSummary={false}
        sharesRetirementEstimate
        onChange={vi.fn()}
        onIncomeComparisonChange={onIncomeComparisonChange}
        onRetirementShareChange={onRetirementShareChange}
      />,
      { wrapper: OutsideUk },
    );
    fireEvent.click(screen.getByRole("switch", { name: HOUSEHOLD_SHARING.label }));
    fireEvent.click(screen.getByRole("switch", { name: HOUSEHOLD_INCOME_COMPARISON.label }));
    expect(onRetirementShareChange.mock.calls).toEqual([[false]]);
    expect(onIncomeComparisonChange.mock.calls).toEqual([[false]]);
  });
});

const besideEuros = (shares: boolean) => (
  <WhatIShareSection
    currenciesDiffer
    error={null}
    pending={false}
    sharesIncomeComparison={shares}
    sharesJointSummary={false}
    sharesRetirementEstimate={shares}
    onChange={vi.fn()}
  />
);
const ukSwitches = () =>
  [HOUSEHOLD_SHARING.label, HOUSEHOLD_INCOME_COMPARISON.label].filter(
    (name) => screen.queryByRole("switch", { name }) !== null,
  );

describe("<WhatIShareSection /> beside someone in another currency", () => {
  it("does not offer the two switches that work from UK rules, even in the UK", () => {
    render(besideEuros(false));
    expect(ukSwitches()).toEqual([]);
  });

  it("keeps them while on, and after they are turned off, so focus stays put", () => {
    const { rerender } = render(besideEuros(true));
    expect(ukSwitches()).toHaveLength(2);
    rerender(besideEuros(false));
    expect(ukSwitches()).toHaveLength(2);
  });

  it("shows an account's balance in the currency it is kept in", () => {
    render(
      <WhatIShareSection
        accounts={[
          {
            id: "11111111-1111-4111-8111-111111111111",
            name: "Dublin account",
            type: "Current",
            ownership: "sole",
            balance: 1000,
            currency: "EUR",
            shared: false,
          },
        ]}
        error={null}
        pending={false}
        sharesJointSummary={false}
        onChange={vi.fn()}
      />,
    );
    expect(screen.getByText("€1,000.00")).toBeDefined();
  });
});
