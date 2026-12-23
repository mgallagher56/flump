import { SECTION_OPEN_STORAGE_KEY } from "@repo/ui";
import { fireEvent, screen } from "@testing-library/react";
import { vi } from "vite-plus/test";
import customRender from "~/testUtils/customRender";
import AccountDetails from "./AccountDetails";

const mocks = vi.hoisted(() => ({
  mockFetcherSubmit: vi.fn(),
  fetcherData: { current: null as unknown },
  account: { current: { id: "123456", name: "Monzo Current" } as Record<string, unknown> },
  mockAccountDetails: [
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
}));

vi.mock("react-router", async () => {
  const actual: Record<string, unknown> = await vi.importActual("react-router");
  return {
    ...actual,
    useLoaderData: () => ({
      accountDetails: mocks.mockAccountDetails,
      account: mocks.account.current,
    }),
    useRevalidator: () => ({ revalidate: vi.fn() }),
    useFetcher: () => ({
      submit: mocks.mockFetcherSubmit,
      state: "idle",
      data: mocks.fetcherData.current,
      Form: "form",
    }),
  };
});

vi.mock("~/hooks/useFormatCurrency", () => ({
  useFormatCurrency: () => ({
    formatCurrency: (val: number) => `£${val?.toLocaleString()}`,
  }),
}));

/** Opens the balance history: with months recorded it starts closed (collapsible sections spec). */
const openHistory = () => fireEvent.click(screen.getByRole("button", { name: "Balance history" }));

beforeEach(() => {
  window.localStorage.removeItem(SECTION_OPEN_STORAGE_KEY);
});

describe("<AccountDetails />", () => {
  test("starts closed to how many months are recorded, and opens to the chart", () => {
    const { getByRole, queryByRole } = customRender(<AccountDetails />);
    const toggle = getByRole("button", { name: "Balance history" });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(toggle.getAttribute("aria-describedby")).toBeTruthy();
    expect(
      document.getElementById(toggle.getAttribute("aria-describedby") ?? "")?.textContent,
    ).toBe(`${mocks.mockAccountDetails.length} months recorded`);
    expect(queryByRole("figure", { name: "Monzo Current balance history" })).toBeNull();
    openHistory();
    expect(getByRole("figure", { name: "Monzo Current balance history" })).toBeDefined();
  });

  test("shows one chart with its data table, and no tabs or year table", async () => {
    const { getByRole, queryByRole, user } = customRender(<AccountDetails />);
    openHistory();
    expect(queryByRole("tab")).toBeNull();
    expect(queryByRole("table", { name: "Balance by year" })).toBeNull();
    expect(getByRole("figure", { name: "Monzo Current balance history" })).toBeDefined();
    await user.click(getByRole("button", { name: "Show data" }));
    expect(getByRole("table", { name: "Monzo Current balance history by month" })).toBeDefined();
  });

  test("a closed account's months end the month it closed, and a year with none is carried", async () => {
    const saved = mocks.account.current;
    mocks.account.current = { ...saved, balance: 0, closedOn: "2023-12-20" };
    try {
      const { getByRole, getAllByRole, user } = customRender(<AccountDetails />);
      openHistory();
      await user.click(getByRole("button", { name: "Show data" }));
      expect(getByRole("table", { name: /balance history by month$/ }).textContent).toContain(
        "Carried forward",
      );
      // 2021 and 2023 are recorded, 2022 is not: 36 months and the header, none after the close.
      expect(getAllByRole("row")).toHaveLength(37);
      expect(getAllByRole("row").at(-1)?.textContent).toMatch(/^Dec(ember)? 2023/);
    } finally {
      mocks.account.current = saved;
    }
  });

  test("is read-only: no inputs, delete-year buttons or edit controls", () => {
    const { container, queryByTitle } = customRender(<AccountDetails />);
    expect(container.querySelector("input")).toBeNull();
    expect(queryByTitle("Delete 2023")).toBeNull();
    expect(mocks.mockFetcherSubmit).not.toHaveBeenCalled();
  });

  test("renders the empty state with the onboarding document picture and no corner orbs", () => {
    const saved = mocks.mockAccountDetails;
    mocks.mockAccountDetails = [];
    try {
      const { container } = customRender(<AccountDetails />);
      const svg = container.querySelector('svg[data-variant="document"]');
      expect(svg?.getAttribute("data-scene")).toBe("onboarding");
      expect(container.querySelectorAll("[data-orb-tone]")).toHaveLength(0);
    } finally {
      mocks.mockAccountDetails = saved;
    }
  });
});

describe("estimated return from recorded balances", () => {
  test("shows for an investment account, with its assumed return as a separate line", () => {
    mocks.account.current = {
      id: "123456",
      name: "Stocks and Shares ISA",
      type: "Investment",
      interestRate: 5,
      monthlyContribution: null,
    };
    try {
      const { getByRole, getByText } = customRender(<AccountDetails />);
      openHistory();
      const region = getByRole("region", {
        name: "Estimated return from your recorded balances",
      });
      // Every recorded month is £1,000 with nothing paid in: 0% each month, 0.0% overall.
      expect(region.textContent).toContain("Overall, a year on average");
      expect(region.textContent).toContain("0.0%");
      expect(region.textContent).toContain("Investment returns can go down as well as up.");
      // The assumption is outside the recorded block, never in its list.
      expect(region.textContent).not.toContain("you set for this account");
      expect(
        getByText("The estimated annual return you set for this account is 5%."),
      ).toBeDefined();
    } finally {
      mocks.account.current = { id: "123456", name: "Monzo Current" };
    }
  });

  test("does not show for other accounts", () => {
    const { queryByRole } = customRender(<AccountDetails />);
    openHistory();
    expect(
      queryByRole("region", { name: "Estimated return from your recorded balances" }),
    ).toBeNull();
  });
});

describe("sourceLabel (check-in sources, R2-5)", () => {
  test("names calculated and confirmed months, and leaves typed figures unlabelled", async () => {
    const { sourceLabel } = await import("./AccountDetails");
    expect(sourceLabel("calculated")).toBe("Calculated");
    expect(sourceLabel("confirmed")).toBe("Confirmed");
    expect(sourceLabel("manual")).toBeNull();
    expect(sourceLabel(undefined)).toBeNull();
  });
});
