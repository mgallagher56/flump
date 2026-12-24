import { HOUSEHOLD_INCOME_COMPARISON, HOUSEHOLD_SHARING } from "@flump/copy/household";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { OutsideUk } from "~/testUtils/outsideUk";
import type { HouseholdFailure } from "../../household";
import { WhatIShareSection } from "./WhatIShareSection";

const renderSection = (
  extra: {
    failure?: HouseholdFailure;
    sharesRetirementEstimate?: boolean;
    retirementPending?: boolean;
    sharesIncomeComparison?: boolean;
    incomeComparisonPending?: boolean;
  } = {},
) => {
  const onRetirementShareChange = vi.fn();
  const onIncomeComparisonChange = vi.fn();
  render(
    <WhatIShareSection
      failure={extra.failure ?? null}
      incomeComparisonPending={extra.incomeComparisonPending ?? false}
      retirementPending={extra.retirementPending ?? false}
      sharesIncomeComparison={extra.sharesIncomeComparison}
      sharesRetirementEstimate={extra.sharesRetirementEstimate}
      onIncomeComparisonChange={onIncomeComparisonChange}
      onRetirementShareChange={onRetirementShareChange}
    />,
  );
  return {
    onRetirementShareChange,
    onIncomeComparisonChange,
    incomeToggle: screen.getByRole<HTMLInputElement>("switch", {
      name: HOUSEHOLD_INCOME_COMPARISON.label,
    }),
    retirementToggle: screen.getByRole<HTMLInputElement>("switch", {
      name: HOUSEHOLD_SHARING.label,
    }),
  };
};

describe("<WhatIShareSection />", () => {
  it("shows the retirement and income switches only, off by default, and toggling sends true", () => {
    const { onRetirementShareChange, incomeToggle, retirementToggle } = renderSection();
    expect(screen.getAllByRole("switch")).toEqual([retirementToggle, incomeToggle]);
    expect(retirementToggle.checked).toBe(false);
    fireEvent.click(retirementToggle);
    expect(onRetirementShareChange).toHaveBeenCalledWith(true);
  });

  it("says by the account switches that earlier months stay private", () => {
    render(
      <WhatIShareSection
        accounts={[
          {
            id: "a1",
            name: "Bills",
            type: "Current",
            ownership: "sole",
            balance: 10,
            currency: "GBP",
            shared: false,
            includesPast: false,
          },
        ]}
        failure={null}
      />,
    );
    expect(
      screen.getByText(
        "Sharing an account shares its balance now, and its monthly balances from the month you share it. Earlier months stay private unless you include them.",
      ),
    ).toBeDefined();
  });

  it("shows retirement estimate switch on when shared, and turning it off sends false", () => {
    const { onRetirementShareChange, retirementToggle } = renderSection({
      sharesRetirementEstimate: true,
    });
    expect(retirementToggle.checked).toBe(true);
    fireEvent.click(retirementToggle);
    expect(onRetirementShareChange).toHaveBeenCalledWith(false);
  });

  it("says the retirement age is shared and may give away roughly how old the person is", () => {
    renderSection();
    const hint = screen.getByText(/work out how old you are/);
    expect(hint.textContent).toBe(
      "Shows your retirement age while it is ahead, your State Pension and your estimated yearly income after tax, as on your own Retirement page. The income can be shown for two different years. One is the first year of your retirement, or this year if you have already retired. The other is the first year both of you have retired. The second year can move, at most once every 30 days, when the other person changes their own retirement age. Over many months, they may see other years too. From these, they may be able to work out how old you are. They may also work out roughly what income of yours starts, or how your planned spending changes, between those years. Each person's figures are worked out at most once every 30 days. So they can be up to 30 days behind your own Retirement page. Your accounts and budget are never shown.",
    );
    expect(screen.queryByText(/never your age/i)).toBeNull();
  });

  it("shows the income comparison switch off by default, and toggling sends true", () => {
    const { onIncomeComparisonChange, incomeToggle } = renderSection();
    expect(incomeToggle.checked).toBe(false);
    fireEvent.click(incomeToggle);
    expect(onIncomeComparisonChange).toHaveBeenCalledWith(true);
  });

  it("shows the income comparison switch on when shared, and turning it off sends false", () => {
    const { onIncomeComparisonChange, incomeToggle } = renderSection({
      sharesIncomeComparison: true,
    });
    expect(incomeToggle.checked).toBe(true);
    fireEvent.click(incomeToggle);
    expect(onIncomeComparisonChange).toHaveBeenCalledWith(false);
  });

  it("says the answer is checked at most once every 30 days, what the other member could still learn, and that no amounts show", () => {
    renderSection();
    expect(screen.getByText(/narrow yours down/).textContent).toBe(
      "Flump tells each of you only who has the higher income, checked at most once every 30 days. The other member can tell whether your income is higher or lower than theirs. Over many months, they could narrow yours down by changing their own saved salary. No amounts are shown.",
    );
  });

  it("disables the income comparison switch while saving", () => {
    const { incomeToggle } = renderSection({ incomeComparisonPending: true });
    expect(incomeToggle.disabled).toBe(true);
  });

  it("disables the retirement estimate switch while saving", () => {
    const { retirementToggle } = renderSection({ retirementPending: true });
    expect(retirementToggle.disabled).toBe(true);
  });

  it("shows a save error as an alert, and none without one", () => {
    renderSection({
      failure: {
        message: "We could not save that. Check the details and try again.",
        signInAgain: false,
      },
    });
    expect(screen.getByRole("alert").textContent).toContain(
      "We could not save that. Check the details and try again.",
    );
  });

  it("offers past balances only under a shared account, off at first, and sends the choice", () => {
    const onAccountPastChange = vi.fn();
    const account = {
      type: "Saving",
      ownership: "sole",
      balance: 10,
      currency: "GBP",
      includesPast: false,
    } as const;
    render(
      <WhatIShareSection
        accounts={[
          { ...account, id: "a1", name: "Rainy day", shared: true },
          { ...account, id: "a2", name: "Holiday", shared: false },
        ]}
        failure={null}
        onAccountPastChange={onAccountPastChange}
      />,
    );
    const past = screen.getByRole<HTMLInputElement>("switch", {
      name: "Include past balances of Rainy day",
    });
    expect(past.checked).toBe(false);
    expect(screen.queryByRole("switch", { name: "Include past balances of Holiday" })).toBeNull();
    fireEvent.click(past);
    expect(onAccountPastChange).toHaveBeenCalledWith("a1", true);
  });

  it("shows no alert without an error", () => {
    renderSection();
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
            includesPast: false,
          },
          {
            id: "a2",
            name: "Workplace pension",
            type: "Pension",
            ownership: "sole",
            balance: 34_000,
            currency: "GBP",
            shared: false,
            includesPast: false,
          },
        ]}
        failure={null}
        onAccountShareChange={onAccountShareChange}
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
    expect(
      screen.getByText(/side by side in the household view and are never merged/i),
    ).toBeDefined();

    fireEvent.click(pensionToggle);
    expect(onAccountShareChange).toHaveBeenCalledWith("a2", true);
  });

  it("shows a neutral empty message when the person has no accounts", () => {
    render(<WhatIShareSection accounts={[]} failure={null} onAccountShareChange={vi.fn()} />);
    expect(screen.getByText("You have no accounts to share yet.")).toBeDefined();
  });

  it("shows a status message when accounts could not be loaded", () => {
    render(<WhatIShareSection accounts={null} failure={null} onAccountShareChange={vi.fn()} />);
    expect(screen.getByRole("status").textContent).toContain("We could not load your accounts.");
  });
});

describe("<WhatIShareSection /> outside the UK", () => {
  it("does not offer the retirement or Child Benefit switch, which work from UK rules", () => {
    render(<WhatIShareSection failure={null} />, { wrapper: OutsideUk });
    expect(screen.getByText("What I share")).toBeDefined();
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
        failure={null}
        sharesIncomeComparison
        sharesRetirementEstimate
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
    failure={null}
    sharesIncomeComparison={shares}
    sharesRetirementEstimate={shares}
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
            includesPast: false,
          },
        ]}
        failure={null}
      />,
    );
    expect(screen.getByText("€1,000.00")).toBeDefined();
  });
});
