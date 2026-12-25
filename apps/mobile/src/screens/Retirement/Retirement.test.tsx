import {
  etagFor,
  UpdateHouseholdRetirementSharingRequest,
  UpdateHouseholdRetirementTargetRequest,
  UpsertRetirementPlanRequest,
} from "@flump/api-contract";
import { HOUSEHOLD_RETIREMENT, HOUSEHOLD_SHARING } from "@flump/copy/household";
import { PLAN_DETAILS, planDetailsSummary } from "@flump/copy/retirement";
import {
  retirementArgsFromRows,
  selectRetirementPage,
  selectRetirementScenario,
  selfEmployedPensionLines,
  UK_PENSION_INHERITANCE_RULES,
  UK_SELF_EMPLOYED_PENSION_RULES,
  unusedPensionSavingsLines,
  unusedPensionSavingsNotice,
} from "@flump/finance-engine/retirement";
import type { RetirementPage, RetirementPeriod } from "@flump/finance-engine/retirement";
import { formatCurrency } from "@flump/format";
import { dark, light } from "@flump/tokens/native";
import { act, fireEvent, render, screen, userEvent, within } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { AccessibilityInfo, Linking, ScrollView } from "react-native";
import { OFFLINE_EDITS } from "../../copy/offline";
import { fail, fakeApi, testQueryClient, withApi } from "../../data/fakeApi";
import { OutboxProvider } from "../../data/OutboxProvider";
import { queryKeys } from "../../data/queryKeys";
import { AppRetirementPlan, usePlanReading } from "../../data/retirementPlan";
import { RETRY_FIRST_MS } from "../../data/sendRetry";
import { memorySectionOpenStore } from "../../device/sectionOpen";
import type { SectionOpenStore } from "../../device/sectionOpen";
import { withJoint } from "../../features/budget/budgetTestData";
import { NOW, routes } from "../../features/check-in/checkInTestData";
import {
  ownerRetirementHousehold,
  pensionOnlyRetirementHousehold,
  renterRetirementHousehold,
  retirementPlanDto,
  selfEmployedRetirementHousehold,
} from "../../features/retirement/retirementTestData";
import type { RetirementHousehold } from "../../features/retirement/retirementTestData";
import { ShellContext } from "../../navigation/shell";
import type { Shell } from "../../navigation/shell";
import { keptProfileEdit, memoryOutboxDevice } from "../../testing/outboxDevice";
import { layOutScreen } from "../../testing/pageWidth";
import { viewStyle } from "../../testing/styles";
import { SectionOpenProvider } from "../../theme/SectionOpenProvider/SectionOpenProvider";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { OfflineReading } from "../OfflineReading/OfflineReading";
import { Retirement } from "./Retirement";

type Api = ReturnType<typeof fakeApi>;

/** 1 June 2027: tax year 2027/28, which has no Scottish rates yet. */
const JUNE_2027 = () => new Date("2027-06-01T12:00:00Z");

/**
 * The person left "Your plan details" open on this phone, so the form tests read it as they did
 * before the section could close. The default states have their own tests ("plan details section").
 */
const detailsLeftOpen = () => memorySectionOpenStore({ "retirement.plan-details": true });

/** The household's reads and its saved plan, as the backend answers them. */
const planRoutes = (h: RetirementHousehold, overrides: Parameters<typeof routes>[1] = {}) =>
  routes(h, { "GET /retirement-plan": () => ({ plan: h.plan }), ...overrides });

/** The signed-in shell, online unless asked; offline, the saved figures' time when there are some. */
const shellFor = (offline: boolean, savedAt: number | null = null): Shell => ({
  offline,
  saved: savedAt === null ? null : { savedAt },
  restoringSaved: false,
  signOut: jest.fn(),
  retry: jest.fn(),
  marketingOrigin: "https://m.test.invalid",
  webAppOrigin: null,
});

/** The page as the app's route wraps it: its plan judged by its own age (`usePlanReading`). */
function PlanRoute({ now, children }: { now: () => number; children: ReactNode }) {
  const plan = usePlanReading();
  return (
    <OfflineReading
      readable={plan.readable}
      ownSavedAt={plan.ownSavedAt}
      onOwnTooOld={plan.onOwnTooOld}
      now={now}
    >
      {children}
    </OfflineReading>
  );
}

async function retirement(
  api: Api,
  {
    shell = shellFor(false),
    scheme = "light",
    now = NOW,
    sealedPlan,
    sections = detailsLeftOpen(),
    phone,
  }: {
    shell?: Shell;
    scheme?: "light" | "dark";
    now?: () => Date;
    /** A plan already in memory, as the offline restore puts it there. */
    sealedPlan?: unknown;
    /** The open sections kept on this phone: by default the plan details were left open. */
    sections?: SectionOpenStore;
    /** A phone that keeps changes made offline (`OutboxProvider`). */
    phone?: ReturnType<typeof memoryOutboxDevice>;
  } = {},
) {
  const props = { onSignOut: jest.fn(), onOpenPension: jest.fn(), onAddBirthYear: jest.fn() };
  const queryClient = testQueryClient();
  if (sealedPlan !== undefined) {
    queryClient.setQueryData(queryKeys.retirementPlan(), sealedPlan, {
      updatedAt: now().getTime() - 3_600_000,
    });
  }
  const screenUi = <Retirement {...props} marketingOrigin="https://m.test.invalid" now={now} />;
  const pageIn = (at: Shell, routed: boolean) => (
    <ThemeProvider scheme={scheme}>
      <SectionOpenProvider store={sections}>
        <ShellContext.Provider value={at}>
          {routed ? <PlanRoute now={() => now().getTime()}>{screenUi}</PlanRoute> : screenUi}
        </ShellContext.Provider>
      </SectionOpenProvider>
    </ThemeProvider>
  );
  const uiIn = (at: Shell) =>
    withApi(
      phone ? (
        <OutboxProvider
          device={phone.device}
          api={at.offline ? null : api.client}
          queryClient={queryClient}
          offline={at.offline}
        >
          {pageIn(at, shell.offline)}
        </OutboxProvider>
      ) : (
        pageIn(at, shell.offline)
      ),
      api.client,
      queryClient,
    ).ui;
  const view = await render(uiIn(shell));
  return { ...props, moveTo: (next: Shell) => view.rerender(uiIn(next)) };
}

/** Web's path for the same rows: the loader's mapping, then the page's selector, web's pounds. */
function webPage(
  h: RetirementHousehold,
  now: Date = NOW(),
  period: RetirementPeriod = "year",
): RetirementPage {
  const planArgs = retirementArgsFromRows(
    {
      userProfile: h.profile,
      accounts: h.accounts,
      budgetEntries: h.budgetEntries,
      retirementPlan: h.plan,
    },
    now,
  );
  return selectRetirementPage({
    planArgs,
    accountDetails: h.details,
    formatPounds: (value) => formatCurrency(value),
    period,
  });
}

const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
const field = (name: string) =>
  String(screen.getByTestId(`retirement-plan-form-${name}`).props.value);
const settle = () => act(async () => jest.advanceTimersByTimeAsync(0));
const press = async (id: string) => {
  await fireEvent.press(screen.getByTestId(id));
  await settle();
};
const figure = () => String(screen.getByTestId("retirement-what-if-outcome").props.children);
const openZone = () => press("retirement-what-if-zone-toggle");
const typeIn = async (id: string, text: string) => {
  await fireEvent.changeText(screen.getByTestId(id), text);
  await settle();
};

/** The zone's line while closed, read by closing it and opening it again. */
const closedSummary = async () => {
  await openZone();
  const line: unknown = screen.getByTestId("retirement-what-if-zone-summary").props.children;
  await openZone();
  return line;
};
const SAVED_SUMMARY = "Starting from your saved plan: retiring at 65, money lasting until age 90.";

/** A strip card read out as one item: its label, the engine's figure and its line. */
const cardName = (page: RetirementPage, index: 0 | 1 | 2 | 3) => {
  const card = page.strip?.[index];
  return [card?.label, card?.value, card?.subtext].join(", ");
};
const heroName = (page: RetirementPage) =>
  [page.hero.label, "Unverified estimate", page.hero.value, page.hero.subline].join(", ");

/** Every test id under a node, in drawing order. */
function collectIds(node: unknown, ids: Array<string>): void {
  if (!node || typeof node !== "object") {
    return;
  }
  const props: unknown = "props" in node ? node.props : null;
  if (props && typeof props === "object" && "testID" in props && typeof props.testID === "string") {
    ids.push(props.testID);
  }
  const children: unknown = "children" in node ? node.children : null;
  for (const child of Array.isArray(children) ? children : []) {
    collectIds(child, ids);
  }
}

function testIdsInOrder(): Array<string> {
  const ids: Array<string> = [];
  const json = screen.toJSON();
  for (const root of Array.isArray(json) ? json : [json]) {
    collectIds(root, ids);
  }
  return ids;
}

/** The drawn tree as text, without the refresh control's owner chain (it holds every token). */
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

/** "row" where the node with this test id is side by side (a wide page), else stacked. */
const flow = (id: string) => viewStyle(screen.getByTestId(id).props.style).flexDirection;

beforeAll(async () => {
  await retirement(fakeApi(planRoutes(ownerRetirementHousehold())));
  await screen.findByTestId("retirement-hero");
  await screen.unmount();
}, 30_000);

/** A drawing's height; charts are hidden from a screen reader inside their one image. */
const heightOf = (id: string) =>
  viewStyle(screen.getByTestId(id, { includeHiddenElements: true }).props.style).height;

describe("Retirement", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    // React Native's Jest setup makes this a mock already, and a Reset in an earlier test calls it.
    jest.mocked(AccessibilityInfo.sendAccessibilityEvent).mockClear();
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  describe("phone equals web", () => {
    it("the home owner: every saved figure web's page shows for the same rows", async () => {
      const h = ownerRetirementHousehold();
      const web = webPage(h);
      await retirement(fakeApi(planRoutes(h)));
      expect(await screen.findByLabelText(heroName(web))).toBeOnTheScreen();
      // By hand: retiring at 65 (the saved plan), after income tax, a typed £30,000 target.
      expect(web.hero.label).toBe("Estimated yearly income from age 65");
      expect(web.hero.subline).toBe("Your target: £30,000 a year.");
      expect(screen.getByText("Estimates after income tax in today's prices.")).toBeOnTheScreen();
      for (const i of [0, 1, 2, 3] as const) {
        expect(screen.getByLabelText(cardName(web, i))).toBeOnTheScreen();
      }
      // By hand: the £186,000 mortgage has 218 months (18 years 2 months) left; at 44 it ends at
      // about 62, before 65, so nothing is paid for housing in retirement.
      expect(
        screen.getByLabelText("Housing in retirement, £0, Your mortgage ends before you retire"),
      ).toBeOnTheScreen();
      expect(screen.getByTestId("retirement-what-if-zone-summary")).toHaveTextContent(
        "Starting from your saved plan: retiring at 65, money lasting until age 90.",
      );
    });

    it("the home owner's drawer: the State Pension, the workplace rates and the three cases", async () => {
      const h = ownerRetirementHousehold();
      await retirement(fakeApi(planRoutes(h)));
      await screen.findByTestId("retirement-hero");
      await openZone();
      await press("retirement-what-if-assumptions-toggle");
      // By hand: 35 qualifying years is the full new State Pension, £12,547.60 a year in 2026/27,
      // shown in whole pounds as £12,548.
      expect(
        screen.getByText("State Pension: £12,548 a year from age 67, at 2026/27 rates."),
      ).toBeOnTheScreen();
      expect(
        screen.getByText(
          "Workplace pension: 8% from you and 5% from your employer, of your saved salary of £58,000, from your pension details.",
        ),
      ).toBeOnTheScreen();
      const years = within(screen.getByTestId("retirement-what-if-years"));
      expect(years.getByText("If investments grow 2% a year")).toBeOnTheScreen();
      expect(years.getByText("If investments grow 4% a year")).toBeOnTheScreen();
      expect(years.getByText("If investments grow 6% a year")).toBeOnTheScreen();
    });

    it("the renter: a State Pension forecast, rent for life and no target", async () => {
      const h = renterRetirementHousehold();
      const web = webPage(h);
      await retirement(fakeApi(planRoutes(h)));
      expect(await screen.findByLabelText(heroName(web))).toBeOnTheScreen();
      expect(web.hero.subline).toBe("Your housing costs are not taken off. No target set yet.");
      for (const i of [0, 1, 2, 3] as const) {
        expect(screen.getByLabelText(cardName(web, i))).toBeOnTheScreen();
      }
      // By hand: rent of £950 a month is 950 x 12 = £11,400 a year, for life, in today's prices;
      // the engine marks it an estimate with "~", as web shows it.
      expect(
        screen.getByLabelText("Housing in retirement, ~£11,400, Rent a year, for life"),
      ).toBeOnTheScreen();
      await openZone();
      await press("retirement-what-if-assumptions-toggle");
      expect(
        screen.getByText("State Pension: £11,500 a year from age 68, at 2026/27 rates."),
      ).toBeOnTheScreen();
    });

    it("pension only: no State Pension details is Not included yet, never £0", async () => {
      const h = pensionOnlyRetirementHousehold();
      const web = webPage(h);
      await retirement(fakeApi(planRoutes(h)));
      expect(await screen.findByLabelText(heroName(web))).toBeOnTheScreen();
      expect(
        screen.getByLabelText(
          "State Pension, Not included yet, Your State Pension age is missing.",
        ),
      ).toBeOnTheScreen();
      // Its button opens the closed form with the age box ready to type in.
      await press("retirement-strip-sp-add");
      expect(screen.getByTestId("retirement-plan-form-state-pension-age")).toBeOnTheScreen();
      expect(screen.queryByLabelText(/^State Pension, £0/)).toBeNull();
      for (const i of [1, 2, 3] as const) {
        expect(screen.getByLabelText(cardName(web, i))).toBeOnTheScreen();
      }
    });

    it("self-employed: web's figures, extra pounds a month and the self-employed drawer", async () => {
      const h = selfEmployedRetirementHousehold();
      const web = webPage(h);
      await retirement(fakeApi(planRoutes(h)));
      expect(await screen.findByLabelText(heroName(web))).toBeOnTheScreen();
      for (const i of [0, 1, 2, 3] as const) {
        expect(screen.getByLabelText(cardName(web, i))).toBeOnTheScreen();
      }
      expect(screen.getByText("Pensions when you are self-employed")).toBeOnTheScreen();
      await openZone();
      expect(screen.getByTestId("retirement-what-if-extra-monthly")).toBeOnTheScreen();
      expect(screen.queryByTestId("retirement-what-if-contribution")).toBeNull();
    });

    it("an employed person sees no self-employed drawer", async () => {
      await retirement(fakeApi(planRoutes(ownerRetirementHousehold())));
      await screen.findByTestId("retirement-hero");
      expect(screen.queryByText("Pensions when you are self-employed")).toBeNull();
    });

    it("retiring before the minimum pension age: the line saying when pensions join", async () => {
      const base = ownerRetirementHousehold();
      const h = { ...base, plan: { ...base.plan, retirementAge: 50 } };
      const web = webPage(h);
      await retirement(fakeApi(planRoutes(h)));
      expect(await screen.findByTestId("retirement-pension-access")).toHaveTextContent(
        web.pensionAccessLine ?? "-",
      );
      expect(web.pensionAccessLine).toMatch(/^Pensions are counted from age 57, .* a year\.$/);
    });

    it("no choice between a year and a month while its area is off", async () => {
      await retirement(
        fakeApi(
          planRoutes(ownerRetirementHousehold(), {
            "GET /features": () => ({ features: ["retirement"] }),
          }),
        ),
      );
      await screen.findByTestId("retirement-hero");
      await settle();
      expect(screen.queryByTestId("retirement-period")).toBeNull();
    });

    it.each([false, true])("spending that changes with age, area on: %s", async (on) => {
      const base = ownerRetirementHousehold();
      const h = {
        ...base,
        plan: { ...base.plan, spendingSteps: [{ fromAge: 75, yearlyAmount: 15_000 }] },
      };
      const features = on ? ["retirement", "retirementSpendingByAge"] : ["retirement"];
      await retirement(fakeApi(planRoutes(h, { "GET /features": () => ({ features }) })));
      if (!on) {
        await screen.findByLabelText(heroName(webPage(h)));
        await settle();
        expect(screen.queryByTestId("retirement-spending-lines")).toBeNull();
        return;
      }
      expect(await screen.findByTestId("retirement-spending-lines")).toHaveTextContent(
        /^At age 75: estimate .* a year\. Your target from age 75: £15,000 a year\./,
      );
      expect(screen.getByLabelText(/^Estimated yearly income at age \d+/)).toBeOnTheScreen();
    });

    it.each([false, true])("a Lifetime ISA from 60, bonus area on: %s", async (on) => {
      const base = ownerRetirementHousehold();
      const h = {
        ...base,
        accounts: [
          ...base.accounts,
          ...base.accounts.slice(0, 1).map((account) => ({
            ...account,
            id: "6f0e4d2a-8c1b-4e57-9a43-0d5b7c2e1f98",
            name: "Lifetime ISA",
            type: "Saving" as const,
            accountSubtype: "lifetime_isa" as const,
            balance: 20_000,
            monthlyContribution: 200,
            interestRate: 2,
          })),
        ],
        plan: { ...base.plan, retirementAge: 58 },
      };
      const features = on ? ["retirement", "retirementLifetimeIsa"] : ["retirement"];
      await retirement(fakeApi(planRoutes(h, { "GET /features": () => ({ features }) })));
      expect(await screen.findByTestId("retirement-lifetime-isa")).toHaveTextContent(
        /^Your Lifetime ISA is counted from age 60, .* a year from age 60\.$/,
      );
      await openZone();
      await press("retirement-what-if-assumptions-toggle");
      expect(
        screen.getByText(on ? /A 25% government bonus/ : /The government bonus is not counted/),
      ).toBeOnTheScreen();
    });

    it.each([false, true])("final salary pensions, area on: %s", async (on) => {
      const base = ownerRetirementHousehold();
      const pension = {
        fromAge: 75,
        yearlyAmount: 10_000,
        risesWithPrices: true,
        paidFromSalary: false,
      };
      const h = { ...base, plan: { ...base.plan, finalSalaryPensions: [pension, pension] } };
      const features = on ? ["retirement", "retirementFinalSalary"] : ["retirement"];
      await retirement(fakeApi(planRoutes(h, { "GET /features": () => ({ features }) })));
      if (!on) {
        await screen.findByLabelText(heroName(webPage(h)));
        await settle();
        expect(screen.queryByTestId("retirement-final-salary-lines")).toBeNull();
        return;
      }
      const lines = await screen.findByTestId("retirement-final-salary-lines");
      expect(lines).toHaveTextContent(
        /^(A pension of £10,000 a year before tax is counted from age 75\. ?){2}Whole estimate (from|at) age 75: ~£[\d,]+ a year after income tax\.$/,
      );
    });

    it("lower pay before retirement: changes the what-if only, refuses a late age, and resets", async () => {
      const h = ownerRetirementHousehold();
      await retirement(
        fakeApi(
          planRoutes(h, {
            "GET /features": () => ({ features: ["retirement", "retirementLowerPay"] }),
          }),
        ),
      );
      const saved = heroName(webPage(h));
      await screen.findByLabelText(saved);
      await openZone();
      expect(await screen.findByTestId("retirement-what-if-lower-pay")).toBeOnTheScreen();
      const before = figure();
      await typeIn("retirement-what-if-lower-pay-age", "60");
      expect(figure()).toBe(before);
      await typeIn("retirement-what-if-lower-pay-yearly", "10000");
      expect(figure()).not.toBe(before);
      expect(screen.getByLabelText(saved)).toBeOnTheScreen();
      await typeIn("retirement-what-if-lower-pay-age", "70");
      expect(screen.getByText(/^Enter an age from \d+ to 64\.$/)).toBeOnTheScreen();
      expect(screen.queryByTestId("retirement-what-if-outcome")).toBeNull();
      await typeIn("retirement-what-if-lower-pay-age", "60");
      expect(figure()).not.toBe(before);
      expect(screen.getByTestId("retirement-what-if-note")).toHaveTextContent(
        /Change from your saved plan/,
      );
      await typeIn("retirement-what-if-lower-pay-yearly", "10,000.5.5");
      expect(
        screen.getByText(/^Enter an amount from £0 to your saved salary of /),
      ).toBeOnTheScreen();
      expect(screen.queryByTestId("retirement-what-if-outcome")).toBeNull();
      await press("retirement-what-if-zone-reset");
      expect(figure()).toBe(before);
      expect(screen.getByTestId("retirement-what-if-lower-pay-age")).toHaveDisplayValue("");
      expect(screen.getByTestId("retirement-what-if-lower-pay-yearly")).toHaveDisplayValue("");
    });

    it("a month: the hero, strip, note and what-if as the engine words them, and back", async () => {
      const h = ownerRetirementHousehold();
      const yearly = webPage(h);
      const monthly = webPage(h, NOW(), "month");
      await retirement(
        fakeApi(
          planRoutes(h, {
            "GET /features": () => ({ features: ["retirement", "retirementMonthly"] }),
          }),
        ),
      );
      expect(await screen.findByLabelText(heroName(yearly))).toBeOnTheScreen();
      expect(await screen.findByTestId("retirement-period")).toBeOnTheScreen();
      expect(screen.queryByTestId("retirement-period-note")).toBeNull();
      await press("retirement-period-month");
      expect(monthly.hero.label).toMatch(/^Estimated monthly income from age/);
      expect(screen.getByLabelText(heroName(monthly))).toBeOnTheScreen();
      for (const i of [0, 1, 2, 3] as const) {
        expect(screen.getByLabelText(cardName(monthly, i))).toBeOnTheScreen();
      }
      expect(screen.getByTestId("retirement-period-note")).toHaveTextContent(
        monthly.periodNote ?? "-",
      );
      await openZone();
      expect(screen.getByTestId("retirement-what-if-note")).toHaveTextContent(/ a month\./);
      await press("retirement-what-if-assumptions-toggle");
      expect(
        screen.getByText("The figures by growth case and by age are for a whole year."),
      ).toBeOnTheScreen();
      await press("retirement-period-year");
      expect(screen.getByLabelText(heroName(yearly))).toBeOnTheScreen();
    });

    it("a Scottish taxpayer in 2027/28: the refusal line and before-tax figures, never a £0 tax", async () => {
      const base = ownerRetirementHousehold();
      const h = { ...base, profile: { ...base.profile, taxRegion: "SCOTLAND" as const } };
      const now = JUNE_2027;
      const web = webPage(h, now());
      await retirement(fakeApi(planRoutes(h)), { now });
      expect(await screen.findByLabelText(heroName(web))).toBeOnTheScreen();
      // Born 1982: 45 in June 2027; the plan still retires at 65.
      expect(web.hero.label).toBe("Estimated yearly income before tax from age 65");
      expect(screen.getByText("Estimates before tax in today's prices.")).toBeOnTheScreen();
      expect(screen.getByTestId("retirement-refusal")).toHaveTextContent(web.refusalLine ?? "-");
      expect(web.refusalLine).toMatch(/The figures here are before income tax\.$/);
      expect(screen.getByLabelText(cardName(web, 1))).toBeOnTheScreen();
      await openZone();
      expect(screen.queryByText(/Estimated income tax: £0/)).toBeNull();
      await press("retirement-what-if-assumptions-toggle");
      expect(
        screen.getByText(/^Growth band:.*Figures are in today's prices before tax\.$/),
      ).toBeOnTheScreen();
      expect(screen.queryByText("Income tax")).toBeNull();
    });
  });

  describe("the what-if", () => {
    it("typing a retirement age sends no request and moves no hero or strip figure", async () => {
      const h = ownerRetirementHousehold();
      const web = webPage(h);
      const api = fakeApi(planRoutes(h));
      await retirement(api);
      await screen.findByLabelText(heroName(web));
      await openZone();
      const requests = api.calls.length;
      await typeIn("retirement-what-if-retirement-age", "60");
      await typeIn("retirement-what-if-plan-to-age", "95");
      await fireEvent.press(screen.getByRole("radio", { name: "One lump sum" }));
      await settle();
      expect(api.calls.length).toBe(requests);
      expect(screen.getByTestId("retirement-what-if-result")).toHaveProp(
        "accessibilityLabel",
        expect.stringMatching(/^Estimated yearly income from age 60, ~£/),
      );
      expect(screen.getByLabelText(heroName(web))).toBeOnTheScreen();
      for (const i of [0, 1, 2, 3] as const) {
        expect(screen.getByLabelText(cardName(web, i))).toBeOnTheScreen();
      }
      expect(screen.getByTestId("retirement-what-if-zone-reset")).toBeOnTheScreen();
    });

    it("an age out of bounds shows its line and no figure; Reset puts the saved plan back", async () => {
      await retirement(fakeApi(planRoutes(ownerRetirementHousehold())));
      await screen.findByTestId("retirement-hero");
      await openZone();
      // Born 1982: 44 on 20 November 2026, so the youngest age is 44; the oldest is 80.
      await typeIn("retirement-what-if-retirement-age", "12");
      expect(screen.getByText("Enter an age from 44 to 80.")).toBeOnTheScreen();
      expect(screen.queryByTestId("retirement-what-if-result")).toBeNull();
      await typeIn("retirement-what-if-retirement-age", "80");
      expect(screen.queryByText("Enter an age from 44 to 80.")).toBeNull();
      expect(screen.getByTestId("retirement-what-if-result")).toBeOnTheScreen();
      await press("retirement-what-if-zone-reset");
      expect(screen.getByTestId("retirement-what-if-retirement-age")).toHaveProp("value", "65");
    });

    it("a new retirement age re-shows the age planned to that the result uses", async () => {
      await retirement(fakeApi(planRoutes(ownerRetirementHousehold())));
      await screen.findByTestId("retirement-hero");
      await openZone();
      await typeIn("retirement-what-if-plan-to-age", "70");
      expect(screen.getByTestId("retirement-what-if-plan-to-age")).toHaveProp("value", "70");
      // By hand: retiring at 75, the age planned to is at least 75 + 1 = 76, above the typed 70.
      await typeIn("retirement-what-if-retirement-age", "75");
      expect(screen.getByTestId("retirement-what-if-plan-to-age")).toHaveProp("value", "76");
      // Closed, the zone's summary names the ages the result uses.
      await openZone();
      expect(screen.getByTestId("retirement-what-if-zone-summary")).toHaveTextContent(
        "Your illustration: retiring at 75, money lasting until age 76.",
      );
      await openZone();
      // Back to 65: 70 is above 66 again, so the typed 70 is what the result uses once more.
      await typeIn("retirement-what-if-retirement-age", "65");
      expect(screen.getByTestId("retirement-what-if-plan-to-age")).toHaveProp("value", "70");
      // Closed, the zone's summary names the ages the result uses.
      await openZone();
      expect(screen.getByTestId("retirement-what-if-zone-summary")).toHaveTextContent(
        "Your illustration: retiring at 65, money lasting until age 70.",
      );
      await openZone();
    });

    it("a new retirement age clears a plan-to-age the old bounds refused", async () => {
      await retirement(fakeApi(planRoutes(ownerRetirementHousehold())));
      await screen.findByTestId("retirement-hero");
      await openZone();
      // Retiring at 65, the age planned to runs from 66 to 105.
      await typeIn("retirement-what-if-plan-to-age", "200");
      expect(screen.getByText("Enter an age from 66 to 105.")).toBeOnTheScreen();
      await typeIn("retirement-what-if-retirement-age", "70");
      expect(screen.queryByText(/^Enter an age from/)).toBeNull();
      // The saved 90 is still above 70 + 1, so the result uses it, and the input says so.
      expect(screen.getByTestId("retirement-what-if-plan-to-age")).toHaveProp("value", "90");
    });

    it("the contribution keeps half steps up to the ceiling, as the Pension what-if", async () => {
      await retirement(fakeApi(planRoutes(ownerRetirementHousehold())));
      await screen.findByTestId("retirement-hero");
      await openZone();
      await typeIn("retirement-what-if-contribution", "10.3");
      expect(
        screen.getByText("Enter a percentage from 0 to 40 in steps of 0.5."),
      ).toBeOnTheScreen();
      await typeIn("retirement-what-if-contribution", "10.5");
      expect(screen.queryByText(/in steps of 0.5/)).toBeNull();
    });

    it("the extra monthly amount is whole pounds from £0 to £5,000", async () => {
      await retirement(fakeApi(planRoutes(selfEmployedRetirementHousehold())));
      await screen.findByTestId("retirement-hero");
      await openZone();
      await typeIn("retirement-what-if-extra-monthly", "5001");
      expect(
        screen.getByText("Enter a whole number of pounds from £0 to £5,000."),
      ).toBeOnTheScreen();
      await typeIn("retirement-what-if-extra-monthly", "5000");
      expect(screen.queryByText(/whole number of pounds/)).toBeNull();
    });

    // Each last figure is refused, and each one before it on the way there is a figure the box takes.
    it.each([
      ["retirement-age", ["7", "70", "700"], "Enter an age from 44 to 80."],
      ["plan-to-age", ["9", "95", "950"], "Enter an age from 66 to 105."],
      ["contribution", ["4", "41"], "Enter a percentage from 0 to 40 in steps of 0.5."],
      ["retirement-age", ["70", "70x"], "Enter a whole number, such as 12."],
      ["plan-to-age", ["95", "95x"], "Enter a whole number, such as 12."],
      ["contribution", ["4", "4x"], "Enter a percentage with up to 1 decimal place, such as 24.9."],
    ])(
      "%s typed as %j: only the error, nothing for the figure before it",
      async (box, typed, error) => {
        await retirement(fakeApi(planRoutes(ownerRetirementHousehold())));
        await screen.findByTestId("retirement-hero");
        await openZone();
        for (const text of typed) {
          await typeIn(`retirement-what-if-${box}`, text);
        }
        expect(screen.getByText(error)).toBeOnTheScreen();
        expect(screen.queryByTestId("retirement-what-if-result")).toBeNull();
        expect(screen.queryByTestId("retirement-what-if-chart")).toBeNull();
        if (box === "contribution") {
          expect(
            screen.getByTestId("retirement-what-if-contribution").props.accessibilityHint,
          ).toBe(undefined);
        }
        expect(await closedSummary()).toBe(SAVED_SUMMARY);
        await typeIn(`retirement-what-if-${box}`, "");
        expect(screen.queryByText(error)).toBeNull();
        expect(screen.getByTestId(`retirement-what-if-${box}`)).toHaveDisplayValue("");
      },
    );

    it.each([
      ["retirement-age", "70"],
      ["plan-to-age", "95"],
      ["contribution", "12"],
    ])(
      "%s emptied after %s: the saved plan's result, and the box stays blank",
      async (box, text) => {
        await retirement(fakeApi(planRoutes(ownerRetirementHousehold())));
        await screen.findByTestId("retirement-hero");
        await openZone();
        const saved = screen.getByTestId("retirement-what-if-result").props
          .accessibilityLabel as unknown;
        await typeIn(`retirement-what-if-${box}`, text);
        expect(screen.getByTestId("retirement-what-if-result")).not.toHaveProp(
          "accessibilityLabel",
          saved,
        );
        await typeIn(`retirement-what-if-${box}`, "");
        expect(screen.getByTestId(`retirement-what-if-${box}`)).toHaveDisplayValue("");
        expect(screen.getByTestId("retirement-what-if-result")).toHaveProp(
          "accessibilityLabel",
          saved,
        );
        expect(await closedSummary()).toBe(SAVED_SUMMARY);
      },
    );

    it("extra monthly refused, unreadable or emptied: never the figure before it", async () => {
      await retirement(fakeApi(planRoutes(selfEmployedRetirementHousehold())));
      await screen.findByTestId("retirement-hero");
      await openZone();
      const saved = figure();
      const box = "retirement-what-if-extra-monthly";
      await typeIn(box, "600");
      expect(figure()).not.toBe(saved);
      await typeIn(box, "6000");
      expect(screen.queryByTestId("retirement-what-if-result")).toBeNull();
      await typeIn(box, "600x");
      expect(
        screen.getByText("Enter an amount in pounds, such as 250 or 250.50."),
      ).toBeOnTheScreen();
      expect(screen.queryByTestId("retirement-what-if-result")).toBeNull();
      await typeIn(box, "");
      expect(figure()).toBe(saved);
      expect(screen.getByTestId(box)).toHaveDisplayValue("");
    });

    it("while a box is refused, another choice reads out no result", async () => {
      const say = jest.spyOn(AccessibilityInfo, "announceForAccessibility");
      await retirement(fakeApi(planRoutes(ownerRetirementHousehold())));
      await screen.findByTestId("retirement-hero");
      await openZone();
      await typeIn("retirement-what-if-contribution", "4");
      expect(say).toHaveBeenLastCalledWith(expect.stringContaining("~£"));
      await typeIn("retirement-what-if-contribution", "41");
      say.mockClear();
      await fireEvent.press(screen.getByRole("radio", { name: "6% a year" }));
      await settle();
      expect(say).not.toHaveBeenCalled();
      // The box put right, the result is read out again.
      await typeIn("retirement-what-if-contribution", "4");
      expect(say).toHaveBeenLastCalledWith(expect.stringContaining("~£"));
      say.mockRestore();
    });

    it.each([
      ["emptied", ""],
      ["refused", "700"],
    ])(
      "retirement age %s: a refused plan-to-age goes back to the saved one",
      async (_name, text) => {
        await retirement(fakeApi(planRoutes(ownerRetirementHousehold())));
        await screen.findByTestId("retirement-hero");
        await openZone();
        await typeIn("retirement-what-if-retirement-age", "75");
        // By hand: retiring at 75, the age planned to runs from 76.
        await typeIn("retirement-what-if-plan-to-age", "70");
        expect(screen.getByText("Enter an age from 76 to 105.")).toBeOnTheScreen();
        await typeIn("retirement-what-if-retirement-age", text);
        // The saved 65 is used again, so that line no longer holds and the saved 90 is back.
        expect(screen.queryByText("Enter an age from 76 to 105.")).toBeNull();
        expect(screen.getByTestId("retirement-what-if-plan-to-age")).toHaveProp("value", "90");
      },
    );

    it("a blank plan-to-age shows the one the result uses once the retirement age changes", async () => {
      await retirement(fakeApi(planRoutes(ownerRetirementHousehold())));
      await screen.findByTestId("retirement-hero");
      await openZone();
      await typeIn("retirement-what-if-plan-to-age", "");
      await typeIn("retirement-what-if-retirement-age", "70");
      expect(screen.getByTestId("retirement-what-if-plan-to-age")).toHaveProp("value", "90");
    });

    it("the drawer's Pension link opens the app's Pension page (ruling 8)", async () => {
      const props = await retirement(fakeApi(planRoutes(ownerRetirementHousehold())));
      await screen.findByTestId("retirement-hero");
      await openZone();
      await press("retirement-what-if-assumptions-toggle");
      await user().press(screen.getByRole("link", { name: "Change them on the Pension page" }));
      expect(props.onOpenPension).toHaveBeenCalledTimes(1);
      expect(Linking.openURL).not.toHaveBeenCalled();
    });
  });

  describe("the hero's prompts", () => {
    it("no year of birth: web's sentence and its link to Profile, never £0", async () => {
      const base = ownerRetirementHousehold();
      const h = { ...base, profile: { ...base.profile, birthYear: null } };
      const { onAddBirthYear } = await retirement(fakeApi(planRoutes(h)));
      expect(
        await screen.findByText("To see an estimate, add your year of birth."),
      ).toBeOnTheScreen();
      expect(screen.queryByText(/£0/)).toBeNull();
      expect(screen.queryByTestId("retirement-strip")).toBeNull();
      expect(screen.queryByTestId("retirement-what-if-zone")).toBeNull();
      await user().press(screen.getByText("Add your year of birth"));
      expect(onAddBirthYear).toHaveBeenCalledTimes(1);
      expect(Linking.openURL).not.toHaveBeenCalled();
    });

    it("the default plan before a first save: add the ages, with Add your plan details", async () => {
      const base = renterRetirementHousehold();
      const h = { ...base, plan: retirementPlanDto(base.profile.userId, {}, { saved: false }) };
      await retirement(fakeApi(planRoutes(h)));
      expect(
        await screen.findByText(
          "To see an estimate, add your retirement age and how long your money should last.",
        ),
      ).toBeOnTheScreen();
      expect(screen.getByTestId("retirement-add-plan-details")).toBeOnTheScreen();
      // The form inputs start blank for unset ages, never 0.
      expect(screen.getByTestId("retirement-plan-form-retirement-age").props.value).toBe("");
      expect(screen.getByTestId("retirement-plan-form-plan-to-age").props.value).toBe("");
    });
  });

  describe("plan details section (collapsible sections, choice E)", () => {
    const DETAILS = "Your plan details";
    const detailsToggle = () => screen.getByRole("button", { name: DETAILS });

    it("with an estimate and nothing kept, starts closed to the saved plan's summary", async () => {
      const sections = memorySectionOpenStore();
      await retirement(fakeApi(planRoutes(ownerRetirementHousehold())), { sections });
      await screen.findByTestId("retirement-hero");
      expect(detailsToggle().props.accessibilityState).toMatchObject({ expanded: false });
      // The owner's saved plan: retirement age 65, until age 90, a typed £30,000 target.
      expect(detailsToggle().props.accessibilityHint).toBe(
        "Retirement age 65. Until age 90. Target £30,000 a year.",
      );
      expect(screen.queryByTestId("retirement-plan-form")).toBeNull();
      expect(screen.queryByText("Save plan")).toBeNull();
    });

    it("with no estimate yet, starts open: the form is how to get one", async () => {
      const base = renterRetirementHousehold();
      const h = { ...base, plan: retirementPlanDto(base.profile.userId, {}, { saved: false }) };
      await retirement(fakeApi(planRoutes(h)), { sections: memorySectionOpenStore() });
      await screen.findByTestId("retirement-add-plan-details");
      expect(detailsToggle().props.accessibilityState).toMatchObject({ expanded: true });
      expect(screen.getByTestId("retirement-plan-form")).toBeOnTheScreen();
    });

    it("is remembered on this phone: opened once, it opens on the next visit", async () => {
      const sections = memorySectionOpenStore();
      await retirement(fakeApi(planRoutes(ownerRetirementHousehold())), { sections });
      await screen.findByTestId("retirement-hero");
      await user().press(detailsToggle());
      expect(screen.getByTestId("retirement-plan-form")).toBeOnTheScreen();
      expect(sections.read("retirement.plan-details")).toBe(true);
      await screen.unmount();
      await retirement(fakeApi(planRoutes(ownerRetirementHousehold())), { sections });
      await screen.findByTestId("retirement-hero");
      expect(detailsToggle().props.accessibilityState).toMatchObject({ expanded: true });
    });

    it("the what-if reads Estimate a change, and its Update your details opens the details, scrolls and moves focus, unremembered", async () => {
      // Whether the section is drawn open each time the focus goes to it.
      const openWhenFocused: Array<unknown> = [];
      const heardOpen = () => {
        openWhenFocused.push(detailsToggle().props.accessibilityState.expanded);
      };
      const focus = jest
        .spyOn(AccessibilityInfo, "setAccessibilityFocus")
        .mockImplementation(heardOpen);
      const focusEvent = jest
        .spyOn(AccessibilityInfo, "sendAccessibilityEvent")
        .mockImplementation(heardOpen);
      const scrollTo = jest.spyOn(ScrollView.prototype, "scrollTo").mockImplementation(() => {});
      const sections = memorySectionOpenStore();
      await retirement(fakeApi(planRoutes(ownerRetirementHousehold())), { sections });
      await screen.findByTestId("retirement-hero");
      await fireEvent(screen.getByTestId("retirement-plan-details"), "layout", {
        nativeEvent: { layout: { x: 0, y: 720, width: 358, height: 120 } },
      });
      expect(screen.getByRole("header", { name: "Estimate a change" })).toBeOnTheScreen();
      expect(
        screen.getByRole("button", { name: "Show estimate: change your plan" }),
      ).toBeOnTheScreen();
      await openZone();
      await user().press(screen.getByRole("button", { name: "Update your details" }));
      expect(detailsToggle().props.accessibilityState).toMatchObject({ expanded: true });
      expect(screen.getByTestId("retirement-plan-form")).toBeOnTheScreen();
      expect(scrollTo).toHaveBeenCalledWith({ y: 720, animated: false });
      // The section's title takes a screen reader's focus, by node handle or by the view's event.
      expect(focus.mock.calls.length + focusEvent.mock.calls.length).toBe(1);
      expect(openWhenFocused).toEqual([true]);
      // Opened for the person, not by them: nothing is kept.
      expect(sections.read("retirement.plan-details")).toBeUndefined();
      focus.mockRestore();
      focusEvent.mockRestore();
      scrollTo.mockRestore();
    });

    it("the closed summary reads only saved facts, with web's words for a budget target and for none", () => {
      expect(
        planDetailsSummary({
          retirementAge: 62,
          planToAge: 90,
          target: { kind: "typed", yearlyAmount: 24_000 },
        }),
      ).toBe("Retirement age 62. Until age 90. Target £24,000 a year.");
      expect(planDetailsSummary({ retirementAge: 62, target: { kind: "budget" } })).toBe(
        "Retirement age 62. Target from your budget lines.",
      );
      expect(planDetailsSummary({ retirementAge: null, planToAge: null, target: null })).toBe(
        "Add your retirement age and target to see an estimate.",
      );
      expect(planDetailsSummary(null)).toBe(
        "Add your retirement age and target to see an estimate.",
      );
    });
  });

  describe("details, links and order", () => {
    it("web's order: hero, strip, plan details, zone, unused savings, self-employed, MoneyHelper", async () => {
      await retirement(fakeApi(planRoutes(selfEmployedRetirementHousehold())));
      await screen.findByTestId("retirement-hero");
      const ids = testIdsInOrder();
      const at = (id: string) => ids.indexOf(id);
      const order = [
        "retirement-subtitle",
        "retirement-hero",
        "retirement-strip",
        "retirement-plan-details",
        "retirement-what-if-zone",
        "retirement-unused-savings",
        "retirement-self-employed",
        "retirement-moneyhelper",
      ].map(at);
      expect(order.every((i) => i >= 0)).toBe(true);
      expect([...order].sort((a, b) => a - b)).toEqual(order);
    });

    it("Your plan details: seeded with saved values, GOV.UK link and Save plan", async () => {
      await retirement(fakeApi(planRoutes(ownerRetirementHousehold())));
      await screen.findByTestId("retirement-hero");
      // The section's title is its show and hide control (choice E), open as it was left.
      expect(
        screen.getByRole("button", { name: "Your plan details" }).props.accessibilityState,
      ).toMatchObject({ expanded: true });
      expect(screen.getByTestId("retirement-plan-form-retirement-age").props.value).toBe("65");
      expect(screen.getByTestId("retirement-plan-form-plan-to-age").props.value).toBe("90");
      expect(screen.getByTestId("retirement-plan-form-typed-target").props.value).toBe("30,000");
      expect(screen.getByTestId("retirement-plan-form-state-pension-age").props.value).toBe("67");
      expect(screen.getByTestId("retirement-plan-form-sp-forecast").props.value).toBe("");
      expect(screen.getByTestId("retirement-plan-form-sp-years").props.value).toBe("35");
      expect(screen.getByTestId("retirement-plan-form-growth-lower").props.value).toBe("2");
      expect(screen.getByTestId("retirement-plan-form-growth-middle").props.value).toBe("4");
      expect(screen.getByTestId("retirement-plan-form-growth-higher").props.value).toBe("6");
      expect(screen.getByTestId("retirement-plan-form-inflation").props.value).toBe("2.5");
      expect(screen.getByTestId("retirement-plan-form-save")).toBeOnTheScreen();

      await press("retirement-plan-form-accounts-toggle");
      expect(
        screen.getAllByTestId(/^retirement-plan-form-account-/)[0]?.props.accessibilityState
          .checked,
      ).toBe(true);

      await user().press(
        screen.getByRole("link", { name: "Check your State Pension age on GOV.UK" }),
      );
      expect(Linking.openURL).toHaveBeenCalledWith("https://www.gov.uk/state-pension-age");
    });

    it("an account left out of the plan has its switch off in the accounts drawer", async () => {
      const base = ownerRetirementHousehold();
      const isa = base.idOf("Cash ISA");
      const pension = base.idOf("Workplace pension");
      const h = { ...base, plan: { ...base.plan, excludedAccountIds: [isa] } };
      await retirement(fakeApi(planRoutes(h)));
      await screen.findByTestId("retirement-hero");
      await press("retirement-plan-form-accounts-toggle");
      expect(
        screen.getByTestId(`retirement-plan-form-account-${pension}`).props.accessibilityState
          .checked,
      ).toBe(true);
      expect(
        screen.getByTestId(`retirement-plan-form-account-${isa}`).props.accessibilityState.checked,
      ).toBe(false);
    });

    it("every account left out: each switch is off, never the no-accounts line", async () => {
      const base = ownerRetirementHousehold();
      const ids = webPage(base).accounts.map((account) => account.id);
      const h = { ...base, plan: { ...base.plan, excludedAccountIds: ids } };
      await retirement(fakeApi(planRoutes(h)));
      await screen.findByTestId("retirement-hero");
      await press("retirement-plan-form-accounts-toggle");
      expect(screen.queryByText("No pensions, investments or savings saved yet.")).toBeNull();
      for (const id of ids) {
        expect(
          screen.getByTestId(`retirement-plan-form-account-${id}`).props.accessibilityState.checked,
        ).toBe(false);
      }
    });

    it("no account that could count: the no-accounts line inside the drawer", async () => {
      const base = ownerRetirementHousehold();
      const h = {
        ...base,
        accounts: base.accounts.filter(
          (account) => account.type !== "Pension" && account.type !== "Saving",
        ),
      };
      const web = webPage(h);
      expect(web.accounts).toEqual([]);
      await retirement(fakeApi(planRoutes(h)));
      await screen.findByTestId("retirement-hero");
      await press("retirement-plan-form-accounts-toggle");
      expect(screen.getByText("No pensions, investments or savings saved yet.")).toBeOnTheScreen();
    });

    it("every line of the engine's rule drawers and income tax notes shows once opened", async () => {
      const h = selfEmployedRetirementHousehold();
      const now = NOW();
      const planArgs = retirementArgsFromRows(
        {
          userProfile: h.profile,
          accounts: h.accounts,
          budgetEntries: h.budgetEntries,
          retirementPlan: h.plan,
        },
        now,
      );
      const page = selectRetirementPage({
        planArgs,
        accountDetails: h.details,
        formatPounds: (value) => formatCurrency(value),
      });
      const scenario = selectRetirementScenario({
        page,
        planArgs,
        values: page.scenarioSeed,
        isModified: false,
        contributionEdited: false,
        now,
        formatPounds: (value) => formatCurrency(value),
      });
      const unused = unusedPensionSavingsLines(UK_PENSION_INHERITANCE_RULES);
      // 20 November 2026 in the UK: the engine says which one status line applies then.
      const notice = unusedPensionSavingsNotice(UK_PENSION_INHERITANCE_RULES, "2026-11-20");
      const selfEmployed = selfEmployedPensionLines(UK_SELF_EMPLOYED_PENSION_RULES);
      const taxNotes = scenario.drawer?.incomeTaxNotes ?? [];
      expect(taxNotes.length).toBeGreaterThan(0);
      const expected = [
        unused.intro,
        ...(notice ? [unused[notice]] : []),
        ...unused.inheritanceTax,
        ...unused.thresholds,
        ...unused.incomeTax,
        unused.noEstimate,
        unused.checked,
        selfEmployed.intro,
        ...selfEmployed.facts,
        ...taxNotes,
      ];

      await retirement(fakeApi(planRoutes(h)));
      await screen.findByTestId("retirement-hero");
      await user().press(screen.getByText("What happens to unused pension savings"));
      await user().press(screen.getByText("Pensions when you are self-employed"));
      await openZone();
      await press("retirement-what-if-assumptions-toggle");
      for (const line of expected) {
        expect(screen.getAllByText(line).length).toBeGreaterThanOrEqual(1);
      }
      // The status line that does not apply stays out.
      const other = notice === "notYetLaw" ? unused.notBefore : unused.notYetLaw;
      expect(screen.queryByText(other)).toBeNull();
    });

    it("MoneyHelper's line and the unused savings drawer show for everyone", async () => {
      await retirement(fakeApi(planRoutes(pensionOnlyRetirementHousehold())));
      await screen.findByTestId("retirement-hero");
      expect(screen.getByText("What happens to unused pension savings")).toBeOnTheScreen();
      await user().press(screen.getByText("What happens to unused pension savings"));
      // 20 November 2026 is before the rules apply on 6 April 2027.
      expect(
        screen.getByText(
          "These rules apply to deaths on or after 6 April 2027. They do not apply before that date.",
        ),
      ).toBeOnTheScreen();
      expect(
        screen.getByRole("link", { name: "Pension guidance from MoneyHelper" }),
      ).toBeOnTheScreen();
    });
  });

  describe("states", () => {
    it("loading: nothing for 200ms, then the skeleton, then the figures in place", async () => {
      let release: (() => void) | undefined;
      const h = ownerRetirementHousehold();
      const gate = new Promise<void>((resolve) => {
        release = resolve;
      });
      await retirement(
        fakeApi(
          planRoutes(h, {
            "GET /retirement-plan": async () => {
              await gate;
              return { plan: h.plan };
            },
          }),
        ),
      );
      await act(async () => jest.advanceTimersByTimeAsync(150));
      expect(screen.queryByTestId("retirement-hero-loading")).toBeNull();
      await act(async () => jest.advanceTimersByTimeAsync(100));
      expect(screen.getByTestId("retirement-hero-loading")).toBeOnTheScreen();
      await act(async () => {
        release?.();
        await jest.advanceTimersByTimeAsync(0);
      });
      expect(await screen.findByLabelText(heroName(webPage(h)))).toBeOnTheScreen();
    });

    it.each([
      ["the plan", "GET /retirement-plan"],
      ["the budget", "GET /budget-entries"],
      ["the accounts", "GET /accounts"],
    ])(
      "a failed read of %s: the error with Try again, never the hero's prompt",
      async (_n, route) => {
        const h = ownerRetirementHousehold();
        const api = fakeApi(
          planRoutes(h, { [route]: () => fail("unavailable", 503, "service_unavailable") }),
        );
        await retirement(api);
        await act(async () => jest.advanceTimersByTimeAsync(10_000));
        expect(screen.getByTestId("retirement-error")).toBeOnTheScreen();
        expect(screen.getByText("Check your connection and try again.")).toBeOnTheScreen();
        expect(screen.queryByText(/To see an estimate/)).toBeNull();
        const before = api.calls.filter((c) => c.path === route.slice(4)).length;
        await press("retirement-retry");
        expect(api.calls.filter((c) => c.path === route.slice(4)).length).toBeGreaterThan(before);
      },
    );

    it("terms not agreed: the terms screen", async () => {
      await retirement(
        fakeApi(
          planRoutes(ownerRetirementHousehold(), {
            "GET /accounts": () => fail("forbidden", 403, "terms_not_accepted"),
          }),
        ),
      );
      await act(async () => jest.advanceTimersByTimeAsync(10_000));
      expect(
        screen.getByRole("header", {
          name: "Please check our terms and privacy notice",
        }),
      ).toBeOnTheScreen();
    });

    it.each([
      [
        "a plan value it cannot read",
        (h: RetirementHousehold) => ({
          "GET /retirement-plan": () => ({ plan: { ...h.plan, retirementAge: "65" } }),
        }),
      ],
      [
        "a year of birth it cannot read",
        (h: RetirementHousehold) => ({
          "GET /user-profile": () => ({ ...h.profile, birthYear: "1982" }),
        }),
      ],
    ])("out of step: %s is an error, not the connection", async (_n, over) => {
      const h = ownerRetirementHousehold();
      await retirement(fakeApi(planRoutes(h, over(h))));
      await act(async () => jest.advanceTimersByTimeAsync(10_000));
      expect(screen.getByTestId("retirement-error")).toBeOnTheScreen();
      expect(screen.queryByText("Check your connection and try again.")).toBeNull();
    });

    it("offline with the sealed plan: the saved figures and read-only details; form and Save plan hidden", async () => {
      const h = ownerRetirementHousehold();
      const savedAt = NOW().getTime() - 2 * 3_600_000;
      const api = fakeApi(
        planRoutes(h, { "GET /retirement-plan": () => fail("unavailable", 503) }),
      );
      await retirement(api, {
        shell: shellFor(true, savedAt),
        sealedPlan: AppRetirementPlan.parse(h.plan),
      });
      expect(await screen.findByLabelText(heroName(webPage(h)))).toBeOnTheScreen();
      expect(screen.getByTestId("saved-figures-notice")).toBeOnTheScreen();
      expect(screen.getByTestId("retirement-what-if-zone-toggle")).toBeOnTheScreen();
      expect(screen.queryByTestId("retirement-plan-form")).toBeNull();
      expect(screen.queryByText("Save plan")).toBeNull();

      expect(screen.getByRole("button", { name: PLAN_DETAILS.title })).toBeOnTheScreen();
      expect(screen.getByText(PLAN_DETAILS.readOnlyDescription)).toBeOnTheScreen();
      expect(screen.queryByText(PLAN_DETAILS.description)).toBeNull();
      expect(screen.getByLabelText("Retirement age, 65")).toBeOnTheScreen();
      expect(
        screen.getByLabelText("How long should your money last?, Until age 90"),
      ).toBeOnTheScreen();
      expect(screen.getByText(PLAN_DETAILS.target)).toBeOnTheScreen();
      expect(screen.getByLabelText("Typed figure, £30,000")).toBeOnTheScreen();
      expect(screen.getByLabelText("State Pension age, 67")).toBeOnTheScreen();
      expect(
        screen.getByLabelText("State Pension forecast (pounds a year), Not set"),
      ).toBeOnTheScreen();
      expect(screen.getByLabelText("Or National Insurance qualifying years, 35")).toBeOnTheScreen();
      expect(
        screen.getByRole("link", { name: PLAN_DETAILS.statePensionAgeLink }),
      ).toBeOnTheScreen();
      expect(screen.getByText(PLAN_DETAILS.growth)).toBeOnTheScreen();
      expect(screen.getByLabelText("Lower case growth (% a year), 2%")).toBeOnTheScreen();
      expect(screen.getByLabelText("Middle case growth (% a year), 4%")).toBeOnTheScreen();
      expect(screen.getByLabelText("Higher case growth (% a year), 6%")).toBeOnTheScreen();
      expect(screen.getByLabelText("Inflation (% a year), 2.5%")).toBeOnTheScreen();
      expect(screen.getByText(PLAN_DETAILS.accounts)).toBeOnTheScreen();
      expect(
        screen.getByLabelText("Workplace pension, Pension, £96,000, Counted"),
      ).toBeOnTheScreen();
      expect(screen.getByLabelText("Cash ISA, Saving, £10,000, Counted")).toBeOnTheScreen();
      expect(
        screen.getByLabelText("Easy access savings, Saving, £7,600, Counted"),
      ).toBeOnTheScreen();
    });

    it("offline on a phone that keeps changes: the form stays, and Save plan keeps only what changed, unsent", async () => {
      const h = ownerRetirementHousehold();
      const savedAt = NOW().getTime() - 2 * 3_600_000;
      const put = jest.fn();
      const api = fakeApi(planRoutes(h, { "PUT /retirement-plan": put }));
      const phone = memoryOutboxDevice();
      await retirement(api, {
        shell: shellFor(true, savedAt),
        sealedPlan: AppRetirementPlan.parse(h.plan),
        phone,
      });
      await screen.findByTestId("retirement-plan-form");
      expect(screen.getByTestId("retirement-plan-form-later")).toHaveTextContent(
        OFFLINE_EDITS.formNote,
      );
      // Nothing waits yet: no state line under the hero.
      expect(screen.queryByTestId("retirement-hero-status")).toBeNull();
      const age = screen.getByLabelText(PLAN_DETAILS.retirementAge);
      await fireEvent.changeText(age, "66");
      await fireEvent.press(screen.getByText("Save plan"));
      await act(async () => jest.advanceTimersByTimeAsync(0));
      expect(put).not.toHaveBeenCalled();
      expect(screen.getByTestId("retirement-plan-form-status")).toHaveTextContent(
        OFFLINE_EDITS.kept,
      );
      // The page says its change is not sent yet, under the hero and in what is read with it.
      expect(screen.getByTestId("retirement-hero-status")).toHaveTextContent(OFFLINE_EDITS.notSent);
      expect(
        screen.getByLabelText(new RegExp(`^Estimated .*, ${OFFLINE_EDITS.notSent}$`)),
      ).toBeOnTheScreen();
      // Only the field changed is kept: the rest of the form went unchanged.
      expect(phone.saved()).toEqual([
        expect.objectContaining({
          kind: "retirementPlan.update",
          target: "retirement-plan",
          body: { retirementAge: 66 },
          base: { retirementAge: 65 },
          version: h.plan.updatedAt,
        }),
      ]);
    });

    it("offline with nothing changed: says there is nothing to save, never that it saved", async () => {
      const h = ownerRetirementHousehold();
      const phone = memoryOutboxDevice();
      await retirement(fakeApi(planRoutes(h)), {
        shell: shellFor(true, NOW().getTime() - 2 * 3_600_000),
        sealedPlan: AppRetirementPlan.parse(h.plan),
        phone,
      });
      await screen.findByTestId("retirement-plan-form");
      await press("retirement-plan-form-save");
      expect(screen.getByTestId("retirement-plan-form-status")).toHaveTextContent(
        PLAN_DETAILS.nothingToSave,
      );
      expect(phone.saved()).toEqual([]);
    });

    it.each([
      ["left alone", null],
      ["typed in since", "67"],
    ])(
      "says it is still to be sent only while it waits: once sent, the line goes (form %s)",
      async (_, typed) => {
        const h = ownerRetirementHousehold();
        const sent = { ...h.plan, retirementAge: 66, updatedAt: "2026-12-24T12:00:00.000Z" };
        let down = true;
        const api = fakeApi(
          planRoutes(h, {
            "GET /retirement-plan": () => ({ plan: down ? h.plan : sent }),
            "PUT /retirement-plan": () => (down ? fail("unavailable") : { plan: sent }),
          }),
        );
        const phone = memoryOutboxDevice();
        await retirement(api, { phone });
        await screen.findByTestId("retirement-plan-form");
        await fireEvent.changeText(screen.getByLabelText(PLAN_DETAILS.retirementAge), "66");
        await fireEvent.press(screen.getByText("Save plan"));
        await act(async () => jest.advanceTimersByTimeAsync(0));
        expect(screen.getByText(OFFLINE_EDITS.kept)).toBeOnTheScreen();
        if (typed) {
          await fireEvent.changeText(screen.getByLabelText(PLAN_DETAILS.retirementAge), typed);
        }
        down = false;
        await act(async () => jest.advanceTimersByTimeAsync(2 * RETRY_FIRST_MS));
        expect(phone.saved()).toEqual([]);
        expect(screen.queryByText(OFFLINE_EDITS.kept)).toBeNull();
      },
    );
    describe("typing after an offline save", () => {
      const NEW_VERSION = "2026-11-20T12:00:00.000Z";
      const savedOfflineThenTyped = async (elsewhere: Partial<AppRetirementPlan> = {}) => {
        const h = ownerRetirementHousehold();
        let plan = AppRetirementPlan.parse(h.plan);
        const api = fakeApi(
          planRoutes(h, {
            "GET /retirement-plan": () => ({ plan }),
            "PUT /retirement-plan": (body: unknown) => {
              plan = {
                ...plan,
                ...UpsertRetirementPlanRequest.parse(body),
                ...elsewhere,
                updatedAt: NEW_VERSION,
              };
              return { plan };
            },
          }),
        );
        const { moveTo } = await retirement(api, {
          shell: shellFor(true, NOW().getTime() - 2 * 3_600_000),
          sealedPlan: AppRetirementPlan.parse(h.plan),
          phone: memoryOutboxDevice(),
        });
        await screen.findByTestId("retirement-plan-form");
        await typeIn("retirement-plan-form-retirement-age", "66");
        await press("retirement-plan-form-save");
        await typeIn("retirement-plan-form-plan-to-age", "95");
        await typeIn("retirement-plan-form-retirement-age", "67");
        await moveTo(shellFor(false));
        await act(async () => jest.advanceTimersByTimeAsync(5000));
        const puts = () => api.calls.filter((c) => c.method === "PUT");
        expect(puts()).toHaveLength(1);
        expect(puts()[0]?.body).toEqual({ retirementAge: 66 });
        return { puts };
      };

      it("keeps what was typed once the saved plan is sent, and saves it against the new version", async () => {
        const { puts } = await savedOfflineThenTyped();
        expect(field("plan-to-age")).toBe("95");
        expect(field("retirement-age")).toBe("67");
        await press("retirement-plan-form-save");
        expect(puts()).toHaveLength(2);
        expect(puts()[1]?.ifMatch).toBe(etagFor(NEW_VERSION));
        expect(puts()[1]?.body).toMatchObject({ retirementAge: 67, planToAge: 95 });
      });

      it("fills the boxes nobody typed in from a change made elsewhere", async () => {
        const { puts } = await savedOfflineThenTyped({ statePensionAge: 68 });
        expect(field("state-pension-age")).toBe("68");
        expect(field("plan-to-age")).toBe("95");
        await press("retirement-plan-form-save");
        expect(puts()[1]?.body).toMatchObject({ statePensionAge: 68, planToAge: 95 });
      });

      it("never saves over the same box changed elsewhere: says so and starts again", async () => {
        const { puts } = await savedOfflineThenTyped({ planToAge: 92 });
        expect(field("plan-to-age")).toBe("95");
        await press("retirement-plan-form-save");
        expect(puts()).toHaveLength(1);
        expect(screen.getByTestId("retirement-plan-form-alert")).toHaveTextContent(
          PLAN_DETAILS.conflict,
        );
        expect(field("plan-to-age")).toBe("92");
      });
    });

    it("keeps what was typed while an online save was on its way", async () => {
      const h = ownerRetirementHousehold();
      let plan = AppRetirementPlan.parse(h.plan);
      let finishPut: (() => void) | undefined;
      const api = fakeApi(
        planRoutes(h, {
          "GET /retirement-plan": () => ({ plan }),
          "PUT /retirement-plan": async (body: unknown) => {
            await new Promise<void>((resolve) => {
              finishPut = resolve;
            });
            plan = {
              ...plan,
              ...UpsertRetirementPlanRequest.parse(body),
              updatedAt: "2026-11-20T12:00:00.000Z",
            };
            return { plan };
          },
        }),
      );
      await retirement(api);
      await screen.findByTestId("retirement-hero");
      await typeIn("retirement-plan-form-retirement-age", "66");
      await press("retirement-plan-form-save");
      await typeIn("retirement-plan-form-retirement-age", "67");
      await act(async () => {
        finishPut?.();
        await jest.advanceTimersByTimeAsync(0);
      });
      expect(field("retirement-age")).toBe("67");
      expect(screen.queryByTestId("retirement-plan-form-status")).toBeNull();
      await press("retirement-plan-form-save");
      const puts = api.calls.filter((c) => c.method === "PUT");
      expect(puts).toHaveLength(2);
      expect(puts[1]?.ifMatch).toBe(etagFor("2026-11-20T12:00:00.000Z"));
    });

    it("online when Flump cannot be reached (device check, 16 December 2026): Save plan keeps the change, and says so, never Plan saved", async () => {
      const h = ownerRetirementHousehold();
      const put = jest.fn(() => fail("unavailable"));
      const api = fakeApi(planRoutes(h, { "PUT /retirement-plan": put }));
      const phone = memoryOutboxDevice();
      // The network is up: the shell is online, and only the save finds Flump out of reach.
      await retirement(api, { phone });
      await screen.findByTestId("retirement-plan-form");
      await fireEvent.changeText(screen.getByLabelText(PLAN_DETAILS.retirementAge), "66");
      await fireEvent.press(screen.getByText("Save plan"));
      await act(async () => jest.advanceTimersByTimeAsync(0));
      expect(put).toHaveBeenCalledTimes(1);
      expect(phone.saved()).toHaveLength(1);
      expect(screen.getByTestId("retirement-plan-form-status")).toHaveTextContent(
        OFFLINE_EDITS.kept,
      );
    });

    it("offline with a left-out account: shows Left out beside Counted", async () => {
      const base = ownerRetirementHousehold();
      const isa = base.idOf("Cash ISA");
      const h = { ...base, plan: { ...base.plan, excludedAccountIds: [isa] } };
      const savedAt = NOW().getTime() - 2 * 3_600_000;
      const api = fakeApi(
        planRoutes(h, { "GET /retirement-plan": () => fail("unavailable", 503) }),
      );
      await retirement(api, {
        shell: shellFor(true, savedAt),
        sealedPlan: AppRetirementPlan.parse(h.plan),
      });
      await screen.findByTestId("retirement-plan-details");
      expect(
        screen.getByLabelText("Workplace pension, Pension, £96,000, Counted"),
      ).toBeOnTheScreen();
      expect(screen.getByLabelText("Cash ISA, Saving, £10,000, Left out")).toBeOnTheScreen();
    });

    it("offline with no countable accounts: shows the no-accounts line", async () => {
      const base = ownerRetirementHousehold();
      const h = {
        ...base,
        accounts: base.accounts.filter(
          (account) => account.type !== "Pension" && account.type !== "Saving",
        ),
      };
      const savedAt = NOW().getTime() - 2 * 3_600_000;
      const api = fakeApi(
        planRoutes(h, { "GET /retirement-plan": () => fail("unavailable", 503) }),
      );
      await retirement(api, {
        shell: shellFor(true, savedAt),
        sealedPlan: AppRetirementPlan.parse(h.plan),
      });
      await screen.findByTestId("retirement-plan-details");
      expect(screen.getByText(PLAN_DETAILS.accounts)).toBeOnTheScreen();
      expect(screen.getByText(PLAN_DETAILS.noAccounts)).toBeOnTheScreen();
      expect(screen.queryByTestId("retirement-plan-details-accounts")).toBeNull();
    });

    it("offline with the default plan: missing fields show Not set, never 0", async () => {
      const base = renterRetirementHousehold();
      const unsaved = retirementPlanDto(base.profile.userId, {}, { saved: false });
      const h = { ...base, plan: unsaved };
      const savedAt = NOW().getTime() - 2 * 3_600_000;
      const api = fakeApi(
        planRoutes(h, { "GET /retirement-plan": () => fail("unavailable", 503) }),
      );
      await retirement(api, {
        shell: shellFor(true, savedAt),
        sealedPlan: AppRetirementPlan.parse(unsaved),
      });
      await screen.findByTestId("retirement-plan-details");
      expect(screen.getByLabelText("Retirement age, Not set")).toBeOnTheScreen();
      expect(screen.getByLabelText("How long should your money last?, Not set")).toBeOnTheScreen();
      expect(screen.getByLabelText("Typed figure, Not set")).toBeOnTheScreen();
      expect(screen.getByLabelText("State Pension age, Not set")).toBeOnTheScreen();
      expect(
        screen.getByLabelText("State Pension forecast (pounds a year), Not set"),
      ).toBeOnTheScreen();
      expect(
        screen.getByLabelText("Or National Insurance qualifying years, Not set"),
      ).toBeOnTheScreen();
      expect(screen.queryByLabelText(/, (0|£0)$/)).toBeNull();
      expect(screen.getByLabelText("Lower case growth (% a year), 2%")).toBeOnTheScreen();
      expect(screen.getByLabelText("Middle case growth (% a year), 5%")).toBeOnTheScreen();
      expect(screen.getByLabelText("Higher case growth (% a year), 8%")).toBeOnTheScreen();
      expect(screen.getByLabelText("Inflation (% a year), 2%")).toBeOnTheScreen();
    });

    it("offline without a sealed plan: this page alone shows Offline", async () => {
      const h = ownerRetirementHousehold();
      const shell = shellFor(true, NOW().getTime() - 3_600_000);
      await retirement(
        fakeApi(planRoutes(h, { "GET /retirement-plan": () => fail("unavailable", 503) })),
        { shell },
      );
      await settle();
      expect(screen.getByRole("header", { name: "We could not reach Flump" })).toBeOnTheScreen();
      expect(screen.queryByTestId("retirement-hero")).toBeNull();
      await user().press(screen.getByRole("button", { name: "Try again" }));
      expect(shell.retry).toHaveBeenCalledTimes(1);
    });

    it.each([
      ["light", light],
      ["dark", dark],
    ] as const)("draws in semantic colours only in %s", async (scheme, palette) => {
      await retirement(fakeApi(planRoutes(ownerRetirementHousehold())), { scheme });
      await screen.findByTestId("retirement-hero");
      const text = treeText();
      expect(text).toContain(palette.colors["text.primary"]);
      expect(text).not.toContain(palette.colors["status.danger.text"]);
    });
  });

  describe("saving the plan", () => {
    it("changes how long your money should last, saves with If-Match, omits server-only keys and updates the hero", async () => {
      const base = ownerRetirementHousehold();
      const nextPlan = {
        ...base.plan,
        planToAge: 95,
        updatedAt: "2026-11-20T12:00:00.000Z",
      };
      let current = base.plan;
      const api = fakeApi(
        planRoutes(base, {
          "GET /retirement-plan": () => ({ plan: current }),
          "PUT /retirement-plan": () => {
            current = nextPlan;
            return { plan: current };
          },
        }),
      );
      await retirement(api);
      await screen.findByTestId("retirement-hero");
      const beforeHero = webPage(base);
      const afterHero = webPage({ ...base, plan: nextPlan });
      expect(afterHero.hero.value).not.toBe(beforeHero.hero.value);
      expect(screen.getByLabelText(heroName(beforeHero))).toBeOnTheScreen();

      await typeIn("retirement-plan-form-plan-to-age", "95");
      await press("retirement-plan-form-save");

      const puts = api.calls.filter((c) => c.method === "PUT" && c.path === "/retirement-plan");
      expect(puts).toHaveLength(1);
      expect(puts[0]?.ifMatch).toBe(etagFor(base.plan.updatedAt ?? ""));
      const sent = puts[0]?.body;
      expect(sent).toMatchObject({ planToAge: 95 });
      expect(sent).not.toHaveProperty("housingOverride");
      expect(sent).not.toHaveProperty("cashSavingsNominalRate");
      expect(sent).not.toHaveProperty("realRentGrowthRate");

      expect(screen.getByTestId("retirement-plan-form-status")).toHaveTextContent(
        "Retirement plan saved.",
      );
      expect(screen.getByLabelText(heroName(afterHero))).toBeOnTheScreen();
    });

    it("first save on the default plan sends no If-Match", async () => {
      const base = renterRetirementHousehold();
      const unsaved = retirementPlanDto(base.profile.userId, {}, { saved: false });
      const saved = retirementPlanDto(base.profile.userId, {
        retirementAge: 65,
        planToAge: 90,
      });
      let current = unsaved;
      const api = fakeApi(
        planRoutes(
          { ...base, plan: unsaved },
          {
            "GET /retirement-plan": () => ({ plan: current }),
            "PUT /retirement-plan": () => {
              current = saved;
              return { plan: saved };
            },
          },
        ),
      );
      await retirement(api);
      await screen.findByTestId("retirement-hero");
      await typeIn("retirement-plan-form-retirement-age", "65");
      await typeIn("retirement-plan-form-plan-to-age", "90");
      await press("retirement-plan-form-save");

      const puts = api.calls.filter((c) => c.method === "PUT" && c.path === "/retirement-plan");
      expect(puts).toHaveLength(1);
      expect(puts[0]?.ifMatch).toBeUndefined();
      expect(screen.getByLabelText(heroName(webPage({ ...base, plan: saved })))).toBeOnTheScreen();
    });

    it("412 conflict: saves nothing, reloads the plan, restarts the form and shows the conflict line", async () => {
      const base = ownerRetirementHousehold();
      const freshPlan = {
        ...base.plan,
        planToAge: 92,
        updatedAt: "2026-11-20T12:00:00.000Z",
      };
      let reads = 0;
      const api = fakeApi(
        planRoutes(base, {
          "GET /retirement-plan": () => {
            reads += 1;
            return { plan: reads === 1 ? base.plan : freshPlan };
          },
          "PUT /retirement-plan": () => fail("client", 412, "precondition_failed"),
        }),
      );
      await retirement(api);
      await screen.findByTestId("retirement-hero");
      await typeIn("retirement-plan-form-plan-to-age", "95");
      await press("retirement-plan-form-save");

      expect(screen.getByTestId("retirement-plan-form-alert")).toHaveTextContent(
        PLAN_DETAILS.conflict,
      );
      // Form restarted from the fresh plan loaded after the 412.
      expect(screen.getByTestId("retirement-plan-form-plan-to-age").props.value).toBe("92");
      expect(
        screen.getByLabelText(heroName(webPage({ ...base, plan: freshPlan }))),
      ).toBeOnTheScreen();
    });

    it("two presses in a row on a 412 route send one PUT with the seeded If-Match and save nothing", async () => {
      const base = ownerRetirementHousehold();
      const freshPlan = {
        ...base.plan,
        planToAge: 92,
        updatedAt: "2026-11-20T12:00:00.000Z",
      };
      let reads = 0;
      let finishPut: (() => void) | undefined;
      const api = fakeApi(
        planRoutes(base, {
          "GET /retirement-plan": () => {
            reads += 1;
            return { plan: reads === 1 ? base.plan : freshPlan };
          },
          "PUT /retirement-plan": async () => {
            await new Promise<void>((resolve) => {
              finishPut = resolve;
            });
            fail("client", 412, "precondition_failed");
          },
        }),
      );
      await retirement(api);
      await screen.findByTestId("retirement-hero");
      await typeIn("retirement-plan-form-plan-to-age", "95");

      await act(async () => {
        void fireEvent.press(screen.getByTestId("retirement-plan-form-save"));
        void fireEvent.press(screen.getByTestId("retirement-plan-form-save"));
        await jest.advanceTimersByTimeAsync(0);
      });
      expect(
        api.calls.filter((c) => c.method === "PUT" && c.path === "/retirement-plan"),
      ).toHaveLength(1);

      await act(async () => {
        finishPut?.();
        await jest.advanceTimersByTimeAsync(0);
      });

      const puts = api.calls.filter((c) => c.method === "PUT" && c.path === "/retirement-plan");
      expect(puts).toHaveLength(1);
      expect(puts[0]?.ifMatch).toBe(etagFor(base.plan.updatedAt ?? ""));
      expect(screen.getByTestId("retirement-plan-form-alert")).toHaveTextContent(
        PLAN_DETAILS.conflict,
      );
      expect(screen.getByTestId("retirement-plan-form-plan-to-age").props.value).toBe("92");
      expect(
        screen.getByLabelText(heroName(webPage({ ...base, plan: freshPlan }))),
      ).toBeOnTheScreen();
    });

    it("412 conflict where reading the plan again fails shows saveFailed instead of conflict", async () => {
      const base = ownerRetirementHousehold();
      let reads = 0;
      const api = fakeApi(
        planRoutes(base, {
          "GET /retirement-plan": () => {
            reads += 1;
            if (reads === 1) {
              return { plan: base.plan };
            }
            fail("unavailable", 503, "service_unavailable");
          },
          "PUT /retirement-plan": () => fail("client", 412, "precondition_failed"),
        }),
      );
      await retirement(api);
      await screen.findByTestId("retirement-hero");
      await typeIn("retirement-plan-form-plan-to-age", "95");
      await press("retirement-plan-form-save");

      expect(screen.getByTestId("retirement-plan-form-alert")).toHaveTextContent(
        PLAN_DETAILS.saveFailed,
      );
      expect(screen.queryByText(PLAN_DETAILS.conflict)).toBeNull();
      expect(screen.getByTestId("retirement-plan-form-plan-to-age").props.value).toBe("95");
    });

    it("ruling 7: a contract-refused body (retirement age 12) sends nothing and shows saveFailed", async () => {
      const base = ownerRetirementHousehold();
      const api = fakeApi(
        planRoutes(base, {
          "PUT /retirement-plan": () => ({ plan: base.plan }),
        }),
      );
      await retirement(api);
      await screen.findByTestId("retirement-hero");
      await typeIn("retirement-plan-form-retirement-age", "12");
      await press("retirement-plan-form-save");

      const puts = api.calls.filter((c) => c.method === "PUT" && c.path === "/retirement-plan");
      expect(puts).toHaveLength(0);
      expect(screen.getByTestId("retirement-plan-form-alert")).toHaveTextContent(
        PLAN_DETAILS.saveFailed,
      );
      expect(screen.getByTestId("retirement-plan-form-retirement-age").props.value).toBe("12");
    });

    it("shows joint budget lines at the person's share and sends a saved 'changes' status back unchanged", async () => {
      const base = renterRetirementHousehold();
      const budgetEntries = withJoint(base.budgetEntries, "Groceries", 50);
      const groceries = budgetEntries.find((entry) => entry.name === "Groceries");
      const travel = budgetEntries.find((entry) => entry.name === "Travel");
      if (!groceries || !travel) {
        throw new Error("missing groceries or travel entry");
      }
      const h: RetirementHousehold = {
        ...base,
        budgetEntries,
        plan: {
          ...base.plan,
          target: {
            kind: "budget",
            lineSettings: [
              { budgetEntryId: groceries.id, status: "continues" },
              { budgetEntryId: travel.id, status: { kind: "changes", monthlyAmount: 100 } },
            ],
          },
        },
      };
      const api = fakeApi(
        planRoutes(h, {
          "PUT /retirement-plan": () => ({ plan: h.plan }),
        }),
      );
      await retirement(api);
      await screen.findByTestId("retirement-hero");
      expect(
        screen.getByTestId(`retirement-plan-form-budget-line-amount-${groceries.id}`),
      ).toHaveTextContent("£125 / monthly, your 50% share");

      await press("retirement-plan-form-save");
      const puts = api.calls.filter((c) => c.method === "PUT" && c.path === "/retirement-plan");
      expect(puts).toHaveLength(1);
      expect(puts[0]?.body).toMatchObject({
        target: {
          kind: "budget",
          lineSettings: expect.arrayContaining([
            { budgetEntryId: groceries.id, status: "continues" },
            { budgetEntryId: travel.id, status: { kind: "changes", monthlyAmount: 100 } },
          ]),
        },
      });
    });
  });

  describe("on a tablet (tablet plan, piece 3)", () => {
    const SPLIT = "retirement-what-if-zone-split";

    it("from 840 the what-if's inputs sit beside its outcome, as web's; the plan details stay full width", async () => {
      await retirement(fakeApi(planRoutes(ownerRetirementHousehold())));
      await screen.findByTestId("retirement-hero");
      await openZone();
      await layOutScreen("retirement", 839);
      expect(flow(SPLIT)).toBeUndefined();
      await layOutScreen("retirement", 840);
      expect(flow(SPLIT)).toBe("row");
      // Web's 5 and 7: the inputs on the left, the result, chart and drawer on the right.
      expect(viewStyle(screen.getByTestId(`${SPLIT}-controls`).props.style).flexGrow).toBe(5);
      const controls = within(screen.getByTestId(`${SPLIT}-controls`));
      const results = within(screen.getByTestId(`${SPLIT}-results`));
      expect(controls.getByTestId("retirement-what-if-retirement-age")).toBeOnTheScreen();
      expect(controls.getByTestId("retirement-what-if-tax-free-cash")).toBeOnTheScreen();
      expect(controls.queryByTestId("retirement-what-if-result")).toBeNull();
      expect(results.getByTestId("retirement-what-if-result")).toBeOnTheScreen();
      expect(results.getByTestId("retirement-what-if-chart")).toBeOnTheScreen();
      expect(results.getByTestId("retirement-what-if-assumptions-toggle")).toBeOnTheScreen();
      // The plan details and the rules are outside the zone.
      const zone = within(screen.getByTestId("retirement-what-if-zone"));
      expect(zone.queryByTestId("retirement-plan-details")).toBeNull();
      expect(zone.queryByTestId("retirement-unused-savings")).toBeNull();
    });

    it("keeps a typed age and an open drawer as the tablet turns across 840", async () => {
      await retirement(fakeApi(planRoutes(ownerRetirementHousehold())));
      await screen.findByTestId("retirement-hero");
      await layOutScreen("retirement", 1024);
      await openZone();
      const age = screen.getByTestId("retirement-what-if-retirement-age");
      await typeIn("retirement-what-if-retirement-age", "60");
      await press("retirement-what-if-assumptions-toggle");
      const years = screen.getByTestId("retirement-what-if-years");
      for (const width of [839, 840]) {
        await layOutScreen("retirement", width);
        expect(flow(SPLIT)).toBe(width >= 840 ? "row" : undefined);
        expect(screen.getByTestId("retirement-what-if-retirement-age")).toBe(age);
        expect(age).toHaveProp("value", "60");
        expect(screen.getByTestId("retirement-what-if-years")).toBe(years);
        expect(screen.getByTestId("retirement-what-if-result")).toHaveProp(
          "accessibilityLabel",
          expect.stringMatching(/^Estimated yearly income from age 60, ~£/),
        );
      }
    });

    it("an age out of bounds: web's empty prompt and Counted towards retirement in the outcome's column, beside the inputs", async () => {
      await retirement(fakeApi(planRoutes(ownerRetirementHousehold())));
      await screen.findByTestId("retirement-hero");
      await layOutScreen("retirement", 840);
      await openZone();
      await typeIn("retirement-what-if-retirement-age", "12");
      expect(screen.getByText("Enter an age from 44 to 80.")).toBeOnTheScreen();
      expect(screen.queryByTestId("retirement-what-if-outcome")).toBeNull();
      // The results column stays, so the inputs keep their 5 twelfths, and never stands empty.
      expect(flow(SPLIT)).toBe("row");
      const results = within(screen.getByTestId(`${SPLIT}-results`));
      expect(results.getByTestId("retirement-what-if-empty")).toHaveTextContent(
        "The estimate cannot be worked out for these figures.",
      );
      expect(results.getByTestId("retirement-what-if-counted")).toBeOnTheScreen();
      expect(results.queryByTestId("retirement-what-if-chart")).toBeNull();
      // Under 840, as on a phone: no result and no prompt, the counted line only.
      await layOutScreen("retirement", 839);
      expect(flow(SPLIT)).toBeUndefined();
      expect(screen.queryByTestId("retirement-what-if-result")).toBeNull();
      expect(screen.getByTestId("retirement-what-if-counted")).toBeOnTheScreen();
    });

    it("on a phone the outcome sits 16 under the inputs in the zone, as when it was one column", async () => {
      await retirement(fakeApi(planRoutes(ownerRetirementHousehold())));
      await screen.findByTestId("retirement-hero");
      await openZone();
      expect(flow(SPLIT)).toBeUndefined();
      expect(viewStyle(screen.getByTestId(SPLIT).props.style).gap).toBe(16);
      // The inputs above, the outcome under them.
      const ids = testIdsInOrder();
      expect(ids.indexOf(`${SPLIT}-controls`)).toBeLessThan(ids.indexOf(`${SPLIT}-results`));
    });

    it("Pot each year grows with the outcome's column", async () => {
      await retirement(fakeApi(planRoutes(ownerRetirementHousehold())));
      await screen.findByTestId("retirement-hero");
      await openZone();
      const figure = "retirement-what-if-chart-figure";
      // The results column at 1376: 1200 less the zone's 2 of border, 32 of padding and 24 of gap
      // is 1,142, and 7 twelfths of that is about 666. 0.3 of it is 199.8, drawn 200, the most.
      const layOutChart = (width: number) =>
        act(async () => {
          await fireEvent(screen.getByTestId(figure), "layout", {
            nativeEvent: { layout: { x: 0, y: 0, width, height: 120 } },
          });
        });
      await layOutScreen("retirement", 1376);
      await layOutChart(666);
      expect(heightOf(`${figure}-drawing`)).toBe(200);
      // A wide phone's 557 column: 167.1.
      await layOutScreen("retirement", 597);
      await layOutChart(557);
      expect(heightOf(`${figure}-drawing`)).toBe(167);
      // A 390 point phone's 350 column: 105, held at 120.
      await layOutScreen("retirement", 390);
      await layOutChart(350);
      expect(heightOf(`${figure}-drawing`)).toBe(120);
    });

    it("on a wide page Update your details still scrolls to the plan details and moves focus", async () => {
      const focus = jest
        .spyOn(AccessibilityInfo, "setAccessibilityFocus")
        .mockImplementation(() => {});
      const focusEvent = jest
        .spyOn(AccessibilityInfo, "sendAccessibilityEvent")
        .mockImplementation(() => {});
      const scrollTo = jest.spyOn(ScrollView.prototype, "scrollTo").mockImplementation(() => {});
      await retirement(fakeApi(planRoutes(ownerRetirementHousehold())));
      await screen.findByTestId("retirement-hero");
      await layOutScreen("retirement", 1024);
      // The section sits straight in the page's scroll content, in no grid or split, so its layout
      // y is the scroll offset.
      const details = screen.getByTestId("retirement-plan-details");
      const content = details.parent;
      expect(content?.parent?.type).toBe("RCTScrollView");
      await fireEvent(details, "layout", {
        nativeEvent: { layout: { x: 0, y: 640, width: 944, height: 120 } },
      });
      await openZone();
      expect(flow(SPLIT)).toBe("row");
      await user().press(screen.getByRole("button", { name: "Update your details" }));
      expect(scrollTo).toHaveBeenCalledWith({ y: 640, animated: false });
      expect(focus.mock.calls.length + focusEvent.mock.calls.length).toBe(1);
      focus.mockRestore();
      focusEvent.mockRestore();
      scrollTo.mockRestore();
    });
  });
});

describe("Retirement's 'Not sent yet' follows the plan and the profile fields it reads (device re-check, 16 December 2026)", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it.each([
    ["the year of birth", { birthYear: 1980 }, true],
    ["the employer's rate", { pensionEmployerPercent: 4 }, true],
    // The workplace pension in the estimate is worked out from the salary.
    ["the salary", { annualSalary: 90_000 }, true],
    // Read by Pay, never by Retirement.
    ["the student loan plans", { studentLoanPlans: ["PLAN_2"] }, false],
    ["the first name", { firstName: "Ann" }, false],
  ])("a change kept to %s %j (marked: %s)", async (_name, body, marked) => {
    const h = ownerRetirementHousehold();
    const phone = memoryOutboxDevice([keptProfileEdit(body)]);
    await retirement(fakeApi(planRoutes(h)), {
      shell: shellFor(true, NOW().getTime() - 2 * 3_600_000),
      sealedPlan: AppRetirementPlan.parse(h.plan),
      phone,
    });
    await screen.findByTestId("retirement-plan-form");
    await settle();
    if (marked) {
      expect(screen.getByTestId("retirement-hero-status")).toHaveTextContent(OFFLINE_EDITS.notSent);
    } else {
      expect(screen.queryByTestId("retirement-hero-status")).toBeNull();
    }
  });
});

/** Retirement for two (E34 C7): the household probe's answers and the shared view. */
const membership = (sharesRetirementEstimate = false) => ({
  household: { sharesJointSummary: false, withName: "Sam", sharesRetirementEstimate },
  invitation: null,
});
/** Both share. By hand: 18,500 + 16,200 = 34,700; 34,700 - 40,000 = -5,300 below target. */
const bothSharing = {
  members: [
    {
      addedBy: "you",
      retirementAge: 65,
      alreadyRetired: false,
      includesStatePension: true,
      incomeUnavailable: null,
      yearlyIncomeAfterTaxGbp: { lower: 18_500, middle: 22_000, higher: 26_400 },
      statePensionYearlyGbp: 11_973,
    },
    {
      addedBy: "other",
      retirementAge: 67,
      alreadyRetired: false,
      includesStatePension: false,
      incomeUnavailable: null,
      yearlyIncomeAfterTaxGbp: { lower: 16_200, middle: 19_500, higher: 23_100 },
      statePensionYearlyGbp: null,
    },
  ],
  combined: {
    fromLaterRetirement: true,
    yearlyIncomeAfterTaxGbp: { lower: 34_700, middle: 41_500, higher: 49_500 },
  },
  target: { yearlyGbp: 40_000, differenceGbp: { lower: -5300, middle: 1500, higher: 9500 } },
};
const calls = (api: Api, method: string, path: string) =>
  api.calls.filter((c) => c.method === method && c.path === path);
/** The person's own "Share my retirement estimate" switch. */
const shareToggle = () => screen.getByRole("switch", { name: HOUSEHOLD_SHARING.label });

async function showHousehold() {
  await fireEvent.press(await screen.findByTestId("retirement-view-switch-household"));
  await settle();
}

describe("Retirement for two: the Me / Household switch (E34 C7)", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("no switch when the household probe answers 404 (the backend's switch off)", async () => {
    const h = ownerRetirementHousehold();
    const api = fakeApi(planRoutes(h));
    await retirement(api);
    expect(await screen.findByLabelText(heroName(webPage(h)))).toBeOnTheScreen();
    await settle();
    expect(calls(api, "GET", "/household")).toHaveLength(1);
    expect(screen.queryByTestId("retirement-view-switch")).toBeNull();
  });

  it("no switch, and no probe, when the rollout flags leave out household", async () => {
    const h = ownerRetirementHousehold();
    const api = fakeApi(
      planRoutes(h, {
        "GET /features": () => ({ features: ["retirement"] }),
        "GET /household": () => membership(),
      }),
    );
    await retirement(api);
    expect(await screen.findByLabelText(heroName(webPage(h)))).toBeOnTheScreen();
    await settle();
    expect(calls(api, "GET", "/household")).toHaveLength(0);
    expect(screen.queryByTestId("retirement-view-switch")).toBeNull();
  });

  it("no switch when the person is in no household", async () => {
    const h = ownerRetirementHousehold();
    const api = fakeApi(
      planRoutes(h, { "GET /household": () => ({ household: null, invitation: null }) }),
    );
    await retirement(api);
    expect(await screen.findByLabelText(heroName(webPage(h)))).toBeOnTheScreen();
    await settle();
    expect(calls(api, "GET", "/household")).toHaveLength(1);
    expect(screen.queryByTestId("retirement-view-switch")).toBeNull();
  });

  it("offline: no switch and no household request, even for a member", async () => {
    const h = ownerRetirementHousehold();
    const api = fakeApi(planRoutes(h, { "GET /household": () => membership() }));
    await retirement(api, {
      shell: shellFor(true, NOW().getTime() - 2 * 3_600_000),
      sealedPlan: AppRetirementPlan.parse(h.plan),
    });
    expect(await screen.findByLabelText(heroName(webPage(h)))).toBeOnTheScreen();
    await settle();
    expect(api.calls.filter((c) => c.path.startsWith("/household"))).toHaveLength(0);
    expect(screen.queryByTestId("retirement-view-switch")).toBeNull();
  });

  it("a member: Me is today's page; Household reads the household view only when chosen", async () => {
    const h = ownerRetirementHousehold();
    const api = fakeApi(
      planRoutes(h, {
        "GET /household": () => membership(true),
        "GET /household/retirement": () => bothSharing,
      }),
    );
    await retirement(api);
    expect(await screen.findByTestId("retirement-view-switch")).toBeOnTheScreen();
    expect(screen.getByLabelText(heroName(webPage(h)))).toBeOnTheScreen();
    expect(calls(api, "GET", "/household/retirement")).toHaveLength(0);

    await showHousehold();
    expect(await screen.findByTestId("retirement-household-member-you")).toBeOnTheScreen();
    expect(screen.queryByTestId("retirement-hero")).toBeNull();
    expect(
      within(screen.getByTestId("retirement-household-member-other")).getByText("Sam"),
    ).toBeOnTheScreen();
    expect(screen.getByText("Compared with target: £5,300 below target")).toBeOnTheScreen();
    expect(screen.getByTestId("retirement-household-later-note")).toBeOnTheScreen();

    await fireEvent.press(screen.getByTestId("retirement-view-switch-me"));
    await settle();
    expect(screen.getByLabelText(heroName(webPage(h)))).toBeOnTheScreen();
    expect(screen.queryByTestId("retirement-household")).toBeNull();
  });

  it("a household in two currencies shows why, and its figures are never asked for", async () => {
    const api = fakeApi(
      planRoutes(ownerRetirementHousehold(), {
        "GET /household": () => ({
          ...membership(true),
          household: { ...membership(true).household, currenciesDiffer: true },
        }),
      }),
    );
    await retirement(api);
    await showHousehold();
    expect(screen.getByTestId("retirement-household-currency")).toBeOnTheScreen();
    expect(calls(api, "GET", "/household/retirement")).toHaveLength(0);
  });

  it("a failed household read shows the error, and Try again reads it again", async () => {
    const h = ownerRetirementHousehold();
    let fails = true;
    const api = fakeApi(
      planRoutes(h, {
        "GET /household": () => membership(),
        "GET /household/retirement": () => (fails ? fail("unavailable", 503) : bothSharing),
      }),
    );
    await retirement(api);
    await showHousehold();
    await act(async () => jest.advanceTimersByTimeAsync(10_000));
    expect(screen.getByTestId("retirement-household-error")).toBeOnTheScreen();
    fails = false;
    await fireEvent.press(screen.getByTestId("retirement-household-retry"));
    await settle();
    expect(await screen.findByTestId("retirement-household-member-you")).toBeOnTheScreen();
  });

  it("a read that fails after an earlier one drops the figures held, the other person's too", async () => {
    const h = ownerRetirementHousehold();
    let ended = false;
    const api = fakeApi(
      planRoutes(h, {
        "GET /household": () => membership(true),
        // The household ended, or the backend's switch went off, after the first read.
        "GET /household/retirement": () => (ended ? fail("not-found", 404) : bothSharing),
        "POST /household/retirement-sharing": () => ({ sharesRetirementEstimate: false }),
      }),
    );
    await retirement(api);
    await showHousehold();
    expect(await screen.findByTestId("retirement-household-member-other")).toBeOnTheScreen();

    ended = true;
    await fireEvent.press(shareToggle());
    await settle();
    await act(async () => jest.advanceTimersByTimeAsync(10_000));
    expect(calls(api, "GET", "/household/retirement")).toHaveLength(2);
    expect(screen.getByTestId("retirement-household-error")).toBeOnTheScreen();
    expect(screen.queryByTestId("retirement-household-member-other")).toBeNull();
    expect(screen.queryByTestId("retirement-household-member-you")).toBeNull();
  });

  it("when the other person has left, the page goes back to the person's own plan", async () => {
    const h = ownerRetirementHousehold();
    const api = fakeApi(
      planRoutes(h, {
        "GET /household": () => membership(true),
        "GET /household/retirement": () => fail("not-found", 404, "household_not_found"),
      }),
    );
    await retirement(api);
    await showHousehold();
    await act(async () => jest.advanceTimersByTimeAsync(10_000));
    expect(screen.queryByTestId("retirement-household")).toBeNull();
    expect(screen.queryByTestId("retirement-household-error")).toBeNull();
  });

  it("the sharing switch posts the person's choice and reads the household view again", async () => {
    const h = ownerRetirementHousehold();
    let shared = false;
    const api = fakeApi(
      planRoutes(h, {
        "GET /household": () => membership(shared),
        "GET /household/retirement": () =>
          shared ? { ...bothSharing, members: [bothSharing.members[0]] } : { members: [] },
        "POST /household/retirement-sharing": (body) => {
          shared = UpdateHouseholdRetirementSharingRequest.parse(body).shares;
          return { sharesRetirementEstimate: shared };
        },
      }),
    );
    await retirement(api);
    await showHousehold();
    expect(await screen.findByText(HOUSEHOLD_RETIREMENT.emptyTitle)).toBeOnTheScreen();
    expect(shareToggle().props.accessibilityState.checked).toBe(false);

    await fireEvent.press(shareToggle());
    await settle();
    expect(calls(api, "POST", "/household/retirement-sharing").map((c) => c.body)).toEqual([
      { shares: true },
    ]);
    expect(await screen.findByTestId("retirement-household-member-you")).toBeOnTheScreen();
    expect(shareToggle().props.accessibilityState.checked).toBe(true);
    expect(calls(api, "GET", "/household/retirement")).toHaveLength(2);
  });

  it("a share whose reply is lost, though it landed, shows as shared with no error", async () => {
    const h = ownerRetirementHousehold();
    let shared = false;
    const api = fakeApi(
      planRoutes(h, {
        "GET /household": () => membership(shared),
        "GET /household/retirement": () =>
          shared ? { ...bothSharing, members: [bothSharing.members[0]] } : { members: [] },
        "POST /household/retirement-sharing": () => {
          shared = true;
          return fail("unavailable");
        },
      }),
    );
    await retirement(api);
    await showHousehold();
    await fireEvent.press(shareToggle());
    await settle();
    expect(await screen.findByTestId("retirement-household-member-you")).toBeOnTheScreen();
    expect(shareToggle().props.accessibilityState.checked).toBe(true);
    expect(screen.queryByTestId("retirement-household-share-error")).toBeNull();
  });

  it("saves and clears the household target, says so, and reads the view again", async () => {
    const h = ownerRetirementHousehold();
    let target: number | null = 40_000;
    const api = fakeApi(
      planRoutes(h, {
        "GET /household": () => membership(true),
        "GET /household/retirement": () => ({
          ...bothSharing,
          target: target === null ? null : { yearlyGbp: target, differenceGbp: null },
        }),
        "POST /household/retirement-target": (body) => {
          target = UpdateHouseholdRetirementTargetRequest.parse(body).yearlyGbp;
          return { yearlyGbp: target };
        },
      }),
    );
    await retirement(api);
    await showHousehold();
    await typeIn("retirement-household-target-input", "36000");
    await press("retirement-household-target-save");
    expect(await screen.findByText(HOUSEHOLD_RETIREMENT.targetSaved)).toBeOnTheScreen();
    expect(screen.getByTestId("retirement-household-target-value")).toHaveTextContent(
      "Current target: £36,000 a year",
    );

    await press("retirement-household-target-clear");
    expect(await screen.findByText(HOUSEHOLD_RETIREMENT.targetCleared)).toBeOnTheScreen();
    expect(screen.getByTestId("retirement-household-target-value")).toHaveTextContent(
      "Current target: Not set",
    );
    expect(calls(api, "POST", "/household/retirement-target").map((c) => c.body)).toEqual([
      { yearlyGbp: 36_000 },
      { yearlyGbp: null },
    ]);
    expect(calls(api, "GET", "/household/retirement")).toHaveLength(3);
  });

  it("a refused target save says so and changes nothing shown", async () => {
    const h = ownerRetirementHousehold();
    const api = fakeApi(
      planRoutes(h, {
        "GET /household": () => membership(true),
        "GET /household/retirement": () => bothSharing,
        "POST /household/retirement-target": () => fail("server", 500),
      }),
    );
    await retirement(api);
    await showHousehold();
    await typeIn("retirement-household-target-input", "36000");
    await press("retirement-household-target-save");
    expect(await screen.findByText(HOUSEHOLD_RETIREMENT.targetSaveFailed)).toBeOnTheScreen();
    expect(screen.getByTestId("retirement-household-target-value")).toHaveTextContent(
      "Current target: £40,000 a year",
    );
  });
});
