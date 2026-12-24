import { EDIT_MORTGAGE } from "@flump/copy/mortgage";
import type { RawAccount, RawAccountDetail } from "@flump/finance-engine";
import { SECTION_OPEN_STORAGE_KEY } from "@repo/ui";
import { act, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, vi } from "vite-plus/test";
// The page loads these two when they are first asked for, which on a busy machine takes longer than
// a `findBy` waits. Loaded here, they are ready.
import "~/features/mortgage/components/MortgageBesidePension/MortgageBesidePension";
import "~/features/mortgage/components/MortgageEditDialog/MortgageEditDialog";
import { RolloutFeaturesContext } from "~/hooks/useRolloutFeatures";
import { CountryContext } from "~/hooks/useUkRules";
import type { UserProfile } from "~/hooks/useUserProfile";
import { accountWithDetailsFixture, contractFetch } from "~/test/fixtures/contractResponses";
import customRender from "~/testUtils/customRender";
import MortgageContainer from "./MortgageContainer";

/**
 * What a person sees and what is sent, for the cases a mutation run found unchecked. The page's
 * main behaviours are in MortgageContainer.test.tsx.
 */

vi.mock("~/features/mortgage/components/MortgageTracker/MortgageTracker", () => ({
  MortgageTracker: () => null,
}));

// Says what the what-if starts from, so the container's figures are checked without the real chart.
vi.mock("~/features/mortgage/components/OverpaymentSimulator/OverpaymentSimulator", () => ({
  OVERPAYMENT_RANGE: { min: 0, max: 10_000, bands: [{ upTo: 10_000, step: 20 }] },
  OverpaymentSimulator: (props: {
    interestRate: number;
    loanAmount: number;
    remainingTerm: number;
  }) => (
    <p>
      Overpaying {props.loanAmount} at {props.interestRate}% over {props.remainingTerm} years
    </p>
  ),
}));

// The shared account form needs a data router; the stub shows what it was opened with.
vi.mock("~/components/dialogs/lazyAddEditAccountsDialog", () => ({
  LazyAddEditAccountsDialog: (props: { initialSubtype?: string; showTrigger?: boolean }) => (
    <section aria-label="Add account form">
      <p>Kind: {props.initialSubtype}</p>
      {props.showTrigger === false ? null : <button type="button">Add an account</button>}
    </section>
  ),
}));

type LoaderData = {
  accounts?: Array<RawAccount>;
  accountDetails?: Array<RawAccountDetail>;
  userProfile?: Partial<UserProfile>;
  currentMonth?: string;
};

let loaderData: LoaderData = {};
let searchParams = new URLSearchParams();
const mockNavigate = vi.fn();
const mockSetSearchParams = vi.fn();
const mockRevalidate = vi.fn();

vi.mock("react-router", async () => {
  const actual = await vi.importActual<typeof import("react-router")>("react-router");
  return {
    ...actual,
    useLoaderData: () => loaderData,
    useNavigate: () => mockNavigate,
    useRevalidator: () => ({ revalidate: mockRevalidate, state: "idle" }),
    useRouteLoaderData: () => ({
      userProfile: { introsSeen: ["mortgage", "landlord"], ...loaderData.userProfile },
    }),
    useSearchParams: () => [searchParams, mockSetSearchParams],
  };
});

const MORTGAGE_ID = "7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c10";
const OTHER_MORTGAGE_ID = "7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c11";
const HOME_ID = "7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c20";
const OTHER_HOME_ID = "7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c21";

/** £135,400 at 4.5% with 20 years left. */
const mortgage = (overrides: RawAccount = {}): RawAccount => ({
  id: MORTGAGE_ID,
  name: "Main mortgage",
  type: "Mortgage",
  balance: -135_400,
  interestRate: 4.5,
  termMonths: 240,
  ...overrides,
});
const second = (overrides: RawAccount = {}): RawAccount =>
  mortgage({ id: OTHER_MORTGAGE_ID, name: "Second charge", balance: -20_000, ...overrides });
const home = (overrides: RawAccount = {}): RawAccount => ({
  id: HOME_ID,
  name: "Home",
  type: "Property",
  balance: 350_000,
  ...overrides,
});
const btlMortgage = (overrides: RawAccount = {}): RawAccount => ({
  id: "b1",
  name: "Flat mortgage",
  type: "Mortgage",
  accountSubtype: "btl_mortgage",
  balance: -150_000,
  interestRate: 5,
  repaymentType: "interest-only",
  linkedAccountId: "r1",
  ...overrides,
});
const rental: RawAccount = {
  id: "r1",
  name: "Flat 2",
  type: "Property",
  accountSubtype: "rental",
  balance: 250_000,
};
const withAccounts = (...accounts: Array<RawAccount>): LoaderData => ({
  accounts,
  accountDetails: [],
  userProfile: {},
});

const respond = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
/** Answers every call as the API would, apart from the ones `answer` takes. */
const serve = (answer: (call: string) => Response | undefined = () => undefined) => {
  const ok = contractFetch();
  return vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const path = new URL(String(input), "http://web.test").pathname.replace(/^\/api/, "");
    return answer(`${init?.method ?? "GET"} ${path}`) ?? ok(input, init);
  });
};
/** What was sent to `path` with `method`, oldest first. */
const sent = (fetchSpy: ReturnType<typeof serve>, method: string, path: string) =>
  fetchSpy.mock.calls
    .filter(([url, init]) => String(url) === `/api${path}` && init?.method === method)
    .map(([, init]) => ({
      body: JSON.parse(String(init?.body)) as unknown,
      ifMatch: new Headers(init?.headers).get("If-Match"),
    }));

const EDIT_FORM = "Edit your mortgage details";
const dialog = () => within(screen.getByRole("dialog"));
const field = (label: RegExp) => dialog().getByLabelText<HTMLInputElement>(label);
const type = (label: RegExp, value: string) =>
  fireEvent.change(field(label), { target: { value } });
/** Presses the button that opens the form, which loads apart from the page. */
const openEdit = async (button = "Edit") => {
  fireEvent.click(screen.getByRole("button", { name: button }));
  await screen.findByRole("dialog");
};
const cancel = () => fireEvent.click(dialog().getByRole("button", { name: "Cancel" }));
const save = () => fireEvent.click(dialog().getByRole("button", { name: "Save" }));
const chooseMortgage = (id: string) =>
  fireEvent.change(field(/^Mortgage account/), { target: { value: id } });
/** Radix tabs select on mouse down, not click. */
const selectTab = (name: string) => fireEvent.mouseDown(screen.getByRole("tab", { name }));
const SHOW_ZONE = "Show estimate: overpay or a new rate";
const openZone = () => fireEvent.click(screen.getByRole("button", { name: SHOW_ZONE }));
const openStartingFigures = () =>
  fireEvent.click(screen.getByRole("button", { name: "Starting figures" }));
const tryFigure = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
/** `hidden`, as the page is hidden from assistive tech while a form is open over it. */
const savedFigures = () =>
  screen.getByRole("region", { name: "Your saved mortgage figures", hidden: true });
const equity = () => document.querySelector("[data-testid='mortgage-equity']")?.textContent;
const addForm = () => screen.queryByRole("region", { name: "Add account form" });
const RESET = { name: "Reset to saved figures" };

const propertyChoice = () =>
  dialog().getByLabelText<HTMLSelectElement>("Which property is this mortgage on");

/** Lets `ms` pass on the fake clock. */
const advance = (ms: number) => {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
};
/** Recorded balances from June 2026 on, one for each value. */
const months = (...values: Array<number>): LoaderData => ({
  ...withAccounts(mortgage({ monthlyContribution: 900, linkedAccountId: HOME_ID }), home()),
  accountDetails: values.map((value, i) => ({
    accountId: MORTGAGE_ID,
    month: 6 + i,
    year: 2026,
    value,
  })),
  currentMonth: "2026-07",
});
/** Two mortgages and a home, both fixed until the same day. */
const fixedUntil = (fixedRateEndDate: string) =>
  withAccounts(mortgage({ fixedRateEndDate }), second({ fixedRateEndDate }), home());
/** A row as the API returns it at save time. */
const row = (overrides: object) => ({ ...accountWithDetailsFixture, ...overrides });

/** The page's scrolls, with what was scrolled to. */
const watchScroll = () => vi.spyOn(Element.prototype, "scrollIntoView").mockReturnValue();
const expectOneScrollToZone = (scroll: ReturnType<typeof watchScroll>) => {
  expect(scroll).toHaveBeenCalledExactlyOnceWith({ behavior: "smooth", block: "start" });
  expect(scroll.mock.contexts[0]).toBe(screen.getByRole("region", { name: "Estimate a change" }));
};

const PENSION_TOOL = "Overpay beside a pension";
const pensionPage = () => (
  <CountryContext.Provider value="GB">
    <RolloutFeaturesContext.Provider value={["mortgage", "overpayBesidePension"]}>
      <MortgageContainer />
    </RolloutFeaturesContext.Provider>
  </CountryContext.Provider>
);

describe("<MortgageContainer /> outcomes", () => {
  beforeEach(() => {
    localStorage.removeItem(SECTION_OPEN_STORAGE_KEY);
    loaderData = withAccounts(mortgage(), home());
    searchParams = new URLSearchParams();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
    mockNavigate.mockReset();
    mockRevalidate.mockReset();
  });

  describe("adding and moving between mortgages", () => {
    test("the add form is not there until it is asked for, and has no button of its own", () => {
      const { rerender } = customRender(<MortgageContainer />);
      expect(addForm()).toBeNull();
      searchParams = new URLSearchParams("add=1");
      rerender(<MortgageContainer />);
      expect(addForm()?.textContent).toBe("Kind: home");
    });

    test("asking to add a mortgage closes the edit form", async () => {
      const { rerender } = customRender(<MortgageContainer />);
      await openEdit();
      // The phone's quick actions menu follows the link while the page is open.
      searchParams = new URLSearchParams("add=1");
      rerender(<MortgageContainer />);
      expect(addForm()).not.toBeNull();
      expect(screen.queryByRole("dialog", { name: EDIT_FORM })).toBeNull();
    });

    test("the landlord intro's action lands on the buy to let held, and does not reopen the edit form", async () => {
      serve();
      loaderData = withAccounts(mortgage(), home(), btlMortgage(), rental);
      const { rerender } = customRender(<MortgageContainer />);
      await openEdit();
      cancel();
      loaderData = {
        ...loaderData,
        userProfile: { introsSeen: ["mortgage"], enabledPages: ["mortgage", "landlord"] },
      };
      rerender(<MortgageContainer />);
      fireEvent.click(screen.getByTestId("section-intro-action"));
      expect(addForm()?.textContent).toBe("Kind: rental");
      expect(screen.getByRole("tab", { name: "Buy to let" }).getAttribute("aria-selected")).toBe(
        "true",
      );
      expect(savedFigures().textContent).toContain("£150,000");
      expect(screen.queryByRole("dialog")).toBeNull();
      await act(async () => {});
    });

    test("with no buy to let yet, the landlord intro's action leaves the home mortgage on the page", async () => {
      serve();
      loaderData.userProfile = {
        introsSeen: ["mortgage"],
        enabledPages: ["mortgage", "landlord"],
      };
      customRender(<MortgageContainer />);
      fireEvent.click(screen.getByTestId("section-intro-action"));
      expect(addForm()?.textContent).toBe("Kind: rental");
      expect(savedFigures().textContent).toContain("£135,400");
      await act(async () => {});
    });

    test("Mortgage estimates opens its page, in the UK only", () => {
      const { unmount } = customRender(<MortgageContainer />);
      fireEvent.click(screen.getByRole("button", { name: "Mortgage estimates" }));
      expect(mockNavigate).toHaveBeenCalledExactlyOnceWith("/app/mortgage-estimates");
      unmount();
      loaderData.userProfile = { country: "IE" };
      customRender(<MortgageContainer />);
      expect(screen.queryByRole("button", { name: "Mortgage estimates" })).toBeNull();
    });

    test("a mortgage chosen in the form fills in its own fixed rate end, and an empty rate when it has none", async () => {
      loaderData = withAccounts(
        mortgage({ fixedRateEndDate: "2099-07-01" }),
        second({ fixedRateEndDate: "2098-03-15", interestRate: null }),
        home(),
      );
      customRender(<MortgageContainer />);
      await openEdit();
      expect(field(/^Fixed rate end date/).textContent).toContain("1 Jul 2099");
      chooseMortgage(OTHER_MORTGAGE_ID);
      expect(field(/^Fixed rate end date/).textContent).toContain("15 Mar 2098");
      expect(field(/^Interest rate/).value).toBe("");
    });

    test("a buy to let mortgage that arrives with no balance counts as nothing owed", async () => {
      loaderData = withAccounts(mortgage(), home(), rental);
      const { rerender } = customRender(<MortgageContainer />);
      selectTab("Buy to let");
      expect(screen.getByRole("heading", { name: "No buy to let mortgage added" })).toBeDefined();
      loaderData = withAccounts(
        mortgage(),
        home(),
        btlMortgage({ balance: 0, interestRate: null }),
        rental,
      );
      rerender(<MortgageContainer />);
      await openEdit("Add mortgage details");
      // The flat's £250,000 less £0.
      expect(dialog().getByTestId("home-equity-line").textContent).toContain("£250,000");
    });
  });

  describe("the edit form", () => {
    test("a property chosen but not saved is not chosen when the form opens again", async () => {
      loaderData = withAccounts(mortgage(), home(), home({ id: OTHER_HOME_ID, name: "" }));
      customRender(<MortgageContainer />);
      await openEdit("Choose your home");
      // A property with no name still reads as one.
      expect(Array.from(propertyChoice().options, (o) => o.text).slice(1)).toEqual([
        "Home",
        "Property",
      ]);
      fireEvent.change(propertyChoice(), { target: { value: OTHER_HOME_ID } });
      expect(propertyChoice().value).toBe(OTHER_HOME_ID);
      cancel();
      await openEdit("Choose your home");
      expect(propertyChoice().value).toBe("");
    });

    test("with every home on another mortgage there is nothing to choose, so no button", () => {
      loaderData = withAccounts(
        mortgage(),
        second({ linkedAccountId: HOME_ID }),
        second({ id: "m3", linkedAccountId: OTHER_HOME_ID }),
        home(),
        home({ id: OTHER_HOME_ID, name: "Cottage" }),
      );
      customRender(<MortgageContainer />);
      expect(savedFigures().textContent).toContain(
        "You have more than one property on Accounts, so we cannot tell which is your home.",
      );
      expect(screen.queryByRole("button", { name: "Choose your home" })).toBeNull();
    });

    test.each([
      ["the mortgage first shown", MORTGAGE_ID],
      ["one chosen in the form", OTHER_MORTGAGE_ID],
    ])(
      "a fixed rate end changed elsewhere while the form is open is not overwritten: %s",
      async (_which, id) => {
        const fetchSpy = serve();
        loaderData = fixedUntil("2099-07-01");
        const { rerender } = customRender(<MortgageContainer />);
        await openEdit();
        if (id === OTHER_MORTGAGE_ID) {
          chooseMortgage(id);
        }
        loaderData = fixedUntil("2099-09-01");
        rerender(<MortgageContainer />);
        type(/^Interest rate/, "4.6");
        save();
        await screen.findByText("Saved interest rate");
        expect(sent(fetchSpy, "PATCH", `/accounts/${id}`).map((s) => s.body)).toEqual([
          { interestRate: 4.6 },
        ]);
      },
    );
  });

  describe("saving", () => {
    test("two clicks before the page redraws send one save", async () => {
      const fetchSpy = serve();
      customRender(<MortgageContainer />);
      await openEdit();
      type(/^Interest rate/, "4.6");
      const button = dialog().getByRole("button", { name: "Save" });
      act(() => {
        button.click();
        button.click();
      });
      await screen.findByText("Saved interest rate");
      expect(sent(fetchSpy, "PATCH", `/accounts/${MORTGAGE_ID}`)).toHaveLength(1);
      expect(sent(fetchSpy, "PATCH", "/user-profile")).toHaveLength(1);
    });

    test("a second save's message stays its own 3 seconds, not what was left of the first's", async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      serve();
      customRender(<MortgageContainer />);
      await openEdit();
      type(/^Interest rate/, "4.6");
      save();
      await screen.findByText("Saved interest rate");
      advance(2000);
      await openEdit();
      type(/^Years left/, "18");
      save();
      await screen.findByText("Saved term");
      // 3.5 seconds after the first save, 1.5 after the second.
      advance(1500);
      expect(screen.queryByText("Saved term")).not.toBeNull();
      advance(1500);
      expect(screen.queryByText("Saved term")).toBeNull();
    });

    test("a failed save takes away the last save's message and logs why", async () => {
      const log = vi.spyOn(console, "error").mockImplementation(() => {});
      let status = 200;
      serve((call) =>
        status !== 200 && call === `PATCH /accounts/${MORTGAGE_ID}`
          ? respond({ message: "nope" }, status)
          : undefined,
      );
      customRender(<MortgageContainer />);
      await openEdit();
      type(/^Interest rate/, "4.6");
      save();
      await screen.findByText("Saved interest rate");
      status = 500;
      await openEdit();
      type(/^Interest rate/, "4.7");
      save();
      expect((await screen.findByRole("alert")).textContent).toContain(
        "We could not save your mortgage details.",
      );
      expect(screen.queryByText("Saved interest rate")).toBeNull();
      expect(log).toHaveBeenCalledWith(
        "Failed to save mortgage details:",
        expect.objectContaining({ status: 500 }),
      );
    });

    test("after a mortgage save refused as out of date, the page and the next save use the loaded row", async () => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      let refuse = false;
      const fetchSpy = serve((call) =>
        refuse && call === `PATCH /accounts/${MORTGAGE_ID}`
          ? respond({ kind: "client" }, 412)
          : undefined,
      );
      const { rerender } = customRender(<MortgageContainer />);
      await openEdit();
      type(/^Interest rate/, "4.6");
      save();
      await screen.findByText("Saved interest rate");
      refuse = true;
      await openEdit();
      type(/^Interest rate/, "4.7");
      save();
      expect((await screen.findByRole("alert")).textContent).toContain("changed somewhere else");
      // The reload brings what the other tab saved.
      loaderData = withAccounts(
        mortgage({ interestRate: 4.9, updatedAt: "2026-12-01T09:00:00.000Z" }),
        home(),
      );
      rerender(<MortgageContainer />);
      expect(savedFigures().textContent).toContain("4.9%");
      refuse = false;
      save();
      await screen.findByText("Saved interest rate");
      expect(sent(fetchSpy, "PATCH", `/accounts/${MORTGAGE_ID}`).at(-1)).toEqual({
        body: { interestRate: 4.7 },
        ifMatch: '"2026-12-01T09:00:00.000Z"',
      });
    });

    // Loaded home £350,000, then £360,000 saved here, each less the £135,400 owed.
    test.each([
      ["out of date: the loaded value shows", 412, "£214,600"],
      ["for another reason: the value saved before it stays", 500, "£224,600"],
    ])("a home value refused as %s", async (_reason, status, expected) => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      let refuse = false;
      serve((call) =>
        refuse && call === `PATCH /accounts/${HOME_ID}`
          ? respond({ kind: "client" }, status)
          : undefined,
      );
      customRender(<MortgageContainer />);
      await openEdit();
      type(/^What your home is worth/, "360000");
      save();
      await screen.findByText("Saved home value");
      expect(equity()).toContain("£224,600");
      refuse = true;
      await openEdit();
      type(/^What your home is worth/, "370000");
      save();
      expect((await screen.findByRole("alert")).textContent).toContain(
        EDIT_MORTGAGE.homeValueNotSaved,
      );
      expect(equity()).toContain(expected);
    });

    test("a home added but not linked still counts as saved, and why is logged", async () => {
      const log = vi.spyOn(console, "error").mockImplementation(() => {});
      loaderData = withAccounts(mortgage());
      const fetchSpy = serve((call) => {
        if (call === "GET /accounts") {
          return respond([]);
        }
        return call === `PATCH /accounts/${MORTGAGE_ID}` ? respond({}, 500) : undefined;
      });
      customRender(<MortgageContainer />);
      await openEdit();
      type(/^What your home is worth/, "300000");
      save();
      await screen.findByText("Saved home value");
      expect(sent(fetchSpy, "POST", "/accounts")).toHaveLength(1);
      expect(screen.queryByRole("alert")).toBeNull();
      expect(log).toHaveBeenCalledExactlyOnceWith(
        "Failed to link the property to the mortgage:",
        expect.objectContaining({ status: 500 }),
      );
    });

    test("of two homes found at save time, the one this mortgage is linked to is updated", async () => {
      loaderData = withAccounts(mortgage());
      const fetchSpy = serve((call) =>
        call === "GET /accounts"
          ? respond([
              row({ id: OTHER_MORTGAGE_ID, type: "Mortgage", linkedAccountId: OTHER_HOME_ID }),
              row({ id: MORTGAGE_ID, type: "Mortgage", linkedAccountId: HOME_ID }),
              row({ id: OTHER_HOME_ID, name: "Cottage", type: "Property" }),
              row({ id: HOME_ID, name: "Home", type: "Property" }),
            ])
          : undefined,
      );
      customRender(<MortgageContainer />);
      await openEdit();
      type(/^What your home is worth/, "300000");
      save();
      await screen.findByText("Saved home value");
      expect(sent(fetchSpy, "PATCH", `/accounts/${HOME_ID}`).map((s) => s.body)).toEqual([
        { balance: 300_000 },
      ]);
      expect(sent(fetchSpy, "PATCH", `/accounts/${OTHER_HOME_ID}`)).toHaveLength(0);
      expect(sent(fetchSpy, "POST", "/accounts")).toHaveLength(0);
    });

    test("a closed home found at save time is left alone and a new one is added", async () => {
      loaderData = withAccounts(mortgage());
      const fetchSpy = serve((call) =>
        call === "GET /accounts"
          ? respond([row({ id: HOME_ID, name: "Home", type: "Property", closedOn: "2026-03-01" })])
          : undefined,
      );
      customRender(<MortgageContainer />);
      await openEdit();
      type(/^What your home is worth/, "300000");
      save();
      await screen.findByText("Saved home value");
      expect(sent(fetchSpy, "PATCH", `/accounts/${HOME_ID}`)).toHaveLength(0);
      expect(sent(fetchSpy, "POST", "/accounts").map((s) => s.body)).toEqual([
        expect.objectContaining({ type: "Property", balance: 300_000 }),
      ]);
    });
  });

  describe("the figures shown", () => {
    test("with nothing known about a mortgage, the prompt has no list of figures", () => {
      loaderData = withAccounts(mortgage({ balance: 0, interestRate: null, termMonths: null }));
      customRender(<MortgageContainer />);
      const prompt = screen.getByRole("region", {
        name: "Add your balance, interest rate and years left to see when the term ends and what overpaying would change",
      });
      expect(prompt.querySelector("dl")).toBeNull();
    });

    test("the balance beside a saved payment is in whole pounds", () => {
      loaderData = withAccounts(
        mortgage({ balance: -186_000.4, monthlyContribution: 1250.4 }),
        home(),
      );
      customRender(<MortgageContainer />);
      expect(savedFigures().textContent).toMatch(/Monthly payment£1,250(?!\.)/);
      expect(savedFigures().textContent).toMatch(/Remaining balance£186,000(?!\.)/);
    });

    test("a new month in the loaded data joins the recorded balances", () => {
      loaderData = months(-136_000);
      const { rerender } = customRender(<MortgageContainer />);
      expect(screen.queryByRole("button", { name: "Your recorded balances" })).toBeNull();
      loaderData = months(-136_000, -135_400);
      rerender(<MortgageContainer />);
      fireEvent.click(screen.getByRole("button", { name: "Your recorded balances" }));
      // July: 136,000 + 510 interest (4.5% / 12) - 900 = 135,610; 135,400 is £210 below.
      expect(screen.getByTestId("mortgage-history-schedule").textContent).toContain(
        "£210 below the schedule",
      );
    });

    // 135,400 over 240 months: at 5%, r = 0.0041667, (1 + r)^240 = 2.7126, so
    // 135,400 x r x 2.7126 / 1.7126 = 893.6.
    test.each([
      ["the saved payment when there is one", { monthlyContribution: 1300 }, "£1,300"],
      ["else the estimate", { interestRate: 5 }, "£894"],
    ])("a changed payment is announced: %s", (_which, change, amount) => {
      vi.useFakeTimers();
      loaderData = withAccounts(
        mortgage("monthlyContribution" in change ? { monthlyContribution: 1250 } : {}),
        home(),
      );
      const { rerender } = customRender(<MortgageContainer />);
      loaderData = withAccounts(mortgage(change), home());
      rerender(<MortgageContainer />);
      advance(1000);
      expect(screen.getByText(/^Monthly mortgage payment/).textContent).toBe(
        `Monthly mortgage payment ${amount}`,
      );
    });

    test("a repayment buy to let with no term: the payment is not set, never £0, and is not announced", async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      loaderData = withAccounts(
        mortgage(),
        home(),
        btlMortgage({ repaymentType: "repayment" }),
        rental,
      );
      customRender(<MortgageContainer />);
      selectTab("Buy to let");
      advance(1000);
      expect(savedFigures().textContent).toMatch(/Monthly payment.*Not set.*Edit your details/);
      expect(savedFigures().textContent).not.toContain("£0");
      expect(screen.queryByText(/^Monthly mortgage payment/)).toBeNull();
      openZone();
      openStartingFigures();
      expect(screen.getByLabelText("Years left to try").getAttribute("aria-valuetext")).toBe(
        "0 years",
      );
    });
  });

  describe("the what-if zone", () => {
    test("Try a rate change opens that tool and scrolls to it", () => {
      const scroll = watchScroll();
      loaderData = withAccounts(mortgage({ fixedRateEndDate: "2020-01-01" }), home());
      customRender(<MortgageContainer />);
      expect(scroll).not.toHaveBeenCalled();
      fireEvent.click(screen.getByRole("button", { name: "Try a rate change" }));
      expect(screen.getByRole("tab", { name: "Rate change" }).getAttribute("aria-selected")).toBe(
        "true",
      );
      expectOneScrollToZone(scroll);
    });

    test("a tool opened from a link is not opened again once closed", () => {
      const scroll = watchScroll();
      searchParams = new URLSearchParams("tool=rate-change");
      loaderData = withAccounts(mortgage(), home(), btlMortgage({ interestRate: null }), rental);
      customRender(<MortgageContainer />);
      expectOneScrollToZone(scroll);
      fireEvent.click(screen.getByRole("button", { name: "Hide estimate" }));
      // Buy to let has no rate, so its zone is not on the page; coming back brings the zone.
      selectTab("Buy to let");
      expect(screen.queryByRole("button", { name: SHOW_ZONE })).toBeNull();
      selectTab("Residential");
      expect(screen.getByRole("button", { name: SHOW_ZONE })).toBeDefined();
      expect(scroll).toHaveBeenCalledTimes(1);
    });

    test("with two buy to let mortgages, the tools start from the shown one's own term", () => {
      loaderData = withAccounts(
        btlMortgage({ termMonths: 120 }),
        btlMortgage({ id: "b2", termMonths: 300, linkedAccountId: null }),
        rental,
      );
      customRender(<MortgageContainer />);
      openZone();
      expect(screen.getByText("Overpaying 150000 at 5% over 10 years")).toBeDefined();
    });

    // Fixed for 12 more months. The balance then is B x (1 + r)^12 - P x ((1 + r)^12 - 1) / r,
    // with P the £1,250 saved until a figure to try moves; then P comes from the formula.
    // At 4.5%, r = 0.00375 and (1 + r)^12 = 1.0459398; at 5%, r = 0.0041667 and it is 1.0511619.
    // Saved:   135,400 x 1.0459398 - 1,250.00 x 0.0459398 / 0.00375 = 126,307.
    // Balance: 100,000 x 1.0459398 -   632.65 x 0.0459398 / 0.00375 =  96,844.
    // Rate:    135,400 x 1.0511619 -   893.58 x 0.0511619 / 0.0041667 = 131,355.
    // Term:    135,400 x 1.0459398 - 1,403.26 x 0.0459398 / 0.00375 = 124,429.
    test.each([
      ["nothing moved", null, "", "£126,307"],
      ["the balance", "Balance to try", "100000", "£96,844"],
      ["the rate", "Rate to try", "5", "£131,355"],
      ["the term", "Years left to try", "10", "£124,429"],
    ])("the balance when the fixed rate ends: %s", (_moved, label, value, expected) => {
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(new Date("2026-11-20T12:00:00Z"));
      loaderData = withAccounts(
        mortgage({ monthlyContribution: 1250, fixedRateEndDate: "2027-11-20" }),
        home(),
      );
      customRender(<MortgageContainer />);
      openZone();
      if (label) {
        openStartingFigures();
        tryFigure(label, value);
      }
      selectTab("Rate change");
      expect(screen.getByTestId("rate-change-result").textContent).toContain(
        `Starting from your estimated balance of ${expected} when your fixed rate ends in November 2027.`,
      );
    });
  });

  describe("overpaying beside a pension", () => {
    test("an input put back where it started leaves nothing to reset", async () => {
      customRender(pensionPage());
      openZone();
      selectTab(PENSION_TOOL);
      const growth = await screen.findByLabelText("Pension growth each year");
      fireEvent.change(growth, { target: { value: "8" } });
      expect(screen.getByRole("button", RESET)).toBeDefined();
      fireEvent.change(growth, { target: { value: "5" } });
      expect(screen.queryByRole("button", RESET)).toBeNull();
    });

    test("a visit to buy to let from it lands on Overpay", async () => {
      loaderData = withAccounts(mortgage(), home(), btlMortgage(), rental);
      customRender(pensionPage());
      openZone();
      selectTab(PENSION_TOOL);
      await screen.findByLabelText("Pension growth each year");
      selectTab("Buy to let");
      expect(screen.getByRole("tab", { name: "Overpay" }).getAttribute("aria-selected")).toBe(
        "true",
      );
      expect(screen.getByText("Overpaying 150000 at 5% over 0 years")).toBeDefined();
    });

    test("pay saved elsewhere brings the choice of paying in through work", async () => {
      const { rerender } = customRender(pensionPage());
      openZone();
      selectTab(PENSION_TOOL);
      await screen.findByLabelText("Pension growth each year");
      expect(screen.queryByRole("combobox", { name: /pay/i })).toBeNull();
      loaderData = {
        ...loaderData,
        userProfile: {
          annualSalary: 40_000,
          employmentType: "employed",
          pensionPercent: 5,
          pensionEmployerPercent: 3,
          isSalarySacrifice: false,
          studentLoanPlans: [],
          taxRegion: "ENGLAND",
        },
      };
      rerender(pensionPage());
      expect(screen.getByRole("combobox", { name: /pay/i })).toBeDefined();
    });
  });

  test("with no saved rows at all, the page asks for a mortgage", () => {
    loaderData = {};
    customRender(<MortgageContainer />);
    expect(screen.getByRole("heading", { name: "No mortgage added" })).toBeDefined();
  });
});
