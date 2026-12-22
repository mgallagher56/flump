import { within } from "@testing-library/react";
import mockUser from "__mocks__/user";
import { vi } from "vite-plus/test";
import customRender from "~/testUtils/customRender";
import AddEditAccountsDialogBtn from "./AddEditAccountsDialog";

const mocks = vi.hoisted(() => ({ mockUseLoaderData: vi.fn() }));

vi.mock("react-router", async () => {
  const actual = await vi.importActual<typeof import("react-router")>("react-router");
  return {
    ...actual,
    useLoaderData: mocks.mockUseLoaderData,
    useRevalidator: () => ({ revalidate: vi.fn() }),
    useFetcher: () => ({ submit: vi.fn(), state: "idle", data: null }),
  };
});

const openAdd = async (accounts: Array<unknown> = [], partnerMode = false) => {
  mocks.mockUseLoaderData.mockReturnValue({ user: mockUser, accounts });
  const utils = customRender(<AddEditAccountsDialogBtn partnerMode={partnerMode} />);
  await utils.user.click(utils.getByText("Add account"));
  return utils;
};

/** The headings of the form's sections, in order: each fieldset's legend. */
const sectionHeadings = (form: HTMLElement): Array<string> =>
  [...form.querySelectorAll(":scope > fieldset > legend")].map((l) => l.textContent ?? "");

const formOf = (dialog: HTMLElement): HTMLElement => dialog.querySelector("form") as HTMLElement;

describe("the form's titled sections", () => {
  test("a current account has three sections, each a named group holding its fields", async () => {
    const { getByRole } = await openAdd();
    expect(sectionHeadings(formOf(getByRole("dialog")))).toEqual([
      "About the account",
      "What it is worth",
      "Overdraft",
    ]);
    const about = getByRole("group", { name: "About the account" });
    expect(within(about).getByLabelText("Name")).toBeDefined();
    expect(within(about).getByLabelText("Account type")).toBeDefined();
    expect(within(about).queryByLabelText("Balance")).toBeNull();
    const amount = getByRole("group", { name: "What it is worth" });
    expect(within(amount).getByLabelText("Balance")).toBeDefined();
    const overdraft = getByRole("group", { name: "Overdraft" });
    expect(within(overdraft).getByLabelText("Arranged overdraft limit (optional)")).toBeDefined();
    expect(
      within(overdraft).getByLabelText("Overdraft interest rate (EAR) (optional)"),
    ).toBeDefined();
    expect(within(amount).queryByLabelText("Arranged overdraft limit (optional)")).toBeNull();
  });

  test("a credit card's amount is what you owe, with its limit and 0% end in that section", async () => {
    const { getByLabelText, getByRole, user } = await openAdd();
    await user.selectOptions(getByLabelText("Account type"), "Credit Card");
    const amount = getByRole("group", { name: "What you owe" });
    expect(within(amount).getByLabelText("Amount owed")).toBeDefined();
    expect(within(amount).getByLabelText("Credit limit (optional)")).toBeDefined();
    expect(within(amount).getByLabelText("0% interest period ends (optional)")).toBeDefined();
    expect(within(amount).getByLabelText("Interest rate (APR) (optional)")).toBeDefined();
  });

  test("ownership gets its own section only when it shows", async () => {
    const solo = await openAdd([], false);
    await solo.user.selectOptions(solo.getByLabelText("Account type"), "Saving");
    expect(solo.queryByRole("group", { name: "Who it belongs to" })).toBeNull();
    solo.unmount();

    const partner = await openAdd([], true);
    await partner.user.selectOptions(partner.getByLabelText("Account type"), "Saving");
    const ownership = partner.getByRole("group", { name: "Who it belongs to" });
    expect(within(ownership).getByLabelText("Ownership")).toBeDefined();
    expect(sectionHeadings(formOf(partner.getByRole("dialog")))).toEqual([
      "About the account",
      "What it is worth",
      "Who it belongs to",
    ]);
  });

  test("Home or property opens the combined form: about, worth and mortgage, each a named group", async () => {
    const { getByLabelText, getByRole, user } = await openAdd();
    await user.selectOptions(getByLabelText("Account type"), "Property");
    expect(sectionHeadings(formOf(getByRole("dialog")))).toEqual([
      "About the property",
      "What it is worth",
      "Mortgage",
    ]);
    const about = getByRole("group", { name: "About the property" });
    expect(within(about).getByLabelText("Name")).toBeDefined();
    expect(within(about).getByLabelText("Account type")).toBeDefined();
    expect(within(about).getByLabelText("Home or rental")).toBeDefined();
    const worth = getByRole("group", { name: "What it is worth" });
    expect(within(worth).getByLabelText("What it is worth (optional)")).toBeDefined();
    const mortgage = getByRole("group", { name: "Mortgage" });
    expect(within(mortgage).queryByLabelText("Amount owed")).toBeNull();
    await user.click(within(mortgage).getByRole("switch", { name: "There is a mortgage on it" }));
    expect(within(mortgage).getByLabelText("Amount owed")).toBeDefined();
    expect(within(mortgage).getByLabelText("How it is repaid (optional)")).toBeDefined();
    expect(within(mortgage).getByLabelText("Years left (optional)")).toBeDefined();
    expect(within(mortgage).getByLabelText("Fixed rate ends (optional)")).toBeDefined();
    // No separate mortgage kind: it follows Home or rental.
    expect(within(mortgage).queryByLabelText(/Kind of mortgage/)).toBeNull();
  });

  test("the combined form's ownership sits between worth and mortgage when it shows", async () => {
    const { getByLabelText, getByRole, user } = await openAdd([], true);
    await user.selectOptions(getByLabelText("Account type"), "Property");
    expect(sectionHeadings(formOf(getByRole("dialog")))).toEqual([
      "About the property",
      "What it is worth",
      "Who it belongs to",
      "Mortgage",
    ]);
  });
});
