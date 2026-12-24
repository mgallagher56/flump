import { etagFor, UserProfileResponse } from "@flump/api-contract";
import { dark, light } from "@flump/tokens/native";
import { act, fireEvent, render, screen, userEvent, within } from "@testing-library/react-native";
import { Linking, Platform, ScrollView } from "react-native";
import { OFFLINE_EDITS } from "../../copy/offline";
import { fail, fakeApi, testQueryClient, withApi } from "../../data/fakeApi";
import type { FakeRoute } from "../../data/fakeApi";
import { OutboxProvider } from "../../data/OutboxProvider";
import { queryKeys } from "../../data/queryKeys";
import { household, NOW, routes } from "../../features/check-in/checkInTestData";
import { ShellContext } from "../../navigation/shell";
import { keptProfileEdit, memoryOutboxDevice } from "../../testing/outboxDevice";
import { layOutScreen } from "../../testing/pageWidth";
import { viewStyle } from "../../testing/styles";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { Pay } from "./Pay";

type Api = ReturnType<typeof fakeApi>;
type Facts = Partial<UserProfileResponse>;

/**
 * An employee in England on £32,000 with a 5% pension by net pay and no student loan: the case the
 * by-hand figures below are worked for.
 */
const EMPLOYEE: Facts = {
  employmentType: "employed",
  annualSalary: 32_000,
  taxRegion: "ENGLAND",
  studentLoanPlans: [],
  pensionPercent: 5,
  isSalarySacrifice: false,
};

/** The check-in household with these pay facts on its profile, parsed with the contract. */
function payHousehold(facts: Facts = EMPLOYEE) {
  const h = household();
  return { ...h, profile: UserProfileResponse.parse({ ...h.profile, ...facts }) };
}

async function pay(
  api: Api,
  {
    offline = false,
    scheme = "light",
    now = NOW,
    phone,
  }: {
    offline?: boolean;
    scheme?: "light" | "dark";
    now?: () => Date;
    /** A phone that keeps changes made offline (`OutboxProvider`). */
    phone?: ReturnType<typeof memoryOutboxDevice>;
  } = {},
) {
  const onSignOut = jest.fn();
  const onOpenProfile = jest.fn();
  const onOpenPension = jest.fn();
  const onOpenSavings = jest.fn();
  const client = testQueryClient();
  const page = (
    <ThemeProvider scheme={scheme}>
      <ShellContext.Provider
        value={{
          offline,
          signOut: jest.fn(),
          retry: jest.fn(),
          marketingOrigin: "https://m.test.invalid",
          webAppOrigin: "https://app.test.invalid",
        }}
      >
        <Pay
          onSignOut={onSignOut}
          marketingOrigin="https://m.test.invalid"
          onOpenProfile={onOpenProfile}
          onOpenPension={onOpenPension}
          onOpenSavings={onOpenSavings}
          now={now}
        />
      </ShellContext.Provider>
    </ThemeProvider>
  );
  const { ui, queryClient } = withApi(
    phone ? (
      <OutboxProvider
        device={phone.device}
        api={offline ? null : api.client}
        queryClient={client}
        offline={offline}
      >
        {page}
      </OutboxProvider>
    ) : (
      page
    ),
    api.client,
    client,
  );
  await render(ui);
  return { onSignOut, onOpenProfile, onOpenPension, onOpenSavings, queryClient };
}

/** "row" where the node with this test id is side by side (a wide page), else stacked. */
const flow = (id: string) => viewStyle(screen.getByTestId(id).props.style).flexDirection;
const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
const settle = () => act(async () => jest.advanceTimersByTimeAsync(0));

/**
 * By hand, 2026/27 England rates: personal allowance £12,570, basic rate 20%, employee NI 8% above
 * £12,570. The 5% pension is £1,600 a year, taken before tax (net pay), so taxable pay is
 * £32,000 - £1,600 - £12,570 = £17,830, tax £3,566 a year (£297 a month). NI is on the whole
 * salary: (£32,000 - £12,570) x 8% = £1,554.40 (£130 a month). Pay before tax £32,000 / 12 =
 * £2,667; pension £1,600 / 12 = £133. Take-home (£32,000 - £1,600 - £3,566 - £1,554.40) / 12 =
 * £25,279.60 / 12 = £2,107 a month, which is £2,667 - £427 - £133. Web's page shows the same
 * (`TakeHomeCalculator.characterisation.test.tsx` pins it through `selectPayPage`).
 */
const HERO = "Monthly take-home pay, Estimated, £2,107, After tax and deductions";

/** The household's routes with a profile save that answers as the backend does, or as `answer`. */
function saving(h: ReturnType<typeof payHousehold>, answer?: FakeRoute) {
  const patch = jest.fn(
    answer ??
      ((body: unknown) =>
        Object.assign({}, h.profile, body, { updatedAt: "2026-11-20T12:05:00.000Z" })),
  );
  return { patch, api: fakeApi(routes(h, { "PATCH /user-profile": patch })) };
}

/** Stands in for a read's answer until the test has it. */
const NOTHING = () => undefined;

/** The drawn tree as text, without the refresh control's owner chain (as Debt.test). */
function treeText(): string {
  const seen = new WeakSet<object>();
  return JSON.stringify(screen.toJSON(), (key, value: unknown) => {
    if (key === "refreshControl" || key === "_owner") {
      return;
    }
    if (value && typeof value === "object") {
      if (seen.has(value)) {
        return;
      }
      seen.add(value);
    }
    return value;
  });
}

beforeAll(async () => {
  // The first render in a file loads the engine and React Native's components (as Budget's).
  await pay(fakeApi(routes(payHousehold())));
  await screen.findByTestId("pay-hero");
  await screen.unmount();
}, 30_000);

describe("Pay", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  describe("phone equals web", () => {
    it("£32,000 with a 5% pension: £2,107 a month, the strip £2,667, £427 and £133", async () => {
      await pay(fakeApi(routes(payHousehold())));
      expect(await screen.findByLabelText(HERO)).toBeOnTheScreen();
      expect(screen.getByText("Estimated")).toBeOnTheScreen();
      expect(screen.getByLabelText("Monthly pay before tax, £2,667")).toBeOnTheScreen();
      // Tax and NI £297 + £130 = £427; the third card holds the pension alone.
      expect(screen.getByLabelText("Tax and National Insurance, £427")).toBeOnTheScreen();
      expect(screen.getByLabelText("Pension, £133")).toBeOnTheScreen();
      // 2026/27 is the calendar year's confirmed rates: no rates sentence.
      expect(screen.queryByTestId("tax-rates-status-banner")).toBeNull();
    });

    it("paid weekly: one pay day's take-home in the details, and a month is an average", async () => {
      await pay(fakeApi(routes(payHousehold({ ...EMPLOYEE, payFrequency: "weekly" }))));
      expect(await screen.findByLabelText(HERO)).toBeOnTheScreen();
      await user().press(screen.getByRole("button", { name: "Show details" }));
      // Pension 5% of £32,000 = £1,600 by net pay; tax (£30,400 - £12,570) x 20% = £3,566;
      // NI (£32,000 - £12,570) x 8% = £1,554.40. Take-home £25,279.60, shown as £25,280 a year;
      // / 52 = £486.15, so £486 a week.
      expect(screen.getByTestId("pay-day-figures")).toHaveTextContent(
        "Each pay day: about £486 take-home a week.",
      );
      expect(screen.getByTestId("pay-day-note")).toHaveTextContent(
        "Some months have an extra pay day, so the monthly figures are for an average month.",
      );
    });

    it("paid twice a month: one of the 24 pay days, with no word of an average month", async () => {
      const twice = { ...EMPLOYEE, payFrequency: "monthly" as const, paidTwiceAMonth: true };
      await pay(fakeApi(routes(payHousehold(twice))));
      expect(await screen.findByLabelText(HERO)).toBeOnTheScreen();
      await user().press(screen.getByRole("button", { name: "Show details" }));
      // The £25,280 a year above / 24 = £1,053.33.
      expect(screen.getByTestId("pay-day-figures")).toHaveTextContent(
        "Each pay day: about £1,053 take-home twice a month.",
      );
      expect(screen.queryByTestId("pay-day-note")).toBeNull();
    });

    it("paid by the hour: the hours log shows, and a logged week reads the profile again", async () => {
      // £15 x 20 usual hours x 52 = £15,600.
      const hourly = payHousehold({
        ...EMPLOYEE,
        payBasis: "hourly",
        hourlyRate: 15,
        usualHoursAWeek: 20,
        annualSalary: 15_600,
      });
      const added = {
        entries: [
          {
            id: "11111111-1111-4111-8111-111111111111",
            periodStart: "2026-12-01",
            periodEnd: "2026-12-31",
            hours: 124,
            createdAt: "2026-12-18T09:00:00.000Z",
            updatedAt: "2026-12-18T09:00:00.000Z",
          },
        ],
        // 124 hours over December's 31 days x 7 = 28.
        loggedHoursAWeek: 28,
      };
      const api = fakeApi(
        routes(hourly, {
          "GET /user-profile/pay-hours": () => ({ entries: [], loggedHoursAWeek: null }),
          "POST /user-profile/pay-hours": () => added,
        }),
      );
      await pay(api);
      expect(await screen.findByText("Hours you worked")).toBeOnTheScreen();
      expect(
        await screen.findByText(
          "Your pay is worked out from your usual 20 hours a week until you log some hours.",
        ),
      ).toBeOnTheScreen();
      await user().press(screen.getByRole("radio", { name: /^A month/ }));
      await user().type(screen.getByLabelText("Hours worked"), "124");
      await user().press(screen.getByRole("button", { name: "Log hours" }));
      await settle();
      expect(
        await screen.findByText(
          "Your pay is worked out from 28 hours a week, the average of the hours you logged.",
        ),
      ).toBeOnTheScreen();
      const reads = api.calls.filter((c) => c.method === "GET" && c.path === "/user-profile");
      expect(reads.length).toBeGreaterThanOrEqual(2);
    });

    it("paid a salary: no hours log and no read of it", async () => {
      const api = fakeApi(routes(payHousehold()));
      await pay(api);
      expect(await screen.findByLabelText(HERO)).toBeOnTheScreen();
      expect(screen.queryByText("Hours you worked")).toBeNull();
      expect(api.calls.some((c) => c.path === "/user-profile/pay-hours")).toBe(false);
    });

    it("paid monthly: no pay day line", async () => {
      await pay(fakeApi(routes(payHousehold())));
      expect(await screen.findByLabelText(HERO)).toBeOnTheScreen();
      expect(screen.queryByTestId("pay-day-figures")).toBeNull();
    });

    it("the hero's working, laid out line by line as web's", async () => {
      await pay(fakeApi(routes(payHousehold())));
      await screen.findByLabelText(HERO);
      await user().press(screen.getByRole("button", { name: "How take-home pay is worked out" }));
      expect(screen.getByText("How this is worked out")).toBeOnTheScreen();
      // £2,667 pay before tax, less £427 tax and NI and £133 pension, is £2,107.
      for (const words of ["£2,667", "£427", "£133", "£2,107"]) {
        expect(screen.getAllByText(words).length).toBeGreaterThan(0);
      }
      expect(screen.getByText("At 2026/27 UK rates.")).toBeOnTheScreen();
    });

    it("each strip figure opens its own working: the pension's from the 5% a year", async () => {
      await pay(fakeApi(routes(payHousehold())));
      await screen.findByLabelText(HERO);
      await user().press(screen.getByRole("button", { name: "How pension is worked out" }));
      // 5% of £32,000 is £1,600 a year; £1,600 / 12 = £133.33, so £133 a month.
      expect(screen.getByText("Your 5% pension a year")).toBeOnTheScreen();
      expect(screen.getByText("£1,600")).toBeOnTheScreen();
      expect(screen.getByText("Your 5% pension a month")).toBeOnTheScreen();
      expect(screen.getByText("Taken before tax.")).toBeOnTheScreen();
      await user().press(
        screen.getByRole("button", { name: "How monthly pay before tax is worked out" }),
      );
      expect(screen.getByText("Salary before tax a year")).toBeOnTheScreen();
      expect(screen.getByText("£32,000")).toBeOnTheScreen();
    });

    it("with Plan 2 the third card is pension and student loan: £153, and £2,087 take-home", async () => {
      await pay(fakeApi(routes(payHousehold({ ...EMPLOYEE, studentLoanPlans: ["PLAN_2"] }))));
      // Plan 2 repays 9% above the 2026/27 threshold of £29,385: (£32,000 - £29,385) x 9% =
      // £235.35 a year, £20 a month. £133 + £20 = £153; £2,107 - £20 = £2,087.
      expect(
        await screen.findByLabelText(
          "Monthly take-home pay, Estimated, £2,087, After tax and deductions",
        ),
      ).toBeOnTheScreen();
      expect(screen.getByLabelText("Pension and student loan, £153")).toBeOnTheScreen();
    });

    it("nothing comes off £12,000 with no pension: Income Tax and National Insurance read None", async () => {
      await pay(
        fakeApi(routes(payHousehold({ ...EMPLOYEE, annualSalary: 12_000, pensionPercent: 0 }))),
      );
      // £12,000 is under the £12,570 allowance and NI threshold: £12,000 / 12 = £1,000 a month.
      expect(
        await screen.findByLabelText(
          "Monthly take-home pay, Estimated, £1,000, After tax and deductions",
        ),
      ).toBeOnTheScreen();
      expect(screen.getByLabelText("Income Tax, None")).toBeOnTheScreen();
      expect(screen.getByLabelText("National Insurance, None")).toBeOnTheScreen();
      expect(screen.queryByText("£0")).toBeNull();
    });

    it("Show details: the parts a month, and nothing more", async () => {
      await pay(fakeApi(routes(payHousehold({ ...EMPLOYEE, taxRegion: null }))));
      await screen.findByLabelText(HERO);
      expect(screen.queryByTestId("pay-parts")).toBeNull();
      await user().press(screen.getByRole("button", { name: "Show details" }));
      expect(screen.getByText("Where your pay goes each month")).toBeOnTheScreen();
      // No student loan, so no £0 row: four rows in the order pay is taken.
      for (const [part, row] of [
        ["incomeTax", "Income Tax, £297"],
        ["nationalInsurance", "National Insurance, £130"],
        ["pension", "Pension, £133"],
        ["takeHome", "Take-home pay, £2,107"],
      ] as const) {
        expect(screen.getByTestId(`pay-parts-row-${part}`).props.accessibilityLabel).toBe(row);
      }
      expect(screen.queryByTestId("pay-parts-row-studentLoan")).toBeNull();
      // Web's details end at the table: no share, estimate note or assumption line.
      expect(
        screen.queryByText(/not taken home|after pension|based on the figures|Assuming/),
      ).toBeNull();
    });

    it("2027/28 with Plan 1: the hero says the loan is left out, and the rates are provisional", async () => {
      await pay(fakeApi(routes(payHousehold({ ...EMPLOYEE, studentLoanPlans: ["PLAN_1"] }))), {
        now: () => new Date("2027-05-01T12:00:00Z"),
      });
      expect(
        await screen.findByLabelText(
          "Monthly take-home pay, Estimated, £2,107, The 2027/28 repayment threshold for this student loan plan is not published yet, so repayments are not included.",
        ),
      ).toBeOnTheScreen();
      expect(screen.getByTestId("tax-rates-status-banner")).toHaveTextContent(
        "2027/28 rates are provisional: announced but not yet confirmed. Figures may change.",
      );
    });
  });

  describe("states", () => {
    it("loading: nothing at first, then the hero's blocks after 200ms, then the figures", async () => {
      let answer: (body: unknown) => void = NOTHING;
      const h = payHousehold();
      await pay(
        fakeApi(
          routes(h, {
            "GET /user-profile": () =>
              new Promise((r) => {
                answer = r;
              }),
          }),
        ),
      );
      await settle();
      await act(async () => jest.advanceTimersByTimeAsync(150));
      expect(screen.queryByTestId("pay-hero-loading")).toBeNull();
      await act(async () => jest.advanceTimersByTimeAsync(100));
      expect(screen.getByLabelText("Loading your take-home pay")).toBeOnTheScreen();
      await act(async () => answer(h.profile));
      await act(async () => jest.advanceTimersByTimeAsync(500));
      expect(screen.getByLabelText(HERO)).toBeOnTheScreen();
    });

    it("no salary: the hero's prompt and Add salary, which opens the sheet; never £0", async () => {
      await pay(fakeApi(routes(payHousehold({}))));
      expect(
        await screen.findByText(
          "Add your salary before tax to see an estimate of your take-home pay.",
        ),
      ).toBeOnTheScreen();
      expect(screen.getByText("Not set")).toBeOnTheScreen();
      expect(screen.queryByText("£0")).toBeNull();
      expect(screen.queryByText("Estimated")).toBeNull();
      expect(screen.queryByTestId("pay-what-if")).toBeNull();
      await user().press(screen.getByRole("link", { name: "Add salary" }));
      expect(screen.getByTestId("pay-details-sheet")).toBeOnTheScreen();
    });

    it("missing facts: one prompt naming them, Add your details, the saved salary beneath", async () => {
      await pay(fakeApi(routes(payHousehold({ annualSalary: 32_000 }))));
      expect(
        await screen.findByText(
          "Add your employment type, pension contribution and pension method to see an estimate of your take-home pay.",
        ),
      ).toBeOnTheScreen();
      expect(screen.getByLabelText("Salary before tax, £32,000, A year")).toBeOnTheScreen();
      await user().press(screen.getByRole("link", { name: "Add your details" }));
      expect(screen.getByTestId("pay-details-sheet")).toBeOnTheScreen();
    });

    it("refused: the engine's line in place of a figure, with no action and never £0", async () => {
      await pay(fakeApi(routes(payHousehold({ ...EMPLOYEE, taxRegion: "SCOTLAND" }))), {
        now: () => new Date("2027-05-01T12:00:00Z"),
      });
      expect(
        await screen.findByText(
          "Scottish Income Tax rates for 2027/28 are not published yet, so there is no estimate for this year.",
        ),
      ).toBeOnTheScreen();
      expect(screen.queryByTestId("pay-hero-action")).toBeNull();
      expect(screen.queryByText("£0")).toBeNull();
      expect(screen.queryByTestId("tax-rates-status-banner")).toBeNull();
      expect(screen.getByLabelText("Salary before tax, £32,000, A year")).toBeOnTheScreen();
    });

    it("typed take-home: the figure as entered, no estimate label, one prompt for the salary", async () => {
      await pay(fakeApi(routes(payHousehold({ monthlyTakeHome: 2085 }))));
      expect(
        await screen.findByLabelText(
          "Monthly take-home pay, £2,085, The take-home pay you entered",
        ),
      ).toBeOnTheScreen();
      expect(screen.queryByText("Estimated")).toBeNull();
      expect(
        screen.getByText("Add your salary before tax to see what comes off your pay"),
      ).toBeOnTheScreen();
      expect(
        screen.getByText("Income Tax, National Insurance and pension are worked out from it."),
      ).toBeOnTheScreen();
      expect(screen.queryByTestId("pay-what-if")).toBeNull();
    });

    it("a failed read is an error with Try again, never a salary prompt", async () => {
      let down = true;
      const h = payHousehold();
      await pay(
        fakeApi(
          routes(h, { "GET /user-profile": () => (down ? fail("unavailable", 503) : h.profile) }),
        ),
      );
      await act(async () => jest.advanceTimersByTimeAsync(10_000));
      expect(screen.getByTestId("pay-error")).toBeOnTheScreen();
      expect(screen.getByText("Check your connection and try again.")).toBeOnTheScreen();
      expect(screen.queryByText(/Add your salary/)).toBeNull();
      down = false;
      await user().press(screen.getByTestId("pay-retry"));
      await settle();
      expect(screen.getByLabelText(HERO)).toBeOnTheScreen();
    });

    it("terms not agreed: the terms screen, not an error", async () => {
      await pay(
        fakeApi(
          routes(payHousehold(), {
            "GET /user-profile": () => fail("forbidden", 403, "terms_not_accepted"),
          }),
        ),
      );
      await act(async () => jest.advanceTimersByTimeAsync(10_000));
      expect(
        screen.getByRole("header", {
          name: "Please check our terms and privacy notice",
        }),
      ).toBeOnTheScreen();
      expect(screen.queryByTestId("pay-error")).toBeNull();
    });

    it("out of step: the profile holds a pay fact this version cannot read", async () => {
      const h = payHousehold();
      await pay(
        fakeApi(routes(h, { "GET /user-profile": () => ({ ...h.profile, taxRegion: "MARS" }) })),
      );
      await act(async () => jest.advanceTimersByTimeAsync(10_000));
      expect(screen.getByTestId("pay-error")).toBeOnTheScreen();
      expect(screen.queryByText("Check your connection and try again.")).toBeNull();
    });

    it("not set up: the way to set up, not a prompt", async () => {
      await pay(fakeApi(routes(payHousehold({ ...EMPLOYEE, onboardingCompleted: false }))));
      expect(await screen.findByTestId("not-set-up-open")).toBeOnTheScreen();
      expect(screen.queryByTestId("pay-hero")).toBeNull();
    });

    it("offline: the saved figures with no Edit pay details; the what-if stays", async () => {
      const api = fakeApi(routes(payHousehold()));
      await pay(api, { offline: true });
      expect(await screen.findByLabelText(HERO)).toBeOnTheScreen();
      expect(screen.queryByTestId("pay-edit")).toBeNull();
      expect(screen.getByTestId("pay-what-if")).toBeOnTheScreen();
      expect(api.calls.some((c) => c.method !== "GET")).toBe(false);
    });

    it("offline with no salary: the prompt without its action", async () => {
      await pay(fakeApi(routes(payHousehold({}))), { offline: true });
      await screen.findByText(
        "Add your salary before tax to see an estimate of your take-home pay.",
      );
      expect(screen.queryByTestId("pay-hero-action")).toBeNull();
    });
  });

  describe("the change your pay what-if", () => {
    it("starts closed with web's summary; a typed rise sends nothing and moves no saved figure", async () => {
      const api = fakeApi(routes(payHousehold()));
      await pay(api);
      await screen.findByLabelText(HERO);
      expect(screen.getByTestId("pay-what-if-summary")).toHaveTextContent(
        "Starting from your saved salary of £32,000 a year and your take-home pay above.",
      );
      expect(screen.queryByTestId("pay-change")).toBeNull();
      // The page's one notice stands while the what-if is closed, as web's.
      expect(screen.getByTestId("pay-notice")).toHaveTextContent(/^Unverified estimate\./);
      const before = api.calls.length;
      await user().press(screen.getByRole("button", { name: "Show estimate: change your pay" }));
      // Web's £5,000 starting rise. By hand: £37,000 less a £1,850 pension and £12,570 is
      // £22,580 taxed at 20% = £4,516; NI (£37,000 - £12,570) x 8% = £1,954.40. Take-home
      // (£37,000 - £1,850 - £4,516 - £1,954.40) / 12 = £2,389.97, so £2,390: £2,390 - £2,107 =
      // +£283 a month.
      expect(
        screen.getByLabelText("Increase or decrease in pay a year, before tax"),
      ).toHaveDisplayValue("5,000");
      expect(screen.getByLabelText("Change in take-home pay, plus £283 a month")).toBeOnTheScreen();
      expect(screen.queryByTestId("pay-what-if-reset")).toBeNull();
      expect(screen.queryByTestId("pay-what-if-notice")).toBeNull();
      expect(screen.getByTestId("pay-notice")).toHaveTextContent(
        /^Unverified estimate\. These tax figures have not yet been checked and signed off\. Check them with HMRC before you rely on them\. Guidance, not advice\./,
      );
      await user().clear(screen.getByLabelText("Increase or decrease in pay a year, before tax"));
      await user().type(
        screen.getByLabelText("Increase or decrease in pay a year, before tax"),
        "10000",
      );
      // £42,000: pension £2,100; tax (£42,000 - £2,100 - £12,570) x 20% = £5,466; NI
      // (£42,000 - £12,570) x 8% = £2,354.40. (£42,000 - £2,100 - £5,466 - £2,354.40) / 12 =
      // £2,673.30, so £2,673: +£566 a month.
      expect(screen.getByLabelText("Change in take-home pay, plus £566 a month")).toBeOnTheScreen();
      // Counted: the input sent no request, and the saved figures stand.
      expect(api.calls.length).toBe(before);
      expect(screen.getByLabelText(HERO)).toBeOnTheScreen();
      expect(screen.getByLabelText("Tax and National Insurance, £427")).toBeOnTheScreen();
      await user().press(screen.getByRole("button", { name: "Hide estimate" }));
      expect(screen.getByTestId("pay-what-if-summary")).toHaveTextContent(
        "Your illustration: a £10,000 pay rise adds an estimated £566 a month to your take-home pay.",
      );
      await user().press(screen.getByRole("button", { name: "Show estimate: change your pay" }));
      await user().press(screen.getByTestId("pay-what-if-reset"));
      expect(
        screen.getByLabelText("Increase or decrease in pay a year, before tax"),
      ).toHaveDisplayValue("5,000");
      expect(api.calls.length).toBe(before);
    });

    it("a fall in pay takes off take-home pay, with its own summary and what changes", async () => {
      await pay(fakeApi(routes(payHousehold())));
      await screen.findByLabelText(HERO);
      await user().press(screen.getByRole("button", { name: "Show estimate: change your pay" }));
      await user().clear(screen.getByLabelText("Increase or decrease in pay a year, before tax"));
      await user().type(
        screen.getByLabelText("Increase or decrease in pay a year, before tax"),
        "-5000",
      );
      // £27,000: pension £1,350; tax (£27,000 - £1,350 - £12,570) x 20% = £2,616; NI (£27,000 -
      // £12,570) x 8% = £1,154.40. (£27,000 - £1,350 - £2,616 - £1,154.40) / 12 = £1,823.30, so
      // £1,823: £1,823 - £2,107 = -£284 a month.
      expect(
        screen.getByLabelText("Change in take-home pay, minus £284 a month"),
      ).toBeOnTheScreen();
      expect(screen.getByTestId("pay-change-parts")).toHaveTextContent(/Pay before tax/);
      await user().press(screen.getByRole("button", { name: "Hide estimate" }));
      expect(screen.getByTestId("pay-what-if-summary")).toHaveTextContent(
        "Your illustration: £5,000 less pay a year takes an estimated £284 a month off your take-home pay.",
      );
    });
  });

  describe("on a tablet (tablet plan, piece 3)", () => {
    const FIELD = "Increase or decrease in pay a year, before tax";

    it("from 840 the what-if's input sits beside its outcome; the hero, strip and details span", async () => {
      await pay(fakeApi(routes(payHousehold())));
      await screen.findByLabelText(HERO);
      await user().press(screen.getByRole("button", { name: "Show estimate: change your pay" }));
      await layOutScreen("pay", 839);
      expect(flow("pay-change")).toBeUndefined();
      await layOutScreen("pay", 840);
      expect(flow("pay-change")).toBe("row");
      expect(
        within(screen.getByTestId("pay-change-controls")).getByLabelText(FIELD),
      ).toBeOnTheScreen();
      expect(
        within(screen.getByTestId("pay-change-results")).getByLabelText(
          "Change in take-home pay, plus £283 a month",
        ),
      ).toBeOnTheScreen();
      // The saved figures are outside the zone, full width.
      expect(within(screen.getByTestId("pay-what-if")).queryByTestId("pay-hero")).toBeNull();
      expect(
        within(screen.getByTestId("pay-what-if")).queryByTestId("pay-details-drawer"),
      ).toBeNull();
    });

    it("keeps a typed change in the same field as the tablet turns across 840", async () => {
      await pay(fakeApi(routes(payHousehold())));
      await screen.findByLabelText(HERO);
      await layOutScreen("pay", 839);
      await user().press(screen.getByRole("button", { name: "Show estimate: change your pay" }));
      const field = screen.getByLabelText(FIELD);
      await user().clear(field);
      await user().type(field, "10000");
      await layOutScreen("pay", 840);
      expect(flow("pay-change")).toBe("row");
      expect(screen.getByLabelText(FIELD)).toBe(field);
      expect(screen.getByLabelText("Change in take-home pay, plus £566 a month")).toBeOnTheScreen();
      await layOutScreen("pay", 839);
      expect(screen.getByLabelText(FIELD)).toBe(field);
      expect(screen.getByLabelText("Change in take-home pay, plus £566 a month")).toBeOnTheScreen();
    });
  });

  describe("the pay details sheet", () => {
    it("offline on a phone that keeps changes: saved here, nothing sent, Saved on this phone, the figures follow", async () => {
      const h = payHousehold();
      const { patch, api } = saving(h);
      const phone = memoryOutboxDevice();
      const { queryClient } = await pay(api, { offline: true, phone });
      await screen.findByLabelText(HERO);
      await user().press(screen.getByRole("button", { name: "Edit pay details" }));
      expect(screen.getByTestId("pay-details-later")).toHaveTextContent(OFFLINE_EDITS.formNote);
      const salary = screen.getByLabelText("Yearly salary before tax");
      await user().clear(salary);
      await user().type(salary, "36000");
      await user().press(screen.getByRole("button", { name: "Save details" }));
      await settle();
      expect(patch).not.toHaveBeenCalled();
      expect(screen.queryByTestId("pay-details-sheet")).toBeNull();
      expect(screen.getByTestId("pay-toast")).toHaveTextContent(OFFLINE_EDITS.kept);
      // The same £2,333 a month as the online save below works out by hand, marked and read as not
      // sent yet while the change waits on this phone.
      expect(
        screen.getByLabelText(
          `Monthly take-home pay, Estimated, £2,333, After tax and deductions, ${OFFLINE_EDITS.notSent}`,
        ),
      ).toBeOnTheScreen();
      expect(screen.getByTestId("pay-hero-status")).toHaveTextContent(OFFLINE_EDITS.notSent);
      expect(phone.saved()).toEqual([
        expect.objectContaining({
          kind: "profile.update",
          target: "profile",
          body: { annualSalary: 36_000 },
          base: { annualSalary: 32_000 },
          version: h.profile.updatedAt,
        }),
      ]);
      expect(queryClient.getQueryData(queryKeys.userProfile())).toMatchObject({
        annualSalary: 36_000,
      });
    });

    it("online when Flump cannot be reached (device check, 16 December 2026): kept here, and the toast says so, never Saved", async () => {
      const h = payHousehold();
      const { patch, api } = saving(h, () => fail("unavailable"));
      const phone = memoryOutboxDevice();
      await pay(api, { phone });
      await screen.findByLabelText(HERO);
      await user().press(screen.getByRole("button", { name: "Edit pay details" }));
      const salary = screen.getByLabelText("Yearly salary before tax");
      await user().clear(salary);
      await user().type(salary, "36000");
      const scrollTo = jest.spyOn(ScrollView.prototype, "scrollTo");
      // Only what the save does counts (an earlier test's calls may still be held).
      scrollTo.mockClear();
      await user().press(screen.getByRole("button", { name: "Save details" }));
      await settle();
      expect(patch).toHaveBeenCalledTimes(1);
      expect(phone.saved()).toHaveLength(1);
      expect(screen.getByTestId("pay-toast")).toHaveTextContent(OFFLINE_EDITS.kept);
      // It stays in the page, at its top, so the page goes to it.
      expect(scrollTo).toHaveBeenCalledWith({ y: 0, animated: false });
      scrollTo.mockRestore();
    });

    it("a new salary is one PATCH with If-Match, then Saved and the new figures", async () => {
      const h = payHousehold();
      const { patch, api } = saving(h);
      await pay(api);
      await screen.findByLabelText(HERO);
      await user().press(screen.getByRole("button", { name: "Edit pay details" }));
      const salary = screen.getByLabelText("Yearly salary before tax");
      await user().clear(salary);
      await user().type(salary, "36000");
      await user().press(screen.getByRole("button", { name: "Save details" }));
      await settle();
      expect(patch).toHaveBeenCalledTimes(1);
      const call = api.calls.find((c) => c.method === "PATCH");
      expect(call).toEqual({
        method: "PATCH",
        path: "/user-profile",
        body: { annualSalary: 36_000 },
        ifMatch: etagFor(h.profile.updatedAt),
      });
      expect(screen.queryByTestId("pay-details-sheet")).toBeNull();
      expect(screen.getByTestId("pay-toast")).toHaveTextContent("Saved");
      // By hand: £36,000 less a £1,800 pension and £12,570 is £21,630 at 20% = £4,326; NI
      // (£36,000 - £12,570) x 8% = £1,874.40. (£36,000 - £1,800 - £4,326 - £1,874.40) / 12 =
      // £2,333.30, so £2,333 a month.
      expect(
        screen.getByLabelText("Monthly take-home pay, Estimated, £2,333, After tax and deductions"),
      ).toBeOnTheScreen();
    });

    it("changed somewhere else (412): web's conflict words, the sheet stays and shows the latest", async () => {
      const h = payHousehold();
      const { patch, api } = saving(h, () => {
        // Saved somewhere else meanwhile: a new salary and a newer version.
        h.profile = UserProfileResponse.parse({
          ...h.profile,
          annualSalary: 41_000,
          updatedAt: "2026-11-20T12:10:00.000Z",
        });
        return fail("client", 412, "precondition_failed");
      });
      await pay(api);
      await screen.findByLabelText(HERO);
      await user().press(screen.getByRole("button", { name: "Edit pay details" }));
      await user().press(screen.getByRole("radio", { name: /^Scotland/ }));
      await user().press(screen.getByRole("button", { name: "Save details" }));
      await settle();
      expect(screen.getByTestId("pay-details-error")).toHaveTextContent(
        "We did not save this because it was changed somewhere else. The latest version is now loaded. Check it and save again.",
      );
      expect(screen.getByTestId("pay-details-sheet")).toBeOnTheScreen();
      // The form starts again from the version read after the conflict, not the copy it opened with.
      expect(screen.getByLabelText("Yearly salary before tax")).toHaveDisplayValue("41,000");
      expect(screen.getByRole("radio", { name: /^England/ })).toBeChecked();
      expect(screen.getByRole("radio", { name: /^Scotland/ })).not.toBeChecked();
      // The next save sends only what is changed now, against the latest version.
      patch.mockImplementation((body: unknown) =>
        Object.assign({}, h.profile, body, { updatedAt: "2026-11-20T12:15:00.000Z" }),
      );
      await user().press(screen.getByRole("radio", { name: /^Scotland/ }));
      await user().press(screen.getByRole("button", { name: "Save details" }));
      await settle();
      expect(api.calls.filter((c) => c.method === "PATCH").at(-1)).toEqual({
        method: "PATCH",
        path: "/user-profile",
        body: { taxRegion: "SCOTLAND" },
        ifMatch: etagFor("2026-11-20T12:10:00.000Z"),
      });
    });

    it("after a 412 loads the latest version, a link leaves without asking", async () => {
      const h = payHousehold();
      const { api } = saving(h, () => {
        h.profile = UserProfileResponse.parse({
          ...h.profile,
          annualSalary: 41_000,
          updatedAt: "2026-11-20T12:10:00.000Z",
        });
        return fail("client", 412, "precondition_failed");
      });
      const { onOpenProfile } = await pay(api);
      await screen.findByLabelText(HERO);
      await user().press(screen.getByRole("button", { name: "Edit pay details" }));
      await user().press(screen.getByRole("radio", { name: /^Scotland/ }));
      await user().press(screen.getByRole("button", { name: "Save details" }));
      await settle();
      expect(screen.getByLabelText("Yearly salary before tax")).toHaveDisplayValue("41,000");
      await user().press(screen.getByRole("link", { name: "Open Profile" }));
      expect(onOpenProfile).toHaveBeenCalledTimes(1);
      expect(screen.queryByTestId("pay-details-sheet")).toBeNull();
    });

    it("a failed save says nothing changed; Cancel closes with nothing sent", async () => {
      const h = payHousehold();
      const { api } = saving(h, () => fail("unavailable", 503));
      await pay(api);
      await screen.findByLabelText(HERO);
      await user().press(screen.getByRole("button", { name: "Edit pay details" }));
      await user().press(screen.getByRole("radio", { name: /^Wales/ }));
      await user().press(screen.getByRole("button", { name: "Save details" }));
      await settle();
      expect(screen.getByTestId("pay-details-error")).toHaveTextContent(
        "We could not save that change. Nothing has changed. Try again.",
      );
      await user().press(screen.getByRole("button", { name: "Cancel" }));
      expect(screen.queryByTestId("pay-details-sheet")).toBeNull();
      expect(screen.getByLabelText(HERO)).toBeOnTheScreen();
    });

    it("year of birth opens Profile and employer pension details opens Your pension, each closing the sheet", async () => {
      const { onOpenProfile, onOpenPension } = await pay(fakeApi(routes(payHousehold())));
      await screen.findByLabelText(HERO);
      await user().press(screen.getByRole("button", { name: "Edit pay details" }));
      await user().press(screen.getByRole("link", { name: "Open Profile" }));
      expect(onOpenProfile).toHaveBeenCalledTimes(1);
      expect(Linking.openURL).not.toHaveBeenCalled();
      expect(screen.queryByTestId("pay-details-sheet")).toBeNull();
      await user().press(screen.getByRole("button", { name: "Edit pay details" }));
      await user().press(screen.getByRole("link", { name: "Open Your pension" }));
      expect(onOpenPension).toHaveBeenCalledTimes(1);
      expect(screen.queryByTestId("pay-details-sheet")).toBeNull();
    });

    it.each([
      ["Open Profile", "onOpenProfile"],
      ["Open Your pension", "onOpenPension"],
    ] as const)("%s asks before it drops a changed answer", async (name, opened) => {
      const page = await pay(fakeApi(routes(payHousehold())));
      await screen.findByLabelText(HERO);
      await user().press(screen.getByRole("button", { name: "Edit pay details" }));
      await user().press(screen.getByRole("radio", { name: /^Wales/ }));
      const os = jest.replaceProperty(Platform, "OS", "android");
      await fireEvent.press(screen.getByRole("link", { name }));
      expect(screen.getByText("Discard your changes?")).toBeOnTheScreen();
      expect(page[opened]).not.toHaveBeenCalled();
      await fireEvent.press(screen.getByRole("button", { name: "Keep editing" }));
      expect(screen.getByRole("radio", { name: /^Wales/ })).toBeChecked();
      expect(page[opened]).not.toHaveBeenCalled();
      await fireEvent.press(screen.getByRole("link", { name }));
      await fireEvent.press(screen.getByRole("button", { name: "Discard" }));
      os.restore();
      expect(page[opened]).toHaveBeenCalledTimes(1);
      expect(screen.queryByTestId("pay-details-sheet")).toBeNull();
    });

    it("openDetails opens the pay details sheet once, and reopens on a new request", async () => {
      const onDetailsOpened = jest.fn();
      const api = fakeApi(routes(payHousehold()));
      const tree = (openDetails: boolean) =>
        withApi(
          <ThemeProvider scheme="light">
            <ShellContext.Provider
              value={{
                offline: false,
                signOut: jest.fn(),
                retry: jest.fn(),
                marketingOrigin: "https://m.test.invalid",
                webAppOrigin: "https://app.test.invalid",
              }}
            >
              <Pay
                onSignOut={jest.fn()}
                marketingOrigin="https://m.test.invalid"
                onOpenProfile={jest.fn()}
                onOpenPension={jest.fn()}
                onOpenSavings={jest.fn()}
                openDetails={openDetails}
                onDetailsOpened={onDetailsOpened}
                now={NOW}
              />
            </ShellContext.Provider>
          </ThemeProvider>,
          api.client,
        ).ui;
      await render(tree(true));
      expect(await screen.findByTestId("pay-details-sheet")).toBeOnTheScreen();
      expect(onDetailsOpened).toHaveBeenCalledTimes(1);
      await user().press(screen.getByRole("button", { name: "Cancel" }));
      expect(screen.queryByTestId("pay-details-sheet")).toBeNull();
      await render(tree(false));
      await render(tree(true));
      expect(await screen.findByTestId("pay-details-sheet")).toBeOnTheScreen();
      expect(onDetailsOpened).toHaveBeenCalledTimes(2);
    });

    it.each([
      ["offline, where nothing saves", true, payHousehold()],
      [
        "Pay not set up",
        false,
        { ...payHousehold(), profile: { ...payHousehold().profile, onboardingCompleted: false } },
      ],
    ])("openDetails is dropped when it cannot be acted on (%s)", async (_why, offline, h) => {
      const onDetailsOpened = jest.fn();
      await render(
        withApi(
          <ThemeProvider scheme="light">
            <ShellContext.Provider
              value={{
                offline,
                signOut: jest.fn(),
                retry: jest.fn(),
                marketingOrigin: "https://m.test.invalid",
                webAppOrigin: "https://app.test.invalid",
              }}
            >
              <Pay
                onSignOut={jest.fn()}
                marketingOrigin="https://m.test.invalid"
                onOpenProfile={jest.fn()}
                onOpenPension={jest.fn()}
                onOpenSavings={jest.fn()}
                openDetails
                onDetailsOpened={onDetailsOpened}
                now={NOW}
              />
            </ShellContext.Provider>
          </ThemeProvider>,
          fakeApi(routes(h)).client,
        ).ui,
      );
      await settle();
      await settle();
      expect(onDetailsOpened).toHaveBeenCalledTimes(1);
      expect(screen.queryByTestId("pay-details-sheet")).toBeNull();
    });

    it("Open Your pension cannot be pressed while a save runs, so the sheet and its save stay", async () => {
      const h = payHousehold();
      const { api } = saving(h, () => new Promise(() => {}));
      const { onOpenPension } = await pay(api);
      await screen.findByLabelText(HERO);
      await user().press(screen.getByRole("button", { name: "Edit pay details" }));
      await user().press(screen.getByRole("radio", { name: /^Wales/ }));
      await user().press(screen.getByRole("button", { name: "Save details" }));
      await settle();
      const pension = screen.getByRole("link", { name: "Open Your pension" });
      expect(pension).toBeDisabled();
      await user().press(pension);
      expect(onOpenPension).not.toHaveBeenCalled();
      expect(screen.getByTestId("pay-details-sheet")).toBeOnTheScreen();
    });
  });

  describe("no alarm on tax", () => {
    it.each([
      ["light", light],
      ["dark", dark],
    ] as const)("no danger or warning colour anywhere in %s", async (scheme, set) => {
      await pay(fakeApi(routes(payHousehold({ ...EMPLOYEE, studentLoanPlans: ["PLAN_2"] }))), {
        scheme,
      });
      await screen.findByTestId("pay-hero");
      await user().press(screen.getByRole("button", { name: "Show details" }));
      const json = treeText();
      for (const token of [
        "status.danger.text",
        "status.danger.solid",
        "status.danger.bg",
        "status.danger.border",
        "status.warning.text",
        "status.warning.solid",
        "status.warning.bg",
      ] as const) {
        expect(json).not.toContain(JSON.stringify(set.colors[token]));
      }
      // lucide's triangle-alert and circle-alert paths: no warning icon.
      expect(json).not.toContain("m21.73 18-8-14");
      expect(json).not.toContain('"x1":"12","x2":"12","y1":"8","y2":"12"');
    });
  });
});

describe("Pay's 'Not sent yet' follows only the pay fields (device re-check, 16 December 2026)", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it.each([
    ["the salary", { annualSalary: 30_000 }, true],
    ["the tax region", { taxRegion: "SCOTLAND" }, true],
    // Read by Retirement and Settings, never by Pay.
    ["the year of birth", { birthYear: 1980 }, false],
    ["the first name", { firstName: "Ann" }, false],
    // Marks the Child Benefit section, below.
    ["the children for Child Benefit", { childBenefitChildren: 2 }, false],
  ])("a change kept to %s %j (marked: %s)", async (_name, body, marked) => {
    const h = payHousehold();
    const phone = memoryOutboxDevice([keptProfileEdit(body)]);
    await pay(fakeApi(routes(h)), { offline: true, phone });
    await screen.findByTestId("pay-hero");
    await settle();
    if (marked) {
      expect(screen.getByTestId("pay-hero-status")).toHaveTextContent(OFFLINE_EDITS.notSent);
    } else {
      expect(screen.queryByTestId("pay-hero-status")).toBeNull();
    }
  });
});

const openSection = () => user().press(screen.getByRole("button", { name: "Child Benefit" }));
/** The answer to whose income is higher, for a member of a household. */
const inHousehold = (higherIncome: "you" | "other") => ({
  "GET /household": () => ({
    household: {
      sharesJointSummary: false,
      withName: "Sam",
      sharesRetirementEstimate: false,
      sharesIncomeComparison: true,
      currenciesDiffer: false,
    },
    invitation: null,
  }),
  "GET /household/child-benefit-charge": () => ({ higherIncome, taxYear: "2026/27" }),
});

const householdCalls = (api: Api) => api.calls.filter((call) => call.path.startsWith("/household"));

describe("Child Benefit on the Pay tab", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  // £70,000 less a 5% net pay pension, £3,500, is £66,500 of adjusted net income.
  const PARENT: Facts = { ...EMPLOYEE, annualSalary: 70_000, childBenefitChildren: 2 };

  it("starts the charge from the saved pay after pension contributions", async () => {
    await pay(fakeApi(routes(payHousehold(PARENT))));
    await screen.findByTestId("pay-hero");
    await openSection();
    await settle();
    expect(screen.getByTestId("child-benefit-income")).toHaveDisplayValue("66,500");
    // £6,500 over is 32 full steps of £200: 32% of £2,382 is £762.24, down to £762.
    expect(screen.getByTestId("child-benefit-rows-row-charge")).toHaveAccessibleName(
      "Child Benefit charge a year, £762, 32% of Child Benefit, about £64 a month",
    );
  });

  it("saves the number of children and nothing else", async () => {
    const { patch, api } = saving(payHousehold());
    await pay(api);
    await screen.findByTestId("pay-hero");
    await openSection();
    await user().press(screen.getByTestId("child-benefit-children"));
    await user().press(screen.getByTestId("child-benefit-children-option-3"));
    await user().press(screen.getByRole("button", { name: "Save number" }));
    await settle();
    expect(patch.mock.calls.map(([body]) => body)).toEqual([{ childBenefitChildren: 3 }]);
    expect(screen.getByTestId("child-benefit-toast")).toHaveTextContent("Number saved");
    expect(screen.queryByTestId("child-benefit-save")).toBeNull();
  });

  it("marks a number kept on this phone as not sent yet", async () => {
    const phone = memoryOutboxDevice([keptProfileEdit({ childBenefitChildren: 2 })]);
    await pay(fakeApi(routes(payHousehold())), { offline: true, phone });
    await screen.findByTestId("pay-hero");
    await settle();
    await openSection();
    expect(screen.getByTestId("child-benefit-not-sent")).toHaveTextContent(OFFLINE_EDITS.notSent);
  });

  it("asks whose income is higher once the section is opened, saved number or not", async () => {
    const api = fakeApi(routes(payHousehold(), inHousehold("other")));
    await pay(api);
    await screen.findByTestId("pay-hero");
    await settle();
    expect(householdCalls(api)).toEqual([]);
    await openSection();
    await settle();
    // The same answer before and after Save: the person's own pay is never used for it.
    await user().press(screen.getByTestId("child-benefit-children"));
    await user().press(screen.getByTestId("child-benefit-children-option-2"));
    expect(screen.getByTestId("child-benefit-income")).toHaveDisplayValue("");
    expect(screen.getByTestId("child-benefit-income-note")).toHaveTextContent(
      /If they are your partner, any charge falls on them/,
    );
  });

  it("asks the household nothing offline, and works from the saved pay", async () => {
    const api = fakeApi(routes(payHousehold(PARENT), inHousehold("other")));
    await pay(api, { offline: true });
    await screen.findByTestId("pay-hero");
    await openSection();
    await settle();
    expect(householdCalls(api)).toEqual([]);
    expect(screen.getByTestId("child-benefit-income")).toHaveDisplayValue("66,500");
  });

  it("is left out outside the UK", async () => {
    await pay(fakeApi(routes(payHousehold({ ...PARENT, country: "IE", monthlyTakeHome: 2700 }))));
    await screen.findByText("£2,700");
    expect(screen.queryByRole("button", { name: "Child Benefit" })).toBeNull();
  });
});

/** Ireland is the first country without UK rules (`COUNTRIES`). */
describe("outside the UK", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("shows the typed take-home, never one worked out from a salary saved while in the UK", async () => {
    await pay(fakeApi(routes(payHousehold({ ...EMPLOYEE, country: "IE", monthlyTakeHome: 2700 }))));
    expect(await screen.findByText("£2,700")).toBeOnTheScreen();
    expect(screen.getByText("What you take home each month.")).toBeOnTheScreen();
    expect(treeText()).not.toMatch(
      /National Insurance|£2,107|Estimated|Unverified estimate|pension/i,
    );
  });

  it("with no take-home typed, asks for it, and the sheet asks for that and the job alone", async () => {
    const h = payHousehold({ ...EMPLOYEE, country: "IE", monthlyTakeHome: null });
    const { api, patch } = saving(h);
    await pay(api);
    const u = user();
    expect(
      await screen.findByText("Add your monthly take-home pay to use it in your budget."),
    ).toBeOnTheScreen();
    await u.press(screen.getByRole("link", { name: "Add take-home pay" }));
    await settle();
    expect(screen.queryByLabelText("Yearly salary before tax")).toBeNull();
    expect(screen.queryByTestId("pay-details-region")).toBeNull();
    expect(screen.queryByTestId("pay-details-student-loan")).toBeNull();
    expect(screen.queryByTestId("pay-details-pension")).toBeNull();
    await u.type(screen.getByLabelText("Monthly take-home pay"), "2700");
    await u.press(screen.getByRole("button", { name: "Save details" }));
    await settle();
    expect(patch.mock.calls.map(([body]) => body)).toEqual([
      expect.objectContaining({ monthlyTakeHome: 2700 }),
    ]);
  });
});

/** The household with these areas open to the person. */
const withFeatures = (features: ReadonlyArray<string>) =>
  fakeApi(routes(payHousehold(), { "GET /features": () => ({ features }) }));

describe("Parental leave pay on the Income tab", () => {
  const TITLE = "Parental leave pay";

  it("shows while its own switch is on, and its link opens Savings", async () => {
    const { onOpenSavings } = await pay(withFeatures(["pay", "parentalLeave", "savingsGoals"]));
    // The flags are read once the figures show.
    expect(await screen.findByText(TITLE)).toBeOnTheScreen();
    await user().press(screen.getByTestId("parental-leave-toggle"));
    await user().press(screen.getByTestId("parental-leave-goals"));
    expect(onOpenSavings).toHaveBeenCalledTimes(1);
  });

  it("leaves the goals link out while Savings goals are closed", async () => {
    await pay(withFeatures(["pay", "parentalLeave"]));
    await user().press(await screen.findByTestId("parental-leave-toggle"));
    expect(screen.getByTestId("parental-leave-outcome")).toBeOnTheScreen();
    expect(screen.queryByTestId("parental-leave-goals")).toBeNull();
  });

  it("stays hidden while its switch is off, or not known", async () => {
    await pay(withFeatures(["pay"]));
    expect(await screen.findByLabelText(HERO)).toBeOnTheScreen();
    await settle();
    await settle();
    expect(screen.queryByText(TITLE)).toBeNull();
    await screen.unmount();
    await pay(fakeApi(routes(payHousehold(), { "GET /features": () => fail("server", 500) })));
    expect(await screen.findByLabelText(HERO)).toBeOnTheScreen();
    await settle();
    await settle();
    expect(screen.queryByText(TITLE)).toBeNull();
  });
});
