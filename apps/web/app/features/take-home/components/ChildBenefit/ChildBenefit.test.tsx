import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { ChildBenefit } from "./ChildBenefit";
import type { ChildBenefitProps } from "./ChildBenefit";

const onSave = vi.fn<ChildBenefitProps["onSave"]>();

const props = (over: Partial<ChildBenefitProps> = {}): ChildBenefitProps => ({
  savedChildren: 0,
  startingIncome: null,
  householdHigherIncome: null,
  taxYear: "2026/27",
  showNotice: false,
  onSave,
  ...over,
});

const open = () => fireEvent.click(screen.getByRole("button", { name: "Child Benefit" }));
const show = (over: Partial<ChildBenefitProps> = {}) => {
  const view = render(<ChildBenefit {...props(over)} />);
  open();
  return view;
};
const choose = (value: string) =>
  fireEvent.change(screen.getByLabelText("Children you get Child Benefit for"), {
    target: { value },
  });
const chosen = () =>
  screen.getByLabelText<HTMLSelectElement>("Children you get Child Benefit for").value;
const incomeField = () =>
  screen.getByLabelText<HTMLInputElement>("Higher income a year before tax");
const rows = () =>
  within(screen.getByRole("list", { name: "Child Benefit estimate" }))
    .getAllByRole("listitem")
    .map((row) => row.textContent);

describe("<ChildBenefit />", () => {
  beforeEach(() => {
    localStorage.clear();
    onSave.mockReset();
    onSave.mockResolvedValue(undefined);
  });

  it("starts closed, with nothing worked out and no income asked for until children are chosen", () => {
    render(<ChildBenefit {...props({ startingIncome: 70_000 })} />);
    expect(
      screen.getByRole("button", { name: "Child Benefit" }).getAttribute("aria-expanded"),
    ).toBe("false");
    open();
    expect(screen.queryByRole("list", { name: "Child Benefit estimate" })).toBeNull();
    expect(screen.queryByLabelText("Higher income a year before tax")).toBeNull();
    expect(screen.queryByRole("button", { name: "Save number" })).toBeNull();
  });

  it("names the saved number while closed", () => {
    render(<ChildBenefit {...props({ savedChildren: 2 })} />);
    expect(screen.getByText("Saved for 2 children")).toBeDefined();
  });

  it("works out the benefit, the charge and what is left from the saved pay", () => {
    show({ savedChildren: 2, startingIncome: 70_000 });
    // £44.95 x 53 = £2,382.35. 50 steps of £200 over £60,000: 50% of £2,382 is £1,191.
    expect(rows()).toEqual([
      "Child Benefit a year£44.95 a week for 53 weeks£2,382",
      "Child Benefit charge a year50% of Child Benefit, about £99 a month£1,191",
      "Left after the charge each year£1,191",
    ]);
    expect(incomeField().value).toBe("70,000");
    // In view beside the figures, with "How this is worked out" closed (advice policy R3).
    expect(
      screen.getByText("Flump does not check whether you can get Child Benefit."),
    ).toBeDefined();
    expect(screen.queryByText(/High Income Child Benefit Charge/)).toBeNull();
    expect(screen.getByTestId("child-benefit-income-note").textContent).toBe(
      "This starts from your saved salary, after pension contributions. Add other taxable income, such as interest or rent.",
    );
  });

  it("self-employed: says the starting income has no pension payments taken off", () => {
    show({ savedChildren: 2, startingIncome: 70_000, startsBeforePension: true });
    expect(screen.getByTestId("child-benefit-income-note").textContent).toBe(
      "This starts from your saved income before any pension payments. Take off what goes into your pension in a year and include the top-up. Add other taxable income, such as interest or rent.",
    );
  });

  it("follows the income typed, says None below the charge, and drops the saved-pay note", () => {
    show({ savedChildren: 1, startingIncome: 70_000 });
    fireEvent.change(incomeField(), { target: { value: "59999" } });
    // £27.05 x 53 = £1,433.65.
    expect(rows()).toEqual([
      "Child Benefit a year£27.05 a week for 53 weeks£1,434",
      "Child Benefit charge a year1% for each full £200 of income over £60,000None",
    ]);
    expect(screen.queryByTestId("child-benefit-income-note")).toBeNull();
  });

  it("keeps an emptied income empty and asks for it, never a £0 charge", () => {
    show({ savedChildren: 1, startingIncome: 70_000 });
    fireEvent.change(incomeField(), { target: { value: "" } });
    fireEvent.blur(incomeField());
    expect(incomeField().value).toBe("");
    expect(rows()).toHaveLength(1);
    expect(screen.getByTestId("child-benefit-income-needed").textContent).toBe(
      "Add the higher income to see whether there is a charge.",
    );
  });

  it("does not use the person's own pay when the other member's income is higher", () => {
    show({ savedChildren: 1, startingIncome: 70_000, householdHigherIncome: "other" });
    expect(incomeField().value).toBe("");
    expect(rows()).toHaveLength(1);
    const words =
      "Based on both saved incomes, the other member of your household has the higher income. If they are your partner, any charge falls on them. Enter their income to see it. Flump checks this at most once every 30 days.";
    expect(screen.getByTestId("child-benefit-income-note").textContent).toBe(words);
    // The note already asks for the income.
    expect(screen.queryByTestId("child-benefit-income-needed")).toBeNull();
    // Still said once their income is typed: £1,433 of £1,433.65 is charged at £80,000.
    fireEvent.change(incomeField(), { target: { value: "80000" } });
    expect(rows()[1]).toContain("£1,433");
    expect(screen.getByTestId("child-benefit-income-note").textContent).toBe(words);
  });

  it("shows no charge while the household is being asked, then uses the answer", () => {
    const given = { savedChildren: 1, startingIncome: 70_000 };
    const { rerender } = show({ ...given, householdHigherIncome: "checking" });
    expect(incomeField().value).toBe("");
    expect(rows()).toHaveLength(1);
    expect(screen.getByTestId("child-benefit-income-note").textContent).toBe(
      "Checking whose saved income is higher in your household.",
    );
    rerender(<ChildBenefit {...props({ ...given, householdHigherIncome: "you" })} />);
    expect(incomeField().value).toBe("70,000");
    expect(rows()).toHaveLength(3);
  });

  it("says it is open only once someone opens it, or left it open last time", () => {
    const onOpened = vi.fn();
    const { unmount } = render(<ChildBenefit {...props({ savedChildren: 2, onOpened })} />);
    expect(onOpened).not.toHaveBeenCalled();
    open();
    expect(onOpened).toHaveBeenCalledTimes(1);
    unmount();
    render(<ChildBenefit {...props({ onOpened })} />);
    expect(onOpened).toHaveBeenCalledTimes(2);
  });

  it.each(["you", "equal"] as const)("uses the person's own pay when the answer is %s", (who) => {
    show({ savedChildren: 1, startingIncome: 70_000, householdHigherIncome: who });
    expect(incomeField().value).toBe("70,000");
    expect(rows()).toHaveLength(3);
  });

  it("saves the number on Save only, never on a choice, and says so", async () => {
    show();
    choose("3");
    expect(onSave).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Save number" }));
    await waitFor(() =>
      expect(screen.getByTestId("child-benefit-status").textContent).toBe("Number saved"),
    );
    expect(onSave.mock.calls).toEqual([[3]]);
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByTestId("child-benefit-status")),
    );
  });

  it("removes a saved number with None, saved as null", async () => {
    show({ savedChildren: 2 });
    choose("0");
    fireEvent.click(screen.getByRole("button", { name: "Remove saved number" }));
    await waitFor(() =>
      expect(screen.getByTestId("child-benefit-status").textContent).toBe("Number removed"),
    );
    expect(onSave.mock.calls).toEqual([[null]]);
  });

  it("keeps the choice and says what happened when the save fails", async () => {
    onSave.mockRejectedValue(new Error("offline"));
    show();
    choose("2");
    fireEvent.click(screen.getByRole("button", { name: "Save number" }));
    expect(
      await screen.findByText("We could not save that change. Nothing has changed. Try again."),
    ).toBeDefined();
    expect(screen.queryByTestId("child-benefit-status")).toBeNull();
    expect(
      screen.getByLabelText<HTMLSelectElement>("Children you get Child Benefit for").value,
    ).toBe("2");
    expect(screen.getByRole("button", { name: "Save number" })).toBeDefined();
  });

  it("follows a number saved elsewhere, but keeps a choice not saved yet", () => {
    const { rerender } = show({ savedChildren: 1 });
    rerender(<ChildBenefit {...props({ savedChildren: 2 })} />);
    expect(chosen()).toBe("2");
    expect(screen.queryByRole("button", { name: "Save number" })).toBeNull();
    choose("4");
    rerender(<ChildBenefit {...props({ savedChildren: 3 })} />);
    expect(chosen()).toBe("4");
    expect(screen.getByRole("button", { name: "Save number" })).toBeDefined();
  });

  it("explains the rates and the charge, with the GOV.UK page in a new tab", () => {
    show({ savedChildren: 1, startingIncome: 30_000 });
    expect(screen.queryByText(/High Income Child Benefit Charge/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "How this is worked out" }));
    expect(
      screen.getByText(
        "The High Income Child Benefit Charge is 1% of Child Benefit for each full £200 of income over £60,000. From £80,000 it is all of it.",
      ),
    ).toBeDefined();
    const link = screen.getByRole("link", { name: "Child Benefit on GOV.UK (opens in a new tab)" });
    expect(link.getAttribute("href")).toBe("https://www.gov.uk/child-benefit");
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
  });

  it("shows its own notice only where the page has none, and only beside an estimate", () => {
    const { rerender } = show({ savedChildren: 1, showNotice: true });
    expect(screen.getByRole("note").textContent).toMatch(/^Unverified estimate\./);
    rerender(<ChildBenefit {...props({ savedChildren: 1 })} />);
    expect(screen.queryByRole("note")).toBeNull();
    rerender(<ChildBenefit {...props({ showNotice: true })} />);
    expect(screen.queryByRole("note")).toBeNull();
  });

  it("reads out the result after a change, and nothing on arrival", () => {
    vi.useFakeTimers();
    try {
      show({ savedChildren: 1, startingIncome: 70_000 });
      act(() => {
        vi.advanceTimersByTime(600);
      });
      expect(screen.queryByText(/^Child Benefit for/)).toBeNull();
      choose("2");
      act(() => {
        vi.advanceTimersByTime(600);
      });
      expect(
        screen.getByText("Child Benefit for 2 children: £2,382 a year. Charge: £1,191 a year."),
      ).toBeDefined();
    } finally {
      vi.useRealTimers();
    }
  });
});
