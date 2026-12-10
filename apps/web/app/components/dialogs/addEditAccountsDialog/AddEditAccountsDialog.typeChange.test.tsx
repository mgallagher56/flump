import { fireEvent } from "@testing-library/react";
import type { ReactNode } from "react";
import { vi } from "vite-plus/test";
import customRender from "~/testUtils/customRender";
import AddEditAccountsDialogBtn from "./AddEditAccountsDialog";

const mocks = vi.hoisted(() => ({
  mockUseLoaderData: vi.fn(),
  mockFetcherSubmit: vi.fn<(body: Record<string, string>) => void>(),
}));

vi.mock("react-router", async () => {
  const actual = await vi.importActual<typeof import("react-router")>("react-router");
  return {
    ...actual,
    useLoaderData: mocks.mockUseLoaderData,
    useRevalidator: () => ({ revalidate: vi.fn() }),
    useFetcher: () => ({
      submit: mocks.mockFetcherSubmit,
      state: "idle",
      data: null,
      Form: "form",
    }),
    Form: ({ children }: { children: ReactNode }) => <form>{children}</form>,
  };
});

const SENTENCE =
  "This turns the debt into something you own, so net worth this month and in every past month rises by twice its balance.";

const submitted = (): Record<string, string> | undefined =>
  mocks.mockFetcherSubmit.mock.calls.at(-1)?.[0];

/** The text a field shows: its input's value. */
const shown = (field: HTMLElement): string | null =>
  field instanceof HTMLInputElement ? field.value : null;

beforeEach(() => {
  mocks.mockFetcherSubmit.mockReset();
});

const openEdit = async (type: string, balance: number) => {
  mocks.mockUseLoaderData.mockReturnValue({
    accounts: [{ id: "a1", name: "My account", type, balance }],
  });
  const utils = customRender(<AddEditAccountsDialogBtn isEditAccount accountId="a1" />);
  await utils.user.click(utils.getByText("edit"));
  return utils;
};

describe("AddEditAccountsDialog type change (CH-4)", () => {
  test("says net worth rises when a loan becomes a saving", async () => {
    const { getByLabelText, queryByText, user } = await openEdit("Loan", -500);
    expect(queryByText(SENTENCE)).toBeNull();
    await user.selectOptions(getByLabelText("Account type"), "Saving");
    expect(queryByText(SENTENCE)).not.toBeNull();
  });

  test("says nothing when a debt becomes a current account (it stays overdrawn)", async () => {
    const { getByLabelText, queryByText, user } = await openEdit("Credit Card", -400);
    await user.selectOptions(getByLabelText("Account type"), "Current");
    expect(queryByText(SENTENCE)).toBeNull();
  });

  test("says nothing when something you own becomes a debt", async () => {
    const { getByLabelText, queryByText, user } = await openEdit("Saving", 800);
    await user.selectOptions(getByLabelText("Account type"), "Loan");
    expect(queryByText(SENTENCE)).toBeNull();
  });
});

describe("a current account converted from an Overdraft (OverdraftToCurrent1796930000000)", () => {
  test("edits as a current account below zero, with no Overdraft type offered", async () => {
    const { getByLabelText, queryByLabelText } = await openEdit("Current", -500);
    const select = getByLabelText("Account type");
    if (!(select instanceof HTMLSelectElement)) {
      throw new Error("Account type is not a select");
    }
    expect(select.value).toBe("Current");
    expect([...select.options].map((o) => o.value)).not.toContain("Overdraft");
    expect(shown(getByLabelText("Balance"))).toBe("-500");
    expect(getByLabelText("Arranged overdraft limit (optional)")).toBeInstanceOf(HTMLInputElement);
    expect(queryByLabelText("0% interest period ends (optional)")).toBeNull();
  });
});

describe("the shown balance follows the sign rule of the new type", () => {
  test("a card of 500 owed moved to Current shows -500 and keeps the stored -500", async () => {
    const { getByLabelText, getByText, user } = await openEdit("Credit Card", -500);
    expect(shown(getByLabelText("Amount owed"))).toBe("500");
    await user.selectOptions(getByLabelText("Account type"), "Current");
    expect(shown(getByLabelText("Balance"))).toBe("-500");
    // Unchanged, the stored -500 is kept: no balance is sent.
    await user.click(getByText("save"));
    expect(submitted()).toMatchObject({ type: "Current" });
    expect(submitted()).not.toHaveProperty("balance");
  });

  test("a card moved to Current and edited to -600 saves -600", async () => {
    const { getByLabelText, getByText, user } = await openEdit("Credit Card", -500);
    await user.selectOptions(getByLabelText("Account type"), "Current");
    fireEvent.change(getByLabelText("Balance"), { target: { value: "-600" } });
    await user.click(getByText("save"));
    expect(submitted()).toMatchObject({ type: "Current", balance: "-600" });
  });

  test("an overdrawn current account moved to Loan shows 500 owed, keeping the stored -500", async () => {
    const { getByLabelText, getByText, user } = await openEdit("Current", -500);
    await user.selectOptions(getByLabelText("Account type"), "Loan");
    expect(shown(getByLabelText("Amount owed"))).toBe("500");
    await user.click(getByText("save"));
    expect(submitted()).toMatchObject({ type: "Loan" });
    expect(submitted()).not.toHaveProperty("balance");
  });

  test("a loan moved to Saving keeps its shown amount, which turns positive (CH-4)", async () => {
    const { getByLabelText, getByText, user } = await openEdit("Loan", -500);
    await user.selectOptions(getByLabelText("Account type"), "Saving");
    expect(shown(getByLabelText("Balance"))).toBe("500");
    await user.click(getByText("save"));
    // The shown amount is unchanged, so no balance is sent: the server re-signs it positive.
    expect(submitted()).toMatchObject({ type: "Saving" });
    expect(submitted()).not.toHaveProperty("balance");
  });
});
