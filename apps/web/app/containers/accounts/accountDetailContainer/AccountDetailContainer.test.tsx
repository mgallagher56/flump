import type { RawAccount } from "@flump/finance-engine";
import { SECTION_OPEN_STORAGE_KEY } from "@repo/ui";
import { fireEvent, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeAll, beforeEach, vi } from "vite-plus/test";
import { fetchAddEditAccountsDialog } from "~/components/dialogs/addEditAccountsDialog/addEditAccountsDialogFile";
import { accountLinkState } from "~/features/accounts/accountWayBack";
import customRender from "~/testUtils/customRender";
import AccountDetailContainer, {
  accountCounts,
  balanceDateLine,
  ownerPageFor,
} from "./AccountDetailContainer";

/** A saved month as the loader passes it; imports can leave the value empty or missing. */
type LoaderDetail = {
  month: number;
  year: number;
  value?: number | string | null;
  source?: string;
  asOfDate?: string | null;
};

/** The loader data this page reads. */
type DetailLoaderData = {
  account: RawAccount | null;
  // The page defaults a missing list to none.
  accountDetails?: Array<LoaderDetail>;
  accounts?: Array<RawAccount>;
  basis?: { countProperty: boolean; countStudentLoan: boolean; countPension: boolean } | null;
  goals?: Array<{
    id: string;
    accountId: string;
    targetAmount: number | null;
    targetDate: string | null;
    label: string | null;
    createdAt: string;
    updatedAt: string;
  }>;
  sharedWithHousehold?: boolean;
};

/** A goal on the loan l1: a paid-off-by month unless an amount is given. */
const payoffGoal = (over: Partial<NonNullable<DetailLoaderData["goals"]>[number]>) => ({
  id: "g1",
  accountId: "l1",
  targetAmount: null,
  targetDate: "2030-12-01",
  label: null,
  createdAt: "2026-12-01T00:00:00.000Z",
  updatedAt: "2026-12-01T00:00:00.000Z",
  ...over,
});

const mocks = vi.hoisted(() => ({
  mockFetcherSubmit: vi.fn(),
  /** The last answer of every fetcher on the page; null until one is given. */
  fetcherAnswer: { data: null } as { data: unknown },
  locationState: null as unknown,
  mockUseRouteLoaderData: vi.fn(() => undefined as unknown),
  mockUseLoaderData: vi.fn((): DetailLoaderData => ({
    account: {
      id: "123456",
      name: "My current account",
      type: "CURRENT",
      balance: 1000,
    },
    accountDetails: [
      {
        month: 1,
        year: 2021,
        value: 1000,
      },
      {
        month: 2,
        year: 2021,
        value: 1000,
      },
      {
        month: 3,
        year: 2021,
        value: 1000,
      },
      {
        month: 4,
        year: 2021,
        value: 1000,
      },
      {
        month: 5,
        year: 2021,
        value: 1000,
      },
      {
        month: 6,
        year: 2021,
        value: 1000,
      },
      {
        month: 7,
        year: 2021,
        value: 1000,
      },
      {
        month: 8,
        year: 2021,
        value: 1000,
      },
      {
        month: 9,
        year: 2021,
        value: 1000,
      },
      {
        month: 10,
        year: 2021,
        value: 1000,
      },
      {
        month: 11,
        year: 2021,
        value: 1000,
      },
      {
        month: 12,
        year: 2021,
        value: 1000,
      },
      {
        month: 1,
        year: 2023,
        value: 1000,
      },
      {
        month: 2,
        year: 2023,
        value: 1000,
      },
      {
        month: 3,
        year: 2023,
        value: 1000,
      },
      {
        month: 4,
        year: 2023,
        value: 1000,
      },
      {
        month: 5,
        year: 2023,
        value: 1000,
      },
      {
        month: 6,
        year: 2023,
        value: 1000,
      },
      {
        month: 7,
        year: 2023,
        value: 1000,
      },
      {
        month: 8,
        year: 2023,
        value: 1000,
      },
      {
        month: 9,
        year: 2023,
        value: 1000,
      },
      {
        month: 10,
        year: 2023,
        value: 1000,
      },
      {
        month: 11,
        year: 2023,
        value: 1000,
      },
      {
        month: 12,
        year: 2023,
        value: 1000,
      },
    ],
  })),
}));

vi.mock("react-router", async () => {
  const actual = await vi.importActual<typeof import("react-router")>("react-router");
  return {
    ...actual,
    useLocation: () => ({ state: mocks.locationState }),
    useLoaderData: mocks.mockUseLoaderData,
    useRouteLoaderData: mocks.mockUseRouteLoaderData,
    useRevalidator: () => ({ revalidate: vi.fn() }),
    useFetcher: () => ({
      submit: mocks.mockFetcherSubmit,
      state: "idle",
      data: mocks.fetcherAnswer.data,
      Form: "form",
    }),
    useNavigate: () => vi.fn(),
    Link: ({ to, children, ...rest }: { to: string; children: React.ReactNode }) => (
      <a href={to} {...rest}>
        {children}
      </a>
    ),
  };
});

vi.mock("~/hooks/useFormatCurrency", () => ({
  useFormatCurrency: () => ({
    formatCurrency: (val: number) => `£${val?.toLocaleString()}`,
  }),
}));

beforeEach(() => {
  window.localStorage.removeItem(SECTION_OPEN_STORAGE_KEY);
});

beforeAll(async () => {
  await fetchAddEditAccountsDialog();
});

describe("<AccountDetailContainer />", () => {
  test("shows the account name, one hero balance and Edit", () => {
    const { getByRole, getByText, queryByRole } = customRender(<AccountDetailContainer />);
    expect(getByRole("heading", { level: 1, name: "My current account" })).toBeDefined();
    expect(getByText("Current balance")).toBeDefined();
    expect(queryByRole("heading", { name: "Your account" })).toBeNull();
    expect(getByRole("button", { name: /edit/i })).toBeDefined();
  });

  test("shows the chart with no tabs, and no owner link for a current account", () => {
    const { getByRole, queryByRole, queryByTestId } = customRender(<AccountDetailContainer />);
    expect(queryByRole("tab")).toBeNull();
    expect(getByRole("figure", { name: "My current account balance history" })).toBeDefined();
    expect(queryByTestId("account-owner-link")).toBeNull();
  });

  test("says the type once, among the account details", () => {
    mocks.mockUseLoaderData.mockReturnValueOnce({
      account: { id: "m1", name: "Residential mortgage", type: "Mortgage", balance: -180_000 },
      accountDetails: [],
    });
    const { getAllByText, getByRole, getByTestId } = customRender(<AccountDetailContainer />);
    expect(getAllByText("Mortgage", { exact: true })).toHaveLength(1);
    expect(getByRole("link", { name: "See your mortgage" }).getAttribute("href")).toBe(
      "/app/mortgage",
    );
    // The test id resolves (by id), so the current account's null query above proves absence.
    expect(getByTestId("account-owner-link").textContent).toBe("See your mortgage");
  });

  test("says a student loan is not counted under the default choices, and links to debts", () => {
    mocks.mockUseLoaderData.mockReturnValueOnce({
      account: { id: "s1", name: "Plan 2", type: "Student Loan", balance: -25_000 },
      accountDetails: [],
    });
    const { getByTestId, getByRole } = customRender(<AccountDetailContainer />);
    expect(getByTestId("hero-figure").textContent).toContain(
      "No monthly balances recorded yet. Not counted in your net worth.",
    );
    expect(getByRole("link", { name: "See your debts" }).getAttribute("href")).toBe("/app/debt");
  });

  test("says a child's money is not in net worth, not that a choice left it out", () => {
    mocks.mockUseLoaderData.mockReturnValueOnce({
      account: { id: "c1", name: "For Sam", type: "Saving", balance: 900, childMoney: true },
      accountDetails: [],
    });
    const { getByTestId } = customRender(<AccountDetailContainer />);
    const hero = getByTestId("hero-figure").textContent;
    expect(hero).toContain("This is a child's money, so it is not in your net worth.");
    expect(hero).not.toContain("Not counted");
  });

  test("says nothing about net worth when the account counts", () => {
    mocks.mockUseLoaderData.mockReturnValueOnce({
      account: { id: "s1", name: "Plan 2", type: "Student Loan", balance: -25_000 },
      accountDetails: [],
      basis: { countProperty: true, countStudentLoan: true, countPension: true },
    });
    const { queryByText } = customRender(<AccountDetailContainer />);
    expect(queryByText(/Not counted/)).toBeNull();
  });

  test("says nothing about net worth when the choices could not be read", () => {
    mocks.mockUseLoaderData.mockReturnValueOnce({
      account: { id: "s1", name: "Plan 2", type: "Student Loan", balance: -25_000 },
      accountDetails: [],
      basis: null,
    });
    const { getByTestId, queryByText } = customRender(<AccountDetailContainer />);
    expect(queryByText(/Not counted/)).toBeNull();
    expect(getByTestId("hero-figure").textContent).toContain("No monthly balances recorded yet");
  });

  test("leads back to the page whose list it was opened from", () => {
    mocks.locationState = accountLinkState("savings");
    try {
      const { getByRole } = customRender(<AccountDetailContainer />);
      expect(getByRole("link", { name: "Back to savings" }).getAttribute("href")).toBe(
        "/app/savings",
      );
    } finally {
      mocks.locationState = null;
    }
  });

  test("back to accounts is a real link", () => {
    const { getByRole } = customRender(<AccountDetailContainer />);
    expect(getByRole("link", { name: /back to accounts/i }).getAttribute("href")).toBe(
      "/app/accounts",
    );
  });
  test("history is read-only: no edit, save or add-year controls", () => {
    const { queryByText } = customRender(<AccountDetailContainer />);
    for (const label of ["save", "addPrevYear", "addNextYear", "addCurrentYear"]) {
      expect(queryByText(label)).toBeNull();
    }
    expect(mocks.mockFetcherSubmit).not.toHaveBeenCalled();
  });

  test("Edit opens with the saved rate and monthly payment (one field set, SD-8)", async () => {
    const original = mocks.mockUseLoaderData.getMockImplementation();
    mocks.mockUseLoaderData.mockReturnValue({
      account: {
        id: "d1",
        name: "Barclaycard",
        type: "Credit Card",
        balance: -1200,
        interestRate: 24.9,
        monthlyContribution: 40,
      },
      accountDetails: [],
    });
    try {
      const { getByRole, getByLabelText, user } = customRender(<AccountDetailContainer />);
      await user.click(getByRole("button", { name: /edit/i }));
      expect((getByLabelText("Interest rate (APR) (optional)") as HTMLInputElement).value).toBe(
        "24.9",
      );
      expect(
        (getByLabelText("Minimum payment each month (optional)") as HTMLInputElement).value,
      ).toBe("40");
    } finally {
      if (original) {
        mocks.mockUseLoaderData.mockImplementation(original);
      }
    }
  });

  test("shows a negative stored liability balance as a positive amount owed", () => {
    mocks.mockUseLoaderData.mockReturnValueOnce({
      account: { id: "d1", name: "Barclaycard", type: "Credit Card", balance: -1200 },
      accountDetails: [],
    });
    const { queryAllByText } = customRender(<AccountDetailContainer />);
    expect(queryAllByText("£1,200").length).toBeGreaterThan(0);
    expect(queryAllByText("£-1,200").length).toBe(0);
  });

  describe("paid-off-by month (owner, 18 Dec 2026)", () => {
    beforeEach(() => mocks.mockFetcherSubmit.mockClear());
    const loan = {
      id: "l1",
      name: "Car loan",
      type: "Loan",
      balance: -1200,
      interestRate: 0,
      monthlyContribution: 50,
    };

    test("sets a month on a loan as a goal with no amount", async () => {
      mocks.mockUseLoaderData.mockReturnValue({ account: loan, accountDetails: [], goals: [] });
      try {
        const { getByRole, getByLabelText } = customRender(<AccountDetailContainer />);
        await userEvent.click(getByRole("button", { name: "Set a month" }));
        await userEvent.selectOptions(getByLabelText("Month"), "March");
        await userEvent.selectOptions(getByLabelText("Year"), "2040");
        await userEvent.click(getByRole("button", { name: "Save month" }));
        expect(mocks.mockFetcherSubmit).toHaveBeenCalledWith(
          {
            intent: "create-goal",
            accountId: "l1",
            label: "",
            targetAmount: "",
            targetDate: "2040-03-01",
          },
          { method: "POST" },
        );
      } finally {
        mocks.mockUseLoaderData.mockReset();
      }
    });

    test("works out the saved month and keeps an older amount goal apart", () => {
      mocks.mockUseLoaderData.mockReturnValue({
        account: loan,
        accountDetails: [],
        goals: [payoffGoal({}), payoffGoal({ id: "g2", targetAmount: 600, targetDate: null })],
      });
      try {
        const { getByText, queryByRole } = customRender(<AccountDetailContainer />);
        expect(getByText("December 2030")).toBeTruthy();
        // The older goal stays in its own section with its amount.
        expect(getByText("Goal: £600 owed.")).toBeTruthy();
        expect(queryByRole("button", { name: "Set a month" })).toBeNull();
      } finally {
        mocks.mockUseLoaderData.mockReset();
      }
    });

    test("offers no month on a student loan", () => {
      mocks.mockUseLoaderData.mockReturnValue({
        account: { id: "s1", name: "Plan 2", type: "Student Loan", balance: -25_000 },
        accountDetails: [],
        goals: [],
      });
      try {
        const { queryByRole } = customRender(<AccountDetailContainer />);
        expect(queryByRole("button", { name: "Set a month" })).toBeNull();
      } finally {
        mocks.mockUseLoaderData.mockReset();
      }
    });
  });

  describe("quick balance update (E38 S2)", () => {
    beforeEach(() => mocks.mockFetcherSubmit.mockClear());

    test("posts the new balance to the route's update action, with no dialog", async () => {
      const { getByRole, queryByRole } = customRender(<AccountDetailContainer />);
      await userEvent.click(getByRole("button", { name: "Update balance" }));
      expect(queryByRole("dialog")).toBeNull();
      const field = getByRole("textbox", { name: "New balance" });
      await userEvent.clear(field);
      await userEvent.type(field, "750{Enter}");
      expect(mocks.mockFetcherSubmit).toHaveBeenCalledWith(
        { intent: "update", accountId: "123456", balance: "750" },
        { method: "POST" },
      );
    });

    test("sends a debt's amount owed as minus the figure, with the record's version", async () => {
      const original = mocks.mockUseLoaderData.getMockImplementation();
      mocks.mockUseLoaderData.mockImplementation(() => ({
        account: {
          id: "d1",
          name: "Barclaycard",
          type: "Credit Card",
          balance: -1200,
          updatedAt: "2026-11-01T10:00:00.000Z",
        },
        accountDetails: [],
      }));
      try {
        const { getByRole } = customRender(<AccountDetailContainer />);
        await userEvent.click(getByRole("button", { name: "Update amount owed" }));
        const field = getByRole("textbox", { name: "Amount owed now" });
        // Opens on the saved amount owed, shown positive: 1200.
        expect((field as HTMLInputElement).value).toBe("1,200");
        await userEvent.clear(field);
        await userEvent.type(field, "900{Enter}");
        // 900 owed is stored as -900.
        expect(mocks.mockFetcherSubmit).toHaveBeenCalledWith(
          expect.objectContaining({
            intent: "update",
            accountId: "d1",
            balance: "-900",
            version: "2026-11-01T10:00:00.000Z",
          }),
          { method: "POST" },
        );
      } finally {
        if (original) {
          mocks.mockUseLoaderData.mockImplementation(original);
        }
      }
    });
  });

  describe("hero balance", () => {
    beforeEach(() => {
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(new Date(2026, 10, 14));
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    test("shows the saved balance and names the month when the figure is not from this month", () => {
      mocks.mockUseLoaderData.mockReturnValueOnce({
        account: { id: "a1", name: "Easy saver", type: "Savings", balance: 1500 },
        accountDetails: [{ month: 10, year: 2026, value: 1000 }],
      });
      const { getByTestId, getByText } = customRender(<AccountDetailContainer />);
      expect(getByTestId("hero-figure").textContent).toContain("£1,500");
      expect(getByTestId("hero-figure").textContent).not.toContain("£1,000");
      expect(getByText("As of October")).toBeDefined();
    });

    test("shows the balance alone when it was recorded this month", () => {
      mocks.mockUseLoaderData.mockReturnValueOnce({
        account: { id: "a1", name: "Easy saver", type: "Savings", balance: 1100 },
        accountDetails: [
          { month: 9, year: 2026, value: 1000 },
          { month: 11, year: 2026, value: 1100 },
        ],
      });
      const { getByTestId } = customRender(<AccountDetailContainer />);
      const hero = getByTestId("hero-figure").textContent ?? "";
      expect(hero).toBe("Current balance£1,100");
      expect(hero).not.toMatch(/November|September|Up|%/);
    });

    test("says a calculated balance is calculated, naming its month", () => {
      mocks.mockUseLoaderData.mockReturnValueOnce({
        account: { id: "m1", name: "Home loan", type: "Mortgage", balance: -186_000 },
        accountDetails: [
          { month: 10, year: 2026, value: -186_500 },
          { month: 11, year: 2026, value: -186_000, source: "calculated" },
        ],
      });
      const { getByText } = customRender(<AccountDetailContainer />);
      expect(getByText("Calculated for November")).toBeDefined();
    });

    test("adds the year when the last recorded month is in an earlier year", () => {
      mocks.mockUseLoaderData.mockReturnValueOnce({
        account: { id: "a1", name: "Easy saver", type: "Savings", balance: 900 },
        accountDetails: [{ month: 12, year: 2025, value: 900 }],
      });
      const { getByText } = customRender(<AccountDetailContainer />);
      expect(getByText("As of December 2025")).toBeDefined();
    });

    test("says no balances are recorded when there are none", () => {
      mocks.mockUseLoaderData.mockReturnValueOnce({
        account: { id: "a1", name: "Easy saver", type: "Savings", balance: 1500 },
        accountDetails: [],
      });
      const { getByText } = customRender(<AccountDetailContainer />);
      expect(getByText("No monthly balances recorded yet")).toBeDefined();
    });

    test("keeps the not-counted sentence when the balance is otherwise alone", () => {
      mocks.mockUseLoaderData.mockReturnValueOnce({
        account: { id: "s1", name: "Plan 2", type: "Student Loan", balance: -25_000 },
        accountDetails: [{ month: 11, year: 2026, value: -25_000 }],
      });
      const { getByTestId } = customRender(<AccountDetailContainer />);
      expect(getByTestId("hero-figure").textContent).toContain("Not counted in your net worth.");
      expect(getByTestId("hero-figure").textContent).not.toMatch(/November|As of/);
    });

    test("defect C(e): after a future-dated import the hero figure and date line come from the same month", () => {
      mocks.mockUseLoaderData.mockReturnValueOnce({
        account: { id: "a1", name: "Easy saver", type: "Savings", balance: 2000 },
        accountDetails: [
          { month: 10, year: 2026, value: 1000 },
          { month: 12, year: 2026, value: 2000 },
        ],
      });
      const { getByTestId, getByText } = customRender(<AccountDetailContainer />);
      expect(getByTestId("hero-figure").textContent).toContain("£1,000");
      expect(getByTestId("hero-figure").textContent).not.toContain("£2,000");
      expect(getByText("As of October")).toBeDefined();
    });

    // The fake clock is 14 November 2026, so the current month is November 2026.
    const heroFor = (balance: number, accountDetails: Array<LoaderDetail>) => {
      mocks.mockUseLoaderData.mockReturnValueOnce({
        account: { id: "a1", name: "Easy saver", type: "Savings", balance },
        accountDetails,
      });
      return customRender(<AccountDetailContainer />);
    };

    test("dates the figure from the latest month when the months arrive out of order", () => {
      // Latest up to now, by hand: October 2026 (March 2026 and the 2025 months are earlier).
      const { getByText } = heroFor(1500, [
        { month: 3, year: 2026, value: 1 },
        { month: 10, year: 2026, value: 2 },
        { month: 12, year: 2025, value: 3 },
        { month: 9, year: 2026, value: 4 },
        { month: 5, year: 2025, value: 5 },
        { month: 1, year: 2026, value: 6 },
      ]);
      expect(getByText("As of October")).toBeDefined();
    });

    test("a January row next year counts as a future import", () => {
      // January 2027 is after November 2026, so the hero takes October's recorded 1,000, not
      // the saved 2,000 that the import left on the account.
      const { getByTestId, getByText } = heroFor(2000, [
        { month: 10, year: 2026, value: 1000 },
        { month: 1, year: 2027, value: 2000 },
      ]);
      expect(getByTestId("hero-figure").textContent).toContain("£1,000");
      expect(getByText("As of October")).toBeDefined();
    });

    test("a December row last year is not a future import", () => {
      // December 2025 is before November 2026: the hero keeps the saved balance.
      const { getByTestId, getByText } = heroFor(1500, [{ month: 12, year: 2025, value: 900 }]);
      expect(getByTestId("hero-figure").textContent).toContain("£1,500");
      expect(getByText("As of December 2025")).toBeDefined();
    });

    test("a row for this month is not a future import", () => {
      // November 2026 is the current month: the hero keeps the saved balance (D22).
      const { getByTestId } = heroFor(1500, [{ month: 11, year: 2026, value: 1100 }]);
      expect(getByTestId("hero-figure").textContent).toContain("£1,500");
    });

    test("with only a future row the hero keeps the saved balance and says nothing is recorded", () => {
      const { getByTestId, getByText } = heroFor(2000, [{ month: 12, year: 2026, value: 2000 }]);
      expect(getByTestId("hero-figure").textContent).toContain("£2,000");
      expect(getByText("No monthly balances recorded yet")).toBeDefined();
    });

    test("after a future import, a latest month with no value keeps the saved balance", () => {
      // October has no figure, so there is nothing to show from it: the saved 2,000 stays.
      const { getByTestId } = heroFor(2000, [
        { month: 10, year: 2026, value: null },
        { month: 12, year: 2026, value: 2000 },
      ]);
      expect(getByTestId("hero-figure").textContent).toContain("£2,000");
      expect(getByTestId("hero-figure").textContent).not.toContain("£0");
    });

    test("after a future import, a latest month with no value field keeps the saved balance", () => {
      const { getByTestId } = heroFor(2000, [
        { month: 10, year: 2026 },
        { month: 12, year: 2026, value: 2000 },
      ]);
      expect(getByTestId("hero-figure").textContent).toContain("£2,000");
    });

    test("January can be the latest month up to now", () => {
      // January 2026 is after December 2025 and before November 2026.
      const { getByText } = heroFor(1500, [
        { month: 12, year: 2025, value: 1 },
        { month: 1, year: 2026, value: 2 },
      ]);
      expect(getByText("As of January")).toBeDefined();
    });

    test("with no saved balance the hero shows the latest recorded month", () => {
      mocks.mockUseLoaderData.mockReturnValueOnce({
        account: { id: "a1", name: "Easy saver", type: "Savings", balance: null },
        // The loader returns this account's months only, without an account id on each.
        accountDetails: [{ month: 10, year: 2026, value: 1000 }],
      });
      const { getByTestId } = customRender(<AccountDetailContainer />);
      expect(getByTestId("hero-figure").textContent).toContain("£1,000");
    });

    test("an unknown account with past and future rows still says it cannot be found", () => {
      mocks.mockUseLoaderData.mockReturnValueOnce({
        account: null,
        accountDetails: [
          { month: 10, year: 2026, value: 1000 },
          { month: 12, year: 2026, value: 2000 },
        ],
      });
      const { getByText } = customRender(<AccountDetailContainer />);
      expect(getByText("We cannot find that account.")).toBeDefined();
    });

    test("an unknown account with a future row still says it cannot be found", () => {
      mocks.mockUseLoaderData.mockReturnValueOnce({
        account: null,
        accountDetails: [{ month: 12, year: 2026, value: 2000 }],
      });
      const { getByText } = customRender(<AccountDetailContainer />);
      expect(getByText("We cannot find that account.")).toBeDefined();
    });

    test("joins the date line and the not-counted sentence with one full stop each", () => {
      mocks.mockUseLoaderData.mockReturnValueOnce({
        account: { id: "s1", name: "Plan 2", type: "Student Loan", balance: -25_000 },
        accountDetails: [{ month: 10, year: 2026, value: -25_000 }],
      });
      const { getByText } = customRender(<AccountDetailContainer />);
      expect(getByText("As of October. Not counted in your net worth.")).toBeDefined();
    });
  });

  test("says what happened when the account cannot be found, with a way back", () => {
    mocks.mockUseLoaderData.mockReturnValueOnce({ account: null, accountDetails: [] });
    const { getByText, getByRole } = customRender(<AccountDetailContainer />);
    expect(getByText("We cannot find that account.")).toBeDefined();
    expect(getByRole("link", { name: /back to accounts/i })).toBeDefined();
  });
});

const fieldValue = (el: HTMLElement) => (el as HTMLInputElement).value;

const openEdit = async () => {
  const view = customRender(<AccountDetailContainer />);
  await view.user.click(view.getByRole("button", { name: /edit/i }));
  // Labels inside the dialog only: the hero also says "Amount owed".
  return { ...view, getByLabelText: within(view.getByRole("dialog")).getByLabelText };
};

describe("<AccountDetailContainer /> with changing loader data", () => {
  let original: ReturnType<typeof mocks.mockUseLoaderData.getMockImplementation>;
  beforeEach(() => {
    original = mocks.mockUseLoaderData.getMockImplementation();
    mocks.mockFetcherSubmit.mockClear();
  });
  afterEach(() => {
    if (original) {
      mocks.mockUseLoaderData.mockImplementation(original);
    }
  });
  const setLoaderData = (data: DetailLoaderData) =>
    mocks.mockUseLoaderData.mockImplementation(() => data);

  test("the hero follows the saved balance after a reload", async () => {
    setLoaderData({
      account: { id: "a1", name: "Easy saver", type: "Savings", balance: 1500 },
      accountDetails: [],
    });
    const view = customRender(<AccountDetailContainer />);
    expect(view.getByTestId("hero-figure").textContent).toContain("£1,500");
    setLoaderData({
      account: { id: "a1", name: "Easy saver", type: "Savings", balance: 1750 },
      accountDetails: [],
    });
    view.rerender(<AccountDetailContainer />);
    // The saved figure fades before it swaps (STYLE-GUIDE 11.1).
    await waitFor(() => expect(view.getByTestId("hero-figure").textContent).toContain("£1,750"));
  });

  test("loader data with no months says nothing is recorded", () => {
    setLoaderData({ account: { id: "a1", name: "Easy saver", type: "Savings", balance: 1500 } });
    const { getByTestId, getByText } = customRender(<AccountDetailContainer />);
    expect(getByTestId("hero-figure").textContent).toContain("£1,500");
    expect(getByText("No monthly balances recorded yet")).toBeDefined();
  });

  test("a subtype names the type under the account name", () => {
    setLoaderData({
      account: {
        id: "p1",
        name: "Flat",
        type: "Property",
        accountSubtype: "rental",
        balance: 200_000,
      },
      accountDetails: [],
    });
    const { getByText, queryByText } = customRender(<AccountDetailContainer />);
    expect(getByText("Rental property")).toBeDefined();
    expect(queryByText("rental", { exact: true })).toBeNull();
  });

  test("with no subtype the type's plain name is used, not the stored type", () => {
    setLoaderData({
      account: { id: "c1", name: "Barclaycard", type: "Credit Card", balance: -100 },
      accountDetails: [],
    });
    const { getByText, queryByText } = customRender(<AccountDetailContainer />);
    expect(getByText("Credit card")).toBeDefined();
    expect(queryByText("Credit Card", { exact: true })).toBeNull();
  });

  test("an unknown type is shown as stored", () => {
    setLoaderData({
      account: { id: "x1", name: "Box", type: "Collectables", balance: 100 },
      accountDetails: [],
    });
    const { getByText } = customRender(<AccountDetailContainer />);
    expect(getByText("Collectables")).toBeDefined();
  });

  test("a joint account's update field says the figure is the whole balance and gives the share", async () => {
    setLoaderData({
      account: {
        id: "a1",
        name: "Joint saver",
        type: "Savings",
        balance: 1000,
        ownership: "joint",
        sharePercent: 40,
      },
      accountDetails: [],
    });
    const { getByRole, getByText } = customRender(<AccountDetailContainer />);
    await userEvent.click(getByRole("button", { name: "Update balance" }));
    expect(getByText(/Your share is 40%/)).toBeDefined();
  });

  test("the update form is named after the account", async () => {
    setLoaderData({
      account: { id: "a1", name: "Easy saver", type: "Savings", balance: 1000 },
      accountDetails: [],
    });
    const { getByRole } = customRender(<AccountDetailContainer />);
    await userEvent.click(getByRole("button", { name: "Update balance" }));
    expect(getByRole("form", { name: /Easy saver$/ })).toBeDefined();
  });

  test("with no saved balance the update field opens empty", async () => {
    for (const account of [
      { id: "a1", name: "Easy saver", type: "Savings", balance: null },
      { id: "a1", name: "Easy saver", type: "Savings" },
    ]) {
      setLoaderData({ account, accountDetails: [] });
      const view = customRender(<AccountDetailContainer />);
      await userEvent.click(view.getByRole("button", { name: "Update balance" }));
      expect((view.getByRole("textbox", { name: "New balance" }) as HTMLInputElement).value).toBe(
        "",
      );
      view.unmount();
    }
  });

  test("a second Enter while the first save is on its way sends nothing more", async () => {
    setLoaderData({
      account: { id: "a1", name: "Easy saver", type: "Savings", balance: 1000 },
      accountDetails: [],
    });
    const { getByRole } = customRender(<AccountDetailContainer />);
    await userEvent.click(getByRole("button", { name: "Update balance" }));
    const field = getByRole("textbox", { name: "New balance" });
    await userEvent.clear(field);
    await userEvent.type(field, "750{Enter}");
    await userEvent.type(field, "{Enter}");
    expect(mocks.mockFetcherSubmit).toHaveBeenCalledTimes(1);
  });

  describe("Edit opens on the saved details", () => {
    // A date picker keeps its chosen date in a hidden input of the same name.
    const hiddenValue = (name: string) =>
      document.querySelector<HTMLInputElement>(`input[type="hidden"][name="${name}"]`)?.value;

    test("a joint mortgage opens the combined home form with its linked property (owner, 10 December 2026)", async () => {
      setLoaderData({
        account: {
          id: "m1",
          name: "Halifax",
          type: "Mortgage",
          accountSubtype: "residential_mortgage",
          balance: -180_000,
          repaymentType: "interest-only",
          termMonths: 230,
          fixedRateEndDate: "2027-03-31",
          linkedAccountId: "p1",
          ownership: "joint",
          sharePercent: 40,
        },
        accounts: [
          { id: "p1", name: "Flat", type: "Property", balance: 300_000 },
          { id: "m1", name: "Halifax", type: "Mortgage", balance: -180_000 },
        ],
        accountDetails: [],
      });
      const { getByLabelText, getAllByLabelText } = await openEdit();
      expect(fieldValue(getByLabelText("Name"))).toBe("Flat");
      expect(fieldValue(getByLabelText("Home or rental"))).toBe("home");
      expect(fieldValue(getByLabelText("What it is worth (optional)"))).toBe("300,000");
      expect(fieldValue(getByLabelText("Mortgage name"))).toBe("Halifax");
      expect(fieldValue(getByLabelText("Amount owed"))).toBe("180,000");
      expect(fieldValue(getByLabelText("How it is repaid (optional)"))).toBe("interest-only");
      // 230 months, by hand: 19 years (228 months) and 2 months.
      expect(fieldValue(getByLabelText("Years left (optional)"))).toBe("19");
      expect(fieldValue(getByLabelText("Months"))).toBe("2");
      expect(hiddenValue("fixedRateEndDate")).toBe("2027-03-31");
      // The property is sole and the mortgage joint at 40%: both are kept and shown (decision 14 B).
      expect(getAllByLabelText("Ownership").map(fieldValue)).toEqual(["sole", "joint"]);
      expect(fieldValue(getByLabelText("Your share"))).toBe("40");
    });

    test("with no saved balance the balance field opens empty", async () => {
      for (const account of [
        { id: "a1", name: "Easy saver", type: "Savings", balance: null },
        { id: "a1", name: "Easy saver", type: "Savings" },
      ]) {
        setLoaderData({ account, accountDetails: [] });
        const view = await openEdit();
        expect(fieldValue(view.getByLabelText("Balance"))).toBe("");
        view.unmount();
      }
    });

    test("a sole account opens as sole", async () => {
      mocks.mockUseRouteLoaderData.mockReturnValue({ userProfile: { partnerMode: true } });
      try {
        setLoaderData({
          account: { id: "a1", name: "Easy saver", type: "Savings", balance: 1000 },
          accountDetails: [],
        });
        const { getByLabelText } = await openEdit();
        expect(fieldValue(getByLabelText("Ownership"))).toBe("sole");
      } finally {
        mocks.mockUseRouteLoaderData.mockReturnValue(undefined);
      }
    });

    test("a credit card: credit limit and the 0% period end", async () => {
      setLoaderData({
        account: {
          id: "c1",
          name: "Barclaycard",
          type: "Credit Card",
          balance: -1200,
          creditLimit: 5000,
          promoZeroPercentUntil: "2027-06-30",
        },
        accountDetails: [],
      });
      const { getByLabelText } = await openEdit();
      expect(fieldValue(getByLabelText("Credit limit (optional)"))).toBe("5,000");
      expect(hiddenValue("promoZeroPercentUntil")).toBe("2027-06-30");
    });

    test("a student loan: its repayment plan", async () => {
      setLoaderData({
        account: {
          id: "s1",
          name: "SLC",
          type: "Student Loan",
          balance: -25_000,
          studentLoanPlan: "PLAN_2",
        },
        accountDetails: [],
      });
      const { getByLabelText } = await openEdit();
      expect(fieldValue(getByLabelText("Repayment plan"))).toBe("PLAN_2");
    });

    test("saving sends the change for this account", async () => {
      setLoaderData({
        account: { id: "a1", name: "Easy saver", type: "Savings", balance: 1000 },
        accountDetails: [],
      });
      const { getByLabelText, getAllByText, user } = await openEdit();
      const name = getByLabelText("Name");
      await user.clear(name);
      await user.type(name, "Rainy day");
      await user.click(getAllByText("Save")[0]);
      expect(mocks.mockFetcherSubmit).toHaveBeenCalledWith(
        expect.objectContaining({ intent: "update", accountId: "a1", name: "Rainy day" }),
        expect.anything(),
      );
    });
  });
});

describe("balanceDateLine", () => {
  const current = { month: 11, year: 2026 };
  test("names the month only when the figure is not from the current month", () => {
    expect(balanceDateLine({ current, latest: { month: 11, year: 2026 } })).toBeNull();
    expect(balanceDateLine({ current, latest: { month: 10, year: 2026 } })).toBe("As of October");
    expect(balanceDateLine({ current, latest: { month: 12, year: 2025 } })).toBe(
      "As of December 2025",
    );
    // The same month a year earlier is not the current month.
    expect(balanceDateLine({ current, latest: { month: 11, year: 2025 } })).toBe(
      "As of November 2025",
    );
  });
  test("says a calculated balance is calculated", () => {
    expect(
      balanceDateLine({ current, latest: { month: 11, year: 2026, source: "calculated" } }),
    ).toBe("Calculated for November");
    expect(
      balanceDateLine({ current, latest: { month: 10, year: 2026, source: "calculated" } }),
    ).toBe("Calculated for October");
  });
  test("says so when no monthly balance is recorded", () => {
    expect(balanceDateLine({ current, latest: null })).toBe("No monthly balances recorded yet");
  });
});

describe("accountCounts", () => {
  test("follows the net worth choices", () => {
    expect(accountCounts({ type: "Student Loan" }, undefined)).toBe(false);
    expect(
      accountCounts(
        { type: "Student Loan" },
        {
          countProperty: true,
          countStudentLoan: true,
          countPension: true,
        },
      ),
    ).toBe(true);
    expect(
      accountCounts(
        { type: "Mortgage" },
        {
          countProperty: false,
          countStudentLoan: false,
          countPension: true,
        },
      ),
    ).toBe(false);
    expect(
      accountCounts(
        { type: "Property" },
        {
          countProperty: false,
          countStudentLoan: false,
          countPension: true,
        },
      ),
    ).toBe(false);
    expect(accountCounts({ type: "Current" }, undefined)).toBe(true);
    expect(accountCounts({ type: "Student Loan" }, null)).toBeNull();
  });
});

describe("ownerPageFor", () => {
  test("links mortgages to the mortgage page and debts to the debts page", () => {
    expect(ownerPageFor("Mortgage")).toEqual({ to: "/app/mortgage", label: "See your mortgage" });
    for (const type of ["Loan", "Credit Card", "Student Loan"]) {
      expect(ownerPageFor(type)).toEqual({ to: "/app/debt", label: "See your debts" });
    }
    expect(ownerPageFor("Saving")).toBeNull();
    // No longer a type: saved Overdraft accounts became current accounts (10 December 2026).
    expect(ownerPageFor("Overdraft")).toBeNull();
  });
});

const shownAccount = (over: { balance?: number; closedOn?: string; connectionId?: string }) =>
  mocks.mockUseLoaderData.mockReturnValue({
    account: {
      id: "s1",
      name: "Holiday saver",
      type: "Saving",
      balance: 500,
      updatedAt: "2026-12-22T10:00:00.000Z",
      ...over,
    },
    accountDetails: [{ month: 10, year: 2026, value: 500 }],
    goals: [],
  });

describe("closing an account", () => {
  beforeEach(() => {
    mocks.mockFetcherSubmit.mockClear();
    mocks.fetcherAnswer.data = null;
  });
  afterEach(() => {
    mocks.fetcherAnswer.data = null;
  });

  test("an open account can be closed, at the version shown", async () => {
    shownAccount({});
    const { getByRole } = customRender(<AccountDetailContainer />);
    await userEvent.click(getByRole("button", { name: "Close account" }));
    await userEvent.click(
      within(getByRole("alertdialog")).getByRole("button", { name: "Close account" }),
    );
    expect(mocks.mockFetcherSubmit).toHaveBeenCalledTimes(1);
    expect(mocks.mockFetcherSubmit).toHaveBeenCalledWith(
      { intent: "close", accountId: "s1", version: "2026-12-22T10:00:00.000Z" },
      { method: "POST" },
    );
  });

  test("the question says that sharing with the household ends, when the account is shared", async () => {
    shownAccount({});
    const shown = mocks.mockUseLoaderData();
    mocks.mockUseLoaderData.mockReturnValue({ ...shown, sharedWithHousehold: true });
    const { getByRole } = customRender(<AccountDetailContainer />);
    await userEvent.click(getByRole("button", { name: "Close account" }));
    expect(getByRole("alertdialog").textContent).toContain(
      "It also stops being shared with your household",
    );
  });

  test("a closed account shows its saved details and history, and offers only reopening", async () => {
    shownAccount({ balance: 0, closedOn: "2026-12-22" });
    const { getByRole, getByText, queryByRole, getByTestId } = customRender(
      <AccountDetailContainer />,
    );
    expect(getByText(/Closed on 22 Dec 2026/)).toBeDefined();
    expect(queryByRole("button", { name: "Edit" })).toBeNull();
    expect(queryByRole("button", { name: "Update balance" })).toBeNull();
    expect(queryByRole("button", { name: "Close account" })).toBeNull();
    // An open savings account shows its goals (the test below); a closed one takes none.
    expect(queryByRole("heading", { name: "Your goals" })).toBeNull();
    expect(getByTestId("account-facts").textContent).toContain("TypeSavings");
    expect(getByTestId("account-balance-history")).toBeDefined();
    await userEvent.click(getByRole("button", { name: "Reopen account" }));
    expect(mocks.mockFetcherSubmit).toHaveBeenCalledWith(
      { intent: "reopen", accountId: "s1", version: "2026-12-22T10:00:00.000Z" },
      { method: "POST" },
    );
  });

  test("an open savings account shows its goals", () => {
    shownAccount({});
    const { getByRole } = customRender(<AccountDetailContainer />);
    expect(getByRole("heading", { name: "Your goals" })).toBeDefined();
  });

  test("after closing, focus is on the way back and it is said; after reopening, on the balance", async () => {
    shownAccount({});
    const { getByRole, getByText, rerender } = customRender(<AccountDetailContainer />);
    await userEvent.click(getByRole("button", { name: "Close account" }));
    await userEvent.click(
      within(getByRole("alertdialog")).getByRole("button", { name: "Close account" }),
    );
    mocks.fetcherAnswer.data = { success: true };
    shownAccount({ balance: 0, closedOn: "2026-12-22" });
    rerender(<AccountDetailContainer />);
    await waitFor(() =>
      expect(document.activeElement).toBe(getByRole("button", { name: "Reopen account" })),
    );
    await waitFor(() => expect(getByText("Account closed")).toBeDefined());

    await userEvent.click(getByRole("button", { name: "Reopen account" }));
    mocks.fetcherAnswer.data = { success: true };
    shownAccount({ balance: 0 });
    rerender(<AccountDetailContainer />);
    await waitFor(() =>
      expect(document.activeElement).toBe(getByRole("button", { name: "Update balance" })),
    );
    await waitFor(() => expect(getByText("Account reopened")).toBeDefined());
  });

  test("an account closed somewhere else moves no focus and says nothing", () => {
    shownAccount({});
    const { getByRole, queryByText, rerender } = customRender(<AccountDetailContainer />);
    shownAccount({ balance: 0, closedOn: "2026-12-22" });
    rerender(<AccountDetailContainer />);
    expect(getByRole("button", { name: "Reopen account" })).not.toBe(document.activeElement);
    expect(queryByText("Account closed")).toBeNull();
  });

  test("a bank-connected account is not offered closing, which the backend refuses", () => {
    shownAccount({ connectionId: "b1" });
    const { queryByRole } = customRender(<AccountDetailContainer />);
    expect(queryByRole("button", { name: "Close account" })).toBeNull();
  });
});
