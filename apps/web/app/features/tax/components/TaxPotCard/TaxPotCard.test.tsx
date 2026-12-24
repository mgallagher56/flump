import { calculateUKTax, selectTaxPot } from "@flump/finance-engine";
import type { TaxPotAccount } from "@flump/finance-engine";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { TaxPotCard } from "./TaxPotCard";
import type { TaxPotCardProps } from "./TaxPotCard";

const onSave = vi.fn<TaxPotCardProps["onSave"]>();
const onSaveCovers = vi.fn<TaxPotCardProps["onSaveCovers"]>();

const estimate = (taxYear: string, bill: number) => ({
  ...calculateUKTax(taxYear, [], 0, 100),
  netAdditionalTaxToPay: bill,
  payeTaxDue: 0,
});

const saver: TaxPotAccount = { id: "saver", name: "Savings pot", type: "Saving", balance: 3650 };
const current: TaxPotAccount = { id: "current", name: "Everyday", type: "Current", balance: 100 };

const TWO_BILLS = { "2025/26": 3000, "2026/27": 2600 };
const card = (
  accountId: string | null,
  {
    bills = TWO_BILLS,
    accounts = [saver, current],
    paymentsOnAccount = false,
  }: {
    bills?: Record<string, number>;
    accounts?: Array<TaxPotAccount>;
    paymentsOnAccount?: boolean;
  } = {},
) => (
  <TaxPotCard
    currentTaxYear="2026/27"
    onSave={onSave}
    onSaveCovers={onSaveCovers}
    pot={selectTaxPot({
      years: ["2025/26", "2026/27"],
      estimates: {
        results: Object.fromEntries(
          Object.entries(bills).map(([year, bill]) => [year, estimate(year, bill)]),
        ),
        missing: {},
        refused: {},
      },
      currentTaxYear: "2026/27",
      today: "2026-12-22",
      accounts,
      accountId,
      paymentsOnAccount,
    })}
  />
);

const picker = () => screen.getByLabelText<HTMLSelectElement>("Account to count as your tax pot");
const choose = (value: string) => fireEvent.change(picker(), { target: { value } });
const saveButton = () => screen.queryByRole("button", { name: "Save account" });
const pressSave = () => fireEvent.click(screen.getByRole("button", { name: "Save account" }));

describe("<TaxPotCard />", () => {
  beforeEach(() => {
    onSave.mockReset();
    onSave.mockResolvedValue(undefined);
    onSaveCovers.mockReset();
    onSaveCovers.mockResolvedValue(undefined);
  });

  it("lists each dated payment and what it is made of, with payments on account included", () => {
    render(card("saver", { paymentsOnAccount: true }));
    const monthly = screen.getByTestId("tax-pot-monthly").textContent;
    expect(monthly).toContain("Monthly amount to reach the payments");
    // 4,500 - 3,650 = 850 over 1; 1,500 over 7 = 215; 1,300 over 13 = 100; 1,300 over 19 = 69.
    expect(monthly).toContain("£1,234 a month until 31 January 2027, then £384 a month");
    const rows = within(screen.getByRole("list", { name: "Payments still to come" }))
      .getAllByRole("listitem")
      .map((item) => item.textContent);
    expect(rows).toHaveLength(4);
    expect(rows[0]).toContain("Payment due 31 January 2027");
    expect(rows[0]).toContain("£4,500");
    expect(rows[2]).toContain("Less payments on account towards 2026/27: £2,600");
    expect(screen.queryByText(/does not allow for these earlier dates/)).toBeNull();
  });

  it("offers the same choice whatever the estimate, and saves it as it changes", async () => {
    render(card(null, { bills: {} }));
    const bills = screen.getByRole<HTMLInputElement>("radio", { name: "Bills only" });
    const payments = screen.getByRole("radio", { name: "Bills and payments on account" });
    expect(bills.checked).toBe(true);
    await act(async () => fireEvent.click(payments));
    expect(onSaveCovers.mock.calls).toEqual([[true]]);
    expect(screen.getByTestId("tax-pot-covers-status").textContent).toBe("Tax pot payments saved");
  });

  it("sends one save at a time, and keeps an account not saved yet through it", async () => {
    const { promise, resolve } = Promise.withResolvers<undefined>();
    onSaveCovers.mockReturnValue(promise);
    const { rerender } = render(card("saver"));
    choose("current");
    const payments = screen.getByRole("radio", { name: "Bills and payments on account" });
    fireEvent.click(payments);
    fireEvent.click(payments);
    expect(onSaveCovers.mock.calls).toEqual([[true]]);
    rerender(card("saver", { paymentsOnAccount: true }));
    await act(async () => resolve(undefined));
    expect(picker().value).toBe("current");
    expect(saveButton()).not.toBeNull();
    fireEvent.click(screen.getByRole("radio", { name: "Bills only" }));
    expect(onSaveCovers.mock.calls).toEqual([[true], [false]]);
    await act(async () => undefined);
  });

  it("saves going back to the bills alone, and says when that fails", async () => {
    onSaveCovers.mockRejectedValue(new Error("no"));
    render(card("saver", { paymentsOnAccount: true }));
    await act(async () => fireEvent.click(screen.getByRole("radio", { name: "Bills only" })));
    expect(onSaveCovers.mock.calls).toEqual([[false]]);
    expect(screen.getByRole("alert").textContent).toContain(
      "We could not save what your tax pot covers. Nothing has changed. Try again.",
    );
    expect(screen.getByTestId("tax-pot-covers-status").textContent).toBe("");
  });

  it("shows the monthly amount as an estimate, and each bill with what is counted towards it", () => {
    render(card("saver"));
    // 3,650: 3,000 to the first bill, 650 to the second. 2,600 - 650 = 1,950 over 13 months = 150.
    const monthly = screen.getByTestId("tax-pot-monthly");
    expect(monthly.textContent).toContain("Monthly amount to reach the bills");
    expect(monthly.textContent).toContain("Estimate");
    expect(monthly.textContent).toContain("£150");
    expect(monthly.textContent).toContain("£150 a month until 31 January 2028.");
    const rows = within(screen.getByRole("list", { name: "Bills still to come" }))
      .getAllByRole("listitem")
      .map((row) => row.textContent);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toContain("2025/26 estimated bill");
    expect(rows[0]).toContain("Due 31 January 2027. £3,000 counted from Savings pot.");
    expect(rows[0]).toContain("£3,000");
    expect(rows[1]).toContain("£1,950 not yet in the pot, over 13 months.");
    expect(rows[1]).toContain("£2,600");
  });

  it("states payments on account in the notes and that the monthly amount leaves them out", () => {
    render(card("saver"));
    const notes = screen.getByTestId("tax-pot-notes").textContent;
    // Half of 3,000, twice.
    expect(notes).toContain("£1,500 on 31 January 2027 and £1,500 on 31 July 2027");
    expect(notes).toContain("The monthly amount does not allow for these earlier dates.");
    expect(notes).toContain("Flump does not record payments to HMRC");
  });

  it("keeps what else the figures rest on closed until asked for", () => {
    render(card("saver"));
    const about = screen.getByRole("button", { name: "About these figures" });
    expect(about.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(about);
    expect(screen.getByText(/^Flump counts the whole balance of Savings pot/)).toBeDefined();
    expect(
      screen.getByText(/^The estimate for the 2026 to 2027 tax year counts monthly/),
    ).toBeDefined();
  });

  it("keeps the picker in every state, with no figure at all while there is no estimate", () => {
    render(card(null, { bills: {} }));
    expect(picker().value).toBe("");
    expect(screen.queryByTestId("tax-pot-monthly")).toBeNull();
    expect(screen.queryByRole("list")).toBeNull();
    expect(screen.getByTestId("tax-pot").textContent).not.toContain("£");
    expect(
      screen.getByText("There is no estimate for the 2026 to 2027 tax year yet."),
    ).toBeDefined();
  });

  it("says there is nothing to choose when no account can be a tax pot", () => {
    render(card(null, { accounts: [{ id: "p", name: "Pension", type: "Pension", balance: 1 }] }));
    expect(
      screen.getByText(
        "No current or savings account in Accounts can be chosen. Closed accounts, accounts in another currency, a child's money, Junior ISAs and Lifetime ISAs are left out.",
      ),
    ).toBeDefined();
    expect(screen.queryByRole("combobox")).toBeNull();
    // The figure still stands: nothing is counted. 3,000 over 1 month and 2,600 over 13 = 200: 3,200.
    expect(screen.getByTestId("tax-pot-monthly").textContent).toContain("£3,200");
  });

  it("saves on Save only, then says so and takes the focus there", async () => {
    const { rerender } = render(card(null));
    expect(saveButton()).toBeNull();
    choose("saver");
    expect(onSave).not.toHaveBeenCalled();
    onSave.mockImplementation(async () => rerender(card("saver")));
    pressSave();
    await waitFor(() =>
      expect(screen.getByTestId("tax-pot-status").textContent).toBe("Tax pot account saved"),
    );
    expect(onSave.mock.calls).toEqual([["saver"]]);
    expect(document.activeElement).toBe(screen.getByTestId("tax-pot-status"));
    expect(saveButton()).toBeNull();
  });

  it("saves no account as null, from a button that says so", async () => {
    render(card("saver"));
    choose("");
    await act(async () =>
      fireEvent.click(screen.getByRole("button", { name: "Remove as tax pot" })),
    );
    expect(onSave.mock.calls).toEqual([[null]]);
    expect(screen.getByTestId("tax-pot-status").textContent).toBe("Tax pot account removed");
  });

  it("keeps the choice and says nothing changed when the save fails", async () => {
    onSave.mockRejectedValue(new Error("no"));
    render(card(null));
    choose("current");
    await act(async () => pressSave());
    expect(screen.getByRole("alert").textContent).toContain(
      "We could not save your tax pot account. Nothing has changed. Try again.",
    );
    expect(picker().value).toBe("current");
    expect(saveButton()).not.toBeNull();
    choose("saver");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("follows an account saved elsewhere, but keeps a choice not saved yet", () => {
    const { rerender } = render(card(null));
    rerender(card("saver"));
    expect(picker().value).toBe("saver");
    choose("current");
    rerender(card(null));
    expect(picker().value).toBe("current");
    expect(saveButton()).not.toBeNull();
    // The account waiting to be saved is gone: nothing is left to save.
    rerender(card(null, { accounts: [saver] }));
    expect(picker().value).toBe("");
    expect(saveButton()).toBeNull();
  });

  it("goes back to the saved account when the one waiting to be saved is gone", () => {
    const { rerender } = render(card("saver"));
    choose("current");
    rerender(card("saver", { accounts: [saver] }));
    expect(picker().value).toBe("saver");
    expect(screen.queryByRole("button", { name: "Remove as tax pot" })).toBeNull();
    expect(saveButton()).toBeNull();
  });
});
