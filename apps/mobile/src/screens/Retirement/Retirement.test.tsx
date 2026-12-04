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
import type { RetirementPage } from "@flump/finance-engine/retirement";
import { formatCurrency } from "@flump/format";
import { dark, light } from "@flump/tokens/native";
import { act, fireEvent, render, screen, userEvent, within } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { Linking } from "react-native";
import { fail, fakeApi, testQueryClient, withApi } from "../../data/fakeApi";
import { queryKeys } from "../../data/queryKeys";
import { AppRetirementPlan, usePlanReading } from "../../data/retirementPlan";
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
import { ThemeProvider } from "../../theme/ThemeProvider";
import { OfflineReading } from "../OfflineReading";
import { Retirement } from "./Retirement";
import type { RetirementWebLinks } from "./Retirement";

/** The website's pages (placeholder addresses). */
const LINKS: RetirementWebLinks = {
  setUp: { url: "https://app.test.invalid/app/onboarding", exact: true },
  profile: { url: "https://app.test.invalid/app/profile#settings-age-and-pay", exact: true },
};

type Api = ReturnType<typeof fakeApi>;

/** 1 June 2027: tax year 2027/28, which has no Scottish rates yet. */
const JUNE_2027 = () => new Date("2027-06-01T12:00:00Z");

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
  }: {
    shell?: Shell;
    scheme?: "light" | "dark";
    now?: () => Date;
    /** A plan already in memory, as the offline restore puts it there. */
    sealedPlan?: unknown;
  } = {},
) {
  const props = { onSignOut: jest.fn(), onOpenPension: jest.fn() };
  const queryClient = testQueryClient();
  if (sealedPlan !== undefined) {
    queryClient.setQueryData(queryKeys.retirementPlan(), sealedPlan, {
      updatedAt: now().getTime() - 3_600_000,
    });
  }
  const screenUi = (
    <Retirement {...props} marketingOrigin="https://m.test.invalid" links={LINKS} now={now} />
  );
  const { ui } = withApi(
    <ThemeProvider scheme={scheme}>
      <ShellContext.Provider value={shell}>
        {shell.offline ? <PlanRoute now={() => now().getTime()}>{screenUi}</PlanRoute> : screenUi}
      </ShellContext.Provider>
    </ThemeProvider>,
    api.client,
    queryClient,
  );
  await render(ui);
  return props;
}

/** Web's path for the same rows: the loader's mapping, then the page's selector, web's pounds. */
function webPage(h: RetirementHousehold, now: Date = NOW()): RetirementPage {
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
  });
}

const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
const settle = () => act(async () => jest.advanceTimersByTimeAsync(0));
const press = async (id: string) => {
  await fireEvent.press(screen.getByTestId(id));
  await settle();
};
const openZone = () => press("retirement-what-if-zone-toggle");
const typeIn = async (id: string, text: string) => {
  await fireEvent.changeText(screen.getByTestId(id), text);
  await settle();
};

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

beforeAll(async () => {
  await retirement(fakeApi(planRoutes(ownerRetirementHousehold())));
  await screen.findByTestId("retirement-hero");
  await screen.unmount();
}, 30_000);

describe("Retirement", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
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
      expect(screen.getByText("Estimates in today's prices, after income tax.")).toBeOnTheScreen();
      for (const i of [0, 1, 2, 3] as const) {
        expect(screen.getByLabelText(cardName(web, i))).toBeOnTheScreen();
      }
      // By hand: the £186,000 mortgage has 218 months (18 years 2 months) left; at 44 it ends at
      // about 62, before 65, so nothing is paid for housing in retirement.
      expect(
        screen.getByLabelText("Housing in retirement, £0, Mortgage ends before retirement"),
      ).toBeOnTheScreen();
      expect(screen.getByTestId("retirement-what-if-zone-summary")).toHaveTextContent(
        "Starts from your saved plan: retiring at 65, planning to age 90.",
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
      expect(years.getByText("Lower case (2%)")).toBeOnTheScreen();
      expect(years.getByText("Middle case (4%)")).toBeOnTheScreen();
      expect(years.getByText("Higher case (6%)")).toBeOnTheScreen();
    });

    it("the renter: a State Pension forecast, rent for life and no target", async () => {
      const h = renterRetirementHousehold();
      const web = webPage(h);
      await retirement(fakeApi(planRoutes(h)));
      expect(await screen.findByLabelText(heroName(web))).toBeOnTheScreen();
      expect(web.hero.subline).toBe("No target set yet.");
      for (const i of [0, 1, 2, 3] as const) {
        expect(screen.getByLabelText(cardName(web, i))).toBeOnTheScreen();
      }
      // By hand: rent of £950 a month is 950 x 12 = £11,400 a year, for life, in today's prices;
      // the engine marks it an estimate with "~", as web shows it.
      expect(
        screen.getByLabelText("Housing in retirement, ~£11,400, A year, for life"),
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
          "State Pension, Not included yet, Add your State Pension details below",
        ),
      ).toBeOnTheScreen();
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

    it("a Scottish taxpayer in 2027/28: the refusal line and before-tax figures, never a £0 tax", async () => {
      const base = ownerRetirementHousehold();
      const h = { ...base, profile: { ...base.profile, taxRegion: "SCOTLAND" as const } };
      const now = JUNE_2027;
      const web = webPage(h, now());
      await retirement(fakeApi(planRoutes(h)), { now });
      expect(await screen.findByLabelText(heroName(web))).toBeOnTheScreen();
      // Born 1982: 45 in June 2027; the plan still retires at 65.
      expect(web.hero.label).toBe("Estimated yearly income before tax from age 65");
      expect(screen.getByText("Estimates in today's prices, before tax.")).toBeOnTheScreen();
      expect(screen.getByTestId("retirement-refusal")).toHaveTextContent(web.refusalLine ?? "-");
      expect(web.refusalLine).toMatch(/The figures here are before income tax\.$/);
      expect(screen.getByLabelText(cardName(web, 1))).toBeOnTheScreen();
      await openZone();
      expect(screen.queryByText(/Estimated income tax: £0/)).toBeNull();
      await press("retirement-what-if-assumptions-toggle");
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
      await fireEvent.press(screen.getByRole("radio", { name: "Lump sum at retirement" }));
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
        "Your illustration: retiring at 75, planning to age 76.",
      );
      await openZone();
      // Back to 65: 70 is above 66 again, so the typed 70 is what the result uses once more.
      await typeIn("retirement-what-if-retirement-age", "65");
      expect(screen.getByTestId("retirement-what-if-plan-to-age")).toHaveProp("value", "70");
      // Closed, the zone's summary names the ages the result uses.
      await openZone();
      expect(screen.getByTestId("retirement-what-if-zone-summary")).toHaveTextContent(
        "Your illustration: retiring at 65, planning to age 70.",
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
        screen.getByText("Enter a percentage from 0 to 40, in steps of 0.5."),
      ).toBeOnTheScreen();
      await typeIn("retirement-what-if-contribution", "10.5");
      expect(screen.queryByText(/in steps of 0.5/)).toBeNull();
    });

    it("the extra monthly amount is whole pounds from £0 to £2,000", async () => {
      await retirement(fakeApi(planRoutes(selfEmployedRetirementHousehold())));
      await screen.findByTestId("retirement-hero");
      await openZone();
      await typeIn("retirement-what-if-extra-monthly", "2001");
      expect(
        screen.getByText("Enter a whole number of pounds from £0 to £2,000."),
      ).toBeOnTheScreen();
      await typeIn("retirement-what-if-extra-monthly", "2000");
      expect(screen.queryByText(/whole number of pounds/)).toBeNull();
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
    it("no year of birth: web's sentence and its link to the website, never £0", async () => {
      const base = ownerRetirementHousehold();
      const h = { ...base, profile: { ...base.profile, birthYear: null } };
      await retirement(fakeApi(planRoutes(h)));
      expect(
        await screen.findByText("To see an estimate, add your year of birth."),
      ).toBeOnTheScreen();
      expect(screen.queryByText(/£0/)).toBeNull();
      expect(screen.queryByTestId("retirement-strip")).toBeNull();
      expect(screen.queryByTestId("retirement-what-if-zone")).toBeNull();
      await user().press(screen.getByText("Add your year of birth on the website"));
      expect(Linking.openURL).toHaveBeenCalledWith(LINKS.profile.url);
    });

    it("the default plan before a first save: add the ages, with Add your plan details", async () => {
      const base = renterRetirementHousehold();
      const h = { ...base, plan: retirementPlanDto(base.profile.userId, {}, { saved: false }) };
      await retirement(fakeApi(planRoutes(h)));
      expect(
        await screen.findByText(
          "To see an estimate, add your retirement age and the age to plan to.",
        ),
      ).toBeOnTheScreen();
      expect(screen.getByTestId("retirement-add-plan-details")).toBeOnTheScreen();
      // The saved values list each as Not set, never 0.
      expect(screen.getByLabelText("Retirement age, Not set")).toBeOnTheScreen();
      expect(screen.getByLabelText("Plan to age, Not set")).toBeOnTheScreen();
    });
  });

  describe("details, links and order", () => {
    it("web's order: hero, strip, zone, unused savings, self-employed, MoneyHelper, plan details", async () => {
      await retirement(fakeApi(planRoutes(selfEmployedRetirementHousehold())));
      await screen.findByTestId("retirement-hero");
      const ids = testIdsInOrder();
      const at = (id: string) => ids.indexOf(id);
      const order = [
        "retirement-subtitle",
        "retirement-hero",
        "retirement-strip",
        "retirement-what-if-zone",
        "retirement-unused-savings",
        "retirement-self-employed",
        "retirement-moneyhelper",
        "retirement-plan-details",
      ].map(at);
      expect(order.every((i) => i >= 0)).toBe(true);
      expect([...order].sort((a, b) => a - b)).toEqual(order);
    });

    it("Your plan details: the saved values as a read-only list, with no form and no Save plan", async () => {
      await retirement(fakeApi(planRoutes(ownerRetirementHousehold())));
      await screen.findByTestId("retirement-hero");
      expect(screen.getByRole("header", { name: "Your plan details" })).toBeOnTheScreen();
      for (const label of [
        "Retirement age, 65",
        "Plan to age, 90",
        "Typed figure, £30,000",
        "State Pension age, 67",
        "State Pension forecast (pounds a year), Not set",
        "Or National Insurance qualifying years, 35",
        "Lower case growth (% a year), 2%",
        "Middle case growth (% a year), 4%",
        "Higher case growth (% a year), 6%",
        "Inflation (% a year), 2.5%",
        "Workplace pension, Pension, £96,000, Counted",
      ]) {
        expect(screen.getByLabelText(label)).toBeOnTheScreen();
      }
      expect(screen.queryByText("Save plan")).toBeNull();
      expect(screen.queryByRole("textbox", { name: "Retirement age" })).toBeNull();
      await user().press(
        screen.getByRole("link", { name: "Check your State Pension age on GOV.UK" }),
      );
      expect(Linking.openURL).toHaveBeenCalledWith("https://www.gov.uk/state-pension-age");
    });

    it("an account left out of the plan is listed as left out, as web's unticked box", async () => {
      const base = ownerRetirementHousehold();
      const isa = base.idOf("Cash ISA");
      const h = { ...base, plan: { ...base.plan, excludedAccountIds: [isa] } };
      await retirement(fakeApi(planRoutes(h)));
      await screen.findByTestId("retirement-hero");
      expect(
        screen.getByLabelText("Workplace pension, Pension, £96,000, Counted"),
      ).toBeOnTheScreen();
      expect(screen.getByLabelText("Cash ISA, Saving, £10,000, Left out")).toBeOnTheScreen();
      expect(screen.queryByLabelText(/^Cash ISA, .*Counted$/)).toBeNull();
    });

    it("every account left out: each is still listed, left out, never the no-accounts line", async () => {
      const base = ownerRetirementHousehold();
      const ids = webPage(base).accounts.map((account) => account.id);
      const h = { ...base, plan: { ...base.plan, excludedAccountIds: ids } };
      await retirement(fakeApi(planRoutes(h)));
      await screen.findByTestId("retirement-hero");
      expect(
        screen.getByLabelText("Workplace pension, Pension, £96,000, Left out"),
      ).toBeOnTheScreen();
      expect(screen.getByLabelText("Cash ISA, Saving, £10,000, Left out")).toBeOnTheScreen();
      expect(screen.queryByText("No pensions, investments or savings saved yet.")).toBeNull();
      const list = within(screen.getByTestId("retirement-plan-details-accounts"));
      expect(list.queryByText("Counted")).toBeNull();
      expect(list.getAllByText("Left out")).toHaveLength(ids.length);
    });

    it("no account that could count: the no-accounts line, and no list", async () => {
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
      expect(screen.getByText("No pensions, investments or savings saved yet.")).toBeOnTheScreen();
      expect(screen.queryByTestId("retirement-plan-details-accounts")).toBeNull();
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
        screen.getByRole("header", { name: "Please agree to our terms on the website" }),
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

    it("offline with the sealed plan: the saved figures under their notice; the what-if stays", async () => {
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
      expect(screen.queryByText("Save plan")).toBeNull();
      expect(screen.getByLabelText("Retirement age, 65")).toBeOnTheScreen();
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
});
