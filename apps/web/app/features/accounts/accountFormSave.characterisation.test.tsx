import { fireEvent } from "@testing-library/react";
import mockUser from "__mocks__/user";
import { vi } from "vite-plus/test";
import AddEditAccountsDialogBtn from "~/components/dialogs/addEditAccountsDialog/AddEditAccountsDialog";
import customRender from "~/testUtils/customRender";

/**
 * Characterisation of the Accounts dialog's save body (E12 S8, S5 method). Written against the
 * dialog before its form logic moved into `@flump/finance-engine/account-form`, and kept unchanged
 * after the move: each expected body is worked out by hand from the dialog's rules, in comments.
 *
 * The add rule: name, type and ownership are always sent; the kind when the type has kinds; the
 * credit limit and 0% end date for a card or overdraft; the plan for a student loan; anything else
 * only when it is not empty. The edit rule: only what differs from what the form opened with, the
 * share sent with a changed ownership. A debt's amount owed is sent as minus that amount, 0 as "0".
 */

const mocks = vi.hoisted(() => ({
  mockUseLoaderData: vi.fn(),
  mockFetcherSubmit: vi.fn(),
}));

vi.mock("react-router", async () => {
  const actual = await vi.importActual<typeof import("react-router")>("react-router");
  return {
    ...actual,
    useLoaderData: mocks.mockUseLoaderData,
    useRevalidator: () => ({ revalidate: vi.fn() }),
    useFetcher: () => ({ submit: mocks.mockFetcherSubmit, state: "idle", data: null }),
  };
});

const submitted = (): Record<string, string> =>
  mocks.mockFetcherSubmit.mock.calls.at(-1)?.[0] as Record<string, string>;

beforeEach(() => {
  mocks.mockFetcherSubmit.mockReset();
  mocks.mockUseLoaderData.mockReturnValue({ user: mockUser, accounts: [] });
});

const openAdd = async (accounts: Array<unknown> = [], partnerMode = false) => {
  mocks.mockUseLoaderData.mockReturnValue({ user: mockUser, accounts });
  const utils = customRender(<AddEditAccountsDialogBtn partnerMode={partnerMode} />);
  await utils.user.click(utils.getByText("Add account"));
  return utils;
};

const openEdit = async (accounts: Array<unknown>, accountId: string, partnerMode = false) => {
  mocks.mockUseLoaderData.mockReturnValue({ user: mockUser, accounts });
  const utils = customRender(
    <AddEditAccountsDialogBtn accountId={accountId} isEditAccount partnerMode={partnerMode} />,
  );
  await utils.user.click(utils.getByText("Edit"));
  return utils;
};

/** Sent with every add, to settle an earlier one whose answer was lost: none on a first press. */
const SETTLES = { current: expect.any(String), tries: "[]" };

describe("an add sends the fields its type shows", () => {
  // Each type added with the name "X" and 500 typed in the balance (or amount owed) field.
  // Always: intent, requestId, what the form holds and its earlier tries, name, type, ownership "sole" (no Partner mode) and the balance.
  // A debt (Mortgage, Loan, Credit Card, Student Loan) sends 500 owed as "-500".
  const cases: Array<[string, Record<string, string>]> = [
    ["Current", { balance: "500" }],
    // Saving and Investment have kinds, so the empty kind is sent too.
    ["Saving", { accountSubtype: "", balance: "500" }],
    ["Investment", { accountSubtype: "", balance: "500" }],
    // A pension has no kind, no credit fields, no plan: nothing empty is sent.
    ["Pension", { balance: "500" }],
    // Property (the "Home or property" entry) opens the combined home form, which posts one
    // saveHome request: AddEditAccountsDialog.home.test.tsx and the engine's home-form.test.ts.
    // A card sends the empty credit limit and 0% end date.
    ["Credit Card", { creditLimit: "", promoZeroPercentUntil: "", balance: "-500" }],
    // A mortgage is no longer an add type: it is added on the combined home form.
    ["Loan", { accountSubtype: "", balance: "-500" }],
    // Owed is money owed to the person, so it is not a debt: 500 stays "500".
    ["Owed", { balance: "500" }],
  ];

  test.each(cases)("%s", async (type, extra) => {
    const { getByLabelText, getAllByText, user } = await openAdd();
    await user.selectOptions(getByLabelText("Account type"), type);
    await user.type(getByLabelText("Name"), "X");
    const owed = ["Credit Card", "Loan"].includes(type);
    fireEvent.change(getByLabelText(owed ? "Amount owed" : "Balance"), {
      target: { value: "500" },
    });
    await user.click(getAllByText("Add account").at(-1));
    expect(submitted()).toEqual({
      intent: "create",
      requestId: expect.any(String),
      ...SETTLES,
      name: "X",
      type,
      ownership: "sole",
      ...extra,
    });
  });

  test("an overdrawn current account sends its minus balance, overdraft limit and rate", async () => {
    const { getByLabelText, getAllByText, user } = await openAdd();
    await user.type(getByLabelText("Name"), "Bank");
    fireEvent.change(getByLabelText("Balance"), { target: { value: "-120.50" } });
    fireEvent.change(getByLabelText("Arranged overdraft limit (optional)"), {
      target: { value: "500" },
    });
    fireEvent.change(getByLabelText("Overdraft interest rate (EAR) (optional)"), {
      target: { value: "39.9" },
    });
    await user.click(getAllByText("Add account").at(-1));
    expect(submitted()).toEqual({
      intent: "create",
      requestId: expect.any(String),
      ...SETTLES,
      name: "Bank",
      type: "Current",
      ownership: "sole",
      // Typed -120.50 is sent as -120.5: a current account keeps its sign.
      balance: "-120.5",
      creditLimit: "500",
      interestRate: "39.9",
    });
  });

  test("the add form does not offer Overdraft as a type", async () => {
    const { getByLabelText } = await openAdd();
    const select = getByLabelText("Account type");
    if (!(select instanceof HTMLSelectElement)) {
      throw new Error("Account type is not a select");
    }
    const options = [...select.options];
    expect(options.map((o) => o.value)).not.toContain("Overdraft");
    // Nine: one "Home or property" entry stands for Property and Mortgage.
    expect(options).toHaveLength(9);
  });

  test("Student Loan sends its plan, and 500 owed as -500", async () => {
    const { getByLabelText, getAllByText, user } = await openAdd();
    await user.selectOptions(getByLabelText("Account type"), "Student Loan");
    await user.type(getByLabelText("Name"), "X");
    await user.selectOptions(getByLabelText("Repayment plan"), "PLAN_2");
    fireEvent.change(getByLabelText("Amount owed"), { target: { value: "500" } });
    await user.click(getAllByText("Add account").at(-1));
    expect(submitted()).toEqual({
      intent: "create",
      requestId: expect.any(String),
      ...SETTLES,
      name: "X",
      type: "Student Loan",
      ownership: "sole",
      studentLoanPlan: "PLAN_2",
      balance: "-500",
    });
  });

  test("a debt of 0 is sent as 0, not -0", async () => {
    const { getByLabelText, getAllByText, user } = await openAdd();
    await user.selectOptions(getByLabelText("Account type"), "Loan");
    await user.type(getByLabelText("Name"), "X");
    fireEvent.change(getByLabelText("Amount owed"), { target: { value: "0" } });
    await user.click(getAllByText("Add account").at(-1));
    // |0| = 0, sent as "0" (String(-0) would also be "0", but the rule says so outright).
    expect(submitted().balance).toBe("0");
  });

  test("an empty balance is not sent", async () => {
    const { getByLabelText, getAllByText, user } = await openAdd();
    await user.selectOptions(getByLabelText("Account type"), "Loan");
    await user.type(getByLabelText("Name"), "X");
    await user.click(getAllByText("Add account").at(-1));
    expect(submitted()).not.toHaveProperty("balance");
  });

  test("a joint add in Partner mode sends the share with the ownership", async () => {
    const { getByLabelText, getAllByText, user } = await openAdd([], true);
    await user.selectOptions(getByLabelText("Account type"), "Current");
    await user.type(getByLabelText("Name"), "X");
    await user.selectOptions(getByLabelText("Ownership"), "joint");
    fireEvent.change(getByLabelText("Your share"), { target: { value: "40" } });
    await user.click(getAllByText("Add account").at(-1));
    // Joint with 40 typed: the share is whole and 1 to 99, so 40 stays "40".
    expect(submitted()).toEqual({
      intent: "create",
      requestId: expect.any(String),
      ...SETTLES,
      name: "X",
      type: "Current",
      ownership: "joint",
      sharePercent: "40",
    });
  });

  test("a student loan with no plan sends nothing", async () => {
    const { getByLabelText, getAllByText, getByText, user } = await openAdd();
    await user.selectOptions(getByLabelText("Account type"), "Student Loan");
    await user.type(getByLabelText("Name"), "X");
    await user.click(getAllByText("Add account").at(-1));
    expect(mocks.mockFetcherSubmit).not.toHaveBeenCalled();
    expect(getByText("Choose a repayment plan")).toBeDefined();
  });
});

describe("an edit sends only what changed", () => {
  const current = { id: "a1", name: "Monzo", type: "Current", balance: 1200, ownership: "sole" };

  test("1200 typed as 1200.00 against a saved 1200 is not sent", async () => {
    const { getByLabelText, getByText, user } = await openEdit([current], "a1");
    fireEvent.change(getByLabelText("Balance"), { target: { value: "1200.00" } });
    await user.click(getByText("Save"));
    // Number("1200") === Number("1200.00"), so the balance is the same: only the ids go.
    expect(submitted()).toEqual({ intent: "update", accountId: "a1" });
  });

  test("a rename sends only the name", async () => {
    const { getByLabelText, getByText, user } = await openEdit([current], "a1");
    await user.clear(getByLabelText("Name"));
    await user.type(getByLabelText("Name"), "Monzo joint");
    await user.click(getByText("Save"));
    expect(submitted()).toEqual({ intent: "update", accountId: "a1", name: "Monzo joint" });
  });

  test("a debt's new amount owed is sent as minus that amount, and 0 as 0", async () => {
    const loan = { id: "l1", name: "Loan", type: "Loan", balance: -900, ownership: "sole" };
    const first = await openEdit([loan], "l1");
    // The form opens with 900 owed (|-900|); 500 typed differs, sent as -500.
    fireEvent.change(first.getByLabelText("Amount owed"), { target: { value: "500" } });
    await first.user.click(first.getByText("Save"));
    expect(submitted()).toEqual({ intent: "update", accountId: "l1", balance: "-500" });
    first.unmount();

    const second = await openEdit([loan], "l1");
    fireEvent.change(second.getByLabelText("Amount owed"), { target: { value: "0" } });
    await second.user.click(second.getByText("Save"));
    expect(submitted()).toEqual({ intent: "update", accountId: "l1", balance: "0" });
  });

  test("a sole account made joint sends the ownership with the default share", async () => {
    const { getByLabelText, getByText, user } = await openEdit([current], "a1", true);
    await user.selectOptions(getByLabelText("Ownership"), "joint");
    await user.click(getByText("Save"));
    // The saved sharePercent is missing, so the form holds the default 50.
    expect(submitted()).toEqual({
      intent: "update",
      accountId: "a1",
      ownership: "joint",
      sharePercent: "50",
    });
  });

  test("a joint account's new share alone sends the share alone", async () => {
    const joint = { ...current, ownership: "joint", sharePercent: 40 };
    const { getByLabelText, getByText, user } = await openEdit([joint], "a1", true);
    fireEvent.change(getByLabelText("Your share"), { target: { value: "30" } });
    await user.click(getByText("Save"));
    // "40" opened, "30" now: the share changed, the ownership did not.
    expect(submitted()).toEqual({ intent: "update", accountId: "a1", sharePercent: "30" });
  });

  test("a joint account made sole sends the ownership and no share", async () => {
    const joint = { ...current, ownership: "joint", sharePercent: 40 };
    const { getByLabelText, getByText, user } = await openEdit([joint], "a1", true);
    await user.selectOptions(getByLabelText("Ownership"), "sole");
    await user.click(getByText("Save"));
    // Sole has no share (""), which differs from "40" but an empty share is never sent.
    expect(submitted()).toEqual({ intent: "update", accountId: "a1", ownership: "sole" });
  });

  test("a joint account's rename sends no share", async () => {
    const joint = { ...current, ownership: "joint", sharePercent: 40 };
    const { getByLabelText, getByText, user } = await openEdit([joint], "a1", true);
    await user.type(getByLabelText("Name"), " 2");
    await user.click(getByText("Save"));
    expect(submitted()).toEqual({ intent: "update", accountId: "a1", name: "Monzo 2" });
  });

  test("a loan changed to a mortgage on its own form sends the new type and an empty kind", async () => {
    // A saved Mortgage opens the combined home form, which has no type select, so a type change
    // to or from Mortgage is made from the other account's own form.
    const loan = {
      id: "l1",
      name: "Loan",
      type: "Loan",
      accountSubtype: "other_loan",
      balance: -9000,
      interestRate: 6,
      monthlyContribution: 200,
      ownership: "sole",
    };
    const { getByLabelText, getByText, user } = await openEdit([loan], "l1");
    await user.selectOptions(getByLabelText("Account type"), "Mortgage");
    await user.click(getByText("Save"));
    // The kind clears with the type; the rate and payment show for a mortgage too, unchanged.
    expect(submitted()).toEqual({
      intent: "update",
      accountId: "l1",
      type: "Mortgage",
      accountSubtype: "",
    });
  });
});

// The mortgage's link select and home value moved to the combined home form (owner, 10
// December 2026: "Two rows, one form"); what it sends is pinned in
// AddEditAccountsDialog.home.test.tsx, AddEditAccountsDialog.fieldSet.test.tsx and the engine's
// home-form.test.ts.
