import { ACCOUNTS } from "@flump/copy/accounts";
import { PageActionsProvider, ToastProvider, useRegisteredPageActions } from "@repo/ui";
import { expectPageRules } from "@repo/ui/testing";
import { act, fireEvent, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import mockAccounts from "__mocks__/accounts";
import type { ReactNode } from "react";
import { vi } from "vite-plus/test";
import {
  fetchAddEditAccountsDialog,
  fetchedAddEditAccountsDialog,
} from "~/components/dialogs/addEditAccountsDialog/addEditAccountsDialogFile";
import type { HouseholdPageViewData } from "~/features/household/household";
import { londonMonth } from "~/features/snapshot/snapshotModel";
import { RolloutFeaturesContext } from "~/hooks/useRolloutFeatures";
import customRender from "~/testUtils/customRender";
import { buildWorkspacePicture } from "~/utils/financialPicture";
import AccountsContainer from "./AccountsContainer";

/** Loader data as the loader returns it: the saved rows and the picture's net worth from them. */
/** The saved rows the loader reads, plus what it passes through untouched. */
type LoaderRows = Parameters<typeof buildWorkspacePicture>[0] & {
  bankConnections?: Array<object>;
  closedAccounts?: Array<object>;
  bankConnectionsEnabled?: boolean;
  latestCheckInMonth?: string | null;
  householdView?: HouseholdPageViewData | null;
};
const loaderData = (rows: LoaderRows) => ({
  ...rows,
  netWorth: buildWorkspacePicture(rows).netWorth,
});

/** What the last save on the page answered. */
const saved = vi.hoisted((): { answer: object | null } => ({ answer: null }));

const mocks = vi.hoisted(() => ({
  mockUseLoaderData: vi.fn(),
  mockUseRevalidator: vi.fn(() => ({ revalidate: vi.fn() })),
  // The root route's data: the saved profile that useSavedProfile reads.
  rootData: { value: undefined as { userProfile?: object } | undefined },
  searchParams: { value: "", params: new URLSearchParams(), setParams: () => {} },
}));

// The real files, whose arrival a test can hold back or fail.
vi.mock("~/components/dialogs/addEditAccountsDialog/addEditAccountsDialogFile", {
  spy: true,
});

vi.mock("react-router", async () => {
  const actual = await vi.importActual<typeof import("react-router")>("react-router");
  return {
    ...actual,
    useLoaderData: mocks.mockUseLoaderData,
    useRevalidator: mocks.mockUseRevalidator,
    useRouteLoaderData: (id: string) => (id === "root" ? mocks.rootData.value : undefined),

    Link: ({ to, children, ...rest }: { to: string; children: React.ReactNode }) => (
      <a href={to} {...rest}>
        {children}
      </a>
    ),
    useLocation: () => ({ search: "", pathname: "/app/accounts" }),
    // One object per value, as the real hook keeps it between renders (a new one each render
    // would re-run the page's search-parameter effect for ever).
    useSearchParams: () => {
      if (mocks.searchParams.params.toString() !== mocks.searchParams.value) {
        mocks.searchParams.params = new URLSearchParams(mocks.searchParams.value);
      }
      return [mocks.searchParams.params, mocks.searchParams.setParams];
    },
    Form: ({ children }: { children: ReactNode }) => <form>{children}</form>,
    useSubmit: () => ({ onSubmit: vi.fn() }),
    useFetcher: () => ({
      submit: vi.fn(),
      state: "idle",
      data: saved.answer,
      Form: "form",
    }),
  };
});

vi.mock("~/hooks/useFormatCurrency", () => ({
  useFormatCurrency: () => ({
    formatCurrency: (val: number) => `£${val?.toLocaleString()}`,
  }),
}));

const withParams = (value: string) => {
  mocks.searchParams.value = value;
  const setParams = vi.fn();
  mocks.searchParams.setParams = setParams;
  return setParams;
};

const oneAccount = () =>
  loaderData({
    accounts: [{ id: "a1", name: "Current", type: "Current", balance: 5000 }],
    accountDetails: [],
  });

const netWorthText = (container: HTMLElement) =>
  container.querySelector('[data-testid="accounts-net-worth"]')?.textContent ?? "";

/** Lists the page actions the page registered for the phone quick actions menu. */
const Registered = () => (
  <ul aria-label="Registered">
    {useRegisteredPageActions().map((a) => (
      <li key={a.id}>
        <button type="button" onClick={a.onSelect}>
          {`${a.label} (${a.quickAction})`}
        </button>
      </li>
    ))}
  </ul>
);

/** The page beside the phone menu's actions: a new element each time, so a rerender reads the loader. */
const pageWithActions = () => (
  <PageActionsProvider>
    <AccountsContainer />
    <Registered />
  </PageActionsProvider>
);

/** The page with somewhere for its short messages. */
const pageWithToasts = () => (
  <ToastProvider>
    <AccountsContainer />
  </ToastProvider>
);

/** One open and one closed account, with or without a household, as the next load returns them. */
const reloadedWith = (householdView: HouseholdPageViewData | null) =>
  mocks.mockUseLoaderData.mockReturnValue(
    loaderData({
      accounts: [{ id: "a1", name: "Current", type: "Current", balance: 5000 }],
      accountDetails: [],
      closedAccounts: [
        { id: "old", name: "Old saver", type: "Saving", balance: 0, closedOn: "2026-11-02" },
      ],
      householdView,
    }),
  );

// The form's file is here already, as it is soon after the page has drawn.
beforeAll(async () => {
  await fetchAddEditAccountsDialog();
});

describe("<AccountsContainer />", () => {
  test("with only closed accounts, says none is open and leads to the history", () => {
    mocks.mockUseLoaderData.mockReturnValue(
      loaderData({
        accounts: [],
        closedAccounts: [
          { id: "old", name: "Old saver", type: "Saving", balance: 0, closedOn: "2026-11-02" },
        ],
      }),
    );
    const { getByRole, getByText, queryByText } = customRender(<AccountsContainer />);
    expect(getByText("No open accounts")).toBeDefined();
    expect(queryByText("No accounts yet")).toBeNull();
    expect(getByRole("link", { name: "See how it has changed" }).getAttribute("href")).toBe(
      "/app/accounts/history",
    );
  });

  test("reopening the last closed account is still said once its section has gone", async () => {
    reloadedWith(null);
    const { findByRole, findAllByText, queryByTestId, rerender } = customRender(pageWithToasts());
    await userEvent.click(await findByRole("button", { name: "Closed accounts" }));
    await userEvent.click(await findByRole("button", { name: "Reopen Old saver" }));
    saved.answer = { success: true };
    mocks.mockUseLoaderData.mockReturnValue(
      loaderData({
        accounts: [
          { id: "a1", name: "Current", type: "Current", balance: 5000 },
          { id: "old", name: "Old saver", type: "Saving", balance: 0 },
        ],
        accountDetails: [],
        closedAccounts: [],
      }),
    );
    rerender(pageWithToasts());
    saved.answer = null;
    expect(await findAllByText("Old saver reopened")).not.toHaveLength(0);
    expect(queryByTestId("accounts-closed")).toBeNull();
  });

  test("shows an empty state with one primary add button when no accounts exist", () => {
    mocks.mockUseLoaderData.mockReturnValue(loaderData({ accounts: [] }));
    const { getByText, container } = customRender(<AccountsContainer />);
    expect(getByText("No accounts yet")).toBeDefined();
    expectPageRules(container, { maxFigures: 0 });
    expect(container.querySelectorAll('[data-variant="primary"]').length).toBe(1);
  });

  test("first view: h1, one primary button, two groups and net worth once as the one hero", () => {
    mocks.mockUseLoaderData.mockReturnValue(
      loaderData({
        accounts: [
          { id: "a1", name: "Monzo", type: "Current", balance: 5000 },
          { id: "i1", name: "Stocks and shares ISA", type: "Investment", balance: 12_000 },
          { id: "h1", name: "Home (your estimate)", type: "Property", balance: 250_000 },
          { id: "m1", name: "Nationwide", type: "Mortgage", balance: -180_000 },
        ],
        accountDetails: [],
      }),
    );
    const { container, getByRole, getAllByText, queryByText } = customRender(<AccountsContainer />);
    expect(getByRole("heading", { level: 1, name: "Your accounts" })).toBeDefined();
    expect(getByRole("heading", { level: 2, name: "What you own" })).toBeDefined();
    expect(getByRole("heading", { level: 2, name: "What you owe" })).toBeDefined();
    expect(getByRole("list", { name: "What you own" }).textContent).toContain(
      "Home (your estimate)",
    );
    expect(getAllByText("Net worth")).toHaveLength(1);
    expect(container.querySelectorAll('[data-tone="hero"]')).toHaveLength(1);
    expect(container.querySelector('[data-testid="accounts-net-worth"]')?.textContent).toContain(
      "£87,000",
    );
    // Two totals and net worth, plus one balance per account row (four here).
    expectPageRules(container, { maxFigures: 7, maxNotSet: 0, projectionNotices: 0 });
    for (const gone of [
      "Where you stand",
      "Where your assets sit",
      "ISA allowance",
      "Assets",
      "Liabilities",
    ]) {
      expect(queryByText(gone)).toBeNull();
    }
    expect(getByRole("link", { name: "See your ISA allowance" })).toBeDefined();
  });

  test("?add=property opens a home prefilled with the unlinked mortgage's share (JO-6)", () => {
    mocks.searchParams.value = "add=property";
    mocks.mockUseLoaderData.mockReturnValue(
      loaderData({
        accounts: [
          { id: "a1", name: "Monzo", type: "Current", balance: 5000 },
          {
            id: "m1",
            name: "Nationwide",
            type: "Mortgage",
            balance: -180_000,
            ownership: "joint",
            sharePercent: 40,
          },
        ],
        accountDetails: [],
      }),
    );
    try {
      const { getByRole, getByLabelText } = customRender(<AccountsContainer />);
      expect(getByRole("dialog")).toBeDefined();
      expect((getByLabelText("Name") as HTMLInputElement).value).toBe("Home (your estimate)");
      expect((getByLabelText("Account type") as HTMLSelectElement).value).toBe("Property");
      expect((getByLabelText("Home or rental") as HTMLSelectElement).value).toBe("home");
      expect((getByLabelText("Ownership") as HTMLSelectElement).value).toBe("joint");
      expect((getByLabelText("Your share") as HTMLInputElement).value).toBe("40");
    } finally {
      mocks.searchParams.value = "";
    }
  });

  test.each([
    { partnerMode: true, shown: true },
    { partnerMode: false, shown: false },
  ])(
    "reads partner mode from the saved profile for the add dialog (partnerMode $partnerMode)",
    ({ partnerMode, shown }) => {
      mocks.searchParams.value = "add=1";
      mocks.rootData.value = { userProfile: { partnerMode } };
      mocks.mockUseLoaderData.mockReturnValue(
        loaderData({ accounts: [{ id: "a1", name: "Monzo", type: "Current", balance: 5000 }] }),
      );
      try {
        const { getByRole, queryByLabelText } = customRender(<AccountsContainer />);
        expect(getByRole("dialog")).toBeDefined();
        expect(queryByLabelText("Ownership") !== null).toBe(shown);
      } finally {
        mocks.searchParams.value = "";
        mocks.rootData.value = undefined;
      }
    },
  );

  test("should open modal to add an account", async () => {
    mocks.mockUseLoaderData.mockReturnValue(loaderData({ accounts: mockAccounts }));
    const { getAllByText } = customRender(<AccountsContainer />);
    const addAccountModalBtn = getAllByText("Add account")[0];
    expect(addAccountModalBtn).toBeDefined();
    fireEvent.click(addAccountModalBtn);
    await waitFor(() => {
      expect(getAllByText("Add account")[0]).toBeDefined();
    });
  });

  test("counts a negative stored liability as money owed, reducing net worth", () => {
    mocks.mockUseLoaderData.mockReturnValue(
      loaderData({
        accounts: [
          { id: "a1", name: "Current", type: "Current", balance: 5000 },
          { id: "d1", name: "Barclaycard", type: "Credit Card", balance: -1200 },
          { id: "d2", name: "Personal loan", type: "Loan", balance: -300 },
        ],
        accountDetails: [],
      }),
    );
    const { container } = customRender(<AccountsContainer />);
    const text = container.textContent ?? "";
    expect(text).toContain("£1,500");
    expect(netWorthText(container)).toContain("£3,500");
    expect(text).not.toContain("£-");
  });

  test("counts Property as an asset, not a liability", () => {
    mocks.mockUseLoaderData.mockReturnValue(
      loaderData({
        accounts: [
          { id: "a1", name: "Current", type: "Current", balance: 5000 },
          { id: "p1", name: "House", type: "Property", balance: 250_000 },
          { id: "m1", name: "Mortgage", type: "Mortgage", balance: -100_000 },
        ],
        accountDetails: [],
      }),
    );
    const { container } = customRender(<AccountsContainer />);
    expect(container.textContent).toContain("£255,000");
    expect(netWorthText(container)).toContain("£155,000");
  });

  test("counts Owed (money owed to the user) as something you own", () => {
    mocks.mockUseLoaderData.mockReturnValue(
      loaderData({
        accounts: [
          { id: "a1", name: "Current", type: "Current", balance: 5000 },
          { id: "w1", name: "John Smith", type: "Owed", balance: 500 },
          { id: "m1", name: "Card", type: "Credit Card", balance: -1000 },
        ],
        accountDetails: [],
      }),
    );
    const { container, getByRole } = customRender(<AccountsContainer />);
    expect(getByRole("list", { name: "What you own" }).textContent).toContain("John Smith");
    expect(container.textContent).toContain("£5,500");
    expect(netWorthText(container)).toContain("£4,500");
  });

  test("excludes a Student Loan from net worth and says so", () => {
    mocks.mockUseLoaderData.mockReturnValue(
      loaderData({
        accounts: [
          { id: "a1", name: "Current", type: "Current", balance: 5000 },
          { id: "s1", name: "SLC", type: "Student Loan", balance: -40_000 },
        ],
        accountDetails: [],
      }),
    );
    const { container, getByText, getByRole } = customRender(<AccountsContainer />);
    expect(getByText(/Repayments come out of your pay as you earn/)).toBeDefined();
    expect(netWorthText(container)).toContain("£5,000");
    expect(getByRole("list", { name: "Not counted in net worth" }).textContent).toContain("SLC");
  });

  test("never shows bank connections, even when bank sync is enabled (deferred)", () => {
    mocks.mockUseLoaderData.mockReturnValue(
      loaderData({
        accounts: [{ id: "a1", name: "Current", type: "Current", balance: 5000 }],
        bankConnections: [
          {
            id: "c1",
            institutionName: "Monzo Bank",
            status: "connected",
            lastSyncedAt: "2026-11-04T12:00:00Z",
            createdAt: "2026-01-01T00:00:00Z",
          },
        ],
        bankConnectionsEnabled: true,
      }),
    );
    const { queryByText } = customRender(<AccountsContainer />);
    expect(queryByText("Connected banks")).toBeNull();
    expect(queryByText("Monzo Bank")).toBeNull();
  });

  test("from md the check-in and Add account end the links row under net worth, not the header", () => {
    mocks.mockUseLoaderData.mockReturnValue(
      loaderData({
        accounts: [{ id: "a1", name: "Current", type: "Current", balance: 5000 }],
        accountDetails: [],
      }),
    );
    const { getByTestId, queryByText, container } = customRender(<AccountsContainer />);
    const checkIn = getByTestId("accounts-open-check-in");
    const add = getByTestId("add-account-link");
    expect(checkIn.textContent).toBe("Start monthly check-in");
    expect(checkIn.getAttribute("data-variant")).toBe("outline");
    expect(add.textContent).toBe("Add account");
    expect(add.getAttribute("data-variant")).toBe("primary");
    // In the links row after "See how it has changed", the check-in first: reading order.
    const history = getByTestId("accounts-view-history");
    expect(
      history.compareDocumentPosition(checkIn) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(checkIn.compareDocumentPosition(add) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(add.closest("header")).toBeNull();
    expect(add.closest("[data-shown-at]")?.getAttribute("data-shown-at")).toBe("md-up");
    expect(queryByText("View history")).toBeNull();
    // Below md the page draws no main button: the one primary is the section's, from md.
    const primaries = [...container.querySelectorAll('[data-variant="primary"]')].map((el) =>
      el.closest("[data-shown-at]")?.getAttribute("data-shown-at"),
    );
    expect(primaries).toEqual(["md-up"]);
  });

  test("the Add account button opens the one add dialog in place", async () => {
    mocks.mockUseLoaderData.mockReturnValue(oneAccount());
    const view = customRender(<AccountsContainer />);
    expect(view.queryByRole("dialog")).toBeNull();
    expect(fireEvent.click(view.getByTestId("add-account-link"))).toBe(false);
    await waitFor(() => expect(view.getAllByRole("dialog")).toHaveLength(1));
  });

  test("a link followed before the account form's file is here opens it when it arrives", async () => {
    const form = await fetchAddEditAccountsDialog();
    vi.mocked(fetchedAddEditAccountsDialog).mockReturnValueOnce(null);
    const arrivals: Array<() => void> = [];
    vi.mocked(fetchAddEditAccountsDialog).mockImplementation(
      async () =>
        await new Promise((resolve) => {
          arrivals.push(() => resolve(form));
        }),
    );
    mocks.searchParams.value = "add=property";
    mocks.mockUseLoaderData.mockReturnValue(oneAccount());
    const view = customRender(<AccountsContainer />);
    expect(view.queryByRole("dialog")).toBeNull();
    await act(async () => {
      for (const arrive of arrivals) {
        arrive();
      }
    });
    expect(view.getAllByRole("dialog")).toHaveLength(1);
    expect(view.getByLabelText("Account type")).toHaveProperty("value", "Property");
    mocks.searchParams.value = "";
    vi.mocked(fetchAddEditAccountsDialog).mockReset();
  });

  test("says so when the account form cannot be fetched, and opens it on the next press", async () => {
    const form = await fetchAddEditAccountsDialog();
    vi.mocked(fetchedAddEditAccountsDialog).mockReturnValueOnce(null);
    vi.mocked(fetchAddEditAccountsDialog)
      .mockRejectedValueOnce(new Error("offline"))
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce(form);
    mocks.searchParams.value = "add=property";
    mocks.mockUseLoaderData.mockReturnValue(oneAccount());
    const view = customRender(<AccountsContainer />);
    expect((await view.findByRole("alert")).textContent).toContain(ACCOUNTS.formNotOpened);
    expect(view.queryByRole("dialog")).toBeNull();
    fireEvent.click(view.getByTestId("add-account-link"));
    expect(view.queryByText(ACCOUNTS.formNotOpened)).toBeNull();
    await act(async () => {});
    expect(view.getAllByRole("dialog")).toHaveLength(1);
    // The button's plain add, not the home the link that failed asked for.
    expect(view.getByLabelText("Name")).toHaveProperty("value", "");
    mocks.searchParams.value = "";
  });

  test("on a phone the actions go to the quick actions menu, standing for checkIn and addAccount", async () => {
    mocks.mockUseLoaderData.mockReturnValue(oneAccount());
    const view = customRender(
      <PageActionsProvider>
        <AccountsContainer />
        <Registered />
      </PageActionsProvider>,
    );
    // No phone copies in the page any more: the header and the totals hold none.
    expect(view.queryByTestId("add-account-link-phone")).toBeNull();
    expect(view.queryByTestId("accounts-open-check-in-phone")).toBeNull();
    await waitFor(() =>
      expect(
        within(view.getByRole("list", { name: "Registered" }))
          .getAllByRole("listitem")
          .map((li) => li.textContent),
      ).toEqual(["Start monthly check-in (checkIn)", "Add account (addAccount)"]),
    );
    // Chosen from the menu, Add account opens the same dialog in place.
    fireEvent.click(view.getByRole("button", { name: "Add account (addAccount)" }));
    await waitFor(() => expect(view.getAllByRole("dialog")).toHaveLength(1));
  });

  describe("arrival parameters and the check-in", () => {
    afterEach(() => {
      mocks.searchParams.value = "";
      mocks.searchParams.setParams = () => {};
    });

    test("?add=1 opens a blank add dialog, then removes the parameter so a reload does not reopen", () => {
      const setParams = withParams("add=1&tab=x");
      mocks.mockUseLoaderData.mockReturnValue(oneAccount());
      const { getByRole, getByLabelText } = customRender(<AccountsContainer />);
      expect(getByRole("dialog")).toBeDefined();
      // A plain add: no home prefill.
      expect((getByLabelText("Name") as HTMLInputElement).value).toBe("");
      expect((getByLabelText("Account type") as HTMLSelectElement).value).not.toBe("Property");
      expect(setParams).toHaveBeenCalledTimes(1);
      const [next, options] = setParams.mock.calls[0] as [URLSearchParams, object];
      // Other parameters stay; only "add" and "checkIn" go.
      expect(next.toString()).toBe("tab=x");
      expect(options).toEqual({ replace: true, preventScrollReset: true });
    });

    test("any other add value opens nothing", () => {
      withParams("add=2");
      mocks.mockUseLoaderData.mockReturnValue(oneAccount());
      const { queryByRole } = customRender(<AccountsContainer />);
      expect(queryByRole("dialog")).toBeNull();
    });

    test("with no arrival parameter the address is left alone", () => {
      const setParams = withParams("tab=x");
      mocks.mockUseLoaderData.mockReturnValue(oneAccount());
      const { queryByRole } = customRender(<AccountsContainer />);
      expect(queryByRole("dialog")).toBeNull();
      expect(setParams).not.toHaveBeenCalled();
    });

    test("?checkIn=1 opens the check-in and removes the parameter", () => {
      const setParams = withParams("checkIn=1");
      mocks.mockUseLoaderData.mockReturnValue(oneAccount());
      const { getByRole } = customRender(<AccountsContainer />);
      expect(getByRole("dialog", { name: "Monthly check-in" })).toBeDefined();
      const [next] = setParams.mock.calls[0] as [URLSearchParams];
      expect(next.has("checkIn")).toBe(false);
    });

    test("a closed check-in is not offered, and its link opens nothing", () => {
      const setParams = withParams("checkIn=1");
      mocks.mockUseLoaderData.mockReturnValue(oneAccount());
      const { getByTestId, queryByRole, queryByTestId, getByRole } = customRender(
        <RolloutFeaturesContext value={["accountsList", "netWorthHistory"]}>
          {pageWithActions()}
        </RolloutFeaturesContext>,
      );
      expect(getByTestId("add-account-link")).toBeDefined();
      expect(queryByTestId("accounts-open-check-in")).toBeNull();
      expect(getByRole("list", { name: "Registered" }).textContent).not.toContain("check-in");
      expect(queryByRole("dialog")).toBeNull();
      expect(setParams.mock.calls[0]?.[0]).toEqual(new URLSearchParams());
    });

    test("Start monthly check-in opens the check-in in place, without following the link", () => {
      mocks.mockUseLoaderData.mockReturnValue(oneAccount());
      const { getByTestId, getByRole, queryByRole } = customRender(<AccountsContainer />);
      expect(queryByRole("dialog")).toBeNull();
      const link = getByTestId("accounts-open-check-in");
      const notPrevented = fireEvent.click(link);
      expect(notPrevented).toBe(false);
      expect(getByRole("dialog", { name: "Monthly check-in" })).toBeDefined();
    });

    test("closing the check-in returns focus to Start monthly check-in", async () => {
      withParams("checkIn=1");
      mocks.mockUseLoaderData.mockReturnValue(oneAccount());
      const { getByRole, getByTestId } = customRender(<AccountsContainer />);
      const dialog = getByRole("dialog", { name: "Monthly check-in" });
      fireEvent.keyDown(dialog, { key: "Escape" });
      await waitFor(() =>
        expect(document.activeElement).toBe(getByTestId("accounts-open-check-in")),
      );
    });

    test("a later ?add=property on the open page opens the add dialog prefilled as a home", async () => {
      mocks.mockUseLoaderData.mockReturnValue(oneAccount());
      const view = customRender(<AccountsContainer />);
      expect(view.queryByRole("dialog")).toBeNull();
      withParams("add=property");
      view.rerender(<AccountsContainer />);
      await waitFor(() => expect(view.getByRole("dialog")).toBeDefined());
      expect((view.getByLabelText("Name") as HTMLInputElement).value).toBe("Home (your estimate)");
      expect((view.getByLabelText("Account type") as HTMLSelectElement).value).toBe("Property");
    });

    test("a later ?add=1 after ?add=property leaves the home prefill behind", async () => {
      withParams("add=property");
      mocks.mockUseLoaderData.mockReturnValue(oneAccount());
      const view = customRender(<AccountsContainer />);
      expect((view.getByLabelText("Account type") as HTMLSelectElement).value).toBe("Property");
      fireEvent.keyDown(view.getByRole("dialog"), { key: "Escape" });
      await waitFor(() => expect(view.queryByRole("dialog")).toBeNull());
      withParams("add=1");
      view.rerender(<AccountsContainer />);
      fireEvent.click(view.getAllByText("Add account")[0]);
      await waitFor(() => expect(view.getByRole("dialog")).toBeDefined());
      expect((view.getByLabelText("Account type") as HTMLSelectElement).value).not.toBe("Property");
    });

    test("?add=1 followed while the page is open opens the add dialog", async () => {
      mocks.mockUseLoaderData.mockReturnValue(oneAccount());
      const view = customRender(<AccountsContainer />);
      expect(view.queryByRole("dialog")).toBeNull();
      const setParams = withParams("add=1");
      view.rerender(<AccountsContainer />);
      await waitFor(() => expect(view.getByRole("dialog")).toBeDefined());
      // A plain add, and the parameter dropped once (what it keeps is checked on arrival above).
      expect(view.getByLabelText("Name")).toHaveProperty("value", "");
      expect(setParams).toHaveBeenCalledTimes(1);
    });

    test("?add=1 followed on the open empty state opens the add dialog", async () => {
      mocks.mockUseLoaderData.mockReturnValue(loaderData({ accounts: [] }));
      const view = customRender(<AccountsContainer />);
      expect(view.queryByRole("dialog")).toBeNull();
      withParams("add=1");
      view.rerender(<AccountsContainer />);
      await waitFor(() => expect(view.getByRole("dialog")).toBeDefined());
      expect(view.getByLabelText("Name")).toBeDefined();
    });

    test("the empty state's Add account opens the dialog in place, without following the link", () => {
      mocks.mockUseLoaderData.mockReturnValue(loaderData({ accounts: [] }));
      const view = customRender(<AccountsContainer />);
      const link = view.getByTestId("add-account-link");
      expect(link.getAttribute("href")).toBe("/app/accounts?add=1");
      expect(fireEvent.click(link)).toBe(false);
      expect(view.getByRole("dialog")).toBeDefined();
    });

    test("adding the first account does not reopen the add dialog", async () => {
      mocks.mockUseLoaderData.mockReturnValue(loaderData({ accounts: [] }));
      const view = customRender(<AccountsContainer />);
      fireEvent.click(view.getByTestId("add-account-link"));
      fireEvent.keyDown(view.getByRole("dialog"), { key: "Escape" });
      await waitFor(() => expect(view.queryByRole("dialog")).toBeNull());
      mocks.mockUseLoaderData.mockReturnValue(oneAccount());
      view.rerender(<AccountsContainer />);
      expect(view.queryByRole("dialog")).toBeNull();
    });

    test("?checkIn=1 followed while the page is open opens the check-in", async () => {
      mocks.mockUseLoaderData.mockReturnValue(oneAccount());
      const view = customRender(<AccountsContainer />);
      expect(view.queryByRole("dialog")).toBeNull();
      withParams("checkIn=1");
      view.rerender(<AccountsContainer />);
      await waitFor(() =>
        expect(view.getByRole("dialog", { name: "Monthly check-in" })).toBeDefined(),
      );
    });

    test("?checkIn=1 with no accounts opens the check-in, which says to add an account first", () => {
      withParams("checkIn=1");
      mocks.mockUseLoaderData.mockReturnValue(loaderData({ accounts: [] }));
      const view = customRender(<AccountsContainer />);
      const dialog = view.getByRole("dialog", { name: "Monthly check-in" });
      expect(dialog.textContent).toContain("Add an account first");
    });

    test("the list follows new loader data after a reload", () => {
      mocks.mockUseLoaderData.mockReturnValue(oneAccount());
      const view = customRender(<AccountsContainer />);
      expect(view.getByRole("list", { name: "What you own" }).textContent).not.toContain("Savings");
      mocks.mockUseLoaderData.mockReturnValue(
        loaderData({
          accounts: [
            { id: "a1", name: "Current", type: "Current", balance: 5000 },
            { id: "s1", name: "Savings", type: "Savings", balance: 2000 },
          ],
          accountDetails: [],
        }),
      );
      view.rerender(<AccountsContainer />);
      expect(view.getByRole("list", { name: "What you own" }).textContent).toContain("Savings");
    });

    test("a newly added mortgage's share reaches the home prefill after a reload", async () => {
      mocks.mockUseLoaderData.mockReturnValue(oneAccount());
      const view = customRender(<AccountsContainer />);
      mocks.mockUseLoaderData.mockReturnValue(
        loaderData({
          accounts: [
            { id: "a1", name: "Current", type: "Current", balance: 5000 },
            {
              id: "m1",
              name: "Nationwide",
              type: "Mortgage",
              balance: -180_000,
              ownership: "joint",
              sharePercent: 40,
            },
          ],
          accountDetails: [],
        }),
      );
      view.rerender(<AccountsContainer />);
      withParams("add=property");
      view.rerender(<AccountsContainer />);
      await waitFor(() => expect(view.getByRole("dialog")).toBeDefined());
      expect((view.getByLabelText("Ownership") as HTMLSelectElement).value).toBe("joint");
    });

    test("loader data with no accounts key shows the empty state and no header actions", () => {
      mocks.mockUseLoaderData.mockReturnValue({ netWorth: null });
      const { getByText, queryByTestId } = customRender(<AccountsContainer />);
      expect(getByText("No accounts yet")).toBeDefined();
      expect(queryByTestId("accounts-open-check-in")).toBeNull();
    });

    describe("the month's summary", () => {
      const [year, month] = londonMonth().split("-").map(Number);
      // The month before the current one, worked by hand: January steps back to December.
      const previous =
        month === 1 ? `${year - 1}-12` : `${year}-${String(month - 1).padStart(2, "0")}`;
      const recordedThisMonth = (latestCheckInMonth: string | null) =>
        loaderData({
          accounts: [{ id: "a1", name: "Current", type: "Current", balance: 5000 }],
          accountDetails: [{ accountId: "a1", year, month, value: 5000 }],
          latestCheckInMonth,
        });

      test("opens on the summary when this month's check-in is finished", () => {
        withParams("checkIn=1");
        mocks.mockUseLoaderData.mockReturnValue(recordedThisMonth(londonMonth()));
        const { getByRole } = customRender(<AccountsContainer />);
        expect(getByRole("heading", { name: /is checked in\./ })).toBeDefined();
      });

      test("does not when the last finished check-in was an earlier month", () => {
        withParams("checkIn=1");
        mocks.mockUseLoaderData.mockReturnValue(recordedThisMonth(previous));
        const { queryByRole } = customRender(<AccountsContainer />);
        expect(queryByRole("heading", { name: /is checked in\./ })).toBeNull();
      });

      test("does not when no check-in was ever finished", () => {
        withParams("checkIn=1");
        mocks.mockUseLoaderData.mockReturnValue(recordedThisMonth(null));
        const { queryByRole } = customRender(<AccountsContainer />);
        expect(queryByRole("heading", { name: /is checked in\./ })).toBeNull();
      });
    });

    describe("Me / Household switch", () => {
      test("does not show the Me / Household switch when householdView is null", () => {
        mocks.mockUseLoaderData.mockReturnValue(
          loaderData({
            accounts: [{ id: "a1", name: "Current", type: "Current", balance: 5000 }],
            accountDetails: [],
            householdView: null,
          }),
        );
        const { queryByRole } = customRender(<AccountsContainer />);
        expect(queryByRole("tablist", { name: "Whose figures to show" })).toBeNull();
        expect(queryByRole("tab", { name: "Household" })).toBeNull();
      });

      test("goes back to Me, actions and closed accounts included, when a reload has no household", async () => {
        reloadedWith({ withName: "Sam", view: null });
        const { findByText, getByRole, queryByText, rerender } = customRender(pageWithActions());
        const registered = () =>
          within(getByRole("list", { name: "Registered" })).queryAllByRole("button");
        expect(await findByText("Old saver")).toBeDefined();
        await userEvent.click(getByRole("tab", { name: "Household" }));
        expect(registered()).toHaveLength(0);
        expect(queryByText("Old saver")).toBeNull();

        reloadedWith(null);
        rerender(pageWithActions());
        expect(registered()).toHaveLength(2);
        expect(await findByText("Old saver")).toBeDefined();
      });

      test("shows the Me / Household switch when householdView is given", () => {
        mocks.mockUseLoaderData.mockReturnValue(
          loaderData({
            accounts: [{ id: "a1", name: "Current", type: "Current", balance: 5000 }],
            accountDetails: [],
            householdView: { withName: "Sam", view: null },
          }),
        );
        const { getByRole } = customRender(<AccountsContainer />);
        const tablist = getByRole("tablist", { name: "Whose figures to show" });
        expect(within(tablist).getByRole("tab", { name: "Me" }).getAttribute("aria-selected")).toBe(
          "true",
        );
        expect(
          within(tablist).getByRole("tab", { name: "Household" }).getAttribute("aria-selected"),
        ).toBe("false");
      });
    });
  });
});
