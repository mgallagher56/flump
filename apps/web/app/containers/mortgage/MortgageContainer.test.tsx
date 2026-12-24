import type { FeatureKey } from "@flump/api-contract";
import { EDIT_MORTGAGE, FORM_CLOSED } from "@flump/copy/mortgage";
import { firstResidentialFigures, getCurrentUKTaxYear } from "@flump/finance-engine";
import type { RawAccount, RawAccountDetail, TaxRecord } from "@flump/finance-engine";
import { SECTION_OPEN_STORAGE_KEY, ToastProvider } from "@repo/ui";
import { countFigures, countNotSet, expectPageRules } from "@repo/ui/testing";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, vi } from "vite-plus/test";
import type { MockInstance } from "vite-plus/test";
import { SAVINGS_RANGES } from "~/components/charts/AccountLineChart/__fixtures__/accountLineChart";
import type { AccountLineChartRanges } from "~/components/charts/AccountLineChart/AccountLineChart";
import { RolloutFeaturesContext } from "~/hooks/useRolloutFeatures";
import { CountryContext } from "~/hooks/useUkRules";
import type { UserProfile } from "~/hooks/useUserProfile";
import {
  ACCOUNT_ID,
  accountWithDetailsFixture,
  contractFetch,
} from "~/test/fixtures/contractResponses";
import customRender from "~/testUtils/customRender";
import MortgageContainer from "./MortgageContainer";

// Each test starts from the sections' defaults, not one an earlier test opened.
beforeEach(() => localStorage.removeItem(SECTION_OPEN_STORAGE_KEY));

// Mock sub-components to keep container unit test focused
vi.mock("~/features/mortgage/components/MortgageTracker/MortgageTracker", () => ({
  MortgageTracker: () => <div id="mock-tracker">Mock Mortgage Tracker</div>,
}));

vi.mock("~/features/mortgage/components/OverpaymentSimulator/OverpaymentSimulator", () => ({
  // The range the pension comparison's amount shares, which that tool reads from here.
  OVERPAYMENT_RANGE: { min: 0, max: 10_000, bands: [{ upTo: 10_000, step: 20 }] },
  // The button stands in for the real overpayment slider, so the container's wiring is tested.
  OverpaymentSimulator: ({ onOverpaymentChange }: { onOverpaymentChange: (v: number) => void }) => (
    <div id="mock-simulator">
      Mock Overpayment Simulator
      <button onClick={() => onOverpaymentChange(100)} type="button">
        Mock overpay a hundred
      </button>
    </div>
  ),
}));

vi.mock("~/features/mortgage/components/OverpayVsSaveCompare/OverpayVsSaveCompare", () => ({
  OverpayVsSaveCompare: ({
    onOverpaymentChange,
    ukRules,
  }: {
    onOverpaymentChange: (v: number) => void;
    ukRules: boolean;
  }) => (
    <div id="mock-compare">
      Mock Overpay or save
      <span>{ukRules ? "Mock UK tax rates" : "Mock no UK tax rates"}</span>
      <button onClick={() => onOverpaymentChange(200)} type="button">
        Mock compare two hundred
      </button>
    </div>
  ),
}));

const withFeatures = (features: Array<FeatureKey> | null, country = "GB") => (
  <CountryContext.Provider value={country}>
    <RolloutFeaturesContext.Provider value={features}>
      <MortgageContainer />
    </RolloutFeaturesContext.Provider>
  </CountryContext.Provider>
);

/** The loader data this page reads; accounts and details are the shapes the finance engine takes. */
type LoaderData = {
  accounts: Array<RawAccount>;
  accountDetails: Array<RawAccountDetail>;
  userProfile?: Partial<UserProfile> & Partial<typeof OLD_BTL_PROFILE>;
  taxRecords?: Array<Omit<TaxRecord, "createdAt" | "updatedAt">>;
  balanceLines?: Record<string, AccountLineChartRanges>;
  /** The current London month, for the recorded balances section. */
  currentMonth?: string;
};

const account = (overrides: RawAccount = {}): RawAccount => ({
  id: "m1",
  name: "HSBC Fixed Mortgage",
  type: "Mortgage",
  balance: -135_400,
  ...overrides,
});

// Balance only: the partial state.
const defaultLoaderData = (): LoaderData => ({
  accounts: [account()],
  accountDetails: [{ accountId: "m1", month: 6, year: 2026, value: -135_400 }],
});

// Balance, rate, term and a home value: the complete state.
const loaded = (overrides: RawAccount = {}): LoaderData => ({
  accounts: [
    account({ interestRate: 4.5, termMonths: 240, ...overrides }),
    { id: "home", name: "Home", type: "Property", balance: 350_000 },
  ],
  accountDetails: [{ accountId: "m1", month: 6, year: 2026, value: -135_400 }],
  userProfile: {},
});

// Per-test loader data; a plain variable keeps it stable across re-renders and is reset below.
let loaderData: LoaderData = defaultLoaderData();
const mockNavigate = vi.fn();
const mockRevalidate = vi.fn();
let searchParams = new URLSearchParams();
// One setter for every render, as React Router's is, so an effect keyed on it runs once.
const mockSetSearchParams = vi.fn();
// The shared account form needs a data router; here it is a stub that shows what it was opened with.
vi.mock("~/components/dialogs/lazyAddEditAccountsDialog", () => ({
  LazyAddEditAccountsDialog: (props: {
    action?: string;
    initialType?: string;
    initialSubtype?: string;
  }) => (
    <div
      data-action={props.action}
      data-subtype={props.initialSubtype}
      data-testid="add-account-form"
      id="add-account-form"
      data-type={props.initialType}
    />
  ),
}));

vi.mock("react-router", async () => {
  const actual = await vi.importActual<typeof import("react-router")>("react-router");
  return {
    ...actual,
    useLoaderData: vi.fn(() => loaderData),
    useNavigate: () => mockNavigate,
    useRevalidator: () => ({ revalidate: mockRevalidate, state: "idle" }),
    // The root loader's profile (audit slice 8): the same saved profile this page's loader has.
    // The section intros are seen unless a test says otherwise (their own tests set introsSeen).
    useRouteLoaderData: () => ({
      userProfile: { introsSeen: ["mortgage", "landlord"], ...loaderData.userProfile },
    }),
    useSearchParams: () => [searchParams, mockSetSearchParams],
  };
});

const setApiEnv = () => {
  vi.stubGlobal("ENV", { VITE_API_URL: "http://api.test" });
};
type FetchSpy = MockInstance<typeof fetch>;
/** The interest rate in a sent body, or undefined when the body has none. */
const interestRateOf = (body: unknown): number | undefined =>
  typeof body === "object" &&
  body !== null &&
  "interestRate" in body &&
  typeof body.interestRate === "number"
    ? body.interestRate
    : undefined;
const patches = (fetchSpy: FetchSpy) =>
  fetchSpy.mock.calls.filter(([, init]) => init?.method === "PATCH");
/** The bodies of the profile saves, as sent. */
const profileBodies = (fetchSpy: FetchSpy) =>
  patches(fetchSpy)
    .filter(([url]) => String(url).endsWith("/user-profile"))
    .map(([, init]) => String(init?.body));
const okFetch = () => vi.spyOn(globalThis, "fetch").mockImplementation(contractFetch());

/** Radix tabs select on mouse down, not click. */
const selectTab = (name: string | RegExp) => fireEvent.mouseDown(screen.getByRole("tab", { name }));
/** The what-if zone starts closed below the saved figures; open it from its named button. */
const openZone = () =>
  fireEvent.click(screen.getByRole("button", { name: "Show estimate: overpay or a new rate" }));
/** A field in the edit dialog. */
const field = (label: RegExp) =>
  within(screen.getByRole("dialog")).getByLabelText(label) as HTMLInputElement;
/** Presses Edit and lets the form, which loads apart from the page, arrive. */
const openEdit = async () => {
  fireEvent.click(screen.getByRole("button", { name: /^Edit$/ }));
  await act(
    async () =>
      await import("~/features/mortgage/components/MortgageEditDialog/MortgageEditDialog"),
  );
};
const save = () => fireEvent.click(screen.getByRole("button", { name: /^Save$/ }));
const savedText = (container: HTMLElement) =>
  `${container.querySelector("#mortgage-saved")?.textContent ?? ""}|${
    container.querySelector("#mortgage-summary")?.textContent ?? ""
  }`;

/** Old buy-to-let profile figures: migrated into accounts, and never read for figures now. */
const OLD_BTL_PROFILE = {
  hasBuyToLet: true,
  buyToLetMortgageBalance: 999_999,
  buyToLetMortgageRate: 9,
  buyToLetMortgageType: "repayment",
  buyToLetPropertyValue: 111_111,
  buyToLetMonthlyRental: 1200,
  buyToLetCount: 4,
};

/** A buy-to-let mortgage linked to its rental property (system audit slice 4). */
const btlAccounts = (): Array<RawAccount> => [
  {
    id: "b1",
    name: "Flat 2 mortgage",
    type: "Mortgage",
    accountSubtype: "btl_mortgage",
    balance: -150_000,
    interestRate: 5,
    repaymentType: "interest-only",
    linkedAccountId: "r1",
    updatedAt: "2026-11-01T09:00:00.000Z",
  },
  { id: "r1", name: "Flat 2", type: "Property", accountSubtype: "rental", balance: 250_000 },
];

const property = (id: string, name: string, balance: number) => ({
  ...accountWithDetailsFixture,
  id,
  name,
  type: "Property",
  balance,
});

const noHome = (overrides: RawAccount = {}): LoaderData => ({
  accounts: [account({ interestRate: 4.5, termMonths: 240, ...overrides })],
  accountDetails: [{ accountId: "m1", month: 6, year: 2026, value: -135_400 }],
  userProfile: {},
});

const posts = (fetchSpy: FetchSpy) =>
  fetchSpy.mock.calls.filter(([, init]) => init?.method === "POST");

const ltvStrip = (container: HTMLElement) =>
  container.querySelector("#mortgage-saved")?.textContent ?? "";

describe("<MortgageContainer />", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    loaderData = defaultLoaderData();
    searchParams = new URLSearchParams();
    mockNavigate.mockReset();
  });

  describe("partial state: rate or term missing", () => {
    test("balance and rate: two plain figures, one prompt, no Not set and no scenario zone", () => {
      loaderData = { ...defaultLoaderData(), accounts: [account({ interestRate: 4.5 })] };
      const { container, queryByRole, getByRole } = customRender(<MortgageContainer />);
      expect(getByRole("heading", { level: 1, name: "Your mortgage" })).toBeDefined();
      expect(
        getByRole("heading", {
          name: "Add your years left to see when the term ends and what overpaying would change",
        }),
      ).toBeDefined();
      const prompt = container.querySelector("#mortgage-prompt") as HTMLElement;
      expect(prompt.textContent).toContain("£135,400");
      // Rates show as entered, never padded to "4.50%".
      expect(prompt.textContent).toContain("4.5%");
      expect(prompt.textContent).not.toContain("4.50%");
      expect(countFigures(container)).toBe(2);
      expect(countNotSet(container)).toBe(0);
      expect(queryByRole("region", { name: "Estimate a change" })).toBeNull();
      expect(container.querySelector("#mock-tracker")).toBeNull();
      expect(container.querySelector("[data-tone='hero']")).toBeNull();
      expectPageRules(container, { maxFigures: 2, maxNotSet: 0, projectionNotices: 0 });
    });

    test("balance only names both missing figures", () => {
      const { getByRole, queryByText } = customRender(<MortgageContainer />);
      expect(
        getByRole("heading", {
          name: "Add your interest rate and years left to see when the term ends and what overpaying would change",
        }),
      ).toBeDefined();
      expect(queryByText(/150,000/)).toBeNull();
    });

    test("a stored rate means only the term is asked for", () => {
      loaderData = { ...defaultLoaderData(), accounts: [account({ interestRate: 3.9 })] };
      const { getByText } = customRender(<MortgageContainer />);
      expect(getByText(/^Add your years left to see/)).toBeDefined();
    });

    test("the prompt button opens the edit dialog", async () => {
      const { findByRole, getByRole } = customRender(<MortgageContainer />);
      fireEvent.click(getByRole("button", { name: "Add mortgage details" }));
      expect(await findByRole("dialog", { name: "Edit your mortgage details" })).toBeDefined();
      expect(field(/^Interest rate/)).toBeDefined();
    });

    test("with no mortgage on record, the empty state does not assume one", () => {
      loaderData = { accounts: [], accountDetails: [] };
      const { getByRole, getByText, queryByText, container } = customRender(<MortgageContainer />);
      const empty = container.querySelector("#mortgage-empty") as HTMLElement;
      expect(empty).not.toBeNull();
      // No illustration in view: the page icon went with the redesign (G10, the orbs took its
      // place), and the empty state still draws none.
      expect(container.querySelector("#mortgage-empty-illustration")).toBeNull();
      expect(container.querySelectorAll("svg[data-scene]")).toHaveLength(0);
      expect(getByRole("heading", { name: "No mortgage added" })).toBeDefined();
      expect(
        getByText("If you have a mortgage, add it to see your payment and when the term ends."),
      ).toBeDefined();
      // No copy that assumes the reader owns a home or has a mortgage.
      expect(container.textContent).not.toMatch(/What you owe on your mortgage|payoff date/);
      expect(queryByText(/150,000/)).toBeNull();
      expect(countNotSet(container)).toBe(0);
      // Mortgage adds its own account in place (owner, 12 Dec 2026), saved by Accounts' action.
      fireEvent.click(getByRole("button", { name: "Add a mortgage" }));
      const form = screen.getByTestId("add-account-form");
      expect(form.getAttribute("data-type")).toBe("Mortgage");
      expect(form.getAttribute("data-subtype")).toBe("home");
      expect(form.getAttribute("data-action")).toBe("/app/accounts?index");
      expect(mockNavigate).not.toHaveBeenCalled();
    });

    test("details that say there is a mortgage but no account keep the factual empty state", () => {
      loaderData = { accounts: [], accountDetails: [], userProfile: { hasMortgage: true } };
      const { getByRole, getByText, getAllByRole, container } = customRender(<MortgageContainer />);
      expect(container.querySelector("#mortgage-empty")).not.toBeNull();
      expect(getByRole("heading", { name: "No mortgage account added" })).toBeDefined();
      expect(getByText(/Your details say you have a mortgage/)).toBeDefined();
      expect(getAllByRole("button", { name: "Add mortgage account" })).toHaveLength(1);
    });

    test("uses the stored account term (months) as years", async () => {
      loaderData = { ...defaultLoaderData(), accounts: [account({ termMonths: 240 })] };
      const { getByRole } = customRender(<MortgageContainer />);
      fireEvent.click(getByRole("button", { name: "Add mortgage details" }));
      await screen.findByRole("dialog");
      expect(field(/^Years left/).value).toBe("20");
    });
  });

  describe("complete state", () => {
    test("loan to value's tip says how lenders use it, as a general fact", async () => {
      loaderData = loaded();
      const { getByRole } = customRender(<MortgageContainer />);
      fireEvent.click(getByRole("button", { name: "About Loan to value" }));
      expect(
        await screen.findByText(
          "Your mortgage balance divided by the home value you saved. Lenders often group mortgage rates into loan to value bands, and each lender sets its own.",
        ),
      ).toBeDefined();
    });

    test("hero is the saved balance when no payment is saved; a strip of three", () => {
      loaderData = loaded();
      const { container, getByText } = customRender(<MortgageContainer />);
      const heroes = container.querySelectorAll("[data-tone='hero']");
      expect(heroes).toHaveLength(1);
      const hero = heroes[0];
      // Ruling 7: the hero holds a saved fact only, never an estimate.
      expect(hero.textContent).toContain("Remaining balance");
      expect(hero.textContent).toContain("£135,400");
      expect(hero.textContent).not.toMatch(/Estimate|Monthly payment|paid off/i);
      const saved = container.querySelector("#mortgage-saved") as HTMLElement;
      // Ruling D2: the subline is a saved fact (the repayment type), never a term end month.
      expect(hero.textContent).toContain("Repayment mortgage");
      expect(hero.textContent).not.toMatch(/Term ends/);
      expect(saved.textContent).not.toMatch(/Paid off by|Sept/);
      expect(saved.textContent).toMatch(/Monthly payment.*£\d{3}Estimate/);
      expect(saved.querySelectorAll("[data-kpi-value]")).toHaveLength(3);
      expect(saved.textContent).toContain("4.5%");
      expect(saved.textContent).not.toContain("4.50%");
      expect(saved.textContent).toContain("Loan to value");
      expect(saved.textContent).toContain("38.7%");
      // The balance is the hero, so it is not repeated as a KPI.
      expect(saved.textContent?.match(/£135,400/g)).toHaveLength(1);
      expect(getByText("Your details")).toBeDefined();
    });

    test("a saved monthly payment is the hero, with the fixed rate end as its subline", () => {
      // The seeded homeowner: £186,000 at 4.5%, 218 months left, £1,250 a month saved.
      loaderData = {
        accounts: [
          account({
            balance: -186_000,
            interestRate: 4.5,
            termMonths: 218,
            monthlyContribution: 1250,
            fixedRateEndDate: "2099-07-01",
          }),
          { id: "home", name: "Home", type: "Property", balance: 310_000 },
        ],
        accountDetails: [],
        userProfile: {},
      };
      const { container, getByText } = customRender(<MortgageContainer />);
      const heroes = container.querySelectorAll("[data-tone='hero']");
      expect(heroes).toHaveLength(1);
      const hero = heroes[0];
      expect(hero.textContent).toContain("Monthly payment");
      expect(hero.textContent).toContain("£1,250");
      expect(hero.textContent).toContain("Fixed until Jul 2099");
      expect(hero.textContent).not.toMatch(/Term ends|Estimate|Paid off/i);
      const saved = container.querySelector("#mortgage-saved") as HTMLElement;
      expect(saved.querySelectorAll("[data-kpi-value]")).toHaveLength(3);
      expect(saved.textContent).toContain("Remaining balance");
      expect(saved.textContent).toContain("£186,000");
      // The rate KPI does not repeat the fix end.
      expect(saved.textContent?.match(/Fixed until/g)).toHaveLength(1);
      // Loan to value to at most 1 place, a trailing zero dropped.
      expect(saved.textContent).toContain("60%");
      expect(saved.textContent).not.toContain("60.0%");
      expect(saved.textContent).not.toMatch(/Estimate/);
      // "Your details" shows years left in years and months.
      expect(getByText("18 years 2 months")).toBeDefined();
      // The what-if zone is closed, so its notice is not on the page yet.
      expectPageRules(container, { maxNotSet: 0, projectionNotices: 1 });
      openZone();
      expectPageRules(container, { maxNotSet: 0, projectionNotices: 1 });
    });

    test("the rate change tool shows payments at the current rate and +/- 1 point", () => {
      loaderData = {
        accounts: [
          account({ interestRate: 4.5, termMonths: 218, monthlyContribution: 1250 }),
          { id: "home", name: "Home", type: "Property", balance: 350_000 },
        ],
        accountDetails: [],
        userProfile: {},
      };
      const { container } = customRender(<MortgageContainer />);
      openZone();
      selectTab("Rate change");
      const result = container.querySelector("#rate-change-result") as HTMLElement;
      const comparisons = container.querySelector("#rate-change-comparisons") as HTMLElement;
      expect(result.textContent).toContain("Payment at 4.5%");
      expect(comparisons.textContent).toContain("Payment at 5.5%, 1 point higher");
      expect(comparisons.textContent).toContain("Payment at 3.5%, 1 point lower");
    });

    test("page rules: one hero, one notice below the h1, one primary, first view within budget", () => {
      loaderData = loaded();
      const { container } = customRender(<MortgageContainer />);
      expectPageRules(container, { maxNotSet: 0, projectionNotices: 1 });
      openZone();
      expectPageRules(container, { maxNotSet: 0, projectionNotices: 1 });
      // "Your details" sits above the scenario zone.
      expect(countFigures(container.querySelector("#mortgage-saved") as HTMLElement)).toBe(4);
      const zone = container.querySelector("#mortgage-scenario") as HTMLElement;
      const summary = container.querySelector("#mortgage-summary") as HTMLElement;
      expect(summary.compareDocumentPosition(zone) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    test("the fixed rate end date is the hero subline", () => {
      loaderData = loaded({ fixedRateEndDate: "2099-10-01" });
      const { container } = customRender(<MortgageContainer />);
      const hero = container.querySelector("[data-tone='hero']") as HTMLElement;
      expect(hero.textContent).toContain("Fixed until Oct 2099");
      expect(
        container.querySelector("#mortgage-saved")?.textContent?.match(/Fixed until/g),
      ).toHaveLength(1);
    });

    test("an ended fixed rate reads as ended in the hero subline", () => {
      loaderData = loaded({ fixedRateEndDate: "2001-01-01" });
      const { container } = customRender(<MortgageContainer />);
      const hero = container.querySelector("[data-tone='hero']") as HTMLElement;
      expect(hero.textContent).toContain("Fixed rate has ended");
    });

    test("loan to value without a home value is one Not set with one action", async () => {
      loaderData = { ...loaded(), accounts: [account({ interestRate: 4.5, termMonths: 240 })] };
      const { container, getByRole, queryByRole } = customRender(<MortgageContainer />);
      expect(countNotSet(container)).toBe(1);
      expect(queryByRole("button", { name: "Show loan to value bands" })).toBeNull();
      // The mortgage's own form holds the home's value (owner, 12 Dec 2026), as for a rental.
      fireEvent.click(getByRole("button", { name: "Add your home's value" }));
      expect(await screen.findByLabelText("What your home is worth")).toBeDefined();
      expect(mockNavigate).not.toHaveBeenCalled();
    });

    test("loan to value keeps its tip while it is Not set", async () => {
      loaderData = { ...loaded(), accounts: [account({ interestRate: 4.5, termMonths: 240 })] };
      const { getByRole } = customRender(<MortgageContainer />);
      fireEvent.click(getByRole("button", { name: "About Loan to value" }));
      expect(
        await screen.findByText(/^Your mortgage balance divided by.*each lender sets its own\.$/),
      ).toBeDefined();
    });

    test("what the mortgage costs always shows, under its own heading, and there is no bands drawer", () => {
      loaderData = loaded();
      const { container, getByRole, queryByRole } = customRender(<MortgageContainer />);
      expect(getByRole("heading", { level: 2, name: "What your mortgage costs" })).toBeDefined();
      expect(container.querySelector("#mock-tracker")).not.toBeNull();
      // Loan to value stays as the KPI only.
      expect(queryByRole("button", { name: "Show loan to value bands" })).toBeNull();
      expect(container.querySelector("#ltv-milestones-heading")).toBeNull();
    });

    test("no separate housing cost card: the payment is in the strip", () => {
      loaderData = {
        ...loaded(),
        userProfile: { housingStatus: "mortgage", annualSalary: 50_000 },
      };
      const { queryByTestId } = customRender(<MortgageContainer />);
      expect(queryByTestId("housing-cost-card")).toBeNull();
    });

    test("the fix-end line reads the account's stored date as a plain fact", () => {
      const soon = new Date();
      soon.setUTCMonth(soon.getUTCMonth() + 3);
      loaderData = loaded({ fixedRateEndDate: soon.toISOString().slice(0, 10) });
      const { getByText, container } = customRender(<MortgageContainer />);
      expect(getByText(/Your fixed rate ends in [23] months\./)).toBeDefined();
      const line = container.querySelector("#mortgage-refinance-warning");
      expect(line?.textContent).not.toMatch(/worth comparing|usually raises|shock/i);
      fireEvent.click(screen.getByRole("button", { name: "Try a rate change" }));
      expect(screen.getByRole("tab", { name: "Rate change" }).getAttribute("aria-selected")).toBe(
        "true",
      );
    });
  });

  describe("scenario zone", () => {
    test("starts closed with a one-line summary and opens from the named button", () => {
      loaderData = loaded();
      customRender(<MortgageContainer />);
      expect(screen.getByText(/^Starting from your saved mortgage figures/)).toBeDefined();
      expect(screen.queryByRole("tablist", { name: "Mortgage change tools" })).toBeNull();
      const button = screen.getByRole("button", { name: "Show estimate: overpay or a new rate" });
      expect(button.getAttribute("aria-expanded")).toBe("false");
      fireEvent.click(button);
      expect(
        screen.getByRole("button", { name: "Hide estimate" }).getAttribute("aria-expanded"),
      ).toBe("true");
      expect(screen.getByRole("tablist", { name: "Mortgage change tools" })).toBeDefined();
    });

    test("three tools in one Tabs control, the first selected", () => {
      loaderData = loaded();
      const { container, getByRole } = customRender(<MortgageContainer />);
      openZone();
      expect(getByRole("region", { name: "Estimate a change" })).toBeDefined();
      expect(screen.queryByText("Illustration, not saved")).toBeNull();
      expect(getByRole("tablist", { name: "Mortgage change tools" })).toBeDefined();
      expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual([
        "Overpay",
        "Rate change",
        "Overpay or save",
      ]);
      const panelOf = (id: string) => container.querySelector(id)?.closest("[role='tabpanel']");
      expect(panelOf("#mock-simulator")?.hasAttribute("hidden")).toBe(false);
      expect(panelOf("#mock-compare")?.hasAttribute("hidden")).toBe(true);
      selectTab("Overpay or save");
      expect(panelOf("#mock-compare")?.hasAttribute("hidden")).toBe(false);
      expect(panelOf("#mock-simulator")?.hasAttribute("hidden")).toBe(true);
    });

    test("?tool= selects a what-if tool and scrolls to the zone", () => {
      const scrollIntoView = vi.fn();
      Element.prototype.scrollIntoView = scrollIntoView;
      loaderData = loaded();
      searchParams = new URLSearchParams("tool=overpay-vs-save");
      customRender(<MortgageContainer />);
      // The zone opens by itself for a ?tool= link.
      expect(
        screen.getByRole("button", { name: "Hide estimate" }).getAttribute("aria-expanded"),
      ).toBe("true");
      expect(
        screen.getByRole("tab", { name: "Overpay or save" }).getAttribute("aria-selected"),
      ).toBe("true");
      expect(scrollIntoView).toHaveBeenCalled();
    });

    test("an unknown ?tool= value is ignored", () => {
      loaderData = loaded();
      searchParams = new URLSearchParams("tool=nonsense");
      customRender(<MortgageContainer />);
      // An unknown value does not open the zone.
      expect(screen.queryByRole("tab", { name: "Overpay" })).toBeNull();
      openZone();
      expect(screen.getByRole("tab", { name: "Overpay" }).getAttribute("aria-selected")).toBe(
        "true",
      );
    });

    test("the one notice is the standard notice, with no ERC lead", () => {
      loaderData = loaded();
      const { container } = customRender(<MortgageContainer />);
      openZone();
      const notices = container.querySelectorAll("[data-notice='projection']");
      expect(notices).toHaveLength(1);
      expect(notices[0]?.textContent).not.toMatch(/fixed-rate deals|early repayment/);
    });

    test("starting figures sit behind Starting figures and start from the saved figures", () => {
      loaderData = loaded();
      const { getByRole, getByLabelText, queryByLabelText } = customRender(<MortgageContainer />);
      openZone();
      expect(queryByLabelText("Balance to try")).toBeNull();
      fireEvent.click(getByRole("button", { name: "Starting figures" }));
      expect((getByLabelText("Balance to try") as HTMLInputElement).value).toBe("135400");
      expect((getByLabelText("Rate to try") as HTMLInputElement).value).toBe("4.5");
      expect((getByLabelText("Years left to try") as HTMLInputElement).value).toBe("20");
    });

    test("changing any scenario input leaves the hero, strip and details unchanged", () => {
      loaderData = loaded();
      const fetchSpy = vi.spyOn(globalThis, "fetch");
      const { container, getAllByRole, getByRole } = customRender(<MortgageContainer />);
      openZone();
      fireEvent.click(getByRole("button", { name: "Starting figures" }));
      const before = savedText(container);
      const sliders = container.querySelectorAll("input[type='range']");
      expect(sliders.length).toBeGreaterThanOrEqual(3);
      for (const slider of Array.from(sliders)) {
        const input = slider as HTMLInputElement;
        fireEvent.change(input, { target: { value: String(Number(input.max) / 2) } });
      }
      expect(getAllByRole("button", { name: "Reset to saved figures" })).toHaveLength(1);
      expect(savedText(container)).toBe(before);
      expect(fetchSpy).not.toHaveBeenCalled();

      fireEvent.click(getByRole("button", { name: "Reset to saved figures" }));
      expect(savedText(container)).toBe(before);
    });

    test("scenario state never reaches the URL or browser storage", () => {
      loaderData = loaded();
      const setItem = vi.spyOn(Storage.prototype, "setItem");
      const { container, getByRole } = customRender(<MortgageContainer />);
      openZone();
      fireEvent.click(getByRole("button", { name: "Starting figures" }));
      const slider = container.querySelector("input[type='range']") as HTMLInputElement;
      fireEvent.change(slider, { target: { value: "500000" } });
      expect(setItem).not.toHaveBeenCalled();
      expect(window.location.search).toBe("");
    });

    test("the zone does not repeat the saved figures and reset is absent until a change", () => {
      loaderData = loaded();
      const { queryByText, queryByRole } = customRender(<MortgageContainer />);
      // The starting figures are the inputs under Starting figures, so no basis line repeats them.
      expect(queryByText(/Starting from your figures/)).toBeNull();
      expect(queryByRole("button", { name: "Reset to saved figures" })).toBeNull();
    });

    test("the rate change tool uses the fix date, and the zone has one Starting figures drawer", () => {
      loaderData = loaded({ fixedRateEndDate: "2099-10-01" });
      const { queryByText } = customRender(<MortgageContainer />);
      openZone();
      selectTab("Rate change");
      // No loan to value bands in the tool.
      expect(screen.getAllByRole("button", { name: "Starting figures" })).toHaveLength(1);
      expect(queryByText(/Next LTV band/)).toBeNull();
      expect(queryByText(/Fixed rate end date not set/)).toBeNull();
    });

    test("once the rate to try differs from the saved rate, the rate change tool drops the saved payment", () => {
      loaderData = {
        accounts: [
          account({ interestRate: 4.5, termMonths: 218, monthlyContribution: 1250 }),
          { id: "home", name: "Home", type: "Property", balance: 350_000 },
        ],
        accountDetails: [],
        userProfile: {},
      };
      const { container, getByRole, getByLabelText } = customRender(<MortgageContainer />);
      openZone();
      fireEvent.click(getByRole("button", { name: "Starting figures" }));
      fireEvent.change(getByLabelText("Rate to try"), { target: { value: "3" } });
      selectTab("Rate change");
      const result = container.querySelector("#rate-change-result") as HTMLElement;
      const comparisons = container.querySelector("#rate-change-comparisons") as HTMLElement;
      expect(result.textContent).toContain("Payment at 3%");
      expect(comparisons.textContent).toContain("Payment at 4%, 1 point higher");
      expect(comparisons.textContent).toContain("Payment at 2%, 1 point lower");
    });

    test("Edit in Your details opens the dialog with the saved values, not the scenario", async () => {
      loaderData = loaded();
      const { container, getByRole } = customRender(<MortgageContainer />);
      openZone();
      fireEvent.click(getByRole("button", { name: "Starting figures" }));
      const slider = container.querySelector("input[type='range']") as HTMLInputElement;
      fireEvent.change(slider, { target: { value: "500000" } });
      fireEvent.click(getByRole("button", { name: "Edit" }));
      await screen.findByRole("dialog");
      expect(field(/^Interest rate/).value).toMatch(/^4\.50?$/);
      expect(field(/^Years left/).value).toBe("20");
    });
  });

  describe("adding a mortgage in place (owner, 12 Dec 2026)", () => {
    test("Home's Add your mortgage (?add=1) opens the add form on Mortgage", () => {
      searchParams = new URLSearchParams("add=1");
      loaderData = { ...loaded(), accounts: [] };
      customRender(<MortgageContainer />);
      expect(screen.getByTestId("add-account-form").getAttribute("data-type")).toBe("Mortgage");
      expect(mockNavigate).not.toHaveBeenCalled();
    });
  });

  describe("the section intros", () => {
    test("Home and mortgage first, then Landlord and buy to let while the page holds it", async () => {
      const fetchSpy = okFetch();
      loaderData = {
        ...loaded(),
        accounts: [...loaded().accounts, ...btlAccounts()],
        userProfile: { introsSeen: [], enabledPages: ["accounts", "mortgage", "landlord"] },
      };
      customRender(<MortgageContainer />);
      expect(screen.getByRole("dialog", { name: "New to you: Home and mortgage" })).toBeDefined();
      fireEvent.click(screen.getByTestId("section-intro-close"));
      await waitFor(() =>
        expect(profileBodies(fetchSpy)).toEqual([JSON.stringify({ introsSeen: ["mortgage"] })]),
      );
      expect(
        screen.getByRole("dialog", { name: "New to you: Landlord and buy to let" }),
      ).toBeDefined();
      fireEvent.click(screen.getByTestId("section-intro-close"));
      await waitFor(() =>
        expect(profileBodies(fetchSpy).at(-1)).toBe(
          JSON.stringify({ introsSeen: ["mortgage", "landlord"] }),
        ),
      );
      expect(screen.queryByRole("dialog")).toBeNull();
    });

    test("no landlord intro with the switch off, even while the page holds buy to let", () => {
      loaderData = {
        ...loaded(),
        accounts: [...loaded().accounts, ...btlAccounts()],
        userProfile: { introsSeen: ["mortgage"], enabledPages: ["accounts", "mortgage"] },
      };
      customRender(<MortgageContainer />);
      expect(screen.queryByRole("dialog")).toBeNull();
    });

    test("the landlord intro shows with the switch on and no buy to let yet, and opens adding one", async () => {
      const fetchSpy = okFetch();
      loaderData = {
        ...loaded(),
        userProfile: { introsSeen: ["mortgage"], enabledPages: ["mortgage", "landlord"] },
      };
      customRender(<MortgageContainer />);
      expect(
        screen.getByRole("dialog", { name: "New to you: Landlord and buy to let" }),
      ).toBeDefined();
      fireEvent.click(screen.getByTestId("section-intro-action"));
      const form = screen.getByTestId("add-account-form");
      expect(form.getAttribute("data-type")).toBe("Mortgage");
      expect(form.getAttribute("data-subtype")).toBe("rental");
      // The page stays on the home it holds: no buy to let tab to land on yet.
      expect(screen.queryByRole("tablist", { name: "Property type" })).toBeNull();
      await waitFor(() =>
        expect(profileBodies(fetchSpy)).toEqual([
          JSON.stringify({ introsSeen: ["mortgage", "landlord"] }),
        ]),
      );
    });

    test("no landlord intro outside the UK, whatever switch was saved there", () => {
      loaderData = {
        ...loaded(),
        userProfile: { introsSeen: ["mortgage"], enabledPages: ["mortgage", "landlord"] },
      };
      customRender(
        <CountryContext.Provider value="IE">
          <MortgageContainer />
        </CountryContext.Provider>,
      );
      expect(screen.queryByRole("dialog")).toBeNull();
    });

    test("one sheet at a time: after the mortgage intro's action opens adding, the landlord intro waits", async () => {
      const fetchSpy = okFetch();
      loaderData = {
        ...loaded(),
        userProfile: { introsSeen: [], enabledPages: ["mortgage", "landlord"] },
      };
      customRender(<MortgageContainer />);
      expect(screen.getByRole("dialog", { name: "New to you: Home and mortgage" })).toBeDefined();
      fireEvent.click(screen.getByTestId("section-intro-action"));
      expect(screen.getByTestId("add-account-form").getAttribute("data-subtype")).toBe("home");
      expect(screen.queryByRole("dialog", { name: /New to you/ })).toBeNull();
      await waitFor(() =>
        expect(profileBodies(fetchSpy)).toEqual([JSON.stringify({ introsSeen: ["mortgage"] })]),
      );
    });
  });

  describe("residential and buy to let", () => {
    test("no tabs when the user has only a residential mortgage", () => {
      loaderData = loaded();
      customRender(<MortgageContainer />);
      expect(screen.queryByRole("tablist", { name: "Property type" })).toBeNull();
    });

    test("tabs under the h1 when the user has both, and buy to let reads its accounts", () => {
      loaderData = {
        ...loaded(),
        accounts: [...loaded().accounts, ...btlAccounts()],
        userProfile: OLD_BTL_PROFILE,
      };
      const { container, queryByText, getByText } = customRender(<MortgageContainer />);
      expect(screen.getByRole("tablist", { name: "Property type" })).toBeDefined();
      expect(queryByText("Your buy to let properties")).toBeNull();
      selectTab("Buy to let");
      expect(getByText("Your buy to let properties")).toBeDefined();
      expect(container.querySelector("[data-tone='hero']")?.textContent).toContain("£150,000");
      expect(container.textContent).not.toMatch(/999,999|111,111/);
    });

    test("a buy to let mortgage's loan to value tip names the property, with the same fact", async () => {
      loaderData = { accounts: btlAccounts(), accountDetails: [], userProfile: OLD_BTL_PROFILE };
      const { getByRole } = customRender(<MortgageContainer />);
      fireEvent.click(getByRole("button", { name: "About Loan to value" }));
      expect(
        await screen.findByText(
          "Your buy to let mortgage balance divided by the property value you saved. Lenders often group mortgage rates into loan to value bands, and each lender sets its own.",
        ),
      ).toBeDefined();
    });

    test("the buy to let tab reads the buy-to-let accounts, never the profile copy (HM-4, DB-1)", () => {
      loaderData = { accounts: btlAccounts(), accountDetails: [], userProfile: OLD_BTL_PROFILE };
      const { container, getByText } = customRender(<MortgageContainer />);
      // Only buy to let: no tabs, and the page opens on it.
      expect(screen.queryByRole("tablist", { name: "Property type" })).toBeNull();
      const hero = container.querySelector("[data-tone='hero']");
      expect(hero?.textContent).toContain("£150,000");
      const saved = container.querySelector("#mortgage-saved")?.textContent ?? "";
      // Interest-only at 5%: 150,000 x 0.05 / 12 = 625 a month, an estimate.
      expect(saved).toMatch(/Monthly payment.*£625Estimate/);
      // Loan to value against the linked rental: 150,000 / 250,000 = 60%.
      expect(saved).toContain("60%");
      // Equity: 250,000 - 150,000 = 100,000, both held solely.
      const equity = container.querySelector("[data-testid='mortgage-equity']") as HTMLElement;
      expect(equity.textContent).toContain("£100,000");
      // The count comes from the rental Property accounts, not the profile's 4.
      expect(getByText("1 property")).toBeDefined();
      expect(getByText("Flat 2")).toBeDefined();
      expect(container.textContent).not.toMatch(/999,999|111,111|1,200/);
      expect(container.textContent).not.toMatch(/Section 24/i);
      expect(container.querySelector("#mortgage-summary")?.textContent).toContain("Interest-only");
      // The payment is an estimate, so the notice shows before the what-if zone is opened.
      expectPageRules(container, { projectionNotices: 1 });
      openZone();
      expectPageRules(container, { projectionNotices: 1 });
    });

    test("each rental property's gross yield reads the rent linked to it in Self Assessment (L22)", () => {
      const start = getCurrentUKTaxYear().slice(0, 4);
      const accounts = btlAccounts().map((a) => (a.id === "r1" ? { ...a, balance: 230_000 } : a));
      loaderData = {
        accounts,
        accountDetails: [],
        userProfile: OLD_BTL_PROFILE,
        taxRecords: [
          {
            id: "t1",
            userId: "u",
            type: "income",
            source: "rental",
            category: "rental_income",
            name: "Flat rent",
            amount: 1150,
            frequency: "monthly",
            date: `${start}-04-06`,
            endDate: null,
            notes: null,
            receiptFilename: null,
            receiptMimeType: null,
            accountId: "r1",
          },
        ],
      };
      const { container } = customRender(<MortgageContainer />);
      // 1,150 a month for the tax year = 13,800; 13,800 / 230,000 = 6.0%.
      const overview = container.querySelector("#btl-overview")?.textContent ?? "";
      expect(overview).toContain("Gross yield 6.0%");
      // The profile's old monthly rental (1,200) is never read.
      expect(overview).not.toContain("1,200");
    });

    test("a rental property with no linked rent says how to see its yield", () => {
      loaderData = { accounts: btlAccounts(), accountDetails: [], userProfile: OLD_BTL_PROFILE };
      const { container } = customRender(<MortgageContainer />);
      expect(container.querySelector("#btl-overview")?.textContent).toContain(
        "Add rent in Self Assessment, linked to a property, to see that property's yield.",
      );
    });

    test("the what-if tools start from the buy-to-let account's saved term, saving nothing (P40)", () => {
      setApiEnv();
      const fetchSpy = okFetch();
      loaderData = {
        accounts: [
          {
            id: "btl-m",
            name: "BTL mortgage",
            type: "Mortgage",
            accountSubtype: "btl_mortgage",
            balance: -200_000,
            interestRate: 5,
            // 180 months saved on the account = 15 years.
            termMonths: 180,
          },
        ],
        accountDetails: [],
        userProfile: {
          hasBuyToLet: true,
          buyToLetMortgageBalance: 200_000,
          buyToLetMortgageRate: 5,
          buyToLetMortgageType: "interest-only",
        },
      };
      customRender(<MortgageContainer />);
      openZone();
      fireEvent.click(screen.getByRole("button", { name: /Starting figures/ }));
      const years = screen.getAllByLabelText(/^Years left to try/) as Array<HTMLInputElement>;
      expect(years.map((el) => el.value)).toContain("15");
      expect(patches(fetchSpy)).toHaveLength(0);
    });

    test("with no buy-to-let mortgage the tab offers to add one and makes nothing up from the profile", () => {
      loaderData = {
        ...loaded(),
        accounts: [...loaded().accounts, btlAccounts()[1]],
        userProfile: OLD_BTL_PROFILE,
      };
      const { container, getByRole, getByText } = customRender(<MortgageContainer />);
      selectTab("Buy to let");
      expect(getByText("No buy to let mortgage added")).toBeDefined();
      expect(container.textContent).not.toMatch(/999,999|111,111/);
      fireEvent.click(getByRole("button", { name: "Add a buy to let mortgage" }));
      const form = screen.getByTestId("add-account-form");
      expect(form.getAttribute("data-type")).toBe("Mortgage");
      expect(form.getAttribute("data-subtype")).toBe("rental");
      expect(mockNavigate).not.toHaveBeenCalled();
    });

    test("buy to let saves balance, rate, repayment type and property value on its accounts", async () => {
      setApiEnv();
      loaderData = { accounts: btlAccounts(), accountDetails: [], userProfile: OLD_BTL_PROFILE };
      const fetchSpy = okFetch();
      const { container, findByText } = customRender(<MortgageContainer />);
      fireEvent.click(
        within(container.querySelector("#mortgage-summary") as HTMLElement).getByRole("button", {
          name: /^Edit$/,
        }),
      );
      expect(within(screen.getByRole("dialog")).queryByLabelText(/^Years left/)).toBeNull();
      expect(field(/^What the property is worth/).value).toContain("250,000");
      fireEvent.change(field(/^Remaining balance/), { target: { value: "140000" } });
      fireEvent.change(field(/^Interest rate/), { target: { value: "4.8" } });
      fireEvent.click(screen.getByRole("radio", { name: /Repayment/ }));
      fireEvent.change(field(/^What the property is worth/), { target: { value: "260000" } });
      save();
      await findByText(/Saved repayment type, balance, interest rate and property value/);
      const mortgagePatch = patches(fetchSpy).find(([url]) => String(url).endsWith("/accounts/b1"));
      if (!mortgagePatch) {
        throw new Error("expected a PATCH of the buy-to-let mortgage");
      }
      expect(JSON.parse(String(mortgagePatch[1]?.body))).toEqual({
        balance: -140_000,
        interestRate: 4.8,
        repaymentType: "repayment",
      });
      expect(new Headers(mortgagePatch[1]?.headers).get("If-Match")).toBe(
        '"2026-11-01T09:00:00.000Z"',
      );
      const rentalPatch = patches(fetchSpy).find(([url]) => String(url).endsWith("/accounts/r1"));
      if (!rentalPatch) {
        throw new Error("expected a PATCH of the rental property");
      }
      expect(JSON.parse(String(rentalPatch[1]?.body))).toEqual({
        balance: 260_000,
      });
      // Nothing about buy to let goes to the profile any more.
      expect(patches(fetchSpy).some(([url]) => String(url).endsWith("/user-profile"))).toBe(false);
    });

    test("a buy-to-let mortgage with no property adds a rental and links it", async () => {
      setApiEnv();
      const [mortgage] = btlAccounts();
      loaderData = {
        accounts: [{ ...mortgage, linkedAccountId: null }],
        accountDetails: [],
        userProfile: {},
      };
      const fetchSpy = okFetch();
      const { container, findByText } = customRender(<MortgageContainer />);
      expect(container.querySelector("[data-testid='mortgage-equity']")).toBeNull();
      fireEvent.click(screen.getByRole("button", { name: "Add the property value" }));
      fireEvent.change(field(/^What the property is worth/), { target: { value: "260000" } });
      save();
      await findByText(/property value/);
      const post = fetchSpy.mock.calls.find(
        ([url, init]) => String(url) === "/api/accounts" && init?.method === "POST",
      );
      if (!post) {
        throw new Error("expected a POST of the rental property");
      }
      expect(JSON.parse(String(post[1].body))).toEqual({
        name: "Buy-to-let property",
        type: "Property",
        accountSubtype: "rental",
        balance: 260_000,
        ownership: "sole",
      });
      const link = patches(fetchSpy).find(
        ([url, init]) =>
          String(url).endsWith("/accounts/b1") &&
          "linkedAccountId" in JSON.parse(String(init?.body)),
      );
      if (!link) {
        throw new Error("expected the mortgage to be linked to the new rental");
      }
      expect(JSON.parse(String(link[1]?.body))).toEqual({
        linkedAccountId: ACCOUNT_ID,
      });
    });

    test("clears the saved message's timer when the page goes, so it never fires after", async () => {
      setApiEnv();
      loaderData = loaded();
      okFetch();
      const setSpy = vi.spyOn(globalThis, "setTimeout");
      const clearSpy = vi.spyOn(globalThis, "clearTimeout");
      const { findByText, unmount } = customRender(<MortgageContainer />);
      await openEdit();
      fireEvent.change(field(/^Interest rate/), { target: { value: "4.1" } });
      save();
      await findByText(/Saved interest rate/);
      const timerIndex = setSpy.mock.calls.findIndex((call) => call[1] === 3000);
      expect(timerIndex).toBeGreaterThanOrEqual(0);
      const timer = setSpy.mock.results[timerIndex]?.value;
      unmount();
      expect(clearSpy).toHaveBeenCalledWith(timer);
      setSpy.mockRestore();
      clearSpy.mockRestore();
    });

    test("a saved rate stays after choosing the account again, and is not sent back (CS-1)", async () => {
      setApiEnv();
      loaderData = {
        ...loaded(),
        accounts: [
          ...loaded().accounts,
          account({ id: "m2", name: "Second charge", balance: -20_000 }),
        ],
      };
      const fetchSpy = okFetch();
      const { container, findByText, getByLabelText } = customRender(<MortgageContainer />);
      await openEdit();
      fireEvent.change(field(/^Interest rate/), { target: { value: "4.1" } });
      save();
      await findByText(/Saved interest rate/);
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      // Choose the other account, then this one again: the loader still holds 4.5%.
      await openEdit();
      const select = getByLabelText("Mortgage account") as HTMLSelectElement;
      fireEvent.change(select, { target: { value: "m2" } });
      fireEvent.change(select, { target: { value: "m1" } });
      expect(field(/^Interest rate/).value).toBe("4.1");
      // A later save must not send the old rate back.
      save();
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      expect(savedText(container)).toContain("4.1%");
      expect(savedText(container)).not.toContain("4.5%");
      const rates = patches(fetchSpy)
        .filter(([url]) => String(url).endsWith("/accounts/m1"))
        .map(([, init]) => interestRateOf(JSON.parse(String(init?.body))));
      expect(rates).not.toContain(4.5);
    });
  });

  describe("editing saved details", () => {
    test("the edit dialog holds the linked account choice, and switching reads that account", async () => {
      loaderData = {
        ...loaded(),
        accounts: [
          ...loaded().accounts,
          account({ id: "m2", name: "Second charge", balance: -20_000 }),
        ],
      };
      const { getByLabelText, container } = customRender(<MortgageContainer />);
      await openEdit();
      const select = getByLabelText("Mortgage account") as HTMLSelectElement;
      expect(select.value).toBe("m1");
      fireEvent.change(select, { target: { value: "m2" } });
      expect(field(/^Interest rate/).value).toBe("");
      fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
      // m2 has no rate or term, so the page is back to one prompt.
      expect(container.querySelector("#mortgage-prompt")).not.toBeNull();
    });

    test("switching accounts in the dialog never clears a stored fixed rate end date", async () => {
      setApiEnv();
      loaderData = {
        ...loaded({ fixedRateEndDate: "2099-10-01" }),
        accounts: [
          ...loaded({ fixedRateEndDate: "2099-10-01" }).accounts,
          account({ id: "m2", name: "Second charge", balance: -20_000 }),
        ],
      };
      const fetchSpy = okFetch();
      const { getByLabelText, findAllByText } = customRender(<MortgageContainer />);
      await openEdit();
      const select = getByLabelText("Mortgage account") as HTMLSelectElement;
      // There is no "none" option to unlink the account and blank the form.
      expect(Array.from(select.options).map((o) => o.value)).toEqual(["m1", "m2"]);
      fireEvent.change(select, { target: { value: "m2" } });
      fireEvent.change(select, { target: { value: "m1" } });
      expect(getByLabelText(/Fixed rate end date/).textContent).toContain("1 Oct 2099");
      fireEvent.change(field(/^Interest rate/), { target: { value: "4.6" } });
      save();
      await findAllByText(/^Saved /);
      const bodies = patches(fetchSpy)
        .filter(([url]) => String(url).includes("/accounts/"))
        .map(([, init]) => String(init?.body));
      expect(bodies.length).toBeGreaterThan(0);
      for (const body of bodies) {
        expect(JSON.parse(body)).not.toHaveProperty("fixedRateEndDate");
      }
    });

    test("saving stores the rate on the mortgage account and never sends unsupported profile fields", async () => {
      setApiEnv();
      const fetchSpy = okFetch();
      const { getByRole, findByText } = customRender(<MortgageContainer />);
      fireEvent.click(getByRole("button", { name: "Add mortgage details" }));
      await screen.findByRole("dialog");
      fireEvent.change(field(/^Interest rate/), { target: { value: "4.5" } });
      fireEvent.change(field(/^Years left/), { target: { value: "18" } });
      fireEvent.change(field(/^Months/), { target: { value: "2" } });
      fireEvent.click(getByRole("radio", { name: /Interest-only/ }));
      fireEvent.click(getByRole("radio", { name: /Repayment/ }));
      save();
      await findByText(/^Saved /);

      const calls = patches(fetchSpy);
      const accountPatch = calls.find(([url]) => String(url).endsWith("/accounts/m1"));
      if (!accountPatch) {
        throw new Error("expected an account PATCH");
      }
      // E20-N9: the browser calls the same-origin proxy and never sends a bearer token.
      expect(String(accountPatch[0])).toBe("/api/accounts/m1");
      expect(JSON.stringify(accountPatch[1])).not.toMatch(/authorization|bearer/i);
      expect(JSON.parse(String(accountPatch[1]?.body))).toEqual({
        interestRate: 4.5,
        termMonths: 218,
      });
      const profilePatch = calls.find(([url]) => String(url).endsWith("/user-profile"));
      if (!profilePatch) {
        throw new Error("expected a profile PATCH");
      }
      const profileBody = JSON.parse(String(profilePatch[1]?.body));
      // The repayment type lives on the account only (system audit leftovers, item 3).
      for (const key of [
        "mortgageRate",
        "mortgageTermYears",
        "mortgageBalance",
        "homeValue",
        "mortgageType",
      ]) {
        expect(profileBody).not.toHaveProperty(key);
      }
    });

    test("saves the monthly payment on the account and the hero shows it at once", async () => {
      setApiEnv();
      loaderData = loaded();
      const fetchSpy = okFetch();
      const { container, findAllByText } = customRender(<MortgageContainer />);
      await openEdit();
      const input = field(/^Monthly payment/);
      expect(input.value).toBe("");
      fireEvent.change(input, { target: { value: "1300" } });
      fireEvent.blur(input);
      save();
      await findAllByText(/monthly payment/);
      const call = patches(fetchSpy).find(([url]) => String(url).endsWith("/accounts/m1"));
      if (!call) {
        throw new Error("expected an account PATCH");
      }
      expect(JSON.parse(String(call[1]?.body))).toMatchObject({
        monthlyContribution: 1300,
      });
      const hero = container.querySelector("[data-tone='hero']") as HTMLElement;
      expect(hero.textContent).toContain("Monthly payment");
      expect(hero.textContent).toContain("£1,300");
    });

    test("clearing the saved monthly payment sends null and the hero falls back to the balance", async () => {
      setApiEnv();
      loaderData = loaded({ monthlyContribution: 1250 });
      const fetchSpy = okFetch();
      const { container, findAllByText } = customRender(<MortgageContainer />);
      expect(container.querySelector("[data-tone='hero']")?.textContent).toContain(
        "Monthly payment",
      );
      await openEdit();
      const input = field(/^Monthly payment/);
      fireEvent.change(input, { target: { value: "" } });
      fireEvent.blur(input);
      save();
      await findAllByText(/monthly payment/);
      const call = patches(fetchSpy).find(([url]) => String(url).endsWith("/accounts/m1"));
      if (!call) {
        throw new Error("expected an account PATCH");
      }
      expect(JSON.parse(String(call[1]?.body))).toMatchObject({
        monthlyContribution: null,
      });
      const hero = container.querySelector("[data-tone='hero']") as HTMLElement;
      expect(hero.textContent).toContain("Remaining balance");
      expect(hero.textContent).not.toContain("£1,250");
    });

    test("an unchanged monthly payment is not sent", async () => {
      setApiEnv();
      loaderData = loaded({ monthlyContribution: 1250 });
      const fetchSpy = okFetch();
      const { findAllByText } = customRender(<MortgageContainer />);
      await openEdit();
      expect(field(/^Monthly payment/).value).toContain("1,250");
      save();
      await findAllByText(/^Saved /);
      for (const [, init] of patches(fetchSpy)) {
        expect(JSON.parse(String(init?.body))).not.toHaveProperty("monthlyContribution");
      }
    });

    test("a term over the 50-year limit is clamped to what is stored", async () => {
      setApiEnv();
      loaderData = { ...defaultLoaderData(), accounts: [account({ interestRate: 4.5 })] };
      const fetchSpy = okFetch();
      const { getByRole, findByText } = customRender(<MortgageContainer />);
      fireEvent.click(getByRole("button", { name: "Add mortgage details" }));
      await screen.findByRole("dialog");
      fireEvent.change(field(/^Years left/), { target: { value: "60" } });
      save();
      await findByText(/^Saved /);
      const accountPatch = patches(fetchSpy).find(([url]) => String(url).endsWith("/accounts/m1"));
      if (!accountPatch) {
        throw new Error("expected an account PATCH");
      }
      // The rate is already saved and the repayment type was not changed, so only the term is sent.
      expect(JSON.parse(String(accountPatch[1]?.body))).toEqual({
        termMonths: 600,
      });
      await openEdit();
      expect(field(/^Years left/).value).toBe("50");
      expect(field(/^Months/).value).toBe("0");
    });

    test("prefills a stored term as whole years and months, never decimal years", async () => {
      loaderData = { ...defaultLoaderData(), accounts: [account({ termMonths: 218 })] };
      const { getByRole } = customRender(<MortgageContainer />);
      fireEvent.click(getByRole("button", { name: "Add mortgage details" }));
      await screen.findByRole("dialog");
      expect(field(/^Years left/).value).toBe("18");
      expect(field(/^Months/).value).toBe("2");
    });

    test("saves the fixed rate end date on the account, and an emptied date clears it (E32)", async () => {
      setApiEnv();
      loaderData = loaded({ fixedRateEndDate: "2099-10-01" });
      const fetchSpy = okFetch();
      const { getByLabelText, findAllByText } = customRender(<MortgageContainer />);
      await openEdit();
      const date = getByLabelText(/Fixed rate end date \(optional\)/);
      expect(date.textContent).toContain("1 Oct 2099");
      fireEvent.click(date);
      fireEvent.click(screen.getByRole("button", { name: /^Choose month/ }));
      fireEvent.click(screen.getByRole("button", { name: "Dec" }));
      fireEvent.click(screen.getByRole("button", { name: "31 Dec 2099" }));
      save();
      await findAllByText(/fixed rate end date/);
      const bodyOf = (): string => {
        const call = patches(fetchSpy).find(([url]) => String(url).endsWith("/accounts/m1"));
        if (!call) {
          throw new Error("expected an account PATCH");
        }
        return String(call[1]?.body);
      };
      expect(JSON.parse(bodyOf())).toEqual({ fixedRateEndDate: "2099-12-31" });

      fetchSpy.mockClear();
      await openEdit();
      const again = getByLabelText(/Fixed rate end date/);
      expect(again.textContent).toContain("31 Dec 2099");
      fireEvent.click(again);
      fireEvent.click(screen.getByRole("button", { name: "Clear" }));
      save();
      await findAllByText(/fixed rate end date/);
      // Only what changed: the repayment type is on the account since the first save.
      expect(JSON.parse(bodyOf())).toEqual({ fixedRateEndDate: null });
    });

    test("the term field says where it is saved", async () => {
      const { getByRole } = customRender(<MortgageContainer />);
      fireEvent.click(getByRole("button", { name: "Add mortgage details" }));
      await screen.findByRole("dialog");
      const term = field(/^Years left/);
      const hintId = term.getAttribute("aria-describedby") ?? "";
      expect(document.getElementById(hintId.split(" ")[0] ?? "")?.textContent).toBe(
        "Saved on your mortgage account",
      );
    });

    test("shows an error and no success message when the account PATCH fails", async () => {
      setApiEnv();
      vi.spyOn(globalThis, "fetch").mockImplementation(async (url, init) =>
        String(url).includes("/accounts/")
          ? new Response(JSON.stringify({ message: "nope" }), { status: 500 })
          : contractFetch()(url, init),
      );
      const { getByRole, findByRole, queryByText } = customRender(<MortgageContainer />);
      fireEvent.click(getByRole("button", { name: "Add mortgage details" }));
      await screen.findByRole("dialog");
      fireEvent.change(field(/^Interest rate/), { target: { value: "4.5" } });
      save();
      expect((await findByRole("alert")).textContent).toContain(
        "We could not save your mortgage details. Nothing has changed. Try again.",
      );
      expect(queryByText(/^Saved interest rate/)).toBeNull();
    });

    test("sends the account's version, and a 412 says it changed somewhere else, reloads and keeps what was typed (BE-16)", async () => {
      setApiEnv();
      mockRevalidate.mockClear();
      loaderData = {
        ...defaultLoaderData(),
        accounts: [account({ updatedAt: "2026-11-14T09:30:00.123Z" })],
      };
      const fetchSpy = vi
        .spyOn(globalThis, "fetch")
        .mockImplementation(async (url, init) =>
          String(url).includes("/accounts/")
            ? new Response(JSON.stringify({ kind: "client" }), { status: 412 })
            : contractFetch()(url, init),
        );
      const { getByRole, findByRole, queryByText } = customRender(<MortgageContainer />);
      fireEvent.click(getByRole("button", { name: "Add mortgage details" }));
      await screen.findByRole("dialog");
      fireEvent.change(field(/^Interest rate/), { target: { value: "4.5" } });
      save();
      expect((await findByRole("alert")).textContent).toContain(
        "We did not save this because it was changed somewhere else. The latest version is now loaded. Check it and save again.",
      );
      const patch = fetchSpy.mock.calls.find(([url]) => String(url).includes("/accounts/"));
      const sentHeaders = new Headers(patch?.[1]?.headers);
      expect(sentHeaders.get("If-Match")).toBe('"2026-11-14T09:30:00.123Z"');
      // Slice 8: the profile save before it reloads saved data too, so two reloads: that one and the 412's.
      expect(mockRevalidate).toHaveBeenCalledTimes(2);
      expect(queryByText(/^Saved interest rate/)).toBeNull();
      // The edit dialog is still open with the rate that was typed.
      expect(field(/^Interest rate/).value).toBe("4.5");
    });

    test("blanking the rate and term fields leaves them empty rather than 0 or 1", async () => {
      const { getByRole } = customRender(<MortgageContainer />);
      fireEvent.click(getByRole("button", { name: "Add mortgage details" }));
      await screen.findByRole("dialog");
      const term = field(/^Years left/);
      const rate = field(/^Interest rate/);
      expect(rate.value).toBe("");
      fireEvent.change(term, { target: { value: "18" } });
      fireEvent.change(rate, { target: { value: "4.5" } });
      expect(term.value).toBe("18");
      fireEvent.change(term, { target: { value: "" } });
      fireEvent.change(rate, { target: { value: "" } });
      expect(term.value).toBe("");
      expect(rate.value).toBe("");
    });

    test("a balance typed in Edit is stored on the mortgage account as a liability", async () => {
      setApiEnv();
      loaderData = loaded();
      const fetchSpy = okFetch();
      const { findAllByText, container } = customRender(<MortgageContainer />);
      await openEdit();
      fireEvent.change(field(/^Remaining balance/), { target: { value: "130000" } });
      save();
      await findAllByText(/Saved balance/);
      const accountPatch = patches(fetchSpy).find(([url]) => String(url).endsWith("/accounts/m1"));
      if (!accountPatch) {
        throw new Error("expected an account PATCH");
      }
      expect(JSON.parse(String(accountPatch[1]?.body))).toEqual({
        balance: -130_000,
      });
      expect(savedText(container)).toContain("£130,000");
    });

    test("never reads the profile's old repayment answer: an account with none set is repayment", () => {
      loaderData = {
        ...loaded({ repaymentType: null }),
        userProfile: { mortgageType: "interest-only" },
      };
      const { container } = customRender(<MortgageContainer />);
      expect(container.querySelector("#mortgage-summary")?.textContent).toContain(
        "Repayment typeRepayment",
      );
    });

    test("reads the repayment type from the mortgage account before the profile", () => {
      loaderData = {
        ...loaded({ repaymentType: "interest-only" }),
        userProfile: { mortgageType: "repayment" },
      };
      const { container } = customRender(<MortgageContainer />);
      expect(container.querySelector("#mortgage-summary")?.textContent).toContain(
        "Repayment typeInterest-only",
      );
    });

    test("sends only the fields that changed", async () => {
      setApiEnv();
      loaderData = loaded({ repaymentType: "repayment" });
      const fetchSpy = okFetch();
      const { findByText } = customRender(<MortgageContainer />);
      await openEdit();
      fireEvent.change(field(/^Interest rate/), { target: { value: "4.6" } });
      save();
      await findByText("Saved interest rate");
      const accountPatch = patches(fetchSpy).find(([url]) => String(url).endsWith("/accounts/m1"));
      if (!accountPatch) {
        throw new Error("expected an account PATCH");
      }
      expect(JSON.parse(String(accountPatch[1]?.body))).toEqual({
        interestRate: 4.6,
      });
    });

    test("a failed save leaves the saved figures as they were", async () => {
      setApiEnv();
      loaderData = loaded();
      vi.spyOn(globalThis, "fetch").mockImplementation(async (url, init) =>
        String(url).includes("/accounts/")
          ? new Response(JSON.stringify({ message: "nope" }), { status: 500 })
          : contractFetch()(url, init),
      );
      const { getByRole, findByRole, container } = customRender(<MortgageContainer />);
      await openEdit();
      fireEvent.change(field(/^Remaining balance/), { target: { value: "90000" } });
      save();
      await findByRole("alert");
      fireEvent.click(getByRole("button", { name: "Cancel" }));
      expect(savedText(container)).toContain("£135,400");
      expect(savedText(container)).not.toContain("£90,000");
    });

    test("last updated is the month of the latest mortgage balance, not the profile date (CH-6)", () => {
      loaderData = {
        ...loaded(),
        accountDetails: [
          { accountId: "m1", month: 2, year: 2026, value: -137_000 },
          { accountId: "m1", month: 3, year: 2026, value: -135_400 },
        ],
        userProfile: { updatedAt: "2026-10-01T09:00:00.000Z" },
      };
      const { container } = customRender(<MortgageContainer />);
      const summary = container.querySelector("#mortgage-summary")?.textContent ?? "";
      expect(summary).toContain("Last updated March 2026");
      expect(summary).not.toContain("October 2026");
    });

    test("saved details say when they were last updated", () => {
      loaderData = loaded();
      const { container } = customRender(<MortgageContainer />);
      expect(container.querySelector("#mortgage-summary")?.textContent).toContain(
        "Last updated June 2026",
      );
    });

    test("money and rate inputs never use type=number", async () => {
      loaderData = loaded();
      customRender(<MortgageContainer />);
      await openEdit();
      expect(document.querySelectorAll('input[type="number"]')).toHaveLength(0);
    });
  });

  describe("live region", () => {
    afterEach(() => {
      vi.useRealTimers();
    });

    test("does not announce a headline on load", () => {
      vi.useFakeTimers();
      loaderData = loaded();
      const { getAllByRole } = customRender(<MortgageContainer />);
      act(() => {
        vi.advanceTimersByTime(5000);
      });
      for (const region of getAllByRole("status", { hidden: true })) {
        expect(region.textContent).toBe("");
      }
    });
  });

  describe("loan to value for the onboarded homeowner (E16 PR 3 regression)", () => {
    const homeownerAccounts = [
      { id: "cash", name: "Cash and emergency savings", type: "Saving", balance: 21_000 },
      { id: "pot", name: "Workplace and personal pension", type: "Pension", balance: 96_000 },
      {
        id: "m1",
        name: "Residential Mortgage",
        type: "Mortgage",
        balance: 186_000,
        interestRate: 4.5,
        termMonths: 300,
      },
    ];
    const home = { id: "home", name: "Home (your estimate)", type: "Property", balance: 310_000 };

    test("shows 60% from the seeded home Property account and the mortgage balance", () => {
      loaderData = {
        accounts: [...homeownerAccounts, home],
        accountDetails: [],
        userProfile: { housingStatus: "mortgage" },
      };
      const { container } = customRender(<MortgageContainer />);
      expect(ltvStrip(container)).toContain("60%");
    });

    test("leaves buy-to-let out: still 60% with a BTL flat and BTL mortgage listed first", () => {
      loaderData = {
        accounts: [
          { id: "btl-m", name: "BTL interest-only mortgage", type: "Mortgage", balance: 150_000 },
          { id: "btl", name: "Buy-to-let flat", type: "Property", balance: 235_000 },
          ...homeownerAccounts,
          home,
        ],
        accountDetails: [],
        userProfile: { housingStatus: "mortgage" },
      };
      const { container } = customRender(<MortgageContainer />);
      expect(ltvStrip(container)).toContain("60%");
    });

    test("measures the selected residential mortgage, not every mortgage added up", () => {
      loaderData = {
        accounts: [
          ...homeownerAccounts,
          { id: "m2", name: "Second charge", type: "Mortgage", balance: 31_000 },
          home,
        ],
        accountDetails: [],
        userProfile: { housingStatus: "mortgage" },
      };
      const { container } = customRender(<MortgageContainer />);
      // m1 (186,000) is selected first: 186,000 / 310,000, not 217,000 / 310,000.
      expect(ltvStrip(container)).toContain("60%");
    });

    test("a profile homeValue alone is never used (the backend does not store it)", () => {
      loaderData = {
        accounts: homeownerAccounts,
        accountDetails: [],
        userProfile: { housingStatus: "mortgage", homeValue: 310_000 },
      };
      const { container } = customRender(<MortgageContainer />);
      expect(ltvStrip(container)).not.toContain("60%");
      expect(screen.queryByRole("button", { name: "Show loan to value bands" })).toBeNull();
    });

    // E34: the page works on the whole loan and whole property, whatever share the user counts.
    const jointMortgage = {
      ...homeownerAccounts[2],
      balance: -200_000,
      ownership: "joint",
      sharePercent: 50,
    };
    const jointHome = { ...home, balance: 400_000, ownership: "joint", sharePercent: 50 };
    const soleHome = { ...home, balance: 400_000 };

    test("a joint mortgage on a joint property: whole loan, whole value, and the simulator starts from the whole loan", () => {
      loaderData = {
        accounts: [homeownerAccounts[0], jointMortgage, jointHome],
        accountDetails: [],
        userProfile: { housingStatus: "mortgage" },
      };
      const { container, getByRole, getByLabelText } = customRender(<MortgageContainer />);
      const strip = ltvStrip(container);
      expect(strip).toContain("50%");
      expect(strip).toContain("£200,000");
      expect(strip).toContain("Whole loan, held jointly");
      openZone();
      fireEvent.click(getByRole("button", { name: "Starting figures" }));
      // An overpayment pays the whole loan, so it is never applied to a share of it.
      expect((getByLabelText("Balance to try") as HTMLInputElement).value).toBe("200000");
    });

    test("a joint mortgage on a sole property: whole loan over whole value, never the share over it", () => {
      loaderData = {
        accounts: [homeownerAccounts[0], jointMortgage, soleHome],
        accountDetails: [],
        userProfile: { housingStatus: "mortgage" },
      };
      const { container } = customRender(<MortgageContainer />);
      const strip = ltvStrip(container);
      expect(strip).toContain("50%");
      // The 50% share (100,000) over the whole value would read 25%.
      expect(strip).not.toContain("25%");
    });

    test("a sole mortgage carries no joint label", () => {
      loaderData = {
        accounts: [...homeownerAccounts, home],
        accountDetails: [],
        userProfile: { housingStatus: "mortgage" },
      };
      const { container } = customRender(<MortgageContainer />);
      expect(ltvStrip(container)).not.toContain("held jointly");
    });

    test("a second property not named buy to let leaves loan to value out and says why (HM-3)", () => {
      // Was 186,000 / (310,000 + 200,000) = 36.47%, shown as 36.5%. With two properties that could
      // each be the home there is no way to tell which, so the figure is not shown.
      loaderData = {
        accounts: [
          ...homeownerAccounts,
          home,
          { id: "rental", name: "Rental flat", type: "Property", balance: 200_000 },
        ],
        accountDetails: [],
        userProfile: { housingStatus: "mortgage" },
      };
      const { container, getByText } = customRender(<MortgageContainer />);
      expect(ltvStrip(container)).not.toContain("36.5%");
      expect(ltvStrip(container)).not.toContain("60%");
      expect(
        getByText(
          "You have more than one property on Accounts, so we cannot tell which is your home.",
        ),
      ).toBeDefined();
      expect(screen.queryByRole("button", { name: "Add your home's value" })).toBeNull();
    });

    test("stays not set, never 0%, without a home value", () => {
      loaderData = {
        accounts: homeownerAccounts,
        accountDetails: [],
        userProfile: { housingStatus: "mortgage" },
      };
      const { container, getByRole } = customRender(<MortgageContainer />);
      expect(ltvStrip(container)).not.toMatch(/\b0(\.0)?%/);
      expect(getByRole("button", { name: "Add your home's value" })).toBeDefined();
    });
  });

  describe("home value and equity", () => {
    const bodyOf = (call: Parameters<typeof fetch>): string => String(call[1]?.body);

    test("Your details shows the equity from the saved home and mortgage", () => {
      loaderData = loaded();
      const { container } = customRender(<MortgageContainer />);
      const row = container.querySelector("[data-testid='mortgage-equity']") as HTMLElement;
      // 350,000 - 135,400 = 214,600.
      expect(row.textContent).toContain("Your equity");
      expect(row.textContent).toContain("£214,600");
      expect(row.textContent).not.toMatch(/share/);
    });

    test("a joint mortgage on a sole home takes each at its own share", () => {
      loaderData = loaded({ ownership: "joint", sharePercent: 40 });
      const { container } = customRender(<MortgageContainer />);
      const row = container.querySelector("[data-testid='mortgage-equity']") as HTMLElement;
      // Home held solely, mortgage at 40%: 350,000 - 135,400 x 40 / 100 = 350,000 - 54,160
      // = 295,840.
      expect(row.textContent).toContain("£295,840");
      const bar = screen.getByRole("region", { name: "Your home and your mortgage" }).textContent;
      expect(bar).toContain("Home value £350,000, as you last saved it");
      expect(bar).toContain(
        "At your share of the home and of the mortgage. The balance on the rest of this page is the whole mortgage.",
      );
    });

    test("a joint home and mortgage at the same share show that share", () => {
      const base = loaded({ ownership: "joint", sharePercent: 40 });
      loaderData = {
        ...base,
        accounts: [base.accounts[0], { ...base.accounts[1], ownership: "joint", sharePercent: 40 }],
      };
      const { container } = customRender(<MortgageContainer />);
      const row = container.querySelector("[data-testid='mortgage-equity']") as HTMLElement;
      // 350,000 x 40 / 100 - 135,400 x 40 / 100 = 140,000 - 54,160 = 85,840.
      expect(row.textContent).toContain("£85,840");
      const bar = screen.getByRole("region", { name: "Your home and your mortgage" }).textContent;
      expect(bar).toContain("Your share of the home value, £140,000");
      expect(bar).toContain("At your 40% share.");
    });

    test("no equity row without a home value", () => {
      loaderData = noHome();
      const { container } = customRender(<MortgageContainer />);
      expect(container.querySelector("[data-testid='mortgage-equity']")).toBeNull();
    });

    test("a changed value updates the one home Property account with its version", async () => {
      setApiEnv();
      loaderData = {
        ...loaded(),
        accounts: [
          loaded().accounts[0],
          { ...loaded().accounts[1], updatedAt: "2026-06-01T10:00:00.000Z" },
        ],
      };
      const fetchSpy = okFetch();
      const { findByText } = customRender(<MortgageContainer />);
      await openEdit();
      const input = field(/^What your home is worth/);
      expect(input.value).toContain("350,000");
      expect(screen.getByText("Your own estimate. Saved as your home on Accounts.")).toBeDefined();
      fireEvent.change(input, { target: { value: "360000" } });
      // 360,000 - 135,400 = 224,600, shown before saving.
      expect(
        within(screen.getByRole("dialog")).getByTestId("home-equity-line").textContent,
      ).toContain("£224,600");
      save();
      await findByText(/home value/);
      const call = patches(fetchSpy).find(([url]) => String(url).endsWith("/accounts/home"));
      if (!call) {
        throw new Error("expected a PATCH of the home account");
      }
      expect(JSON.parse(bodyOf(call))).toEqual({ balance: 360_000 });
      expect(new Headers(call[1]?.headers).get("If-Match")).toBeTruthy();
      expect(posts(fetchSpy).some(([url]) => String(url).endsWith("/accounts"))).toBe(false);
    });

    test("a failed home value save after the mortgage saved says what was kept", async () => {
      setApiEnv();
      loaderData = loaded();
      const ok = contractFetch();
      vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
        if (String(input).endsWith("/accounts/home")) {
          return new Response(JSON.stringify({ message: "Server error" }), { status: 500 });
        }
        return ok(input, init);
      });
      const { findByText } = customRender(<MortgageContainer />);
      await openEdit();
      fireEvent.change(field(/^Interest rate/), { target: { value: "4.6" } });
      fireEvent.change(field(/^What your home is worth/), { target: { value: "360000" } });
      save();
      expect(await findByText(EDIT_MORTGAGE.homeValueNotSaved)).toBeDefined();
      expect(screen.queryByText(/Nothing has changed/)).toBeNull();
    });

    test("a failed home value save still shows the mortgage figures that did save", async () => {
      setApiEnv();
      loaderData = loaded();
      const ok = contractFetch();
      vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
        if (String(input).endsWith("/accounts/home")) {
          return new Response(JSON.stringify({ message: "Server error" }), { status: 500 });
        }
        return ok(input, init);
      });
      const { container, findByText } = customRender(<MortgageContainer />);
      expect(savedText(container)).toContain("£135,400");
      await openEdit();
      fireEvent.change(field(/^Remaining balance/), { target: { value: "140000" } });
      fireEvent.change(field(/^What your home is worth/), { target: { value: "360000" } });
      save();
      expect(await findByText(EDIT_MORTGAGE.homeValueNotSaved)).toBeDefined();
      // The balance PATCH went through, so the page reads £140,000, not the £135,400 from before.
      expect(savedText(container)).toContain("£140,000");
      expect(savedText(container)).not.toContain("£135,400");
    });

    test("two quick clicks on Save add one home, and Save is busy while it saves", async () => {
      setApiEnv();
      loaderData = noHome();
      const ok = contractFetch();
      let releaseList: () => void = () => {};
      const listHeld = new Promise<void>((resolve) => {
        releaseList = resolve;
      });
      const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
        const url = new URL(String(input), "http://web.test");
        if (url.pathname === "/api/accounts" && (init?.method ?? "GET") === "GET") {
          // Held, so the second click lands while the first save is still running.
          await listHeld;
          return new Response(JSON.stringify([]), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        }
        return ok(input, init);
      });
      const { findByText } = customRender(<MortgageContainer />);
      await openEdit();
      fireEvent.change(field(/^What your home is worth/), { target: { value: "300000" } });
      save();
      save();
      await act(async () => {});
      expect(
        within(screen.getByRole("dialog"))
          .getByRole("button", { name: /^Save$/ })
          .getAttribute("aria-disabled"),
      ).toBe("true");
      releaseList();
      await findByText(/home value/);
      const homePosts = posts(fetchSpy).filter(([url]) => String(url) === "/api/accounts");
      expect(homePosts).toHaveLength(1);
    });

    test("a refused home value write after the mortgage saved still says the mortgage was kept", async () => {
      setApiEnv();
      loaderData = loaded();
      mockRevalidate.mockClear();
      const ok = contractFetch();
      vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
        if (String(input).endsWith("/accounts/home")) {
          return new Response(JSON.stringify({ kind: "client" }), { status: 412 });
        }
        return ok(input, init);
      });
      const { findByText } = customRender(<MortgageContainer />);
      await openEdit();
      fireEvent.change(field(/^Interest rate/), { target: { value: "4.6" } });
      fireEvent.change(field(/^What your home is worth/), { target: { value: "360000" } });
      save();
      expect(await findByText(EDIT_MORTGAGE.homeValueNotSaved)).toBeDefined();
      expect(screen.queryByText(/changed somewhere else/i)).toBeNull();
      expect(mockRevalidate).toHaveBeenCalled();
    });

    test("a typed value is rounded to pence before it is sent", async () => {
      setApiEnv();
      loaderData = loaded();
      const fetchSpy = okFetch();
      const { findByText } = customRender(<MortgageContainer />);
      await openEdit();
      fireEvent.change(field(/^What your home is worth/), { target: { value: "360000.456" } });
      save();
      await findByText(/home value/);
      const call = patches(fetchSpy).find(([url]) => String(url).endsWith("/accounts/home"));
      if (!call) {
        throw new Error("expected a PATCH of the home account");
      }
      // 360,000.456 to 2 decimal places: the third decimal is 6, so .45 rounds up to 360,000.46.
      expect(JSON.parse(bodyOf(call))).toEqual({ balance: 360_000.46 });
    });

    test("a home added since the page loaded is updated, not added a second time", async () => {
      const OTHER_HOME_ID = "7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d";
      setApiEnv();
      loaderData = noHome();
      const ok = contractFetch();
      const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
        const url = new URL(String(input), "http://web.test");
        if (url.pathname === "/api/accounts" && (init?.method ?? "GET") === "GET") {
          return new Response(
            JSON.stringify([
              {
                ...accountWithDetailsFixture,
                id: OTHER_HOME_ID,
                name: "Home (your estimate)",
                type: "Property",
                balance: 290_000,
              },
            ]),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        return ok(input, init);
      });
      const { findByText } = customRender(<MortgageContainer />);
      await openEdit();
      fireEvent.change(field(/^What your home is worth/), { target: { value: "300000" } });
      save();
      await findByText(/home value/);
      const call = patches(fetchSpy).find(([url]) =>
        String(url).endsWith(`/accounts/${OTHER_HOME_ID}`),
      );
      if (!call) {
        throw new Error("expected a PATCH of the home added elsewhere");
      }
      expect(JSON.parse(bodyOf(call))).toEqual({ balance: 300_000 });
      expect(posts(fetchSpy).some(([url]) => String(url) === "/api/accounts")).toBe(false);
    });

    test("two properties found at save time: neither is written and none is added (HM-3)", async () => {
      setApiEnv();
      loaderData = noHome();
      const ok = contractFetch();
      const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
        const url = new URL(String(input), "http://web.test");
        if (url.pathname === "/api/accounts" && (init?.method ?? "GET") === "GET") {
          return new Response(
            JSON.stringify([
              property("7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c41", "Home (your estimate)", 290_000),
              property("7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c42", "Rental flat", 200_000),
            ]),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        return ok(input, init);
      });
      const { findAllByText } = customRender(<MortgageContainer />);
      await openEdit();
      fireEvent.change(field(/^What your home is worth/), { target: { value: "300000" } });
      save();
      await findAllByText(/^Saved /);
      // Nothing was written, so the save does not claim the home value.
      expect(await screen.findByText("No changes to save")).toBeDefined();
      expect(patches(fetchSpy).some(([url]) => /\/accounts\/7a1b2c3d/.test(String(url)))).toBe(
        false,
      );
      expect(posts(fetchSpy).some(([url]) => String(url) === "/api/accounts")).toBe(false);
    });

    test("an unchanged value is not sent", async () => {
      setApiEnv();
      loaderData = loaded();
      const fetchSpy = okFetch();
      const { findAllByText } = customRender(<MortgageContainer />);
      await openEdit();
      fireEvent.change(field(/^Interest rate/), { target: { value: "4.6" } });
      save();
      const messages = await findAllByText(/^Saved /);
      expect(messages.some((m) => /home value/.test(m.textContent ?? ""))).toBe(false);
      expect(patches(fetchSpy).some(([url]) => String(url).endsWith("/accounts/home"))).toBe(false);
    });

    test("with no home yet, a typed value adds one with the mortgage's share", async () => {
      setApiEnv();
      loaderData = noHome({ ownership: "joint", sharePercent: 40 });
      const fetchSpy = okFetch();
      const { findByText } = customRender(<MortgageContainer />);
      await openEdit();
      expect(within(screen.getByRole("dialog")).queryByTestId("home-equity-line")).toBeNull();
      fireEvent.change(field(/^What your home is worth/), { target: { value: "300000" } });
      // (300,000 - 135,400) x 40 / 100 = 164,600 x 0.4 = 65,840.
      const line = within(screen.getByRole("dialog")).getByTestId("home-equity-line");
      expect(line.textContent).toContain("£65,840");
      expect(line.textContent).toContain("At your 40% share");
      save();
      await findByText(/home value/);
      const call = posts(fetchSpy).find(([url]) => String(url) === "/api/accounts");
      if (!call) {
        throw new Error("expected a POST of the home account");
      }
      expect(JSON.parse(bodyOf(call))).toEqual({
        name: "Home (your estimate)",
        type: "Property",
        accountSubtype: "home",
        balance: 300_000,
        ownership: "joint",
        sharePercent: 40,
      });
      // The mortgage exists, so the new home is linked to it with a second call (slice 4).
      const link = patches(fetchSpy).find(
        ([url, init]) =>
          String(url).endsWith("/accounts/m1") &&
          "linkedAccountId" in JSON.parse(String(init?.body)),
      );
      if (!link) {
        throw new Error("expected the mortgage to be linked to the new home");
      }
      expect(JSON.parse(bodyOf(link))).toEqual({ linkedAccountId: ACCOUNT_ID });
      expect(posts(fetchSpy).some(([url]) => String(url).includes("mortgage-with-property"))).toBe(
        false,
      );
      expect(mockRevalidate).toHaveBeenCalled();
    });

    test("with no value entered, nothing is added and no equity shows", async () => {
      setApiEnv();
      loaderData = noHome();
      const fetchSpy = okFetch();
      const { findAllByText } = customRender(<MortgageContainer />);
      await openEdit();
      fireEvent.change(field(/^Interest rate/), { target: { value: "4.6" } });
      save();
      await findAllByText(/^Saved /);
      expect(posts(fetchSpy).some(([url]) => String(url) === "/api/accounts")).toBe(false);
    });

    test("with two homes the value comes from Accounts and is not offered", async () => {
      setApiEnv();
      loaderData = {
        ...loaded(),
        accounts: [
          ...loaded().accounts,
          { id: "home2", name: "Holiday cottage", type: "Property", balance: 150_000 },
        ],
      };
      const fetchSpy = okFetch();
      const { container, findAllByText } = customRender(<MortgageContainer />);
      // One mortgage against several homes would misstate the equity: no row, no line.
      expect(container.querySelector("[data-testid='mortgage-equity']")).toBeNull();
      await openEdit();
      const dialog = within(screen.getByRole("dialog"));
      expect(dialog.queryByTestId("home-equity-line")).toBeNull();
      expect(dialog.queryByLabelText(/^What your home is worth/)).toBeNull();
      expect(
        dialog.getByText(
          "You have more than one property on Accounts, so we cannot tell which is your home.",
        ),
      ).toBeDefined();
      fireEvent.change(field(/^Interest rate/), { target: { value: "4.6" } });
      save();
      await findAllByText(/^Saved /);
      expect(patches(fetchSpy).some(([url]) => /\/accounts\/home2?$/.test(String(url)))).toBe(
        false,
      );
      expect(posts(fetchSpy).some(([url]) => String(url) === "/api/accounts")).toBe(false);
    });

    test("with two homes, choosing one links the mortgage to it", async () => {
      setApiEnv();
      loaderData = {
        ...loaded(),
        accounts: [
          ...loaded().accounts,
          { id: "home2", name: "Holiday cottage", type: "Property", balance: 150_000 },
        ],
      };
      const fetchSpy = okFetch();
      const { findAllByText } = customRender(<MortgageContainer />);
      fireEvent.click(screen.getByRole("button", { name: "Choose your home" }));
      const choice = await screen.findByLabelText("Which property is this mortgage on");
      fireEvent.change(choice, { target: { value: "home2" } });
      save();
      await findAllByText("Saved property");
      const sent = patches(fetchSpy).filter(([url]) => String(url).endsWith("/accounts/m1"));
      expect(sent).toHaveLength(1);
      expect(JSON.parse(bodyOf(sent[0]))).toEqual({ linkedAccountId: "home2" });
    });

    test("a property chosen for one mortgage is not carried to another", async () => {
      setApiEnv();
      loaderData = {
        ...loaded(),
        accounts: [
          ...loaded().accounts,
          { id: "home2", name: "Holiday cottage", type: "Property", balance: 150_000 },
          { id: "m2", name: "Second charge", type: "Mortgage", balance: -30_000, interestRate: 5 },
        ],
      };
      const fetchSpy = okFetch();
      const { findAllByText } = customRender(<MortgageContainer />);
      fireEvent.click(screen.getByRole("button", { name: "Choose your home" }));
      const choice = await screen.findByLabelText("Which property is this mortgage on");
      fireEvent.change(choice, { target: { value: "home2" } });
      fireEvent.change(within(screen.getByRole("dialog")).getByLabelText("Mortgage account"), {
        target: { value: "m2" },
      });
      fireEvent.change(field(/^Interest rate/), { target: { value: "4.6" } });
      save();
      await findAllByText(/^Saved /);
      const sent = patches(fetchSpy).filter(([url]) => String(url).endsWith("/accounts/m2"));
      expect(sent).toHaveLength(1);
      expect(JSON.parse(bodyOf(sent[0]))).not.toHaveProperty("linkedAccountId");
    });

    test("the home is the property the mortgage is linked to, even with two possible homes", async () => {
      loaderData = {
        ...loaded({ linkedAccountId: "home2" }),
        accounts: [
          ...loaded({ linkedAccountId: "home2" }).accounts,
          { id: "home2", name: "Cottage", type: "Property", balance: 400_000 },
        ],
      };
      const { container } = customRender(<MortgageContainer />);
      // Equity against the linked home: 400,000 - 135,400 = 264,600.
      const row = container.querySelector("[data-testid='mortgage-equity']") as HTMLElement;
      expect(row.textContent).toContain("£264,600");
      // Loan to value against it: 135,400 / 400,000 = 33.85%, shown as 33.9%.
      expect(savedText(container)).toContain("33.9%");
      await openEdit();
      expect(field(/^What your home is worth/).value).toContain("400,000");
    });

    test("a rental property is never offered as the home value (HM-3)", async () => {
      loaderData = noHome();
      loaderData.accounts = [
        ...loaderData.accounts,
        { id: "r1", name: "Flat 2", type: "Property", accountSubtype: "rental", balance: 200_000 },
      ];
      const { container } = customRender(<MortgageContainer />);
      expect(container.querySelector("[data-testid='mortgage-equity']")).toBeNull();
      await openEdit();
      expect(field(/^What your home is worth/).value).toBe("");
    });
  });
});

const withSecond = () => ({
  ...loaded(),
  accounts: [
    ...loaded().accounts,
    account({
      id: "m2",
      name: "Second charge",
      balance: -20_000,
      interestRate: 3,
      termMonths: 300,
    }),
  ],
});

const withPayment = () => ({
  accounts: [
    account({ interestRate: 4.5, termMonths: 240, monthlyContribution: 1250 }),
    { id: "home", name: "Home", type: "Property", balance: 350_000 },
  ],
  accountDetails: [],
  userProfile: {},
});

const estimate = () =>
  within(screen.getByRole("dialog")).getByText("Monthly payment (estimate)").parentElement
    ?.textContent ?? "";

const hideZone = () => fireEvent.click(screen.getByRole("button", { name: "Hide estimate" }));

const summaryLine = (container: HTMLElement) =>
  container.querySelector("[data-testid='scenario-zone-summary']")?.textContent ?? "";

const accountPatches = (fetchSpy: FetchSpy, id: string) =>
  patches(fetchSpy).filter(([url]) => String(url).endsWith(`/accounts/${id}`));

describe("<MortgageContainer /> saved figures, saves and the what-if zone in detail", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    loaderData = defaultLoaderData();
    searchParams = new URLSearchParams();
    mockNavigate.mockReset();
    mockRevalidate.mockReset();
  });

  const prompt = (container: HTMLElement) =>
    container.querySelector("#mortgage-prompt")?.textContent ?? "";

  describe("saving", () => {
    test("emptied balance, rate and term fields send nothing and reload nothing", async () => {
      setApiEnv();
      loaderData = loaded();
      const fetchSpy = okFetch();
      const { findByText } = customRender(<MortgageContainer />);
      await openEdit();
      fireEvent.change(field(/^Remaining balance/), { target: { value: "" } });
      fireEvent.change(field(/^Interest rate/), { target: { value: "" } });
      fireEvent.change(field(/^Years left/), { target: { value: "" } });
      fireEvent.change(field(/^Months/), { target: { value: "" } });
      save();
      await findByText("No changes to save");
      expect(accountPatches(fetchSpy, "m1")).toHaveLength(0);
      // The one reload is the profile save's own (useUserProfile); the page adds none.
      expect(mockRevalidate).toHaveBeenCalledTimes(1);
    });

    test("a saved change reloads the saved data once, marks the home as mortgaged and dates the save", async () => {
      setApiEnv();
      loaderData = loaded();
      const fetchSpy = okFetch();
      const { container, findByText } = customRender(<MortgageContainer />);
      await openEdit();
      fireEvent.change(field(/^Interest rate/), { target: { value: "4.6" } });
      save();
      await findByText("Saved interest rate");
      // One reload from the profile save (useUserProfile) and one from the page.
      expect(mockRevalidate).toHaveBeenCalledTimes(2);
      const profilePatch = patches(fetchSpy).find(([url]) => String(url).endsWith("/user-profile"));
      if (!profilePatch) {
        throw new Error("expected a profile PATCH");
      }
      expect(JSON.parse(String(profilePatch[1]?.body))).toEqual({
        hasMortgage: true,
      });
      const today = new Date().toLocaleDateString("en-GB", {
        day: "numeric",
        month: "long",
        year: "numeric",
      });
      expect(container.querySelector("#mortgage-summary")?.textContent).toContain(
        `Last updated ${today}`,
      );
    });

    test("a monthly payment of 0 is not saved", async () => {
      setApiEnv();
      loaderData = loaded();
      const fetchSpy = okFetch();
      const { findByText } = customRender(<MortgageContainer />);
      await openEdit();
      const input = field(/^Monthly payment/);
      fireEvent.change(input, { target: { value: "0" } });
      fireEvent.blur(input);
      save();
      await findByText("No changes to save");
      expect(accountPatches(fetchSpy, "m1")).toHaveLength(0);
    });

    test("a home value of 0 is not saved", async () => {
      setApiEnv();
      loaderData = loaded();
      const fetchSpy = okFetch();
      const { findByText } = customRender(<MortgageContainer />);
      await openEdit();
      const input = field(/^What your home is worth/);
      fireEvent.change(input, { target: { value: "0" } });
      fireEvent.blur(input);
      save();
      await findByText("No changes to save");
      expect(accountPatches(fetchSpy, "home")).toHaveLength(0);
    });

    test("the saved message goes after 3 seconds", async () => {
      // Fake timers that still advance on their own, so the save's promises settle; the 3 second
      // hide is then stepped through instead of waited for.
      vi.useFakeTimers({ shouldAdvanceTime: true });
      try {
        setApiEnv();
        loaderData = loaded();
        okFetch();
        const { findByText, queryByText } = customRender(<MortgageContainer />);
        await openEdit();
        fireEvent.change(field(/^Interest rate/), { target: { value: "4.6" } });
        save();
        await findByText("Saved interest rate");
        act(() => {
          vi.advanceTimersByTime(2900);
        });
        expect(queryByText("Saved interest rate")).not.toBeNull();
        act(() => {
          vi.advanceTimersByTime(200);
        });
        expect(queryByText("Saved interest rate")).toBeNull();
      } finally {
        vi.useRealTimers();
      }
    });

    test("a saved home value shows in the equity at once", async () => {
      setApiEnv();
      loaderData = loaded();
      okFetch();
      const { container, findByText } = customRender(<MortgageContainer />);
      await openEdit();
      fireEvent.change(field(/^What your home is worth/), { target: { value: "360000" } });
      save();
      await findByText(/Saved home value/);
      // 360,000 - 135,400 = 224,600.
      const equity = container.querySelector("[data-testid='mortgage-equity']") as HTMLElement;
      expect(equity.textContent).toContain("£224,600");
    });

    test("a term saved with a home value shows as the new years left", async () => {
      setApiEnv();
      loaderData = loaded();
      okFetch();
      const { container, findByText } = customRender(<MortgageContainer />);
      await openEdit();
      fireEvent.change(field(/^Years left/), { target: { value: "18" } });
      fireEvent.change(field(/^Months/), { target: { value: "0" } });
      fireEvent.change(field(/^What your home is worth/), { target: { value: "360000" } });
      save();
      await findByText(/Saved term and home value/);
      // 18 years and 0 months is 216 months, shown as 18 years.
      expect(container.querySelector("#mortgage-summary")?.textContent).toContain("18 years");
    });

    test("reopening the form after a failed save shows no old error and the saved repayment type", async () => {
      setApiEnv();
      loaderData = loaded();
      vi.spyOn(globalThis, "fetch").mockImplementation(async (url, init) =>
        String(url).includes("/accounts/")
          ? new Response(JSON.stringify({ message: "nope" }), { status: 500 })
          : contractFetch()(url, init),
      );
      const { findByRole, getByRole, queryByRole } = customRender(<MortgageContainer />);
      await openEdit();
      fireEvent.change(field(/^Interest rate/), { target: { value: "4.6" } });
      fireEvent.click(getByRole("radio", { name: /Interest-only/ }));
      save();
      await findByRole("alert");
      fireEvent.click(getByRole("button", { name: "Cancel" }));
      await openEdit();
      expect(queryByRole("alert")).toBeNull();
      expect((getByRole("radio", { name: /Repayment/ }) as HTMLInputElement).checked).toBe(true);
    });
  });

  describe("the edit form", () => {
    test("choosing another account fills the form with that account's figures", async () => {
      loaderData = {
        ...loaded(),
        accounts: [
          ...loaded().accounts,
          account({
            id: "m2",
            name: "Second charge",
            balance: -20_000,
            interestRate: 3,
            termMonths: 300,
            monthlyContribution: 400,
          }),
        ],
      };
      const { getByLabelText } = customRender(<MortgageContainer />);
      await openEdit();
      const select = getByLabelText("Mortgage account") as HTMLSelectElement;
      fireEvent.change(select, { target: { value: "m2" } });
      expect(field(/^Remaining balance/).value).toContain("20,000");
      expect(field(/^Interest rate/).value).toBe("3");
      // 300 months is 25 years and 0 months.
      expect(field(/^Years left/).value).toBe("25");
      expect(field(/^Months/).value).toBe("0");
      expect(field(/^Monthly payment/).value).toContain("400");
      // m1 has no saved payment, so its field is empty again.
      fireEvent.change(select, { target: { value: "m1" } });
      expect(field(/^Monthly payment/).value).toBe("");
    });

    test("a term that is not saved leaves both term fields empty", async () => {
      const { getByRole } = customRender(<MortgageContainer />);
      fireEvent.click(getByRole("button", { name: "Add mortgage details" }));
      await screen.findByRole("dialog");
      expect(field(/^Years left/).value).toBe("");
      expect(field(/^Months/).value).toBe("");
    });

    test("the payment estimate needs a balance, a rate and a term", async () => {
      loaderData = loaded();
      customRender(<MortgageContainer />);
      await openEdit();
      // 135,400 at 4.5% over 240 months: r = 0.00375, (1 + r)^240 = 2.4555,
      // 135,400 x 0.00375 x 2.4555 / 1.4555 = 856.6, shown as £857.
      expect(estimate()).toContain("£857");
      fireEvent.change(field(/^Interest rate/), { target: { value: "" } });
      expect(estimate()).not.toContain("£");
      fireEvent.change(field(/^Interest rate/), { target: { value: "4.5" } });
      fireEvent.change(field(/^Remaining balance/), { target: { value: "" } });
      expect(estimate()).not.toContain("£");
      fireEvent.change(field(/^Remaining balance/), { target: { value: "135400" } });
      fireEvent.change(field(/^Years left/), { target: { value: "" } });
      fireEvent.change(field(/^Months/), { target: { value: "" } });
      expect(estimate()).not.toContain("£");
    });
  });

  describe("what the page reads", () => {
    test("asks for the balance when only the rate and term are saved", () => {
      loaderData = {
        accounts: [account({ balance: 0, interestRate: 4.5, termMonths: 240 })],
        accountDetails: [],
        userProfile: {},
      };
      const { getByRole } = customRender(<MortgageContainer />);
      expect(
        getByRole("heading", {
          name: "Add your balance to see when the term ends and what overpaying would change",
        }),
      ).toBeDefined();
    });

    test("an account with no balance falls back to the profile's mortgage balance", () => {
      loaderData = {
        accounts: [account({ balance: 0, interestRate: 4.5, termMonths: 240 })],
        accountDetails: [],
        userProfile: { mortgageBalance: 120_000 },
      };
      const { container } = customRender(<MortgageContainer />);
      expect(container.querySelector("[data-tone='hero']")?.textContent).toContain("£120,000");
    });

    test("an interest-only payment shows in the partial state, with at most two figures", () => {
      loaderData = {
        ...defaultLoaderData(),
        accounts: [account({ interestRate: 4.5, repaymentType: "interest-only" })],
      };
      const { container } = customRender(<MortgageContainer />);
      const text = prompt(container);
      // Interest-only: 135,400 x 0.045 / 12 = 507.75, shown as £508.
      expect(text).toContain("Monthly payment");
      expect(text).toContain("£508");
      // The rate is the third known figure, so it is left out.
      expect(text).not.toContain("4.5%");
    });

    test("a balance alone shows no rate or years left figure", () => {
      const { container } = customRender(<MortgageContainer />);
      const figures = container.querySelector("#mortgage-prompt dl")?.textContent ?? "";
      expect(figures).toContain("Remaining balance");
      expect(figures).not.toContain("Interest rate");
      expect(figures).not.toContain("Years left");
    });

    test("a saved term shows as years left beside the balance", () => {
      loaderData = { ...defaultLoaderData(), accounts: [account({ termMonths: 240 })] };
      const { container } = customRender(<MortgageContainer />);
      const figures = container.querySelector("#mortgage-prompt dl")?.textContent ?? "";
      expect(figures).toContain("Years left");
      expect(figures).toContain("20 years");
    });

    test("buy to let never shows years left, even with a saved term", () => {
      const [mortgage, rental] = btlAccounts();
      loaderData = {
        accounts: [{ ...mortgage, interestRate: null, termMonths: 240 }, rental],
        accountDetails: [],
        userProfile: {},
      };
      const { container } = customRender(<MortgageContainer />);
      expect(prompt(container)).not.toContain("Years left");
    });

    test("buy to let ignores a monthly payment saved on its account for the hero", () => {
      const [mortgage, rental] = btlAccounts();
      loaderData = {
        accounts: [{ ...mortgage, monthlyContribution: 700 }, rental],
        accountDetails: [],
        userProfile: {},
      };
      const { container } = customRender(<MortgageContainer />);
      const hero = container.querySelector("[data-tone='hero']")?.textContent ?? "";
      expect(hero).toContain("Remaining balance");
      expect(hero).toContain("£150,000");
      expect(hero).not.toContain("£700");
    });

    test("the buy-to-let hero subline names the repayment type in lower case", () => {
      loaderData = { accounts: btlAccounts(), accountDetails: [], userProfile: {} };
      const { container } = customRender(<MortgageContainer />);
      expect(container.querySelector("[data-tone='hero']")?.textContent).toContain(
        "Buy to let, interest-only",
      );
    });

    test("Edit on Accounts in the buy-to-let overview goes to Accounts", () => {
      loaderData = { accounts: btlAccounts(), accountDetails: [], userProfile: {} };
      customRender(<MortgageContainer />);
      fireEvent.click(screen.getByRole("button", { name: "Edit on Accounts" }));
      expect(mockNavigate).toHaveBeenCalledWith("/app/accounts");
    });

    test("with no rental saved, the overview adds it on the mortgage's own form", () => {
      const [mortgage] = btlAccounts();
      loaderData = {
        accounts: [{ ...mortgage, linkedAccountId: null }],
        accountDetails: [],
        userProfile: {},
      };
      customRender(<MortgageContainer />);
      expect(screen.getByText("No rental property saved yet")).toBeDefined();
      expect(screen.queryByRole("button", { name: "Edit on Accounts" })).toBeNull();
      fireEvent.click(screen.getByRole("button", { name: "Add the property you let" }));
      // The form that adds the rental and links it (see "adds a rental and links it").
      expect(screen.getByLabelText(/^What the property is worth/)).toBeDefined();
      expect(mockNavigate).not.toHaveBeenCalled();
    });

    test("a rental with a blank or missing name is listed by the standard label", () => {
      const [mortgage, rental] = btlAccounts();
      loaderData = {
        accounts: [
          mortgage,
          { ...rental, name: "   " },
          { id: "r2", type: "Property", accountSubtype: "rental", balance: 180_000 },
        ],
        accountDetails: [],
        userProfile: {},
      };
      customRender(<MortgageContainer />);
      expect(screen.getAllByText("Buy-to-let property")).toHaveLength(2);
    });

    test("Your details names the selected mortgage account", () => {
      loaderData = loaded();
      const { container } = customRender(<MortgageContainer />);
      expect(container.querySelector("#mortgage-summary")?.textContent).toContain(
        "HSBC Fixed Mortgage",
      );
    });

    test("buy to let loan to value uses the rental even when a home is saved too", () => {
      loaderData = { ...loaded(), accounts: [...loaded().accounts, ...btlAccounts()] };
      const { container } = customRender(<MortgageContainer />);
      selectTab("Buy to let");
      const saved = container.querySelector("#mortgage-saved")?.textContent ?? "";
      // 150,000 / 250,000 = 60%; the home's 135,400 / 350,000 = 38.7% belongs to the other tab.
      expect(saved).toContain("60%");
      expect(saved).not.toContain("38.7%");
    });

    test("the tabs show when the profile says there is a mortgage and Accounts holds buy to let", () => {
      loaderData = {
        accounts: btlAccounts(),
        accountDetails: [],
        userProfile: { hasMortgage: true },
      };
      customRender(<MortgageContainer />);
      expect(screen.getByRole("tablist", { name: "Property type" })).toBeDefined();
    });

    test("a fixed rate ending in exactly 6 months is shown, and one in 7 months is not", () => {
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(new Date("2026-11-20T12:00:00Z"));
      // 20 May 2027 is (2027 - 2026) x 12 + (5 - 11) = 6 months after 20 November 2026.
      loaderData = loaded({ fixedRateEndDate: "2027-05-20" });
      const { container, unmount } = customRender(<MortgageContainer />);
      expect(container.querySelector("#mortgage-refinance-warning")).not.toBeNull();
      unmount();
      loaderData = loaded({ fixedRateEndDate: "2027-06-20" });
      const second = customRender(<MortgageContainer />);
      expect(second.container.querySelector("#mortgage-refinance-warning")).toBeNull();
    });

    test("last updated is the latest month of the selected account, whatever the row order", () => {
      loaderData = {
        ...loaded(),
        accountDetails: [
          { accountId: "m1", month: 3, year: 2026, value: -135_400 },
          { accountId: "m1", month: 12, year: 2025, value: -137_000 },
          { accountId: "m1", month: 1, year: 2026, value: -136_200 },
          { accountId: "home", month: 9, year: 2026, value: 350_000 },
        ],
      };
      const { container } = customRender(<MortgageContainer />);
      const summary = container.querySelector("#mortgage-summary")?.textContent ?? "";
      expect(summary).toContain("Last updated March 2026");
    });

    test("a profile date that is not a date gives no last updated line", () => {
      loaderData = { ...loaded(), accountDetails: [], userProfile: { updatedAt: "not a date" } };
      const { container } = customRender(<MortgageContainer />);
      expect(container.querySelector("#mortgage-summary")?.textContent).not.toContain(
        "Last updated",
      );
    });
  });

  describe("when the loader brings new data", () => {
    test("a mortgage added since the page loaded is picked up with its figures", () => {
      loaderData = { accounts: [], accountDetails: [], userProfile: { hasMortgage: true } };
      const { container, rerender } = customRender(<MortgageContainer />);
      expect(container.querySelector("#mortgage-empty")).not.toBeNull();
      loaderData = loaded();
      rerender(<MortgageContainer />);
      expect(container.querySelector("[data-tone='hero']")?.textContent).toContain("£135,400");
    });

    test("a profile that now says there is a mortgage changes the empty state", () => {
      loaderData = { accounts: [], accountDetails: [], userProfile: {} };
      const { rerender } = customRender(<MortgageContainer />);
      expect(screen.getByRole("heading", { name: "No mortgage added" })).toBeDefined();
      loaderData = { accounts: [], accountDetails: [], userProfile: { hasMortgage: true } };
      rerender(<MortgageContainer />);
      expect(screen.getByRole("heading", { name: "No mortgage account added" })).toBeDefined();
    });

    test("the shown mortgage deleted elsewhere gives way to the one that is left", () => {
      loaderData = withSecond();
      const { container, rerender } = customRender(<MortgageContainer />);
      expect(container.querySelector("[data-tone='hero']")?.textContent).toContain("£135,400");
      loaderData = {
        ...withSecond(),
        accounts: withSecond().accounts.filter((a) => a.id !== "m1"),
      };
      rerender(<MortgageContainer />);
      expect(container.querySelector("[data-tone='hero']")?.textContent).toContain("£20,000");
      expect(savedText(container)).toContain("Second charge");
      expect(savedText(container)).not.toContain("135,400");
    });

    test("the only mortgage deleted elsewhere leaves the empty state", () => {
      loaderData = loaded();
      const { container, rerender } = customRender(<MortgageContainer />);
      loaderData = { ...loaded(), accounts: [] };
      rerender(<MortgageContainer />);
      expect(container.querySelector("#mortgage-empty")).not.toBeNull();
      expect(container.textContent).not.toContain("135,400");
    });

    test("the last buy-to-let mortgage deleted elsewhere returns to the home mortgage", () => {
      loaderData = { ...loaded(), accounts: [...loaded().accounts, ...btlAccounts()] };
      const { container, rerender } = customRender(<MortgageContainer />);
      selectTab("Buy to let");
      expect(container.querySelector("[data-tone='hero']")?.textContent).toContain("£150,000");
      loaderData = loaded();
      rerender(<MortgageContainer />);
      expect(container.querySelector("[data-tone='hero']")?.textContent).toContain("£135,400");
    });

    test.each([
      ["balance", { balance: 0 }],
      ["interest rate", { interestRate: null }],
      ["years left", { termMonths: null }],
    ])("a %s removed elsewhere is asked for, never kept", (missing, removed) => {
      loaderData = loaded();
      const { rerender } = customRender(<MortgageContainer />);
      loaderData = { ...loaded(removed), accountDetails: [] };
      rerender(<MortgageContainer />);
      expect(
        screen.getByRole("heading", {
          name: `Add your ${missing} to see when the term ends and what overpaying would change`,
        }),
      ).toBeDefined();
    });

    test("a rate saved here shows until the reload, then a later change made elsewhere does", async () => {
      setApiEnv();
      // The save answers with accountWithDetailsFixture's version.
      const savedVersion = Date.parse(accountWithDetailsFixture.updatedAt);
      const at = (ms: number) => new Date(savedVersion + ms).toISOString();
      loaderData = loaded({ updatedAt: at(-1000) });
      okFetch();
      const { container, rerender, findByText } = customRender(<MortgageContainer />);
      await openEdit();
      fireEvent.change(field(/^Interest rate/), { target: { value: "4.6" } });
      save();
      await findByText("Saved interest rate");
      expect(savedText(container)).toContain("4.6%");
      loaderData = loaded({ updatedAt: at(1000), interestRate: 3.9 });
      rerender(<MortgageContainer />);
      expect(savedText(container)).toContain("3.9%");
      expect(savedText(container)).not.toContain("4.6%");
    });

    test("a balance removed elsewhere while the form is open is not put back by the next save", async () => {
      setApiEnv();
      loaderData = loaded();
      const fetchSpy = okFetch();
      const { rerender, findByText } = customRender(<MortgageContainer />);
      await openEdit();
      fireEvent.change(field(/^Interest rate/), { target: { value: "4.6" } });
      loaderData = { ...loaded({ balance: 0 }), accountDetails: [] };
      rerender(<MortgageContainer />);
      save();
      await findByText("Saved interest rate");
      const [[, init]] = accountPatches(fetchSpy, "m1");
      expect(init?.body).toBe(JSON.stringify({ interestRate: 4.6 }));
    });

    test("a figure typed back after a part-failed save is sent", async () => {
      setApiEnv();
      loaderData = loaded();
      const ok = contractFetch();
      const fetchSpy = vi
        .spyOn(globalThis, "fetch")
        .mockImplementation(async (input, init) =>
          String(input).endsWith("/accounts/home")
            ? new Response(JSON.stringify({ message: "nope" }), { status: 500 })
            : ok(input, init),
        );
      const { rerender, findByText } = customRender(<MortgageContainer />);
      await openEdit();
      fireEvent.change(field(/^Interest rate/), { target: { value: "4.6" } });
      fireEvent.change(field(/^What your home is worth/), { target: { value: "360000" } });
      save();
      await findByText(EDIT_MORTGAGE.homeValueNotSaved);
      // Changed elsewhere since: a retry for the home value alone does not put 4.6 back.
      loaderData = loaded({ updatedAt: "2099-01-01T00:00:00.000Z", interestRate: 4.8 });
      rerender(<MortgageContainer />);
      save();
      await waitFor(() => expect(accountPatches(fetchSpy, "home")).toHaveLength(2));
      expect(accountPatches(fetchSpy, "m1")).toHaveLength(1);
      await findByText(EDIT_MORTGAGE.homeValueNotSaved);
      fireEvent.change(field(/^Interest rate/), { target: { value: "4.5" } });
      save();
      await waitFor(() => expect(accountPatches(fetchSpy, "m1")).toHaveLength(2));
      expect(accountPatches(fetchSpy, "m1")[1]?.[1]?.body).toBe(
        JSON.stringify({ interestRate: 4.5 }),
      );
    });

    test("a fixed rate end date stored by a part-failed save is not sent again by the retry", async () => {
      setApiEnv();
      loaderData = loaded({ fixedRateEndDate: "2099-10-01" });
      const ok = contractFetch();
      const fetchSpy = vi
        .spyOn(globalThis, "fetch")
        .mockImplementation(async (input, init) =>
          String(input).endsWith("/accounts/home")
            ? new Response(JSON.stringify({ message: "nope" }), { status: 500 })
            : ok(input, init),
        );
      const { rerender, findByText } = customRender(<MortgageContainer />);
      await openEdit();
      fireEvent.click(field(/^Fixed rate end date/));
      fireEvent.click(await screen.findByRole("button", { name: "15 Oct 2099" }));
      fireEvent.change(field(/^What your home is worth/), { target: { value: "360000" } });
      save();
      await findByText(EDIT_MORTGAGE.homeValueNotSaved);
      expect(accountPatches(fetchSpy, "m1")).toHaveLength(1);
      // Another device then saves a later date, and the page reloads it.
      loaderData = loaded({
        updatedAt: "2099-01-01T00:00:00.000Z",
        fixedRateEndDate: "2100-03-31",
      });
      rerender(<MortgageContainer />);
      save();
      await waitFor(() => expect(accountPatches(fetchSpy, "home")).toHaveLength(2));
      expect(accountPatches(fetchSpy, "m1")).toHaveLength(1);
    });

    test("the account cannot be switched while a save is being sent", async () => {
      setApiEnv();
      loaderData = withSecond();
      const ok = contractFetch();
      let release: (() => void) | undefined;
      const held = new Promise<void>((resolve) => {
        release = resolve;
      });
      const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
        await held;
        return ok(input, init);
      });
      const { findByText } = customRender(<MortgageContainer />);
      await openEdit();
      fireEvent.change(field(/^Interest rate/), { target: { value: "4.6" } });
      save();
      fireEvent.change(screen.getByLabelText("Mortgage account"), { target: { value: "m2" } });
      // Escape does not close it either: opened again, it would be a form the save then closes.
      fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape", code: "Escape" });
      expect(screen.getByRole("dialog")).toBeDefined();
      release?.();
      await findByText("Saved interest rate");
      expect(accountPatches(fetchSpy, "m1")).toHaveLength(1);
      expect(accountPatches(fetchSpy, "m2")).toHaveLength(0);
    });

    test("choosing another account shows and saves that mortgage's own home, never the first's", async () => {
      setApiEnv();
      const accounts = [
        account({ interestRate: 4.5, termMonths: 240, linkedAccountId: "home" }),
        account({
          id: "m2",
          name: "Second",
          interestRate: 3,
          termMonths: 300,
          linkedAccountId: "home2",
          repaymentType: "interest-only",
        }),
        { id: "home", name: "Home", type: "Property", balance: 350_000 },
        { id: "home2", name: "Cottage", type: "Property", balance: 210_000 },
      ];
      loaderData = { accounts, accountDetails: [], userProfile: {} };
      const fetchSpy = okFetch();
      const { findByText } = customRender(<MortgageContainer />);
      await openEdit();
      fireEvent.change(field(/^What your home is worth/), { target: { value: "360000" } });
      fireEvent.change(screen.getByLabelText("Mortgage account"), { target: { value: "m2" } });
      expect(field(/^What your home is worth/).value).toBe("210,000");
      expect(screen.getByRole("radio", { name: /Interest-only/ })).toHaveProperty("checked", true);
      save();
      await findByText("No changes to save");
      expect(accountPatches(fetchSpy, "home2")).toHaveLength(0);
      expect(accountPatches(fetchSpy, "m2")).toHaveLength(0);
    });

    test("a save made before a change elsewhere does not come back with the next save", async () => {
      setApiEnv();
      const savedVersion = Date.parse(accountWithDetailsFixture.updatedAt);
      const at = (ms: number) => new Date(savedVersion + ms).toISOString();
      const answers = [at(0), at(2000)];
      const ok = contractFetch();
      vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) =>
        String(input).endsWith("/accounts/m1")
          ? new Response(
              JSON.stringify({ ...accountWithDetailsFixture, updatedAt: answers.shift() }),
              { status: 200, headers: { "Content-Type": "application/json" } },
            )
          : ok(input, init),
      );
      loaderData = loaded({ updatedAt: at(-1000) });
      const { container, rerender, findByText } = customRender(<MortgageContainer />);
      await openEdit();
      fireEvent.change(field(/^Interest rate/), { target: { value: "4.6" } });
      save();
      await findByText("Saved interest rate");
      loaderData = loaded({ updatedAt: at(1000), interestRate: 3.9 });
      rerender(<MortgageContainer />);
      await openEdit();
      fireEvent.change(field(/^Years/), { target: { value: "18" } });
      save();
      await findByText("Saved term");
      expect(savedText(container)).toContain("3.9%");
      expect(savedText(container)).toContain("18 years");
    });

    test("the mortgage in the open form deleted elsewhere closes the form and says why", async () => {
      loaderData = withSecond();
      const page = (
        <ToastProvider>
          <MortgageContainer />
        </ToastProvider>
      );
      const { rerender } = customRender(page);
      await openEdit();
      fireEvent.change(field(/^Interest rate/), { target: { value: "9" } });
      loaderData = {
        ...withSecond(),
        accounts: withSecond().accounts.filter((a) => a.id !== "m1"),
      };
      rerender(
        <ToastProvider>
          <MortgageContainer />
        </ToastProvider>,
      );
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      expect(screen.getByText(FORM_CLOSED.title)).toBeDefined();
    });

    test("a mortgage added elsewhere never takes the place of the one in the open form", async () => {
      loaderData = loaded();
      const { rerender } = customRender(<MortgageContainer />);
      await openEdit();
      fireEvent.change(field(/^Interest rate/), { target: { value: "9" } });
      const [first, ...rest] = withSecond().accounts;
      loaderData = { ...withSecond(), accounts: [...rest.toReversed(), first] };
      rerender(<MortgageContainer />);
      expect(field(/^Interest rate/).value).toBe("9");
      expect(screen.getByLabelText("Mortgage account")).toHaveProperty("value", "m1");
    });

    test("what-if changes made for a mortgage deleted elsewhere go with it", () => {
      loaderData = withSecond();
      const { rerender } = customRender(<MortgageContainer />);
      openZone();
      fireEvent.click(screen.getByRole("button", { name: "Starting figures" }));
      fireEvent.change(screen.getByLabelText("Rate to try"), { target: { value: "6" } });
      expect(screen.getByRole("button", { name: "Reset to saved figures" })).toBeDefined();
      loaderData = {
        ...withSecond(),
        accounts: withSecond().accounts.filter((a) => a.id !== "m1"),
      };
      rerender(<MortgageContainer />);
      expect(screen.queryByRole("button", { name: "Reset to saved figures" })).toBeNull();
    });

    test("a buy-to-let mortgage or a rental added since the page loaded brings the tabs", () => {
      const [mortgage, rental] = btlAccounts();
      loaderData = loaded();
      const { rerender } = customRender(<MortgageContainer />);
      expect(screen.queryByRole("tablist", { name: "Property type" })).toBeNull();
      loaderData = {
        ...loaded(),
        accounts: [...loaded().accounts, { ...mortgage, linkedAccountId: null }],
      };
      rerender(<MortgageContainer />);
      expect(screen.getByRole("tablist", { name: "Property type" })).toBeDefined();
      loaderData = loaded();
      rerender(<MortgageContainer />);
      expect(screen.queryByRole("tablist", { name: "Property type" })).toBeNull();
      loaderData = { ...loaded(), accounts: [...loaded().accounts, rental] };
      rerender(<MortgageContainer />);
      expect(screen.getByRole("tablist", { name: "Property type" })).toBeDefined();
    });
  });

  describe("the what-if zone", () => {
    test("the closed summary repeats none of the figures the page shows above it", () => {
      loaderData = loaded({ interestRate: 4.125 });
      const { container } = customRender(<MortgageContainer />);
      expect(summaryLine(container)).toBe(
        "Starting from your saved mortgage figures, shown above.",
      );
    });

    test("an overpayment from either tool is summed up with the payment", () => {
      loaderData = loaded();
      const { container } = customRender(<MortgageContainer />);
      openZone();
      fireEvent.click(screen.getByRole("button", { name: "Mock overpay a hundred" }));
      hideZone();
      // 856.6 + 100 = 956.6 a month.
      expect(summaryLine(container)).toMatch(
        /^Your illustration: Monthly payment £95[67][^,]*, including £100 extra a month\.$/,
      );
      openZone();
      selectTab("Overpay or save");
      fireEvent.click(screen.getByRole("button", { name: "Mock compare two hundred" }));
      hideZone();
      expect(summaryLine(container)).toContain("including £200 extra a month");
    });

    test.each([
      ["GB", "Mock UK tax rates"],
      ["IE", "Mock no UK tax rates"],
    ])("Overpay or save for a person in %s: %s", (country, expected) => {
      loaderData = loaded();
      customRender(
        <CountryContext.Provider value={country}>
          <MortgageContainer />
        </CountryContext.Provider>,
      );
      openZone();
      selectTab("Overpay or save");
      expect(screen.getByText(expected)).toBeDefined();
    });

    const BESIDE_PENSION_TAB = "Overpay beside a pension";

    test("overpaying beside a pension opens only with its area on, with the unverified notice", async () => {
      loaderData = loaded();
      customRender(withFeatures(["mortgage", "overpayBesidePension"]));
      openZone();
      expect(screen.queryByText(/^Unverified estimate\./)).toBeNull();
      selectTab(BESIDE_PENSION_TAB);
      expect(await screen.findByLabelText("Pension growth each year")).toBeDefined();
      expect(screen.getByText(/^Unverified estimate\./)).toBeDefined();
      // One amount for every tool: typed here, it is the zone's overpayment.
      fireEvent.change(screen.getByLabelText("Less take-home pay each month input"), {
        target: { value: "200" },
      });
      expect(screen.getByRole("region", { name: "Paying into a pension" })).toBeDefined();
    });

    test("Reset is offered for the pension tool's own inputs and puts them back", async () => {
      loaderData = loaded();
      customRender(withFeatures(["mortgage", "overpayBesidePension"]));
      openZone();
      selectTab(BESIDE_PENSION_TAB);
      const growth = await screen.findByLabelText("Pension growth each year");
      expect(screen.queryByRole("button", { name: "Reset to saved figures" })).toBeNull();
      fireEvent.change(growth, { target: { value: "8" } });
      expect(growth).toHaveProperty("value", "8");
      fireEvent.click(screen.getByRole("button", { name: "Reset to saved figures" }));
      expect(growth).toHaveProperty("value", "5");
      expect(screen.queryByRole("button", { name: "Reset to saved figures" })).toBeNull();
    });

    test("a visit to buy to let puts the pension tool back, and Reset is not offered there", async () => {
      loaderData = { ...loaded(), accounts: [...loaded().accounts, ...btlAccounts()] };
      customRender(withFeatures(["mortgage", "overpayBesidePension"]));
      openZone();
      selectTab(BESIDE_PENSION_TAB);
      fireEvent.change(await screen.findByLabelText("Pension growth each year"), {
        target: { value: "8" },
      });
      expect(screen.getByRole("button", { name: "Reset to saved figures" })).toBeDefined();
      selectTab("Buy to let");
      expect(screen.queryByRole("button", { name: "Reset to saved figures" })).toBeNull();
      selectTab("Residential");
      expect(await screen.findByLabelText("Pension growth each year")).toHaveProperty("value", "5");
    });

    test("buy to let has no pension comparison", () => {
      loaderData = loaded({ accountSubtype: "btl_mortgage" });
      searchParams = new URLSearchParams("tool=beside-pension");
      customRender(withFeatures(["mortgage", "overpayBesidePension"]));
      openZone();
      expect(screen.getByRole("tab", { name: "Rate change" })).toBeDefined();
      expect(screen.queryByRole("tab", { name: BESIDE_PENSION_TAB })).toBeNull();
    });

    test.each([
      ["its area is off", ["mortgage"], "GB"],
      ["the areas are not known", null, "GB"],
      ["outside the UK", ["mortgage", "overpayBesidePension"], "IE"],
    ] satisfies Array<[string, Array<FeatureKey> | null, string]>)(
      "no pension comparison when %s, even from a link",
      (_when, features, country) => {
        loaderData = loaded();
        searchParams = new URLSearchParams("tool=beside-pension");
        customRender(withFeatures(features, country));
        expect(screen.queryByRole("tab", { name: BESIDE_PENSION_TAB })).toBeNull();
        // The link is not followed at all: the zone stays closed, on its first tool.
        openZone();
        expect(screen.getByRole("tab", { name: "Overpay" }).getAttribute("aria-selected")).toBe(
          "true",
        );
      },
    );

    test("a new rate is summed up as the payment alone, and a zero balance sums up nothing", () => {
      loaderData = loaded();
      const { container, getByLabelText, getByRole } = customRender(<MortgageContainer />);
      openZone();
      fireEvent.click(getByRole("button", { name: "Starting figures" }));
      fireEvent.change(getByLabelText("Rate to try"), { target: { value: "5" } });
      hideZone();
      // 135,400 at 5% over 240 months: r = 0.0041667, (1 + r)^240 = 2.7126,
      // 135,400 x 0.0041667 x 2.7126 / 1.7126 = 893.6.
      expect(summaryLine(container)).toMatch(/^Your illustration: Monthly payment £89[34][^,]*\.$/);
      openZone();
      fireEvent.change(getByLabelText("Balance to try"), { target: { value: "0" } });
      hideZone();
      expect(summaryLine(container)).toMatch(/^Starting from your saved mortgage figures/);
    });

    test("the rate change tool shows comparisons around the saved rate", () => {
      loaderData = loaded();
      const { container } = customRender(<MortgageContainer />);
      openZone();
      selectTab("Rate change");
      const result = container.querySelector("#rate-change-result") as HTMLElement;
      const comparisons = container.querySelector("#rate-change-comparisons") as HTMLElement;
      expect(result.textContent).toContain("Payment at 4.5%");
      expect(comparisons.textContent).toContain("Payment at 5.5%, 1 point higher");
      expect(comparisons.textContent).toContain("Payment at 3.5%, 1 point lower");
    });

    test("the rate change tool works from the saved term", () => {
      loaderData = loaded();
      const { container } = customRender(<MortgageContainer />);
      openZone();
      selectTab("Rate change");
      // At 4.5% over the saved 20 years on £135,400: £857 a month; at 5.5%: £931; at 3.5%: £785.
      const result = container.querySelector("#rate-change-result") as HTMLElement;
      const comparisons = container.querySelector("#rate-change-comparisons") as HTMLElement;
      expect(result.textContent).toContain("£857");
      expect(result.textContent).toContain("Over 20 years, repayment.");
      expect(comparisons.textContent).toContain("£931");
      expect(comparisons.textContent).toContain("£785");
    });

    test("once the balance or term to try moves, the rate change tool updates payments", () => {
      for (const [label, value] of [
        ["Balance to try", "100000"],
        ["Years left to try", "10"],
      ]) {
        loaderData = withPayment();
        const { container, getByRole, getByLabelText, unmount } = customRender(
          <MortgageContainer />,
        );
        openZone();
        fireEvent.click(getByRole("button", { name: "Starting figures" }));
        fireEvent.change(getByLabelText(label), { target: { value } });
        selectTab("Rate change");
        const result = container.querySelector("#rate-change-result") as HTMLElement;
        expect(result.textContent).not.toContain("£1,250");
        unmount();
      }
    });
  });

  describe("switching account or tab", () => {
    test("a save after choosing another account in the form goes to that account", async () => {
      setApiEnv();
      loaderData = withSecond();
      const fetchSpy = okFetch();
      const { getByLabelText, findByText } = customRender(<MortgageContainer />);
      await openEdit();
      fireEvent.change(getByLabelText("Mortgage account"), { target: { value: "m2" } });
      fireEvent.change(field(/^Interest rate/), { target: { value: "3.2" } });
      save();
      await findByText("Saved interest rate");
      expect(accountPatches(fetchSpy, "m2")).toHaveLength(1);
      expect(accountPatches(fetchSpy, "m1")).toHaveLength(0);
    });

    test("choosing an account missing one figure asks for it, never keeping the first account's", async () => {
      const cases: Array<[RawAccount, string]> = [
        [{ balance: 0, interestRate: 3, termMonths: 300 }, "balance"],
        [{ balance: -20_000, termMonths: 300 }, "interest rate"],
        [{ balance: -20_000, interestRate: 3 }, "years left"],
      ];
      for (const [figures, missing] of cases) {
        loaderData = {
          ...loaded(),
          accounts: [
            ...loaded().accounts,
            account({ id: "m2", name: "Second charge", ...figures }),
          ],
        };
        const { getByLabelText, getByRole, unmount } = customRender(<MortgageContainer />);
        await openEdit();
        fireEvent.change(getByLabelText("Mortgage account"), { target: { value: "m2" } });
        fireEvent.click(getByRole("button", { name: "Cancel" }));
        expect(
          getByRole("heading", {
            name: `Add your ${missing} to see when the term ends and what overpaying would change`,
          }),
        ).toBeDefined();
        unmount();
      }
    });

    test("choosing another account drops what-if changes", async () => {
      loaderData = withSecond();
      const { getByRole, getByLabelText, queryByRole } = customRender(<MortgageContainer />);
      openZone();
      fireEvent.click(getByRole("button", { name: "Starting figures" }));
      fireEvent.change(getByLabelText("Rate to try"), { target: { value: "6" } });
      expect(getByRole("button", { name: "Reset to saved figures" })).toBeDefined();
      await openEdit();
      fireEvent.change(getByLabelText("Mortgage account"), { target: { value: "m2" } });
      fireEvent.click(getByRole("button", { name: "Cancel" }));
      expect(queryByRole("button", { name: "Reset to saved figures" })).toBeNull();
    });

    test("switching tab drops what-if changes and the last save's date, and switching back reads the home mortgage", async () => {
      setApiEnv();
      loaderData = { ...loaded(), accounts: [...loaded().accounts, ...btlAccounts()] };
      okFetch();
      const { container, getByRole, getByLabelText, findByText, queryByRole } = customRender(
        <MortgageContainer />,
      );
      await openEdit();
      fireEvent.change(field(/^Interest rate/), { target: { value: "4.6" } });
      save();
      await findByText("Saved interest rate");
      openZone();
      fireEvent.click(getByRole("button", { name: "Starting figures" }));
      fireEvent.change(getByLabelText("Rate to try"), { target: { value: "6" } });
      selectTab("Buy to let");
      expect(queryByRole("button", { name: "Reset to saved figures" })).toBeNull();
      // The buy-to-let rows have no stored months and the profile no date, so no line at all.
      expect(container.querySelector("#mortgage-summary")?.textContent).not.toContain(
        "Last updated",
      );
      hideZone();
      expect(summaryLine(container)).toMatch(/^Starting from your saved mortgage figures/);
      expect(summaryLine(container)).not.toContain("20 years");
      selectTab("Residential");
      expect(container.querySelector("[data-tone='hero']")?.textContent).toContain("£135,400");
    });

    test("a buy-to-let mortgage with no balance or rate asks for both, never keeping the home's", () => {
      const [mortgage, rental] = btlAccounts();
      loaderData = {
        ...loaded(),
        accounts: [...loaded().accounts, { ...mortgage, balance: 0, interestRate: null }, rental],
      };
      const { getByRole } = customRender(<MortgageContainer />);
      selectTab("Buy to let");
      expect(
        getByRole("heading", {
          name: "Add your buy to let mortgage balance and interest rate to see your monthly payment and what overpaying would change",
        }),
      ).toBeDefined();
    });

    test("the tabs show when the profile says the home is mortgaged and Accounts holds buy to let", () => {
      loaderData = {
        accounts: btlAccounts(),
        accountDetails: [],
        userProfile: { housingStatus: "mortgage" },
      };
      customRender(<MortgageContainer />);
      expect(screen.getByRole("tablist", { name: "Property type" })).toBeDefined();
    });
  });

  describe("more saving outcomes", () => {
    test("a balance of 0 is not listed as a known figure", () => {
      loaderData = {
        accounts: [account({ balance: 0, interestRate: 4.5, termMonths: 240 })],
        accountDetails: [],
        userProfile: {},
      };
      const { container } = customRender(<MortgageContainer />);
      const figures = container.querySelector("#mortgage-prompt dl")?.textContent ?? "";
      expect(figures).not.toContain("Remaining balance");
      expect(figures).toContain("Interest rate");
    });

    test("loan to value follows a home value saved on this page", async () => {
      setApiEnv();
      loaderData = loaded();
      okFetch();
      const { container, findByText } = customRender(<MortgageContainer />);
      await openEdit();
      fireEvent.change(field(/^What your home is worth/), { target: { value: "360000" } });
      save();
      await findByText(/Saved home value/);
      // 135,400 / 360,000 = 37.61%, shown as 37.6%.
      expect(container.querySelector("#mortgage-saved")?.textContent).toContain("37.6%");
    });

    test("a failed home value after the mortgage saved reloads the saved data", async () => {
      setApiEnv();
      loaderData = loaded();
      const ok = contractFetch();
      vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) =>
        String(input).endsWith("/accounts/home")
          ? new Response(JSON.stringify({ message: "nope" }), { status: 500 })
          : ok(input, init),
      );
      const { findByText } = customRender(<MortgageContainer />);
      await openEdit();
      fireEvent.change(field(/^Interest rate/), { target: { value: "4.6" } });
      fireEvent.change(field(/^What your home is worth/), { target: { value: "360000" } });
      save();
      await findByText(EDIT_MORTGAGE.homeValueNotSaved);
      // One reload from the profile save (useUserProfile) and one after the failed home value.
      expect(mockRevalidate).toHaveBeenCalledTimes(2);
    });

    test("a refused profile save shows no second message in the form", async () => {
      setApiEnv();
      loaderData = loaded();
      const ok = contractFetch();
      vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) =>
        String(input).endsWith("/user-profile")
          ? new Response(JSON.stringify({ kind: "client" }), { status: 412 })
          : ok(input, init),
      );
      customRender(<MortgageContainer />);
      await openEdit();
      fireEvent.change(field(/^Interest rate/), { target: { value: "4.6" } });
      save();
      await waitFor(() => expect(mockRevalidate).toHaveBeenCalled());
      expect(within(screen.getByRole("dialog")).queryByRole("alert")).toBeNull();
    });

    test("buy to let adds a rental even when a home is found on Accounts", async () => {
      setApiEnv();
      const [mortgage] = btlAccounts();
      loaderData = {
        accounts: [{ ...mortgage, linkedAccountId: null }],
        accountDetails: [],
        userProfile: {},
      };
      const ok = contractFetch();
      const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
        const url = new URL(String(input), "http://web.test");
        if (url.pathname === "/api/accounts" && (init?.method ?? "GET") === "GET") {
          return new Response(
            JSON.stringify([
              {
                ...accountWithDetailsFixture,
                id: "7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c41",
                name: "Home (your estimate)",
                type: "Property",
                accountSubtype: "home",
                balance: 290_000,
              },
            ]),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        return ok(input, init);
      });
      const { findByText } = customRender(<MortgageContainer />);
      fireEvent.click(screen.getByRole("button", { name: "Add the property value" }));
      fireEvent.change(field(/^What the property is worth/), { target: { value: "260000" } });
      save();
      await findByText(/property value/);
      expect(patches(fetchSpy).some(([url]) => /\/accounts\/7a1b2c3d/.test(String(url)))).toBe(
        false,
      );
      expect(
        fetchSpy.mock.calls.some(
          ([url, init]) => String(url) === "/api/accounts" && init?.method === "POST",
        ),
      ).toBe(true);
    });

    test("?tool= opens the tool once the figures it needs arrive", () => {
      searchParams = new URLSearchParams("tool=rate-change");
      loaderData = { ...defaultLoaderData(), accounts: [account({ interestRate: 4.5 })] };
      const { rerender } = customRender(<MortgageContainer />);
      expect(screen.queryByRole("tab", { name: "Rate change" })).toBeNull();
      loaderData = loaded();
      rerender(<MortgageContainer />);
      expect(screen.getByRole("tab", { name: "Rate change" }).getAttribute("aria-selected")).toBe(
        "true",
      );
    });
  });
});

const withHistory = (details: Array<RawAccountDetail>): LoaderData => ({
  ...loaded({ monthlyContribution: 900, linkedAccountId: "home" }),
  accountDetails: details,
  currentMonth: "2026-07",
});

describe("<MortgageContainer /> recorded balances (E30 v2 V3)", () => {
  afterEach(() => {
    loaderData = defaultLoaderData();
  });

  test("shows the section once the selected mortgage has two recorded months", () => {
    loaderData = withHistory([
      { accountId: "m1", month: 6, year: 2026, value: -136_000 },
      { accountId: "m1", month: 7, year: 2026, value: -135_400 },
    ]);
    const { getByTestId } = customRender(<MortgageContainer />);
    fireEvent.click(screen.getByRole("button", { name: "Your recorded balances" }));
    const schedule = getByTestId("mortgage-history-schedule");
    // July: 136,000 + 4.5% / 12 of it (510) - 900 = 135,610; recorded 135,400 is £210 below.
    expect(schedule.textContent).toContain("£210 below the schedule");
    // July: home 350,000 (saved, nothing recorded) less 135,400 = 214,600.
    expect(getByTestId("mortgage-history-equity").textContent).toContain("£214,600");
  });

  test("keeps one notice and its figure budget with the balance line", () => {
    loaderData = { ...withHistory([]), balanceLines: { m1: SAVINGS_RANGES } };
    const { container } = customRender(<MortgageContainer />);
    expectPageRules(container, { maxFigures: 12, maxNotSet: 0, projectionNotices: 1 });
  });

  test("keeps the page within its figure budget with the section shown, its figures closed", () => {
    loaderData = withHistory([
      { accountId: "m1", month: 6, year: 2026, value: -136_000 },
      { accountId: "m1", month: 7, year: 2026, value: -135_400 },
    ]);
    const { container, getByTestId } = customRender(<MortgageContainer />);
    // The section is there, and none of its figures count until its drawer is opened.
    expect(getByTestId("mortgage-history")).toBeDefined();
    expect(countFigures(getByTestId("mortgage-history"))).toBe(0);
    // UX H4: the whole page before any disclosure is opened holds at most 12 figures.
    expectPageRules(container, { maxFigures: 12, maxNotSet: 0, projectionNotices: 1 });
    fireEvent.click(screen.getByRole("button", { name: "Your recorded balances" }));
    // Opened: "Recorded each month since June 2026", the difference and its month, equity and its
    // month, and the schedule sentence's June 2026.
    expect(countFigures(getByTestId("mortgage-history"))).toBe(6);
  });

  test("leaves the section out with one recorded month", () => {
    loaderData = withHistory([{ accountId: "m1", month: 6, year: 2026, value: -136_000 }]);
    const { queryByTestId } = customRender(<MortgageContainer />);
    expect(queryByTestId("mortgage-history")).toBeNull();
  });
});

describe("firstResidentialFigures (P61)", () => {
  test("reads the first residential account's saved figures for the first render", () => {
    const { accounts, accountDetails } = loaded();
    // Balance -£135,400 is read as £135,400 owed; 240 months = 20 years; rate 4.5% as saved.
    expect(firstResidentialFigures(accounts, accountDetails, 0)).toEqual({
      accountId: "m1",
      loanAmount: 135_400,
      interestRate: 4.5,
      remainingTerm: 20,
    });
  });

  test("keeps the profile balance and leaves rate and term empty with no account", () => {
    expect(firstResidentialFigures([], [], 90_000)).toEqual({
      accountId: null,
      loanAmount: 90_000,
      interestRate: 0,
      remainingTerm: 0,
    });
  });
});
