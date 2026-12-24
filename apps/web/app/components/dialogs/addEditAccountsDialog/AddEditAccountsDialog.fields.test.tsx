import { within } from "@testing-library/react";
import mockUser from "__mocks__/user";
import { vi } from "vite-plus/test";
import customRender from "~/testUtils/customRender";
import { OutsideUk } from "~/testUtils/outsideUk";
import AddEditAccountsDialogBtn from "./AddEditAccountsDialog";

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

describe("kind of account", () => {
  test("offers an optional kind for savings and mortgages, and none for a current account", async () => {
    const { getByText, getByLabelText, queryByLabelText, user } = customRender(
      <AddEditAccountsDialogBtn />,
    );
    await user.click(getByText("Add account"));
    expect(queryByLabelText("Kind of account (optional)")).toBeNull();

    await user.selectOptions(getByLabelText("Account type"), "Saving");
    const kind = getByLabelText("Kind of account (optional)") as HTMLSelectElement;
    expect(kind.value).toBe("");
    expect(kind.options[0]?.text).toBe("Not set");
    expect([...kind.options].map((o) => o.text)).toContain("Cash ISA");

    // A mortgage takes no kind of its own on the add form: it follows "Home or rental" on the
    // combined home form (home-form.ts), and "Mortgage" is no longer an add type.
    expect(
      [...(getByLabelText("Account type") as HTMLSelectElement).options].map((o) => o.value),
    ).not.toContain("Mortgage");
  });

  test("clears the chosen kind when the type changes, and sends none it no longer takes", async () => {
    const { getByText, getAllByText, getByLabelText, user } = customRender(
      <AddEditAccountsDialogBtn />,
    );
    await user.click(getByText("Add account"));
    await user.type(getByLabelText("Name"), "Pot");
    await user.selectOptions(getByLabelText("Account type"), "Saving");
    await user.selectOptions(getByLabelText("Kind of account (optional)"), "notice");
    await user.selectOptions(getByLabelText("Account type"), "Investment");
    expect((getByLabelText("Kind of account (optional)") as HTMLSelectElement).value).toBe("");

    await user.click(getAllByText("Add account").at(-1));
    expect(submitted()).toMatchObject({ type: "Investment", accountSubtype: "" });
  });
});

describe("credit limit and 0% date", () => {
  test("show only on a credit card, and are sent from there", async () => {
    const { getByText, getAllByText, getByLabelText, getByRole, queryByLabelText, user } =
      customRender(<AddEditAccountsDialogBtn />);
    await user.click(getByText("Add account"));
    for (const type of ["Current", "Saving", "Loan", "Property"]) {
      await user.selectOptions(getByLabelText("Account type"), type);
      expect(queryByLabelText("Credit limit (optional)")).toBeNull();
      expect(queryByLabelText("0% interest period ends (optional)")).toBeNull();
    }

    await user.selectOptions(getByLabelText("Account type"), "Credit Card");
    await user.type(getByLabelText("Name"), "Card");
    await user.type(getByLabelText("Credit limit (optional)"), "5000");
    // The shared, themed date picker (owner item 20): open it and pick 30 June 2027.
    await user.click(getByRole("button", { name: /^0% interest period ends/ }));
    await user.click(getByRole("button", { name: /^Choose year/ }));
    await user.click(getByRole("button", { name: "2027" }));
    await user.click(getByRole("button", { name: /^Choose month/ }));
    await user.click(getByRole("button", { name: "Jun" }));
    await user.click(getByRole("button", { name: "30 Jun 2027" }));
    await user.click(getAllByText("Add account").at(-1));
    expect(submitted()).toMatchObject({
      type: "Credit Card",
      creditLimit: "5000",
      promoZeroPercentUntil: "2027-06-30",
    });
    expect(submitted()).not.toHaveProperty("accountSubtype");
  });
});

describe("a current account's overdraft", () => {
  test("shows the arranged overdraft limit and rate, never a 0% date, and a below-zero hint", async () => {
    const { getByText, getByLabelText, queryByLabelText, getByTestId, user } = customRender(
      <AddEditAccountsDialogBtn />,
    );
    await user.click(getByText("Add account"));
    expect(getByTestId("account-form-section-overdraft").querySelector("legend")?.textContent).toBe(
      "Overdraft",
    );
    expect(getByLabelText("Arranged overdraft limit (optional)")).toBeInstanceOf(HTMLInputElement);
    expect(getByLabelText("Overdraft interest rate (EAR) (optional)")).toBeInstanceOf(
      HTMLInputElement,
    );
    expect(queryByLabelText("0% interest period ends (optional)")).toBeNull();
    expect(getByText("This can be below zero if the account is overdrawn.")).toBeInstanceOf(
      HTMLElement,
    );

    await user.selectOptions(getByLabelText("Account type"), "Saving");
    expect(queryByLabelText("Arranged overdraft limit (optional)")).toBeNull();
    expect(queryByLabelText("Overdraft interest rate (EAR) (optional)")).toBeNull();
  });
});

describe("open request (?add=property)", () => {
  test("opens prefilled when openRequestKey goes up, and not on other prop changes", async () => {
    const { rerender, queryByRole, getByLabelText } = customRender(
      <AddEditAccountsDialogBtn initialName="Home (your estimate)" initialType="Property" />,
    );
    expect(queryByRole("dialog")).toBeNull();

    rerender(
      <AddEditAccountsDialogBtn
        initialName="Home (your estimate)"
        initialType="Property"
        openRequestKey={1}
      />,
    );
    expect(queryByRole("dialog")).not.toBeNull();
    expect((getByLabelText("Name") as HTMLInputElement).value).toBe("Home (your estimate)");
    expect((getByLabelText("Account type") as HTMLSelectElement).value).toBe("Property");
  });

  test("a parent re-render with new prefill props does not reset what was typed", async () => {
    const { rerender, getByLabelText, user } = customRender(
      <AddEditAccountsDialogBtn initialName="Home (your estimate)" openRequestKey={1} />,
    );
    const name = getByLabelText("Name") as HTMLInputElement;
    await user.clear(name);
    await user.type(name, "Flat");
    rerender(<AddEditAccountsDialogBtn initialName="Something else" openRequestKey={1} />);
    expect((getByLabelText("Name") as HTMLInputElement).value).toBe("Flat");
  });
});

describe("ISA kind and joint ownership", () => {
  test("a joint account given an ISA kind says it will be saved as sole, and sends sole", async () => {
    const account = {
      id: "a1",
      name: "Family pot",
      type: "Saving" as const,
      balance: 1000,
      ownership: "joint" as const,
      sharePercent: 50,
    };
    const { getByText, getByLabelText, queryByLabelText, user } = customRender(
      <AddEditAccountsDialogBtn account={account} accountId="a1" isEditAccount />,
    );
    await user.click(getByText("Edit"));
    expect((getByLabelText("Ownership") as HTMLSelectElement).value).toBe("joint");

    await user.selectOptions(getByLabelText("Kind of account (optional)"), "cash_isa");
    expect(queryByLabelText("Ownership")).toBeNull();
    expect(
      getByText("An ISA or pension is held in one name, so this account will be saved as sole."),
    ).toBeDefined();

    await user.click(getByText("Save"));
    expect(submitted()).toMatchObject({ ownership: "sole", accountSubtype: "cash_isa" });
    expect(submitted()).not.toHaveProperty("sharePercent");
  });

  test("outside the UK a joint account made a pension names no ISA", async () => {
    const account = {
      id: "a1",
      name: "Family pot",
      type: "Saving" as const,
      balance: 1000,
      ownership: "joint" as const,
      sharePercent: 50,
    };
    const { getByText, getByLabelText, user } = customRender(
      <OutsideUk>
        <AddEditAccountsDialogBtn account={account} accountId="a1" isEditAccount />
      </OutsideUk>,
    );
    await user.click(getByText("Edit"));
    await user.selectOptions(getByLabelText("Account type"), "Pension");
    expect(
      getByText("A pension is held in one name, so this account will be saved as sole."),
    ).toBeDefined();
  });

  test("hides ownership controls when partnerMode is off, except for already-joint accounts", async () => {
    const { getByText, getByLabelText, queryByLabelText, rerender, user } = customRender(
      <AddEditAccountsDialogBtn />,
    );
    await user.click(getByText("Add account"));
    expect(queryByLabelText("Ownership")).toBeNull();

    rerender(<AddEditAccountsDialogBtn partnerMode />);
    expect((getByLabelText("Ownership") as HTMLSelectElement).value).toBe("sole");
  });

  test("keeps the Ownership select mounted when switching an already-joint account to sole with partnerMode off", async () => {
    const account = {
      id: "a-joint",
      name: "Joint current",
      type: "Current" as const,
      balance: 1000,
      ownership: "joint" as const,
      sharePercent: 50,
    };
    const { getByText, getByLabelText, queryByLabelText, user } = customRender(
      <AddEditAccountsDialogBtn account={account} accountId="a-joint" isEditAccount />,
    );
    await user.click(getByText("Edit"));
    const ownershipSelect = getByLabelText("Ownership") as HTMLSelectElement;
    expect(ownershipSelect.value).toBe("joint");
    expect((getByLabelText("Your share") as HTMLInputElement).value).toBe("50");

    await user.selectOptions(ownershipSelect, "sole");
    expect((getByLabelText("Ownership") as HTMLSelectElement).value).toBe("sole");
    expect(queryByLabelText("Your share")).toBeNull();

    await user.selectOptions(getByLabelText("Ownership"), "joint");
    expect((getByLabelText("Your share") as HTMLInputElement).value).toBe("50");
  });
});

describe("money they already had", () => {
  test("is asked of every new account, on, and sent only when switched off", async () => {
    const { getByText, getByLabelText, getByRole, user } = customRender(
      <AddEditAccountsDialogBtn />,
    );
    await user.click(getByText("Add account"));
    await user.type(getByLabelText("Name"), "Bonus");
    await user.selectOptions(getByLabelText("Account type"), "Saving");
    const control = getByRole("switch", { name: "I already had this money before this month" });
    expect(control).toMatchObject({ checked: true });
    await user.click(control);
    await user.click(within(getByRole("dialog")).getByText("Add account", { selector: "button" }));
    expect(submitted()).toMatchObject({ type: "Saving", heldBefore: "false" });
  });

  test("a debt is asked in its own words, and nothing is sent when they had it", async () => {
    const { getByText, getByLabelText, getByRole, user } = customRender(
      <AddEditAccountsDialogBtn />,
    );
    await user.click(getByText("Add account"));
    await user.type(getByLabelText("Name"), "Card");
    await user.selectOptions(getByLabelText("Account type"), "Credit Card");
    expect(getByRole("switch", { name: "I already owed this before this month" })).toMatchObject({
      checked: true,
    });
    await user.click(within(getByRole("dialog")).getByText("Add account", { selector: "button" }));
    expect(submitted()).not.toHaveProperty("heldBefore");
  });
});

describe("a child's money", () => {
  const NAME = { name: "This is a child's money" };

  test("offers the switch for savings and investments only, and sends it when on", async () => {
    const { getByText, getAllByText, getByLabelText, getByRole, queryByRole, user } = customRender(
      <AddEditAccountsDialogBtn />,
    );
    await user.click(getByText("Add account"));
    expect(queryByRole("switch", NAME)).toBeNull();
    await user.type(getByLabelText("Name"), "For Sam");
    await user.selectOptions(getByLabelText("Account type"), "Saving");
    await user.click(getByRole("switch", NAME));
    await user.click(within(getByRole("dialog")).getByText("Add account", { selector: "button" }));
    expect(submitted()).toMatchObject({ type: "Saving", childMoney: "true" });
  });

  test("a Junior ISA holds the switch on, and another kind gives it back", async () => {
    const { getByText, getByLabelText, getByRole, user } = customRender(
      <AddEditAccountsDialogBtn />,
    );
    await user.click(getByText("Add account"));
    await user.selectOptions(getByLabelText("Account type"), "Saving");
    await user.selectOptions(getByLabelText("Kind of account (optional)"), "junior_isa");
    const control = getByRole("switch", NAME);
    expect(control).toMatchObject({ checked: true, disabled: true });
    await user.selectOptions(getByLabelText("Kind of account (optional)"), "cash_isa");
    expect(control).toMatchObject({ checked: false, disabled: false });
  });
});
