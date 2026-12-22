import mockUser from "__mocks__/user";
import type { ReactNode } from "react";
import { vi } from "vite-plus/test";
import customRender from "~/testUtils/customRender";
import AddEditAccountsDialogBtn from "./AddEditAccountsDialog";

const mocks = vi.hoisted(() => ({
  mockUseLoaderData: vi.fn(),
  mockUseRevalidator: vi.fn(() => ({ revalidate: vi.fn() })),
  mockFetcherSubmit: vi.fn(),
}));

vi.mock("react-router", async () => {
  const actual = await vi.importActual<typeof import("react-router")>("react-router");
  return {
    ...actual,
    useLoaderData: mocks.mockUseLoaderData,
    useRevalidator: mocks.mockUseRevalidator,
    useFetcher: () => ({
      submit: mocks.mockFetcherSubmit,
      state: "idle",
      data: null,
      Form: "form",
    }),
    Form: ({ children }: { children: ReactNode }) => <form>{children}</form>,
    useSubmit: () => ({ onSubmit: vi.fn() }),
  };
});

describe("<AddAccountDialogBtn", () => {
  test("should render add account dialog when trigger button is clicked", async () => {
    mocks.mockUseLoaderData.mockReturnValue({ user: mockUser, bankConnectionsEnabled: true });
    const { baseElement, getByText, getAllByText, user } = customRender(
      <AddEditAccountsDialogBtn accountId="123456" />,
    );
    const triggerBtn = getByText("Add account");
    expect(triggerBtn).toBeDefined();
    await user.click(triggerBtn);

    const nameInput = getByText("Name");
    expect(nameInput).toBeDefined();
    const accountTypeInput = getByText("Account type");
    expect(accountTypeInput).toBeDefined();

    await user.type(nameInput, "Starling");

    // The account type keeps its default, so we just click the Confirm button
    // which triggers submitAction.
    const addAccountBtn = getAllByText("Add account")[2];
    expect(addAccountBtn).toBeDefined();
    await user.click(addAccountBtn);

    expect(mocks.mockFetcherSubmit).toHaveBeenCalled();
    const htmlString = baseElement.outerHTML.toString();
    const baseElementConstant = htmlString.replaceAll(/style="[^"]*"/g, "");
    expect(baseElementConstant).toMatchSnapshot();
  });

  test.each([true, false])(
    "is a single manual form with no bank tab when bank connection is %s (deferred)",
    async (bankConnectionsEnabled) => {
      mocks.mockUseLoaderData.mockReturnValue({ user: mockUser, bankConnectionsEnabled });
      const { queryByText, queryByRole, getByText, getByLabelText, user } = customRender(
        <AddEditAccountsDialogBtn />,
      );
      await user.click(getByText("Add account"));
      expect(queryByRole("tablist")).toBeNull();
      expect(queryByText("Connect a bank")).toBeNull();
      expect(queryByText(/access token/i)).toBeNull();
      expect(getByLabelText("Name")).toBeDefined();
      expect(getByLabelText("Balance")).toBeDefined();
    },
  );
});

describe("Add account fields", () => {
  test("have no placeholder repeating the label or a 0.00 balance, and every button is named", async () => {
    mocks.mockUseLoaderData.mockReturnValue({ user: mockUser });
    const { getByLabelText, getAllByRole, getByText, user } = customRender(
      <AddEditAccountsDialogBtn />,
    );
    await user.click(getByText("Add account"));
    expect(getByLabelText("Name").hasAttribute("placeholder")).toBe(false);
    expect(getByLabelText("Balance").hasAttribute("placeholder")).toBe(false);
    for (const button of getAllByRole("button")) {
      expect(button.textContent?.trim() || button.getAttribute("aria-label")).toBeTruthy();
    }
  });
});

describe("before hydration (#701)", () => {
  test("with fallbackHref the trigger is a real link, and a click opens the dialog in place", async () => {
    mocks.mockUseLoaderData.mockReturnValue({ user: mockUser });
    const { getByRole, user } = customRender(
      <AddEditAccountsDialogBtn fallbackHref="/app/accounts?add=1" variant="primary" />,
    );
    const link = getByRole("link", { name: "Add account" });
    expect(link.getAttribute("href")).toBe("/app/accounts?add=1");
    await user.click(link);
    expect(getByRole("dialog")).toBeDefined();
  });

  test("defaultOpen opens the dialog on first render (arrived through the link)", () => {
    mocks.mockUseLoaderData.mockReturnValue({ user: mockUser });
    const { getByRole } = customRender(
      <AddEditAccountsDialogBtn defaultOpen fallbackHref="/app/accounts?add=1" variant="primary" />,
    );
    expect(getByRole("dialog")).toBeDefined();
  });
});

// The mortgage's home value, its link select and its equity line moved to the combined home
// form (owner, 10 December 2026: "Two rows, one form"): AddEditAccountsDialog.home.test.tsx.
describe("the home value", () => {
  test("is not offered for other account types", async () => {
    mocks.mockUseLoaderData.mockReturnValue({ user: mockUser, accounts: [] });
    const { getByText, queryByLabelText, user } = customRender(<AddEditAccountsDialogBtn />);
    await user.click(getByText("Add account"));
    expect(queryByLabelText(/What it is worth/)).toBeNull();
  });
});
