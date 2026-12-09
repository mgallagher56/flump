import { SECTION_OPEN_STORAGE_KEY } from "@repo/ui";
import { fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import type { Mock } from "vite-plus/test";
import RetirementRoute from "./app.retirement";

/**
 * The Retirement route's own rules as web has them today, pinned before they move into the engine
 * (E12 S21 PR A): the saved budget rows read through `budgetEntryFromRow` (an amount saved as text,
 * a joint line at the person's share, a row with no id), the version sent with a save, and which
 * save message shows. After the move only the import lines may change, never an expected value.
 */

interface MockFetcher {
  state: string;
  data: unknown;
  submit: Mock<(form: FormData, options: { method: string }) => void>;
}

interface MockState {
  loader: object;
  fetcher: MockFetcher;
}

const state = vi.hoisted((): MockState => ({
  loader: {},
  fetcher: { state: "idle", data: undefined, submit: vi.fn() },
}));

vi.mock("react-router", () => ({
  useLoaderData: () => state.loader,
  useFetcher: () => state.fetcher,
  Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
}));
vi.mock("~/services/backend-client.server", () => ({
  backendFetch: vi.fn(),
  loadWorkspaceSnapshot: vi.fn(),
}));
vi.mock("~/services/route-error.server", () => ({
  actionErrorResponse: vi.fn(),
  throwRouteError: vi.fn(),
}));
vi.mock("~/utils/auth.server", () => ({
  getAuthSession: vi.fn(),
  requireAccessToken: vi.fn(),
}));

const PLAN = {
  id: "plan-1",
  retirementAge: 62,
  planToAge: 90,
  target: { kind: "budget", lineSettings: [] },
  housingOverride: null,
  statePensionAge: 67,
  statePensionAnnualForecastGbp: 11_000,
  statePensionQualifyingYears: null,
  growthRates: { lower: 0.02, middle: 0.05, higher: 0.08 },
  inflationRate: 0.02,
  cashSavingsNominalRate: null,
  realRentGrowthRate: 0,
  excludedAccountIds: [],
  createdAt: "2026-11-01T09:00:00.000Z",
  updatedAt: "2026-11-16T10:00:00.000Z",
};

const loaderWith = (updatedAt: string | null) => ({
  userProfile: { birthYear: 1970, housingStatus: "own_outright" },
  accounts: [{ id: "pen", name: "Pension", type: "Pension", balance: 200_000 }],
  accountDetails: [],
  budgetEntries: [
    { id: "row-food", category: "essentials", name: "Food", amount: "450.5" },
    {
      id: "row-energy",
      category: "bills",
      name: "Energy",
      amount: 200,
      ownership: "joint",
      sharePercent: 40,
    },
    { category: "lifestyle", name: "Cinema", amount: 30, frequency: "" },
  ],
  retirementPlan: { ...PLAN, updatedAt },
  etag: updatedAt ? `"${updatedAt}"` : null,
});

const lineText = () =>
  screen
    .getAllByTestId(/^retirement-budget-line-amount-/)
    .map((el) => `${el.id}: ${(el.textContent ?? "").replaceAll(/\s+/g, " ").trim()}`);

/** The status and alert lines that say something, in that order. */
const messages = (): Array<string> =>
  [...screen.queryAllByRole("status"), ...screen.queryAllByRole("alert")].flatMap((el) =>
    el.textContent ? [el.textContent] : [],
  );

/**
 * Renders the route with "Your plan details" open: once a plan makes an estimate they start closed
 * above the what-if (collapsible sections spec, choice E, 9 Dec 2026), and Save sits inside them.
 */
const renderRoute = () => {
  const result = render(<RetirementRoute />);
  const details = within(result.container).queryByRole("button", { name: "Your plan details" });
  if (details?.getAttribute("aria-expanded") === "false") {
    fireEvent.click(details);
  }
  return result;
};

beforeEach(() => {
  window.localStorage.removeItem(SECTION_OPEN_STORAGE_KEY);
  state.loader = loaderWith(PLAN.updatedAt);
  state.fetcher = { state: "idle", data: undefined, submit: vi.fn() };
});

describe("the Retirement route before the engine move", () => {
  it("reads each saved budget row as the planner counts it", () => {
    renderRoute();
    // £450.50 rounds to £451; 40% of £200 is £80; the row with no id takes its place, budget-2,
    // and an empty frequency reads as monthly.
    expect(lineText()).toEqual([
      "retirement-budget-line-amount-row-food: £451 / monthly",
      "retirement-budget-line-amount-row-energy: £80 / monthly, your 40% share",
      "retirement-budget-line-amount-budget-2: £30 / monthly",
    ]);
  });

  it("sends the plan with the saved version, and none for a first save", () => {
    renderRoute();
    fireEvent.click(screen.getByRole("button", { name: "Save plan" }));
    const sent = state.fetcher.submit.mock.calls[0]?.[0];
    expect(sent?.get("version")).toBe("2026-11-16T10:00:00.000Z");
    expect(JSON.parse(String(sent?.get("payload")))).toMatchObject({
      retirementAge: 62,
      planToAge: 90,
      statePensionAnnualForecastGbp: 11_000,
      target: {
        kind: "budget",
        lineSettings: [
          { budgetEntryId: "row-food", status: "continues" },
          { budgetEntryId: "row-energy", status: "continues" },
          { budgetEntryId: "budget-2", status: "continues" },
        ],
      },
    });
    expect(state.fetcher.submit.mock.calls[0]?.[1]).toEqual({ method: "post" });

    state.loader = loaderWith(null);
    state.fetcher.submit.mockClear();
    renderRoute();
    const latest = screen.getAllByRole("button", { name: "Save plan" }).at(-1);
    if (!latest) {
      throw new Error("no Save plan button");
    }
    fireEvent.click(latest);
    const firstSave = state.fetcher.submit.mock.calls[0]?.[0];
    expect(firstSave?.has("version")).toBe(false);
  });

  it("shows the saved line only when idle with a saved answer, and the error only when idle", () => {
    state.fetcher = { state: "idle", data: { ok: true, plan: PLAN }, submit: vi.fn() };
    const first = renderRoute();
    expect(messages()).toEqual(["Retirement plan saved."]);
    first.unmount();

    state.fetcher = { state: "submitting", data: { ok: true, plan: PLAN }, submit: vi.fn() };
    const second = renderRoute();
    expect(messages()).toEqual([]);
    expect(screen.getByRole("button", { name: "Saving..." })).toBeTruthy();
    second.unmount();

    state.fetcher = {
      state: "idle",
      data: { success: false, error: "That could not be saved." },
      submit: vi.fn(),
    };
    const third = renderRoute();
    expect(messages()).toEqual(["That could not be saved."]);
    third.unmount();

    state.fetcher = {
      state: "loading",
      data: { success: false, error: "That could not be saved." },
      submit: vi.fn(),
    };
    renderRoute();
    expect(messages()).toEqual([]);
  });
});
