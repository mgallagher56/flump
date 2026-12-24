import { fireEvent } from "@testing-library/react";
import mockUser from "__mocks__/user";
import { vi } from "vite-plus/test";
import customRender from "~/testUtils/customRender";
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

/** A select's option values, in order. */
const optionValues = (element: HTMLElement): Array<string> =>
  element instanceof HTMLSelectElement ? [...element.options].map((o) => o.value) : [];

const openAdd = async (
  accounts: Array<unknown> = [],
  partnerMode = false,
  offersBuyToLet = true,
) => {
  mocks.mockUseLoaderData.mockReturnValue({ user: mockUser, accounts });
  const utils = customRender(
    <AddEditAccountsDialogBtn offersBuyToLet={offersBuyToLet} partnerMode={partnerMode} />,
  );
  await utils.user.click(utils.getByText("Add account"));
  return utils;
};

describe("the field set for each type (SD-8)", () => {
  test("a credit card added on Accounts has a rate and a minimum payment, and sends them", async () => {
    const { getByLabelText, getAllByText, user } = await openAdd();
    await user.selectOptions(getByLabelText("Account type"), "Credit Card");
    await user.type(getByLabelText("Name"), "Card");
    fireEvent.change(getByLabelText("Interest rate (APR) (optional)"), {
      target: { value: "24.9" },
    });
    fireEvent.change(getByLabelText("Minimum payment each month (optional)"), {
      target: { value: "35" },
    });
    await user.click(getAllByText("Add account").at(-1));
    expect(submitted()).toMatchObject({
      type: "Credit Card",
      interestRate: "24.9",
      monthlyContribution: "35",
    });
  });

  test("a property asks whether it is the home or a rental, and a loan asks its kind", async () => {
    const { getByLabelText, user } = await openAdd();
    await user.selectOptions(getByLabelText("Account type"), "Property");
    // The combined home form starts on Home, so it offers no "Not set" for a new one.
    expect(
      [...(getByLabelText("Home or rental") as HTMLSelectElement).options].map((o) => o.value),
    ).toEqual(["home", "rental"]);
    await user.selectOptions(getByLabelText("Account type"), "Loan");
    expect(
      [...(getByLabelText("Kind of loan (optional)") as HTMLSelectElement).options].map(
        (o) => o.value,
      ),
    ).toEqual(["", "car_finance", "buy_now_pay_later", "other_loan"]);
  });

  test("with the landlord switch off, a loan or property offers no buy to let kind", async () => {
    const { getByLabelText, user } = await openAdd([], false, false);
    await user.selectOptions(getByLabelText("Account type"), "Property");
    expect(optionValues(getByLabelText("Home or rental"))).toEqual(["home"]);
  });

  test("a mortgage takes its repayment type and term, sent as whole months", async () => {
    const { getByLabelText, getAllByText, getByRole, user } = await openAdd();
    await user.selectOptions(getByLabelText("Account type"), "Property");
    await user.click(getByRole("switch", { name: "There is a mortgage on it" }));
    await user.selectOptions(getByLabelText("How it is repaid (optional)"), "interest-only");
    fireEvent.change(getByLabelText("Years left (optional)"), { target: { value: "24" } });
    fireEvent.change(getByLabelText("Months"), { target: { value: "6" } });
    await user.click(getAllByText("Add account").at(-1));
    // 24 years and 6 months = 24 * 12 + 6 = 294 months.
    expect(JSON.parse(submitted().payload).body.mortgage.fields).toMatchObject({
      repaymentType: "interest-only",
      termMonths: 294,
    });
  });

  test("a joint account's balance says it is the whole balance", async () => {
    const { getByLabelText, getByText, queryByText, user } = await openAdd([], true);
    await user.selectOptions(getByLabelText("Account type"), "Saving");
    expect(queryByText(/whole balance/)).toBeNull();
    await user.selectOptions(getByLabelText("Ownership"), "joint");
    fireEvent.change(getByLabelText("Your share"), { target: { value: "40" } });
    expect(getByText("This is the whole balance. Your share is 40% of it.")).toBeDefined();
  });
});

describe("linking a mortgage to the property it is on (the combined home form)", () => {
  const home = {
    id: "h1",
    name: "Our house",
    type: "Property",
    accountSubtype: "home",
    balance: 320_000,
    updatedAt: "2026-12-01T10:00:00.000Z",
  };
  const mortgage = {
    id: "m1",
    name: "Mortgage",
    type: "Mortgage",
    accountSubtype: "residential_mortgage",
    balance: -200_000,
    linkedAccountId: null,
    updatedAt: "2026-12-02T10:00:00.000Z",
  };

  test("an unlinked mortgage opens alone, and choosing its property then saving links them", async () => {
    mocks.mockUseLoaderData.mockReturnValue({ accounts: [mortgage, home] });
    const { getByText, getByLabelText, user } = customRender(
      <AddEditAccountsDialogBtn accountId="m1" isEditAccount />,
    );
    await user.click(getByText("Edit"));
    const link = getByLabelText("Which property is this mortgage on") as HTMLSelectElement;
    // Only the saved link pairs rows on an edit: the person picks the property to link it.
    expect(link.value).toBe("");
    await user.selectOptions(link, "h1");
    // The pair's property shows its saved value.
    expect((getByLabelText("What it is worth (optional)") as HTMLInputElement).value).toContain(
      "320,000",
    );
    await user.click(getByText("Save"));
    expect(submitted().intent).toBe("saveHome");
    expect(JSON.parse(submitted().payload)).toEqual({
      kind: "savePair",
      body: {
        property: { accountId: "h1", expectedUpdatedAt: "2026-12-01T10:00:00.000Z", fields: {} },
        mortgage: { accountId: "m1", expectedUpdatedAt: "2026-12-02T10:00:00.000Z", fields: {} },
      },
    });
  });

  test("Not linked opens the mortgage alone, and an unchanged save sends nothing", async () => {
    mocks.mockUseLoaderData.mockReturnValue({ accounts: [mortgage, home] });
    const { getByText, getByLabelText, user } = customRender(
      <AddEditAccountsDialogBtn accountId="m1" isEditAccount />,
    );
    await user.click(getByText("Edit"));
    await user.selectOptions(getByLabelText("Which property is this mortgage on"), "h1");
    await user.selectOptions(getByLabelText("Which property is this mortgage on"), "");
    expect((getByLabelText("What it is worth (optional)") as HTMLInputElement).value).toBe("");
    await user.click(getByText("Save"));
    expect(mocks.mockFetcherSubmit).not.toHaveBeenCalled();
  });
});

describe("an edit sends only what changed", () => {
  const card = {
    id: "c1",
    name: "Card",
    type: "Credit Card",
    balance: -900,
    interestRate: 19.9,
    monthlyContribution: 30,
    creditLimit: 3000,
    ownership: "sole",
  };

  test("a new rate alone sends the rate alone", async () => {
    mocks.mockUseLoaderData.mockReturnValue({ accounts: [card] });
    const { getByText, getByLabelText, user } = customRender(
      <AddEditAccountsDialogBtn accountId="c1" isEditAccount />,
    );
    await user.click(getByText("Edit"));
    expect((getByLabelText("Interest rate (APR) (optional)") as HTMLInputElement).value).toBe(
      "19.9",
    );
    fireEvent.change(getByLabelText("Interest rate (APR) (optional)"), {
      target: { value: "21.5" },
    });
    await user.click(getByText("Save"));
    const sent = submitted();
    expect(sent.interestRate).toBe("21.5");
    for (const key of ["name", "type", "balance", "monthlyContribution", "creditLimit"]) {
      expect(sent).not.toHaveProperty(key);
    }
  });

  test("a type change clears what the new type does not take, and keeps the balance unsent", async () => {
    mocks.mockUseLoaderData.mockReturnValue({ accounts: [card] });
    const { getByText, getByLabelText, user } = customRender(
      <AddEditAccountsDialogBtn accountId="c1" isEditAccount />,
    );
    await user.click(getByText("Edit"));
    await user.selectOptions(getByLabelText("Account type"), "Loan");
    await user.click(getByText("Save"));
    const sent = submitted();
    expect(sent).toMatchObject({ type: "Loan", creditLimit: "" });
    // The rate and payment are shown for a loan too, unchanged, so they are not sent.
    expect(sent).not.toHaveProperty("interestRate");
    // The same amount owed, so no balance is posted (no history row for this month).
    expect(sent).not.toHaveProperty("balance");
  });
});

describe("adding a property for a mortgage (Add an estimate)", () => {
  test("opens the mortgage's pair with the kind and its ownership, and saves the property linked", async () => {
    mocks.mockUseLoaderData.mockReturnValue({
      user: mockUser,
      accounts: [
        {
          id: "m1",
          name: "Nationwide",
          type: "Mortgage",
          accountSubtype: "residential_mortgage",
          balance: -150_000,
          ownership: "joint",
          sharePercent: 40,
          linkedAccountId: null,
          updatedAt: "2026-01-05T10:00:00.000Z",
        },
      ],
    });
    const { getAllByText, getByLabelText, getByRole, queryByRole, user } = customRender(
      <AddEditAccountsDialogBtn
        initialName="Home (your estimate)"
        initialOwnership="joint"
        initialSharePercent={40}
        initialSubtype="home"
        initialType="Property"
        linkMortgage={{ id: "m1", updatedAt: "2026-01-05T10:00:00.000Z" }}
        openRequestKey={1}
      />,
    );
    expect(getByRole("dialog")).toBeDefined();
    expect((getByLabelText("Home or rental") as HTMLSelectElement).value).toBe("home");
    expect((getByLabelText("Ownership") as HTMLSelectElement).value).toBe("joint");
    expect((getByLabelText("Your share") as HTMLInputElement).value).toBe("40");
    // The mortgage is saved, so it shows with no switch to turn it off.
    expect(queryByRole("switch", { name: "There is a mortgage on it" })).toBeNull();
    fireEvent.change(getByLabelText("What it is worth (optional)"), {
      target: { value: "300000" },
    });
    await user.click(getAllByText("Add account").at(-1));
    expect(JSON.parse(submitted().payload)).toEqual({
      kind: "savePair",
      body: {
        property: {
          fields: {
            name: "Home (your estimate)",
            ownership: "joint",
            sharePercent: 40,
            accountSubtype: "home",
            balance: 300_000,
          },
        },
        mortgage: { accountId: "m1", expectedUpdatedAt: "2026-01-05T10:00:00.000Z", fields: {} },
      },
    });
  });
});
