import { etagFor } from "@flump/api-contract";
import type { BudgetEntryListResponse } from "@flump/api-contract";
import { EDITOR } from "@flump/copy/budget";
import { HOUSEHOLD_SHARING } from "@flump/copy/household";
import { PLAN_A_CHANGE } from "@flump/copy/planAChange";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  userEvent,
  within,
} from "@testing-library/react-native";
import { useState } from "react";
import type { ReactNode } from "react";
import { Alert, AppState, Keyboard, Linking, Platform, ScrollView, StyleSheet } from "react-native";
import { Button } from "../../components/Button/Button";
import {
  CONVERTED_EXAMPLE,
  GYM,
  SIGNED_EXAMPLE,
} from "../../components/HouseholdBudget/HouseholdBudget.states";
import { closeOpenSheets } from "../../components/SheetModal/openSheets";
import { TOAST_MS } from "../../components/Toast/Toast";
import { OFFLINE_EDITS } from "../../copy/offline";
import type { AppBudgetEntry } from "../../data/budget";
import { fail, fakeApi, testQueryClient, withApi } from "../../data/fakeApi";
import { PROFILE_ROW } from "../../data/outbox";
import type { QueuedEdit } from "../../data/outbox";
import { OutboxProvider } from "../../data/OutboxProvider";
import { queryKeys } from "../../data/queryKeys";
import { RETRY_FIRST_MS } from "../../data/sendRetry";
import { memorySectionOpenStore } from "../../device/sectionOpen";
import type { SectionOpenStore } from "../../device/sectionOpen";
import {
  RENTER_BUDGET,
  RENTER_FACTS,
  renterHousehold,
  withJoint,
} from "../../features/budget/budgetTestData";
import { household, NOW, routes } from "../../features/check-in/checkInTestData";
import { leaveChildcareHandOver, peekChildcareHandOver } from "../../navigation/childcareHandOver";
import { ShellContext } from "../../navigation/shell";
import type { Shell } from "../../navigation/shell";
import { bodyField, savedFrom } from "../../testing/bodies";
import { propHandler, stringProp } from "../../testing/hostTree";
import { memoryOutboxDevice } from "../../testing/outboxDevice";
import { pageActionsProbe } from "../../testing/pageActions";
import { layOutScreen } from "../../testing/pageWidth";
import { refreshControl } from "../../testing/refresh";
import { expectScreenHoldsAtDoubleText } from "../../testing/screenTextScale";
import { viewStyle } from "../../testing/styles";
import { SectionOpenProvider } from "../../theme/SectionOpenProvider/SectionOpenProvider";
import { Budget } from "./Budget";
import type { BudgetProps } from "./Budget";

type Api = ReturnType<typeof fakeApi>;

async function budget(
  api: Api,
  now: () => Date = NOW,
  extra: Partial<
    Pick<
      BudgetProps,
      "openWizard" | "onWizardOpened" | "addRequest" | "onAddHandled" | "showRequest" | "onShown"
    >
  > = {},
  sections: SectionOpenStore = memorySectionOpenStore(),
) {
  const onSignOut = jest.fn();
  const onOpenAccounts = jest.fn();
  const onOpenMortgage = jest.fn();
  const onOpenAccount = jest.fn();
  const onAddSalary = jest.fn();
  const onOpenGuide = jest.fn();
  const onOpenYearPlan = jest.fn();
  const onOpenPlans = jest.fn();
  const probe = pageActionsProbe();
  const { ui, queryClient } = withApi(
    <Budget
      onSignOut={onSignOut}
      onOpenAccounts={onOpenAccounts}
      onOpenMortgage={onOpenMortgage}
      onOpenAccount={onOpenAccount}
      onAddSalary={onAddSalary}
      onOpenGuide={onOpenGuide}
      onOpenYearPlan={onOpenYearPlan}
      onOpenPlans={onOpenPlans}
      marketingOrigin="https://m.test.invalid"
      now={now}
      {...extra}
    />,
    api.client,
  );
  const view = await render(
    probe.wrap(<SectionOpenProvider store={sections}>{ui}</SectionOpenProvider>),
  );
  return {
    probe,
    onSignOut,
    onOpenAccounts,
    onOpenGuide,
    onOpenYearPlan,
    onOpenPlans,
    onOpenMortgage,
    onOpenAccount,
    onAddSalary,
    queryClient,
    unmount: () => view.unmount(),
  };
}

/** "row" where the node with this test id is side by side (a wide page), else stacked. */
const flow = (id: string) => viewStyle(screen.getByTestId(id).props.style).flexDirection;
const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
/** Lets every read answer and the screen hear of it, inside act. */
const settle = () => act(async () => jest.advanceTimersByTimeAsync(0));
/** The renter's left over, read out as one item. */
const HERO = /^Left over, £125$/;
const MONEY_LASTS = "How long your money lasts";
/** Opens "How long your money lasts", closed by default (collapsible sections, choice B). */
const openMoneyLasts = () => user().press(screen.getByRole("button", { name: MONEY_LASTS }));
/** Opens the runway what-if inside it. */
const openRunway = () =>
  user().press(
    screen.getByRole("button", { name: "Show estimate: redundancy pay, a spending cut" }),
  );

// Without the budget's own card line, so the card's £60 minimum is the one count of it.
const renterWithTarget = (breathingRoomTargetMonths: number | null) => {
  const h = renterHousehold(RENTER_BUDGET.filter((r) => r.name !== "Credit card payment"));
  return { ...h, profile: { ...h.profile, breathingRoomTargetMonths } };
};

/** Every test id on screen, in the order a screen reader meets them. */
function testIdsInOrder(): Array<string> {
  const ids: Array<string> = [];
  const walk = (node: unknown) => {
    if (!node || typeof node !== "object") {
      return;
    }
    const n = node as { props?: { testID?: string }; children?: Array<unknown> };
    if (n.props?.testID) {
      ids.push(n.props.testID);
    }
    for (const child of n.children ?? []) {
      walk(child);
    }
  };
  const json = screen.toJSON();
  for (const root of Array.isArray(json) ? json : [json]) {
    walk(root);
  }
  return ids;
}

/** Presses the confirm button of the platform alert the last Alert.alert call opened. */
async function confirmAlert(
  alert: jest.SpyInstance<void, Parameters<typeof Alert.alert>>,
  label: string,
) {
  const buttons = alert.mock.calls.at(-1)?.[2] ?? [];
  await act(async () => {
    await buttons.find((b) => b.text === label)?.onPress?.();
  });
}

/** The renter, with dates on the named rows. NOW is in November 2026. */
function dated(dates: Record<string, Partial<BudgetEntryListResponse[number]>>) {
  const h = renterHousehold();
  return {
    ...h,
    budgetEntries: h.budgetEntries.map((r) => ({ ...r, ...dates[r.name ?? ""] })),
  };
}
/** Chooses from one of the dates form's lists. */
async function pick(list: string, option: string) {
  await user().press(screen.getByTestId(`budget-entry-form-dates-form-${list}`));
  await user().press(screen.getByRole("radio", { name: option }));
}
const androidTap = (name: string | RegExp) => fireEvent.press(screen.getByRole("button", { name }));

/** The phone's own Back, as the open sheet hears it. */
const phoneBack = () => fireEvent(screen.getByTestId("budget-entry-sheet"), "requestClose");
const press = (name: string | RegExp) => user().press(screen.getByRole("button", { name }));
/** Adds money in from the open editor, with dates when `dates` sets some. */
async function addIncome(name: string, dates?: () => Promise<void>) {
  await press("Add income");
  await user().type(screen.getByLabelText(/^Name/), name);
  await user().type(screen.getByLabelText(/^Amount/), "100");
  await dates?.();
  await press("Save");
  await settle();
}
/** The row a write answers with: the saved one with the body over it. */
const answered = (row: object | undefined, body: unknown, over: object = {}) =>
  Object.assign({}, row, body, over);

/** Opens the editor and the edit sheet for one entry. */
async function openEntry(name: RegExp) {
  await user().press(screen.getByRole("button", { name: "Edit budget" }));
  await user().press(screen.getByRole("button", { name }));
  expect(await screen.findByTestId("budget-entry-sheet")).toBeOnTheScreen();
}

beforeAll(async () => {
  // The first render in a file loads the engine and React Native's components (as Home's).
  await budget(fakeApi(routes(renterHousehold())));
  await screen.findByTestId("budget-hero");
  screen.unmount();
}, 30_000);

const choices = () => screen.getAllByRole("radio").map((r) => r.props.accessibilityLabel as string);

/** The renter with the card payment and the savings read from their accounts. */
function linkedHousehold(savingsAccount: "kept" | "removed" = "kept") {
  const seeds = RENTER_BUDGET.map((row) =>
    row.name === "Credit card payment"
      ? { ...row, category: "debt", linkKind: "debt" as const }
      : row.name === "Easy access savings"
        ? { ...row, linkKind: "savings" as const }
        : row,
  );
  const h = renterHousehold(seeds);
  const idOf = (name: string) => h.accounts.find((a) => a.name === name)?.id ?? "";
  const gone = "0b0b0b0b-0000-4000-8000-000000000000";
  return {
    ...h,
    budgetEntries: h.budgetEntries.map((r) =>
      r.name === "Credit card payment"
        ? { ...r, linkAccountId: idOf("Credit card") }
        : r.name === "Easy access savings"
          ? {
              ...r,
              linkAccountId: savingsAccount === "kept" ? idOf("Easy access savings") : gone,
            }
          : r,
    ),
  };
}

describe("Budget", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
  });
  afterEach(async () => {
    // The page goes and its sheets slide away, so no test's sheet is up in the next.
    await cleanup();
    jest.runOnlyPendingTimers();
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  describe("phone equals web", () => {
    it("the renter's figures are what web's BudgetOverview shows for the same rows", async () => {
      await budget(fakeApi(routes(renterHousehold())));
      // By hand (personas.ts RENTER, as budget-page.parity.test.ts): money in 2,085; going out
      // essentials 950 + 115 + 80 + 40 + 250 + 120 + 60 = 1,615, other 90 + 25 + 80 = 195,
      // so going out (spending only, owner answer 3B) is 1,615 + 195 = 1,810; saved 150; left over
      // 2,085 - 1,810 - 150 = 125.
      expect(await screen.findByLabelText(HERO)).toBeOnTheScreen();
      expect(screen.getByLabelText("Money in, £2,085")).toBeOnTheScreen();
      expect(screen.getByLabelText("Going out, £1,810")).toBeOnTheScreen();
      expect(screen.getByLabelText("Saved, £150")).toBeOnTheScreen();
      // The equation line is gone (owner, 3 Dec 2026): its sum is the hero's working.
      expect(screen.queryByTestId("budget-equation")).toBeNull();
      // Its working, from the same figures: 2,085 money in - 1,810 going out - 150 saved = 125.
      await user().press(
        screen.getByRole("button", { name: "How left over each month is worked out" }),
      );
      expect(screen.getByTestId("budget-hero-working-body")).toHaveTextContent(
        /^How this is worked outMoney in£2,085−Going out£1,810−Saved£150=Left over each month£125(?![\d.,])/,
      );
      // Where the money goes, in its fixed order: housing 950; bills 115 + 80 + 40 + 60 = 295;
      // expenses 250 + 120 + 90 + 25 + 80 = 565; savings 150. Income is not a spending category.
      // Of the 1,810 going out: 950 is 52.5%, 295 is 16.3%, 565 is 31.2%.
      expect(
        screen
          .getAllByRole("button")
          .map((b) => stringProp(b, "accessibilityLabel"))
          .filter(
            (l: string | undefined) => l && /^(Housing|Expenses|Bills|Savings|Income)/.test(l),
          ),
      ).toEqual([
        "Housing, Renting, £950, 52% of going out",
        "Bills, £295, 16% of going out",
        "Expenses, £565, 31% of going out",
        "Savings, Not part of going out, £150",
      ]);
    });

    it("gives each calculated figure web has a working its own button", async () => {
      await budget(fakeApi(routes(renterHousehold())));
      await screen.findByLabelText(HERO);
      await openMoneyLasts();
      expect(
        screen
          .getAllByRole("button")
          .map((b) => stringProp(b, "accessibilityLabel"))
          .filter((l: string | undefined) => l?.endsWith("worked out")),
      ).toEqual([
        // W5's Budget workings, in the page's order, with Saved's (owner answer 3B).
        "How left over each month is worked out",
        "How money in each month is worked out",
        "How going out each month is worked out",
        "How saved each month is worked out",
        "How breathing room is worked out",
      ]);
    });

    it("shows web's sections in web's order", async () => {
      await budget(fakeApi(routes(renterHousehold())));
      await screen.findByLabelText(HERO);
      const order = [
        "budget-hero",
        "budget-figures",
        "budget-categories",
        "breathing-room",
        "runway",
        "debt-help-link",
      ];
      const ids = testIdsInOrder().filter((id) => order.includes(id));
      expect(ids).toEqual(order);
      // The title is the header's page title (AppHeader), not repeated in the page.
      expect(screen.queryByRole("header", { name: "Your budget" })).toBeNull();
      expect(
        screen.getByText("See your monthly income and spending and how long your savings last."),
      ).toBeOnTheScreen();
      // No line under the figure (owner, 20 Dec 2026): safe to spend is on neither.
      expect(screen.getByLabelText(HERO).props.accessibilityLabel).toBe("Left over, £125");
      expect(screen.queryByText(/Safe to spend/)).toBeNull();
    });
  });

  describe("states", () => {
    it("loading: nothing at first, then the hero's blocks, then the figures", async () => {
      let answer: (rows: unknown) => void = () => undefined;
      const h = renterHousehold();
      await budget(
        fakeApi(
          routes(h, {
            "GET /budget-entries": () =>
              new Promise((r) => {
                answer = r;
              }),
          }),
        ),
      );
      await settle();
      expect(screen.queryByTestId("budget-hero-loading")).toBeNull();
      await act(async () => jest.advanceTimersByTimeAsync(250));
      expect(screen.getByLabelText("Loading your budget")).toBeOnTheScreen();
      await act(async () => answer(h.budgetEntries));
      await act(async () => jest.advanceTimersByTimeAsync(500));
      expect(screen.getByLabelText(HERO)).toBeOnTheScreen();
    });

    it("no budget: web's empty words and the setup wizard, never £0", async () => {
      await budget(fakeApi(routes(renterHousehold([]))));
      expect(await screen.findByText("No budget yet")).toBeOnTheScreen();
      expect(
        screen.getByText(
          "Add your income and what you spend each month to see what is left over and how long your money lasts.",
        ),
      ).toBeOnTheScreen();
      expect(screen.queryByText("£0")).toBeNull();
      expect(screen.queryByTestId("budget-hero")).toBeNull();
      // The debt help line is for everyone, empty budget included.
      expect(screen.getByTestId("debt-help-link")).toBeOnTheScreen();
      await user().press(screen.getByRole("button", { name: "Add common budget items" }));
      expect(screen.getByRole("header", { name: "Set up your budget" })).toBeOnTheScreen();
      expect(Linking.openURL).not.toHaveBeenCalled();
    });

    it("a budget of £0 rows only is empty too (the engine's rule)", async () => {
      await budget(
        fakeApi(routes(renterHousehold([{ name: "Rent", category: "housing", amount: 0 }]))),
      );
      expect(await screen.findByText("No budget yet")).toBeOnTheScreen();
    });

    it("a failed budget read is an error with Try again, never No budget yet", async () => {
      let down = true;
      const h = renterHousehold();
      const api = fakeApi(
        routes(h, {
          "GET /budget-entries": () => (down ? fail("unavailable", 503) : h.budgetEntries),
        }),
      );
      await budget(api);
      await act(async () => jest.advanceTimersByTimeAsync(10_000));
      expect(screen.getByTestId("budget-error")).toBeOnTheScreen();
      expect(screen.getByText("Check your connection and try again.")).toBeOnTheScreen();
      expect(screen.queryByText("No budget yet")).toBeNull();
      expect(screen.queryByText("£0")).toBeNull();
      down = false;
      await user().press(screen.getByTestId("budget-retry"));
      await settle();
      expect(screen.getByLabelText(HERO)).toBeOnTheScreen();
    });

    it("a budget the app cannot read is out of step, not a connection problem", async () => {
      const h = renterHousehold();
      await budget(fakeApi(routes(h, { "GET /budget-entries": () => [{ id: "x" }] })));
      expect(await screen.findByTestId("budget-error")).toBeOnTheScreen();
      expect(screen.queryByText("Check your connection and try again.")).toBeNull();
      expect(screen.queryByText("No budget yet")).toBeNull();
    });

    it("not set up: the set-up screen", async () => {
      const h = renterHousehold();
      await budget(
        fakeApi(
          routes(h, { "GET /user-profile": () => ({ ...h.profile, onboardingCompleted: false }) }),
        ),
      );
      await settle();
      expect(
        await screen.findByRole("header", { name: "Finish setting up Flump" }),
      ).toBeOnTheScreen();
      expect(screen.queryByTestId("budget")).toBeNull();
    });

    it("terms changed: the terms screen", async () => {
      const h = renterHousehold();
      await budget(
        fakeApi(
          routes(h, {
            "GET /budget-entries": () => fail("forbidden", 403, "terms_not_accepted"),
          }),
        ),
      );
      await settle();
      expect(screen.queryByTestId("budget")).toBeNull();
      expect(screen.queryByText("No budget yet")).toBeNull();
    });

    it("take-home not set: Not set with web's prompt and Add your salary in the app, never £0", async () => {
      const h = renterHousehold([
        {
          name: "Take-home pay",
          category: "income",
          amount: 0,
          isIncome: true,
          linkKind: "take_home",
        },
        { name: "Rent", category: "housing", amount: 950, isEssential: true },
      ]);
      const { onAddSalary } = await budget(
        fakeApi(
          routes(h, {
            "GET /user-profile": () => ({
              ...h.profile,
              annualSalary: null,
              monthlyTakeHome: null,
            }),
          }),
        ),
      );
      expect(
        await screen.findByText("Your take-home pay is not set, so what is left over is unknown."),
      ).toBeOnTheScreen();
      expect(screen.getAllByText("Not set").length).toBeGreaterThan(0);
      expect(screen.queryByText("£0")).toBeNull();
      await user().press(screen.getByRole("link", { name: "Add your salary" }));
      expect(onAddSalary).toHaveBeenCalledTimes(1);
      expect(Linking.openURL).not.toHaveBeenCalled();
    });

    it("housing payment not set: a renter types it here, a mortgage holder goes to the Mortgage page", async () => {
      const seeds = [
        { name: "Salary", category: "income", amount: 3000, isIncome: true },
        {
          name: "Housing",
          category: "housing",
          amount: 0,
          isEssential: true,
          linkKind: "housing" as const,
        },
      ];
      const notSet = (housingStatus: "renting" | "mortgage") => {
        const h = renterHousehold(seeds);
        return { ...h, profile: { ...h.profile, housingStatus, monthlyHousingCost: null } };
      };
      const h = notSet("renting");
      const patch = jest.fn((body: unknown) => answered(h.profile, body));
      const renter = await budget(fakeApi(routes(h, { "PATCH /user-profile": patch })));
      expect(
        await screen.findByText(
          "Your housing payment is not set, so what is left over is unknown.",
        ),
      ).toBeOnTheScreen();
      await user().press(screen.getByTestId("budget-hero-action"));
      await user().press(screen.getByTestId("housing-form-save"));
      expect(patch).not.toHaveBeenCalled();
      await user().type(screen.getByTestId("housing-form-amount"), "900");
      await user().press(screen.getByTestId("housing-form-save"));
      await settle();
      expect(patch.mock.calls.map(([body]) => body)).toEqual([{ monthlyHousingCost: 900 }]);
      expect(renter.onOpenMortgage).not.toHaveBeenCalled();
      expect(screen.queryByTestId("budget-entry-sheet")).toBeNull();
      await renter.unmount();

      const owner = await budget(fakeApi(routes(notSet("mortgage"))));
      await user().press(await screen.findByRole("link", { name: "Add your mortgage payment" }));
      expect(owner.onOpenMortgage).toHaveBeenCalledTimes(1);
      expect(screen.queryByTestId("budget-entry-sheet")).toBeNull();
    });

    it("refused: no Scottish rates for the year, so the notice in place of the figure", async () => {
      const h = renterHousehold([
        {
          name: "Salary after tax",
          category: "income",
          amount: 0,
          isIncome: true,
          linkKind: "take_home",
        },
        { name: "Rent", category: "housing", amount: 950, isEssential: true },
      ]);
      await budget(
        fakeApi(
          routes(h, { "GET /user-profile": () => ({ ...h.profile, taxRegion: "SCOTLAND" }) }),
        ),
        () => new Date("2027-05-10T12:00:00Z"),
      );
      expect(
        await screen.findByText(
          "Scottish Income Tax rates for 2027/28 are not published yet, so there is no estimate for this year.",
        ),
      ).toBeOnTheScreen();
      expect(screen.queryByText("£0")).toBeNull();
    });

    it("pull to refresh reads the budget and the check-in's reads again", async () => {
      const api = fakeApi(routes(renterHousehold()));
      await budget(api);
      await screen.findByLabelText(HERO);
      const before = api.calls.filter((c) => c.path === "/budget-entries").length;
      await act(async () => {
        await refreshControl()?.onRefresh();
      });
      expect(api.calls.filter((c) => c.path === "/budget-entries").length).toBe(before + 1);
      expect(api.calls.filter((c) => c.path === "/accounts").length).toBeGreaterThan(1);
    });
  });

  describe("states the device check could not reach", () => {
    it("debt and savings lines linked to accounts read them, say so, and open the account that keeps the figure", async () => {
      const h = linkedHousehold();
      const { onOpenAccount } = await budget(fakeApi(routes(h)));
      // The card's monthly payment (60) and the savings' monthly saving (150) stand in for the
      // stored £0: 2,085 - (1,555 + 60) - 195 - 150 = 125, as with the typed rows.
      expect(await screen.findByLabelText(HERO)).toBeOnTheScreen();
      const u = user();
      await u.press(screen.getByTestId("budget-categories-debt"));
      expect(screen.getByLabelText(/^Credit card payment, .*From Credit card$/)).toBeOnTheScreen();
      await u.press(screen.getByTestId("budget-categories-savings"));
      expect(
        screen.getByLabelText(/^Easy access savings, .*From Easy access savings$/),
      ).toBeOnTheScreen();
      await u.press(screen.getByRole("button", { name: "Edit budget" }));
      await u.press(screen.getByRole("button", { name: /^Credit card payment, £60 a month/ }));
      expect(screen.getByLabelText("Amount a month, £60")).toBeOnTheScreen();
      expect(screen.queryByTestId("linked-entry-form-amount")).toBeNull();
      const sheetGone = propHandler(screen.getByTestId("budget-sheet"), "onDismiss");
      await u.press(screen.getByRole("link", { name: "Open Credit card" }));
      // iOS: the page opens once the sheet has gone, so that a sheet of its own is not dropped.
      expect(onOpenAccount).not.toHaveBeenCalled();
      await act(() => sheetGone());
      expect(onOpenAccount).toHaveBeenCalledWith(
        h.accounts.find((a) => a.name === "Credit card")?.id,
      );
      expect(screen.queryByTestId("budget-entry-sheet")).toBeNull();
    });

    it("a line whose account was removed is Not set with web's reason, and no figure reads £0", async () => {
      await budget(fakeApi(routes(linkedHousehold("removed"))));
      expect(await screen.findByTestId("budget-hero")).toBeOnTheScreen();
      // A linked line that is not set leaves what is left over unknown: never counted as £0.
      expect(screen.queryByLabelText(/^Left over, £/)).toBeNull();
      expect(screen.queryByLabelText(/£0\b/)).toBeNull();
      await user().press(screen.getByTestId("budget-categories-savings"));
      expect(
        screen.getByLabelText(
          /^Easy access savings, Not set, The account this line used was removed or changed$/,
        ),
      ).toBeOnTheScreen();
    });

    it("a short budget says Short each month in the ordinary colours, with its working", async () => {
      const h = renterHousehold([
        ...RENTER_BUDGET,
        { name: "Car", category: "expenses", amount: 200 },
      ]);
      await budget(fakeApi(routes(h)));
      // 2,085 - (1,960 + 200) = -75: short by £75, shown as £75 under "Short each month".
      expect(await screen.findByLabelText(/^Short, £75$/)).toBeOnTheScreen();
      // Its working says the same: 2,010 going out + 150 saved - 2,085 money in = 75 short.
      await user().press(screen.getByRole("button", { name: /^How short each month/ }));
      expect(screen.getByTestId("budget-hero-working-body")).toHaveTextContent(
        /^How this is worked outGoing out£2,010\+Saved£150−Money in£2,085=Short each month£75(?![\d.,])/,
      );
      expect(screen.queryByLabelText(/^Left over each month/)).toBeNull();
    });
  });

  describe("the what-if zone", () => {
    it("starts closed with its summary; no input sends a request or changes a saved figure", async () => {
      const api = fakeApi(routes(renterHousehold()));
      await budget(api);
      await screen.findByLabelText(HERO);
      // The what-if sits in "How long your money lasts", closed until it is opened.
      expect(screen.queryByRole("button", { name: /^Show estimate/ })).toBeNull();
      await openMoneyLasts();
      expect(screen.queryByTestId("runway-lump")).toBeNull();
      const sent = api.calls.length;
      const u = user();
      await u.press(
        screen.getByRole("button", { name: "Show estimate: redundancy pay, a spending cut" }),
      );
      const before = screen.getByTestId("runway-outcome").props.children;
      // Nothing changed: no Reset.
      expect(screen.queryByRole("button", { name: "Reset to saved figures" })).toBeNull();
      await u.type(screen.getByLabelText("Redundancy pay or lump sum"), "5000");
      await u.type(screen.getByLabelText("Spending reduction"), "200");
      await settle();
      // Essentials of £1,615 less the £200 typed.
      expect(screen.getByTestId("runway-monthly")).toHaveTextContent("£1,415");
      // The illustration moved; nothing was sent and the saved figures stand.
      expect(screen.getByTestId("runway-outcome").props.children).not.toBe(before);
      expect(api.calls.length).toBe(sent);
      expect(screen.getByLabelText(HERO)).toBeOnTheScreen();
      expect(screen.getByLabelText("Money in, £2,085")).toBeOnTheScreen();
      // Reset shows once something differs, and puts everything back.
      await u.press(screen.getByRole("button", { name: "Reset to saved figures" }));
      expect(screen.getByTestId("runway-outcome").props.children).toBe(before);
      expect(screen.queryByRole("button", { name: "Reset to saved figures" })).toBeNull();
      expect(api.calls.length).toBe(sent);
    });

    it("unreadable words keep the last readable figure and show the field error; blank stays blank", async () => {
      await budget(fakeApi(routes(renterHousehold())));
      await screen.findByLabelText(HERO);
      await openMoneyLasts();
      await user().press(
        screen.getByRole("button", {
          name: "Show estimate: redundancy pay, a spending cut",
        }),
      );
      const before = screen.getByTestId("runway-outcome").props.children;
      const lump = screen.getByTestId("runway-lump");
      await fireEvent.changeText(lump, "5000");
      await settle();
      const afterLump = screen.getByTestId("runway-outcome").props.children;
      await fireEvent.changeText(lump, "abc");
      await settle();
      expect(screen.getByTestId("runway-outcome").props.children).toBe(afterLump);
      expect(
        screen.getByText("Enter an amount in pounds, such as 250 or 250.50."),
      ).toBeOnTheScreen();
      await fireEvent.changeText(lump, "");
      await settle();
      expect(screen.queryByText("Enter an amount in pounds, such as 250 or 250.50.")).toBeNull();
      expect(lump).toHaveDisplayValue("");
      expect(screen.getByTestId("runway-outcome").props.children).toBe(before);
    });

    it("Reset clears words a field cannot read and their error", async () => {
      await budget(fakeApi(routes(renterHousehold())));
      await screen.findByLabelText(HERO);
      await openMoneyLasts();
      await user().press(
        screen.getByRole("button", {
          name: "Show estimate: redundancy pay, a spending cut",
        }),
      );
      const before = screen.getByTestId("runway-outcome").props.children;
      await fireEvent.changeText(screen.getByTestId("runway-lump"), "5000");
      await fireEvent.changeText(screen.getByTestId("runway-lump"), "abc");
      await settle();
      expect(
        screen.getByText("Enter an amount in pounds, such as 250 or 250.50."),
      ).toBeOnTheScreen();
      await user().press(screen.getByRole("button", { name: "Reset to saved figures" }));
      await settle();
      expect(screen.getByTestId("runway-lump")).toHaveDisplayValue("");
      expect(screen.queryByText("Enter an amount in pounds, such as 250 or 250.50.")).toBeNull();
      expect(screen.getByTestId("runway-outcome").props.children).toBe(before);
    });
  });

  describe("the editing core", () => {
    it("edits an own entry: PATCH with If-Match, web's fields only, Saved, the figures follow", async () => {
      const h = renterHousehold();
      const rent = h.budgetEntries.find((r) => r.name === "Rent");
      if (!rent) {
        throw new Error("no rent");
      }
      const patch = jest.fn((body: unknown) => ({
        ...rent,
        ...(body as object),
        updatedAt: "2026-11-21T09:00:00.000Z",
      }));
      const api = fakeApi(routes(h, { [`PATCH /budget-entries/${rent.id}`]: patch }));
      await budget(api);
      await screen.findByLabelText(HERO);
      await openEntry(/^Rent, £950 a month/);
      const amount = screen.getByLabelText(/^Amount/);
      const u = user();
      await u.clear(amount);
      await u.type(amount, "1000");
      await u.press(screen.getByRole("button", { name: "Save" }));
      await settle();
      const call = api.calls.find((c) => c.method === "PATCH");
      expect(call?.path).toBe(`/budget-entries/${rent.id}`);
      expect(call?.ifMatch).toBe(etagFor(rent.updatedAt));
      expect(call?.body).toEqual({
        name: "Rent",
        amount: 1000,
        frequency: "monthly",
        category: "housing",
        isEssential: true,
      });
      for (const key of ["isPrimaryIncome", "isDefault", "contractEndDate"]) {
        expect(call?.body).not.toHaveProperty(key);
      }
      expect(screen.getByTestId("budget-toast")).toHaveTextContent("Saved");
      expect(screen.queryByTestId("budget-entry-sheet")).toBeNull();
      // The cached list holds the answer: 2,085 - (1,960 + 50) = 75 left over.
      expect(screen.getByLabelText(/^Left over, £75$/)).toBeOnTheScreen();
    });

    it("an income entry saved under bills stays income when moved to another spending category", async () => {
      const h = renterHousehold([
        ...RENTER_BUDGET,
        { name: "Side work", category: "bills", amount: 200, isIncome: true, isEssential: true },
      ]);
      const side = h.budgetEntries.find((r) => r.name === "Side work");
      if (!side) {
        throw new Error("no row");
      }
      const api = fakeApi(
        routes(h, {
          [`PATCH /budget-entries/${side.id}`]: (body) => ({ ...side, ...(body as object) }),
        }),
      );
      await budget(api);
      await screen.findByTestId("budget-hero");
      await openEntry(/^Side work, /);
      const u = user();
      await u.press(screen.getByRole("radio", { name: "Expenses" }));
      await u.press(screen.getByRole("button", { name: "Save" }));
      await settle();
      const call = api.calls.find((c) => c.method === "PATCH");
      // Not moved into or out of income: what the entry is stays as saved, so no isIncome is sent.
      expect(call?.body).toEqual({
        name: "Side work",
        frequency: "monthly",
        category: "expenses",
        isEssential: true,
      });
    });

    it("an entry moved out of income becomes spending", async () => {
      const h = renterHousehold([
        { name: "Salary after tax", category: "income", amount: 2085, isIncome: true },
        { name: "Gift", category: "income", amount: 50, isIncome: true },
      ]);
      const gift = h.budgetEntries.find((r) => r.name === "Gift");
      if (!gift) {
        throw new Error("no row");
      }
      const api = fakeApi(
        routes(h, {
          [`PATCH /budget-entries/${gift.id}`]: (body) => ({ ...gift, ...(body as object) }),
        }),
      );
      await budget(api);
      await screen.findByTestId("budget-hero");
      await openEntry(/^Gift, /);
      const u = user();
      await u.press(screen.getByRole("radio", { name: "Expenses" }));
      await u.press(screen.getByRole("button", { name: "Save" }));
      await settle();
      const call = api.calls.find((c) => c.method === "PATCH");
      expect(call?.body).toMatchObject({ category: "expenses", isIncome: false });
    });

    it("after a save the page stays where it is, with Saved over its foot", async () => {
      // Maestro's budget flow: saved from far down the editor, "Saved" sat out of sight at the top.
      const scrollTo = jest.spyOn(ScrollView.prototype, "scrollTo");
      const h = renterHousehold();
      const rent = h.budgetEntries.find((r) => r.name === "Rent");
      if (!rent) {
        throw new Error("no rent");
      }
      await budget(
        fakeApi(
          routes(h, {
            [`PATCH /budget-entries/${rent.id}`]: (body) => ({ ...rent, ...(body as object) }),
          }),
        ),
      );
      await screen.findByLabelText(HERO);
      await openEntry(/^Rent, £950 a month/);
      // Only what the save does counts (a previous test's tree may still be settling).
      scrollTo.mockClear();
      await user().press(screen.getByRole("button", { name: "Save" }));
      await settle();
      expect(
        within(screen.getByTestId("budget-overlay")).getByTestId("budget-toast"),
      ).toHaveTextContent("Saved");
      expect(scrollTo).not.toHaveBeenCalled();
      scrollTo.mockRestore();
    });

    it("the add and edit forms list the categories in one fixed order, whatever the amounts", async () => {
      // Device check: the add form listed Bills before Expenses and the edit form the reverse, as
      // the list followed the editor's order, which ranks categories by amount.
      await budget(fakeApi(routes(renterHousehold())));
      await screen.findByLabelText(HERO);
      const u = user();
      await u.press(screen.getByRole("button", { name: "Edit budget" }));
      await u.press(screen.getByRole("button", { name: "Add to bills" }));
      const adding = choices().filter((c) => !/Monthly|Weekly|Yearly|Once/.test(c));
      await u.press(screen.getByRole("button", { name: "Cancel" }));
      await u.press(screen.getByRole("button", { name: /^Rent, £950 a month/ }));
      const editing = choices().filter((c) => !/Monthly|Weekly|Yearly|Once/.test(c));
      // The page's own order (the engine's budgetPageCategories): the standard ones, then income.
      expect(adding).toEqual(["Housing", "Bills", "Expenses", "Savings", "Income"]);
      expect(editing).toEqual(adding);
    });

    it("a refused Save brings the top of the sheet into view; the field's label carries its error", async () => {
      // Device re-check at 200% text: the error sat under Amount, scrolled out of sight, and the
      // field told assistive technology only "Amount".
      const scrollTo = jest.spyOn(ScrollView.prototype, "scrollTo");
      await budget(fakeApi(routes(renterHousehold())));
      await screen.findByLabelText(HERO);
      const u = user();
      await u.press(screen.getByRole("button", { name: "Edit budget" }));
      await u.press(screen.getByRole("button", { name: "Add to bills" }));
      await u.type(screen.getByLabelText(/^Name/), "Refund");
      await u.type(screen.getByLabelText(/^Amount/), "-5");
      scrollTo.mockClear();
      await u.press(screen.getByRole("button", { name: "Save" }));
      await settle();
      expect(scrollTo).toHaveBeenCalledWith({ y: 0, animated: false });
      expect(
        screen.getByText("Some details need changing. Each one says what to change."),
      ).toBeOnTheScreen();
      // PR 973's FormField: the error is part of the field's name, the one channel every screen
      // reader reads on a text field.
      expect(
        screen.getByLabelText(
          "Amount. This amount cannot be below £0. Enter it without a minus sign.",
        ),
      ).toBeOnTheScreen();
      scrollTo.mockRestore();
    });

    it("a 412 keeps the sheet and what was typed, says so in web's words, and reads the list again", async () => {
      const h = renterHousehold();
      const rent = h.budgetEntries.find((r) => r.name === "Rent");
      if (!rent) {
        throw new Error("no rent");
      }
      const api = fakeApi(
        routes(h, { [`PATCH /budget-entries/${rent.id}`]: () => fail("client", 412) }),
      );
      await budget(api);
      await screen.findByLabelText(HERO);
      const reads = () =>
        api.calls.filter((c) => c.path === "/budget-entries" && c.method === "GET");
      const before = reads().length;
      await openEntry(/^Rent, £950 a month/);
      await user().press(screen.getByRole("button", { name: "Save" }));
      await settle();
      expect(
        screen.getByText(
          "We did not save this because it was changed somewhere else. The latest version is now loaded. Check it and save again.",
        ),
      ).toBeOnTheScreen();
      expect(screen.getByTestId("budget-entry-sheet")).toBeOnTheScreen();
      expect(reads().length).toBe(before + 1);
      expect(screen.queryByTestId("budget-toast")).toBeNull();
    });

    it("a failed save changes nothing and says so", async () => {
      const h = renterHousehold();
      const rent = h.budgetEntries.find((r) => r.name === "Rent");
      if (!rent) {
        throw new Error("no rent");
      }
      await budget(
        fakeApi(routes(h, { [`PATCH /budget-entries/${rent.id}`]: () => fail("server", 500) })),
      );
      await screen.findByLabelText(HERO);
      await openEntry(/^Rent, £950 a month/);
      await user().press(screen.getByRole("button", { name: "Save" }));
      await settle();
      expect(
        screen.getByText("We could not save your changes. Nothing has changed. Try again."),
      ).toBeOnTheScreen();
      await user().press(screen.getByRole("button", { name: "Cancel" }));
      expect(screen.getByLabelText(HERO)).toBeOnTheScreen();
    });

    it("deletes through the confirmation, in web's words; Entry deleted", async () => {
      const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
      const h = renterHousehold();
      const eating = h.budgetEntries.find((r) => r.name === "Eating out");
      if (!eating) {
        throw new Error("no row");
      }
      const api = fakeApi(
        routes(h, { [`DELETE /budget-entries/${eating.id}`]: () => ({ success: true }) }),
      );
      await budget(api);
      await screen.findByLabelText(HERO);
      await openEntry(/^Eating out, £90 a month/);
      await user().press(screen.getByRole("button", { name: "Delete entry" }));
      expect(alert).toHaveBeenCalledWith(
        "Delete Eating out?",
        "Eating out, £90 a month, will be deleted from your budget. This cannot be undone.",
        expect.any(Array),
        expect.any(Object),
      );
      expect(api.calls.some((c) => c.method === "DELETE")).toBe(false);
      await confirmAlert(alert, "Delete entry");
      await settle();
      expect(api.calls.filter((c) => c.method === "DELETE").map((c) => c.path)).toEqual([
        `/budget-entries/${eating.id}`,
      ]);
      expect(screen.getByText("Entry deleted")).toBeOnTheScreen();
      // 125 + 90 = 215 left over without it.
      expect(screen.getByLabelText(/^Left over, £215$/)).toBeOnTheScreen();
    });

    it("a failed delete keeps the entry and says so", async () => {
      const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
      const h = renterHousehold();
      const eating = h.budgetEntries.find((r) => r.name === "Eating out");
      if (!eating) {
        throw new Error("no row");
      }
      await budget(
        fakeApi(routes(h, { [`DELETE /budget-entries/${eating.id}`]: () => fail("server", 500) })),
      );
      await screen.findByLabelText(HERO);
      await openEntry(/^Eating out, £90 a month/);
      await user().press(screen.getByRole("button", { name: "Delete entry" }));
      await confirmAlert(alert, "Delete entry");
      await settle();
      expect(
        screen.getByText("We could not delete that entry. Nothing has changed. Try again."),
      ).toBeOnTheScreen();
      expect(screen.queryByText("Entry deleted")).toBeNull();
    });

    it("adds to a category: POST with web's fields only, Saved", async () => {
      const h = renterHousehold();
      // As the server does, each add gets an id of its own (the test adds two).
      let added = 0;
      const post = jest.fn((body: unknown) => {
        added += 1;
        return {
          ...(h.budgetEntries[2] as object),
          ...(body as object),
          id: `6f1c2a8e-0000-4000-8000-${String(added).padStart(12, "0")}`,
        };
      });
      const api = fakeApi(routes(h, { "POST /budget-entries": post }));
      await budget(api);
      await screen.findByLabelText(HERO);
      const u = user();
      await u.press(screen.getByRole("button", { name: "Edit budget" }));
      await u.press(screen.getByRole("button", { name: "Add to bills" }));
      await u.type(screen.getByLabelText(/^Name/), "Water");
      await u.type(screen.getByLabelText(/^Amount/), "25");
      await u.press(screen.getByRole("button", { name: "Save" }));
      await settle();
      expect(post).toHaveBeenCalledTimes(1);
      expect(post).toHaveBeenCalledWith({
        category: "bills",
        name: "Water",
        amount: 25,
        frequency: "monthly",
        isIncome: false,
        isEssential: true,
        ownership: "sole",
      });
      expect(screen.getByTestId("budget-toast")).toHaveTextContent("Saved");
      // Its own Idempotency-Key, from expo-crypto: the client's default needs a global crypto that
      // Hermes lacks (the device check's add never left the phone). A second add gets a new key.
      const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
      const first = api.calls.filter((c) => c.method === "POST")[0]?.idempotencyKey;
      expect(first).toMatch(UUID);
      await u.press(screen.getByRole("button", { name: "Add to bills" }));
      await u.type(screen.getByLabelText(/^Name/), "Gas");
      await u.type(screen.getByLabelText(/^Amount/), "40");
      await u.press(screen.getByRole("button", { name: "Save" }));
      await settle();
      const second = api.calls.filter((c) => c.method === "POST")[1]?.idempotencyKey;
      expect(second).toMatch(UUID);
      expect(second).not.toBe(first);
    });

    it("the sheet leaves room for the keyboard below Save, and a tap on Save goes through", async () => {
      // Device check: at full scroll Save stayed under the keyboard, at normal and 200% text.
      const listeners = new Map<string, (event: unknown) => void>();
      jest.spyOn(Keyboard, "addListener").mockImplementation((name, fn) => {
        listeners.set(name, fn as (event: unknown) => void);
        return { remove: () => listeners.delete(name) };
      });
      await budget(fakeApi(routes(renterHousehold())));
      await screen.findByLabelText(HERO);
      const u = user();
      await u.press(screen.getByRole("button", { name: "Edit budget" }));
      await u.press(screen.getByRole("button", { name: "Add to bills" }));
      // The sheet is a keyboard-aware Screen (PR 973): its scroll view adds the keyboard's height
      // below the content, and a tap on Save while the keyboard is open presses it.
      type Node = { type?: unknown; props: Record<string, unknown>; children?: Array<unknown> };
      const scroller = (): Node => {
        const find = (n: Node): Node | null =>
          n.type === "RCTScrollView"
            ? n
            : ((n.children ?? []) as Array<Node>).reduce<Node | null>(
                (hit, c) => hit ?? (typeof c === "object" && c ? find(c) : null),
                null,
              );
        const hit = find(screen.getByTestId("budget-entry-sheet") as unknown as Node);
        if (!hit) {
          throw new Error("no scroll view in the sheet");
        }
        return hit;
      };
      const below = () =>
        (
          StyleSheet.flatten(scroller().props.contentContainerStyle as never) as {
            paddingBottom: number;
          }
        ).paddingBottom;
      expect(scroller().props.keyboardShouldPersistTaps).toBe("handled");
      const closed = below();
      const show = listeners.get("keyboardWillShow") ?? listeners.get("keyboardDidShow");
      await act(async () => show?.({ endCoordinates: { height: 336 } }));
      // A 336 point keyboard: 336 more points below the buttons, so Save scrolls above it.
      expect(below()).toBe(closed + 336);
      const hide = listeners.get("keyboardWillHide") ?? listeners.get("keyboardDidHide");
      await act(async () => hide?.({}));
      expect(below()).toBe(closed);
    });

    it("every scroll view around the add-entry sheet persists taps while the keyboard is open", async () => {
      await budget(fakeApi(routes(renterHousehold())));
      await screen.findByLabelText(HERO);
      const u = user();
      await u.press(screen.getByRole("button", { name: "Edit budget" }));
      await u.press(screen.getByRole("button", { name: "Add to expenses" }));
      type Node = { type?: unknown; props: Record<string, unknown>; children?: Array<unknown> };
      const scrollers: Array<Node> = [];
      const collect = (n: Node) => {
        if (n.type === "RCTScrollView") {
          scrollers.push(n);
        }
        for (const c of n.children ?? []) {
          if (typeof c === "object" && c !== null) {
            collect(c as Node);
          }
        }
      };
      collect(screen.toJSON() as unknown as Node);
      expect(scrollers.length).toBeGreaterThanOrEqual(2);
      for (const scroller of scrollers) {
        expect(scroller.props.keyboardShouldPersistTaps).toBe("handled");
      }
    });

    it("a failed add says so and keeps the form", async () => {
      const h = renterHousehold();
      await budget(fakeApi(routes(h, { "POST /budget-entries": () => fail("server", 500) })));
      await screen.findByLabelText(HERO);
      const u = user();
      await u.press(screen.getByRole("button", { name: "Edit budget" }));
      await u.press(screen.getByRole("button", { name: "Add income" }));
      await u.type(screen.getByLabelText(/^Name/), "Child Benefit");
      await u.type(screen.getByLabelText(/^Amount/), "100");
      await u.press(screen.getByRole("button", { name: "Save" }));
      await settle();
      expect(
        screen.getByText("We could not add that entry. Nothing has changed. Try again."),
      ).toBeOnTheScreen();
      expect(screen.getByLabelText(/^Name/).props.value).toBe("Child Benefit");
      // The next try clears that banner, so it never sits beside a field's own error.
      await u.clear(screen.getByLabelText(/^Name/));
      await u.press(screen.getByRole("button", { name: "Save" }));
      expect(screen.getByText("Enter a name")).toBeOnTheScreen();
      expect(
        screen.queryByText("We could not add that entry. Nothing has changed. Try again."),
      ).toBeNull();
    });

    it("an add tried again unchanged keeps its key; changed, it is a new add with a new key", async () => {
      const h = renterHousehold();
      const api = fakeApi(routes(h, { "POST /budget-entries": () => fail("server", 500) }));
      await budget(api);
      await screen.findByLabelText(HERO);
      const u = user();
      await u.press(screen.getByRole("button", { name: "Edit budget" }));
      await u.press(screen.getByRole("button", { name: "Add income" }));
      await u.type(screen.getByLabelText(/^Name/), "Child Benefit");
      await u.type(screen.getByLabelText(/^Amount/), "100");
      const save = async () => {
        await u.press(screen.getByRole("button", { name: "Save" }));
        await settle();
      };
      await save();
      await save();
      await u.clear(screen.getByLabelText(/^Amount/));
      await u.type(screen.getByLabelText(/^Amount/), "110");
      await save();
      const keys = api.calls.filter((c) => c.method === "POST").map((c) => c.idempotencyKey);
      expect(keys).toHaveLength(3);
      // A timed-out add that landed is not made twice; a changed one is never refused as reused.
      expect(keys[1]).toBe(keys[0]);
      expect(keys[2]).not.toBe(keys[0]);
    });

    it("sends only the payment date picked, and lists what comes out when", async () => {
      const h = dated({});
      const energy = h.budgetEntries.find((r) => r.name === "Energy");
      const patch = jest.fn((body: unknown) => answered(energy, body));
      await budget(fakeApi(routes(h, { [`PATCH /budget-entries/${energy?.id}`]: patch })));
      await screen.findByTestId("budget-hero");
      expect(screen.queryByTestId("budget-payments")).toBeNull();
      await openEntry(/^Energy, /);
      await user().press(screen.getByTestId("budget-entry-form-payment-day"));
      await user().press(screen.getByRole("radio", { name: "Comes out on the 14th" }));
      await press("Save");
      await settle();
      expect(patch.mock.calls[0]?.[0]).toMatchObject({ paymentDay: 14 });
      expect(patch.mock.calls[0]?.[0]).not.toHaveProperty("amount");
      await press("Finish editing");
      expect(await screen.findByTestId("budget-payments")).toHaveTextContent(/14th/);
    });

    describe("yearly and one-off bills", () => {
      const open = { "GET /features": () => ({ features: ["budget", "yearlyBills"] }) };

      it("lists a yearly bill with no month, opens it, and sends only the months picked", async () => {
        const h = dated({ Energy: { frequency: "annual", amount: 960 } });
        const energy = h.budgetEntries.find((r) => r.name === "Energy");
        const patch = jest.fn((body: unknown) => answered(energy, body));
        await budget(
          fakeApi(routes(h, { ...open, [`PATCH /budget-entries/${energy?.id}`]: patch })),
        );
        await user().press(await screen.findByRole("button", { name: "Add months, Energy" }));
        expect(await screen.findByTestId("budget-entry-sheet")).toBeOnTheScreen();
        await user().press(screen.getByRole("checkbox", { name: "Paid in March" }));
        await press("Save");
        await settle();
        const body = patch.mock.calls[0]?.[0];
        expect(body).toMatchObject({ dueMonths: [3] });
        expect(body).not.toHaveProperty("oneOff");
        expect(body).not.toHaveProperty("amount");
        expect(await screen.findByLabelText("Energy, £960, March 2027")).toBeOnTheScreen();
      });

      it("turns a one-off back into a monthly entry", async () => {
        const h = dated({
          Energy: {
            frequency: "annual",
            amount: 600,
            oneOff: true,
            startMonth: "2026-11",
            endMonth: "2027-04",
          },
        });
        const energy = h.budgetEntries.find((r) => r.name === "Energy");
        const patch = jest.fn((body: unknown) => answered(energy, body));
        await budget(
          fakeApi(routes(h, { ...open, [`PATCH /budget-entries/${energy?.id}`]: patch })),
        );
        await screen.findByTestId("budget-hero");
        await openEntry(/^Energy, £600 once, Set aside from November 2026. Due April 2027./);
        await user().press(screen.getByRole("radio", { name: "Monthly" }));
        await press("Save");
        await settle();
        expect(patch.mock.calls[0]?.[0]).toMatchObject({
          frequency: "monthly",
          oneOff: false,
          startMonth: null,
          endMonth: null,
        });
      });

      it("with the area closed and nothing saved, shows no card", async () => {
        const h = dated({ Energy: { frequency: "annual", amount: 960 } });
        await budget(fakeApi(routes(h, { "GET /features": () => ({ features: ["budget"] }) })));
        await screen.findByTestId("budget-hero");
        expect(screen.queryByTestId("budget-bills")).toBeNull();
      });
    });

    describe("entries with dates", () => {
      it("counts this month's entries, lists the others apart, and edits them all", async () => {
        const h = dated({
          Travel: { startMonth: "2027-02" },
          Subscriptions: { endMonth: "2026-09" },
          Energy: { amountChanges: [{ month: "2027-01", amount: 95 }] },
        });
        await budget(fakeApi(routes(h)));
        // 125 left over with every entry; 120 and 25 are not counted this month.
        expect(await screen.findByLabelText(/^Left over, £270$/)).toBeOnTheScreen();
        expect(screen.getByLabelText("Energy, £80 to £95 a month")).toBeOnTheScreen();
        // 270 less 15 from January, then less 120.
        expect(screen.getByLabelText("Left over that month, £255")).toBeOnTheScreen();
        expect(screen.getByLabelText("Left over that month, £135")).toBeOnTheScreen();
        await press("Coming up");
        expect(screen.getByLabelText("Travel, £120, Starts February 2027.")).toBeOnTheScreen();
        await press("Edit budget");
        expect(
          screen.getByRole("button", { name: "Travel, £120 a month, Starts February 2027." }),
        ).toBeOnTheScreen();
        expect(
          screen.getByRole("button", { name: "Subscriptions, £25 a month, Ended September 2026." }),
        ).toBeOnTheScreen();
      });

      it("a link to another page closes the form from its dates step, not back to the form", async () => {
        await budget(fakeApi(routes(renterHousehold())));
        await screen.findByLabelText(HERO);
        await openEntry(/^Rent, £950 a month/);
        await press("Add dates");
        await act(async () => void closeOpenSheets());
        expect(screen.queryByTestId("budget-entry-sheet")).toBeNull();
      });

      it("sets dates on an entry and sends them with it", async () => {
        const h = renterHousehold();
        const rent = h.budgetEntries.find((r) => r.name === "Rent");
        const patch = jest.fn((body: unknown) => answered(rent, body));
        await budget(fakeApi(routes(h, { [`PATCH /budget-entries/${rent?.id}`]: patch })));
        await screen.findByLabelText(HERO);
        await openEntry(/^Rent, £950 a month/);
        await press("Add dates");
        await pick("end-month", "August");
        await press("Use these dates");
        expect(screen.getByText("Ends August 2027.")).toBeOnTheScreen();
        await press("Save");
        await settle();
        const body = patch.mock.calls[0]?.[0];
        expect(body).toMatchObject({ endMonth: "2027-08" });
        // What was not changed here is not sent, so another device's are never written over.
        expect(body).not.toHaveProperty("amount");
        expect(body).not.toHaveProperty("startMonth");
        expect(body).not.toHaveProperty("amountChanges");
      });

      it("saved again after another device took the dates out, keeps that device's amount", async () => {
        const h = dated({ Rent: { amountChanges: [{ month: "2026-10", amount: 1000 }] } });
        const rent = h.budgetEntries.find((r) => r.name === "Rent");
        const elsewhere = {
          amount: 1000,
          amountChanges: [],
          updatedAt: "2026-11-21T10:00:00.000Z",
        };
        let changed = false;
        const patch = jest.fn((body: unknown) => {
          if (changed) {
            return answered(rent, body, elsewhere);
          }
          changed = true;
          return fail("client", 412);
        });
        await budget(
          fakeApi(
            routes(h, {
              [`PATCH /budget-entries/${rent?.id}`]: patch,
              "GET /budget-entries": () =>
                h.budgetEntries.map((r) => (changed && r === rent ? { ...r, ...elsewhere } : r)),
            }),
          ),
        );
        await screen.findByTestId("budget-hero");
        await openEntry(/^Rent, £1,000 a month/);
        await user().type(screen.getByLabelText(/^Name/), " and parking");
        await press("Save");
        await settle();
        await press("Save");
        await settle();
        const again = patch.mock.calls[1]?.[0];
        expect(again).toMatchObject({ name: "Rent and parking" });
        expect(again).not.toHaveProperty("amount");
        expect(again).not.toHaveProperty("amountChanges");
      });

      it("Back in the dates returns to the entry, then closes the sheet", async () => {
        await budget(fakeApi(routes(renterHousehold())));
        await screen.findByLabelText(HERO);
        await openEntry(/^Rent, £950 a month/);
        await press("Add dates");
        await phoneBack();
        expect(screen.queryByTestId("budget-entry-form-dates-form")).toBeNull();
        expect(screen.getByLabelText(/^Amount/)).toBeOnTheScreen();
        await phoneBack();
        expect(screen.queryByTestId("budget-entry-sheet")).toBeNull();
      });

      it("dates given up leave the entry unchanged; dates used count as a change to it", async () => {
        await budget(fakeApi(routes(renterHousehold())));
        await screen.findByLabelText(HERO);
        await openEntry(/^Rent, £950 a month/);
        const os = jest.replaceProperty(Platform, "OS", "android");
        await androidTap("Add dates");
        await androidTap("Add a change");
        await phoneBack();
        await androidTap("Discard");
        await phoneBack();
        expect(screen.queryByText("Discard your changes?")).toBeNull();
        expect(screen.queryByTestId("budget-entry-sheet")).toBeNull();
        await androidTap(/^Rent, £950 a month/);
        await androidTap("Add dates");
        await androidTap("Use these dates");
        await phoneBack();
        expect(screen.queryByText("Discard your changes?")).toBeOnTheScreen();
        os.restore();
      });

      it("dates used on a linked line, and a suggested category, count as changes too", async () => {
        const h = renterHousehold(
          RENTER_BUDGET.map((row) =>
            row.name === "Rent" ? { ...row, amount: 0, linkKind: "housing" as const } : row,
          ),
        );
        await budget(fakeApi(routes(h)));
        await screen.findByTestId("budget-hero");
        await openEntry(/^Rent, £950 a month/);
        const os = jest.replaceProperty(Platform, "OS", "android");
        await androidTap("Add dates");
        await androidTap("Use these dates");
        await phoneBack();
        expect(screen.queryByText("Discard your changes?")).toBeOnTheScreen();
        await androidTap("Discard");
        expect(screen.queryByTestId("budget-entry-sheet")).toBeNull();
        await androidTap("Add category");
        await androidTap("Holidays");
        await phoneBack();
        expect(screen.queryByText("Discard your changes?")).toBeOnTheScreen();
        os.restore();
      });

      it("Back asks before a typed amount is thrown away, and saves nothing", async () => {
        const api = fakeApi(routes(renterHousehold()));
        await budget(api);
        await screen.findByLabelText(HERO);
        await openEntry(/^Rent, £950 a month/);
        const os = jest.replaceProperty(Platform, "OS", "android");
        await fireEvent.changeText(screen.getByLabelText(/^Name/), "Rent and parking");
        await phoneBack();
        await fireEvent.press(screen.getByRole("button", { name: "Keep editing" }));
        expect(screen.getByLabelText(/^Name/)).toHaveProp("value", "Rent and parking");
        await phoneBack();
        await fireEvent.press(screen.getByRole("button", { name: "Discard" }));
        os.restore();
        expect(screen.queryByTestId("budget-entry-sheet")).toBeNull();
        expect(api.calls.filter((c) => c.method !== "GET")).toEqual([]);
        await user().press(screen.getByRole("button", { name: /^Rent, £950 a month/ }));
        expect(screen.getByLabelText(/^Name/)).toHaveProp("value", "Rent");
      });

      it("a joint entry's later amounts are whole in the editor and the person's share outside it", async () => {
        const h = dated({ Energy: { amountChanges: [{ month: "2027-01", amount: 100 }] } });
        await budget(
          fakeApi(routes({ ...h, budgetEntries: withJoint(h.budgetEntries, "Energy") })),
        );
        await screen.findByTestId("budget-hero");
        await press(/^Bills/);
        expect(screen.getByText("£50 a month from January 2027.")).toBeOnTheScreen();
        await press("Edit budget");
        expect(
          screen.getByRole("button", {
            name: /^Energy, £80 a month, Joint, 50%\. £100 a month from January 2027\./,
          }),
        ).toBeOnTheScreen();
      });

      it("moves on to the new month when the app comes back in it", async () => {
        let clock = NOW();
        await budget(
          fakeApi(routes(dated({ Travel: { startMonth: "2026-12" } }))),
          () => new Date(clock),
        );
        expect(await screen.findByLabelText(/^Left over, £245$/)).toBeOnTheScreen();
        clock = new Date("2026-12-01T09:00:00Z");
        // React Native's own jest setup makes this a mock: every listener hears the change.
        await act(async () => {
          for (const [, listener] of jest.mocked(AppState.addEventListener).mock.calls) {
            listener("active");
          }
        });
        expect(screen.getByLabelText(HERO)).toBeOnTheScreen();
      });

      it("shows and saves the amount in force, leaving the one before it", async () => {
        const h = dated({ Rent: { amountChanges: [{ month: "2026-10", amount: 1000 }] } });
        const rent = h.budgetEntries.find((r) => r.name === "Rent");
        const patch = jest.fn((body: unknown) => answered(rent, body));
        await budget(fakeApi(routes(h, { [`PATCH /budget-entries/${rent?.id}`]: patch })));
        await screen.findByTestId("budget-hero");
        await openEntry(/^Rent, £1,000 a month/);
        const amount = screen.getByLabelText(/^Amount/);
        await user().clear(amount);
        await user().type(amount, "1010");
        await press("Save");
        await settle();
        const body = patch.mock.calls[0]?.[0];
        expect(body).toMatchObject({ amountChanges: [{ month: "2026-10", amount: 1010 }] });
        expect(body).not.toHaveProperty("amount");
      });

      it("with the area closed, offers no new dates but shows and removes saved ones", async () => {
        const h = dated({ Rent: { endMonth: "2027-08" } });
        const rent = h.budgetEntries.find((r) => r.name === "Rent");
        const patch = jest.fn((body: unknown) => answered(rent, body));
        await budget(
          fakeApi(
            routes(h, {
              "GET /features": () => ({ features: ["budget"] }),
              [`PATCH /budget-entries/${rent?.id}`]: patch,
            }),
          ),
        );
        await screen.findByLabelText(HERO);
        await openEntry(/^Energy, /);
        expect(screen.queryByRole("button", { name: "Add dates" })).toBeNull();
        await press("Cancel");
        await press(/^Rent, /);
        await press("Remove dates");
        await press("Save");
        await settle();
        expect(patch.mock.calls[0]?.[0]).toMatchObject({ endMonth: null });
      });

      it("keeps the saved take-home beside a one-off that becomes regular income", async () => {
        const spending = RENTER_BUDGET.filter((row) => !row.isIncome);
        const bonus = { name: "Bonus", category: "income", amount: 600, isIncome: true };
        const h = renterHousehold([...spending, bonus]);
        const once = {
          frequency: "annual" as const,
          oneOff: true,
          startMonth: "2030-01",
          endMonth: "2030-01",
        };
        const budgetEntries = h.budgetEntries.map((row) =>
          row.name === "Bonus" ? { ...row, ...once } : row,
        );
        const saved = budgetEntries.find((row) => row.name === "Bonus");
        const post = jest.fn((body: unknown) => answered(h.budgetEntries[0], body));
        const patch = jest.fn((body: unknown) => answered(saved, body));
        await budget(
          fakeApi(
            routes(
              { ...h, budgetEntries },
              { "POST /budget-entries": post, [`PATCH /budget-entries/${saved?.id}`]: patch },
            ),
          ),
        );
        await screen.findByTestId("budget-hero");
        await openEntry(/^Bonus, /);
        await user().press(screen.getByRole("radio", { name: "Monthly" }));
        await press("Save");
        await settle();
        expect(post.mock.calls.map(([body]) => bodyField(body, "linkKind"))).toEqual(["take_home"]);
        expect(patch.mock.calls[0]?.[0]).toMatchObject({
          frequency: "monthly",
          oneOff: false,
          startMonth: null,
          endMonth: null,
        });
      });

      it("sends the start chosen for a one-off that becomes regular, even the month it had", async () => {
        const h = renterHousehold([
          ...RENTER_BUDGET,
          { name: "Boiler", category: "expenses", amount: 600 },
        ]);
        const once = {
          frequency: "annual" as const,
          oneOff: true,
          startMonth: "2027-01",
          endMonth: "2027-08",
        };
        const budgetEntries = h.budgetEntries.map((row) =>
          row.name === "Boiler" ? { ...row, ...once } : row,
        );
        const saved = budgetEntries.find((row) => row.name === "Boiler");
        const patch = jest.fn((body: unknown) => answered(saved, body));
        await budget(
          fakeApi(
            routes({ ...h, budgetEntries }, { [`PATCH /budget-entries/${saved?.id}`]: patch }),
          ),
        );
        await screen.findByTestId("budget-hero");
        await openEntry(/^Boiler, /);
        await user().press(screen.getByRole("radio", { name: "Monthly" }));
        await press("Add dates");
        await pick("start-month", "January");
        await press("Use these dates");
        await press("Save");
        await settle();
        expect(patch.mock.calls[0]?.[0]).toMatchObject({
          oneOff: false,
          startMonth: "2027-01",
          endMonth: null,
        });
      });

      it("adding income keeps the saved take-home beside it; income that starts later does not", async () => {
        const h = renterHousehold(RENTER_BUDGET.filter((row) => !row.isIncome));
        let added = 0;
        const post = jest.fn((body: unknown) => {
          added += 1;
          return answered(h.budgetEntries[0], body, {
            id: `6f1c2a8e-0000-4000-8000-${String(added).padStart(12, "0")}`,
          });
        });
        await budget(fakeApi(routes(h, { "POST /budget-entries": post })));
        await screen.findByTestId("budget-hero");
        await press("Edit budget");
        await addIncome("New job", async () => {
          await press("Add dates");
          await pick("start-month", "March");
          await press("Use these dates");
        });
        expect(post.mock.calls.map(([body]) => bodyField(body, "name"))).toEqual(["New job"]);
        await addIncome("Child Benefit");
        expect(post.mock.calls.slice(1).map(([body]) => body)).toEqual([
          expect.objectContaining({ linkKind: "take_home", amount: 0, endMonth: "2027-02" }),
          expect.objectContaining({ name: "Child Benefit", amount: 100 }),
        ]);
      });
    });
  });

  it("a mortgage holder's housing row opens the app's Mortgage screen, not the website", async () => {
    const h = renterHousehold();
    const owner = { ...h, profile: { ...h.profile, housingStatus: "mortgage" as const } };
    const { onOpenMortgage } = await budget(fakeApi(routes(owner)));
    await screen.findByLabelText(HERO);
    const opened = jest.mocked(Linking.openURL).mock.calls.length;
    await user().press(screen.getByTestId("budget-categories-housing"));
    expect(onOpenMortgage).toHaveBeenCalledTimes(1);
    // No website opened by the press (the spy keeps earlier tests' calls).
    expect(jest.mocked(Linking.openURL).mock.calls.slice(opened)).toEqual([]);
  });

  it("View your savings accounts opens the Accounts tab", async () => {
    const { onOpenAccounts } = await budget(fakeApi(routes(renterHousehold())));
    await screen.findByLabelText(HERO);
    await user().press(screen.getByTestId("breathing-room-working-trigger"));
    await user().press(screen.getByRole("link", { name: "View your savings accounts" }));
    expect(onOpenAccounts).toHaveBeenCalledTimes(1);
  });

  describe("How long your money lasts (collapsible sections, choices B and C)", () => {
    it("starts closed to a summary with the saved figure; the runway what-if is inside", async () => {
      await budget(fakeApi(routes(renterHousehold())));
      await screen.findByLabelText(HERO);
      const toggle = screen.getByRole("button", { name: MONEY_LASTS });
      expect(toggle.props.accessibilityState).toMatchObject({ expanded: false });
      expect(toggle.props.accessibilityHint).toMatch(/^Breathing room: about [\d.]+ months?\.$/);
      expect(
        screen.queryByRole("button", { name: "Show estimate: redundancy pay, a spending cut" }),
      ).toBeNull();
      await openMoneyLasts();
      expect(
        screen.getByRole("button", { name: MONEY_LASTS }).props.accessibilityState,
      ).toMatchObject({ expanded: true });
      expect(
        screen.getByRole("button", { name: "Show estimate: redundancy pay, a spending cut" }),
      ).toBeOnTheScreen();
    });

    it("is remembered on this phone: opened once, it opens on the next visit; closed again, it stays closed", async () => {
      const sections = memorySectionOpenStore();
      const first = await budget(fakeApi(routes(renterHousehold())), NOW, {}, sections);
      await screen.findByLabelText(HERO);
      await openMoneyLasts();
      expect(sections.read("budget.money-lasts")).toBe(true);
      await first.unmount();
      const second = await budget(fakeApi(routes(renterHousehold())), NOW, {}, sections);
      await screen.findByLabelText(HERO);
      expect(
        screen.getByRole("button", { name: MONEY_LASTS }).props.accessibilityState,
      ).toMatchObject({ expanded: true });
      await openMoneyLasts();
      expect(sections.read("budget.money-lasts")).toBeUndefined();
      await second.unmount();
      await budget(fakeApi(routes(renterHousehold())), NOW, {}, sections);
      await screen.findByLabelText(HERO);
      expect(
        screen.getByRole("button", { name: MONEY_LASTS }).props.accessibilityState,
      ).toMatchObject({ expanded: false });
    });
  });

  describe("the person's own Breathing room target", () => {
    /** The renter's £125 and the £60 taken out of the budget. */
    const LEFT = /^Left over, £185$/;

    it("measures it against breathing room's own figures and saves the months typed", async () => {
      const h = renterWithTarget(4);
      const patch = jest.fn((body: unknown) => answered(h.profile, body));
      await budget(fakeApi(routes(h, { "PATCH /user-profile": patch })));
      await screen.findByLabelText(LEFT);
      expect(screen.getByRole("button", { name: MONEY_LASTS }).props.accessibilityHint).toMatch(
        / Your target: 4 months\.$/,
      );
      await openMoneyLasts();
      // Essentials: 950 + 115 + 80 + 40 + 250 + 120 + the card's 60 = £1,615.
      // 4 x £1,615 = £6,460 beside the £1,300 and £3,200: £4,500. £6,460 - £4,500 = £1,960.
      expect(screen.getByText("£4,500 of £6,460")).toBeOnTheScreen();
      expect(
        screen.getByText("That is £1,960 more than the money you have to draw on now."),
      ).toBeOnTheScreen();
      await user().press(screen.getByRole("button", { name: "Change target" }));
      await fireEvent.changeText(screen.getByTestId("breathing-room-target-months"), "2");
      await user().press(screen.getByRole("button", { name: "Save target" }));
      await settle();
      expect(patch.mock.calls.map(([body]) => body)).toEqual([{ breathingRoomTargetMonths: 2 }]);
    });

    it("shows nothing of it while the area is off, saved or not", async () => {
      await budget(
        fakeApi(routes(renterWithTarget(4), { "GET /features": () => ({ features: ["budget"] }) })),
      );
      await screen.findByLabelText(LEFT);
      expect(
        screen.getByRole("button", { name: MONEY_LASTS }).props.accessibilityHint,
      ).not.toContain("target");
      await openMoneyLasts();
      expect(screen.queryByTestId("breathing-room-target")).toBeNull();
    });
  });

  it("a household with no profile facts still shows the budget's own figures", async () => {
    // The canned household: no salary, no housing details; the renter's typed rows.
    const h = household(undefined, undefined, [
      { name: "Salary after tax", category: "income", amount: 2085, isIncome: true },
      { name: "Rent", category: "housing", amount: 950, isEssential: true },
    ]);
    await budget(fakeApi(routes(h)));
    // 2,085 - 950 = 1,135.
    expect(await screen.findByLabelText(/^Left over, £1,135$/)).toBeOnTheScreen();
    expect(RENTER_FACTS.monthlyTakeHome).toBe(2085);
  });

  describe("on a tablet (tablet plan, piece 3)", () => {
    it("from 840 the runway splits; under it, one column", async () => {
      await budget(fakeApi(routes(renterHousehold())));
      await screen.findByLabelText(HERO);
      await openMoneyLasts();
      await openRunway();
      await layOutScreen("budget", 839);
      expect(flow("runway-split")).toBeUndefined();
      await layOutScreen("budget", 840);
      expect(flow("runway-split")).toBe("row");
      // The inputs on the left, the outcome and the figures under it on the right.
      expect(
        within(screen.getByTestId("runway-split-controls")).getByTestId("runway-lump"),
      ).toBeOnTheScreen();
      expect(
        within(screen.getByTestId("runway-split-results")).getByTestId("runway-outcome"),
      ).toBeOnTheScreen();
    });

    it("keeps typed what-if figures as the tablet turns across 840", async () => {
      await budget(fakeApi(routes(renterHousehold())));
      await screen.findByLabelText(HERO);
      await layOutScreen("budget", 839);
      await openMoneyLasts();
      await openRunway();
      const lump = screen.getByTestId("runway-lump");
      await fireEvent.changeText(lump, "5000");
      await settle();
      const outcome = screen.getByTestId("runway-outcome").props.children;
      await layOutScreen("budget", 840);
      expect(flow("runway-split")).toBe("row");
      expect(screen.getByTestId("runway-lump")).toBe(lump);
      expect(lump).toHaveDisplayValue("5000");
      expect(screen.getByTestId("runway-outcome").props.children).toBe(outcome);
      await layOutScreen("budget", 839);
      expect(screen.getByTestId("runway-lump")).toBe(lump);
      expect(lump).toHaveDisplayValue("5000");
    });
  });
});

/** The bodies a write was sent, in order. */
const sentTo = (api: Api, method: string, path: string) =>
  api.calls.filter((c) => c.method === method && c.path === path).map((c) => c.body);

/** The household, with each entry and the profile answering a change as the server does. */
function editable(h: ReturnType<typeof renterHousehold>, over: Parameters<typeof routes>[1] = {}) {
  let profile: object = h.profile;
  return fakeApi(
    routes(h, {
      "GET /user-profile": () => profile,
      "PATCH /user-profile": (body: unknown) => {
        profile = answered(profile, body);
        return profile;
      },
      ...Object.fromEntries(
        h.budgetEntries.map((row) => [
          `PATCH /budget-entries/${row.id}`,
          (body: unknown) => answered(row, body),
        ]),
      ),
      ...over,
    }),
  );
}
const entryPath = (h: ReturnType<typeof renterHousehold>, name: string) =>
  `/budget-entries/${h.budgetEntries.find((row) => row.name === name)?.id}`;
/** What the closed "How long your money lasts" says. */
const summary = () =>
  stringProp(
    screen.getByRole("button", { name: MONEY_LASTS, includeHiddenElements: true }),
    "accessibilityHint",
  );
const withProfile = (profile: object) => {
  const h = renterHousehold();
  return { ...h, profile: { ...h.profile, ...profile } };
};

/** A rent of the person's own, linked to the £950 in the housing details, with partner sharing on. */
const ownRent = () => {
  const h = renterHousehold(
    RENTER_BUDGET.map((row) =>
      row.name === "Rent" ? { ...row, amount: 0, linkKind: "housing" as const } : row,
    ),
  );
  return { ...h, profile: { ...h.profile, partnerMode: true } };
};
async function saveRent(amount: string, share: string) {
  await user().clear(screen.getByTestId("linked-entry-form-amount"));
  await user().type(screen.getByTestId("linked-entry-form-amount"), amount);
  await user().clear(screen.getByTestId("linked-entry-form-ownership-share"));
  await user().type(screen.getByTestId("linked-entry-form-ownership-share"), share);
  await press("Save");
  await settle();
}

describe("Budget changes that were only on the website (Marc, 24 Dec 2026)", () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });
  afterEach(async () => {
    await cleanup();
    jest.runOnlyPendingTimers();
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("adds a saved figure the budget lacks as a line linked to it", async () => {
    const h = renterHousehold();
    const post = jest.fn((body: unknown) =>
      answered(h.budgetEntries[0], body, { id: "6f1c2a8e-0000-4000-8000-000000000001" }),
    );
    await budget(editable(h, { "POST /budget-entries": post }));
    await user().press(await screen.findByTestId("budget-link-notice-add-housing"));
    await settle();
    expect(post).toHaveBeenCalledTimes(1);
    expect(post).toHaveBeenCalledWith(
      expect.objectContaining({ category: "housing", amount: 0, linkKind: "housing" }),
    );
    expect(screen.getByTestId("budget-toast")).toHaveTextContent("Saved");
  });

  it("puts a saved figure in an entry's place, offered only while choosing one", async () => {
    const h = renterHousehold();
    const api = editable(h);
    await budget(api);
    await screen.findByTestId("budget-link-notice");
    await press("Edit budget");
    expect(screen.queryByRole("button", { name: /in place of Rent$/ })).toBeNull();
    await press("Finish editing");
    await user().press(screen.getByTestId("budget-link-notice-choose"));
    await press("Use your saved rent of £950 in place of Rent");
    await settle();
    expect(sentTo(api, "PATCH", entryPath(h, "Rent"))).toEqual([
      { amount: 0, linkKind: "housing" },
    ]);
  });

  it("links an entry to the account it matches, or keeps it as typed for this visit", async () => {
    const h = renterHousehold();
    const id = h.budgetEntries.find((row) => row.name === "Easy access savings")?.id;
    const account = h.accounts.find((a) => a.name === "Easy access savings")?.id;
    const api = editable(h);
    const { unmount } = await budget(api);
    await user().press(await screen.findByTestId(`account-link-${id}-link`));
    await settle();
    expect(sentTo(api, "PATCH", `/budget-entries/${id}`)).toEqual([
      { amount: 0, category: "savings", linkKind: "savings", linkAccountId: account },
    ]);
    await unmount();

    const again = editable(h);
    await budget(again);
    await user().press(await screen.findByTestId(`account-link-${id}-keep`));
    expect(screen.queryByTestId(`account-link-${id}-link`)).toBeNull();
    expect(again.calls.some((c) => c.method !== "GET")).toBe(false);
  });

  it("changes the share of a joint entry, and sends only the share", async () => {
    const base = renterHousehold();
    const h = { ...base, budgetEntries: withJoint(base.budgetEntries, "Groceries") };
    const api = editable(h);
    await budget(api);
    await screen.findByTestId("budget-hero");
    await openEntry(/^Groceries, £250 a month, Joint, 50%/);
    const share = screen.getByLabelText("Your share");
    await user().clear(share);
    await user().type(share, "40");
    await press("Save");
    await settle();
    expect(sentTo(api, "PATCH", entryPath(h, "Groceries"))).toEqual([
      {
        name: "Groceries",
        frequency: "monthly",
        category: "expenses",
        isEssential: true,
        ownership: "joint",
        sharePercent: 40,
      },
    ]);
  });

  it("asks whose a new entry is only with partner sharing on", async () => {
    const { unmount } = await budget(editable(renterHousehold()));
    await screen.findByTestId("budget-hero");
    await press("Edit budget");
    await press("Add to bills");
    expect(screen.queryByRole("radio", { name: "Joint" })).toBeNull();
    await unmount();
    await budget(editable(withProfile({ partnerMode: true })));
    await screen.findByTestId("budget-hero");
    await press("Edit budget");
    await press("Add to bills");
    expect(screen.getByRole("radio", { name: "Joint" })).toBeOnTheScreen();
  });

  it("turns a linked line into the person's own entry, starting from the figure shown", async () => {
    const h = linkedHousehold();
    const api = editable(h);
    await budget(api);
    await screen.findByLabelText(HERO);
    await openEntry(/^Credit card payment, £60 a month/);
    await press("Type my own figure");
    const amount = screen.getByLabelText(/^Amount/);
    expect(amount).toHaveDisplayValue("60");
    await user().clear(amount);
    await user().type(amount, "75");
    await press("Save");
    await settle();
    expect(sentTo(api, "PATCH", entryPath(h, "Credit card payment"))).toEqual([
      expect.objectContaining({ amount: 75, linkKind: null, linkAccountId: null }),
    ]);
  });

  it("a shared rent made the person's own, with partner sharing off, is not halved again", async () => {
    const base = renterHousehold(
      RENTER_BUDGET.map((row) =>
        row.name === "Rent" ? { ...row, amount: 0, linkKind: "housing" as const } : row,
      ),
    );
    const h = { ...base, budgetEntries: withJoint(base.budgetEntries, "Rent") };
    const api = editable(h);
    await budget(api);
    await screen.findByTestId("budget-hero");
    // Half of the £950 saved in the housing details.
    await openEntry(/^Rent, £475 a month/);
    await press("Type my own figure");
    await press("Save");
    await settle();
    expect(sentTo(api, "PATCH", entryPath(h, "Rent"))).toEqual([
      expect.objectContaining({
        amount: 475,
        linkKind: null,
        ownership: "sole",
        sharePercent: null,
      }),
    ]);
  });

  it("asks about the figure shown when a line made the person's own is deleted", async () => {
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    await budget(editable(linkedHousehold()));
    await screen.findByLabelText(HERO);
    await openEntry(/^Credit card payment, £60 a month/);
    await press("Type my own figure");
    await press("Delete entry");
    expect(alert.mock.calls.at(-1)?.[1]).toBe(
      "Credit card payment, £60 a month, will be deleted from your budget. This cannot be undone.",
    );
  });

  it("a share saved but not the rent says so, stays open, and can be put back", async () => {
    const h = ownRent();
    const api = editable(h, { "PATCH /user-profile": () => fail("server") });
    await budget(api);
    await screen.findByLabelText(HERO);
    await openEntry(/^Rent, £950 a month/);
    await user().press(screen.getByRole("radio", { name: "Joint" }));
    await saveRent("1000", "40");
    expect(screen.getByTestId("linked-entry-form-error")).toHaveTextContent(
      "Part of this was saved and part was not. Check what is shown, then try again.",
    );
    expect(screen.getByTestId("linked-entry-form-amount")).toHaveDisplayValue("1,000");
    await user().press(screen.getByRole("radio", { name: "Sole (yours only)" }));
    await press("Save");
    await settle();
    expect(sentTo(api, "PATCH", entryPath(h, "Rent"))).toEqual([
      { ownership: "joint", sharePercent: 40 },
      { ownership: "sole", sharePercent: null },
    ]);
  });

  it("a rent saved for its payment date is changed, not added again, when the amount failed", async () => {
    const h = renterHousehold(RENTER_BUDGET.filter((row) => row.name !== "Rent"));
    const added = { ...h.budgetEntries[0], id: "6f1c2a8e-0000-4000-8000-000000000001" };
    const api = editable(h, {
      "POST /budget-entries": (body: unknown) => answered(added, body),
      [`PATCH /budget-entries/${added.id}`]: (body: unknown) =>
        answered({ ...added, name: "Rent", linkKind: "housing" }, body),
      "PATCH /user-profile": () => fail("server"),
    });
    await budget(api);
    await screen.findByTestId("budget-hero");
    await openEntry(/^Rent, £950 a month/);
    await user().clear(screen.getByTestId("linked-entry-form-amount"));
    await user().type(screen.getByTestId("linked-entry-form-amount"), "1000");
    for (const day of ["Comes out on the 1st", "Comes out on the 2nd"]) {
      await user().press(screen.getByTestId("linked-entry-form-payment-day"));
      await user().press(screen.getByRole("radio", { name: day }));
      await press("Save");
      await settle();
    }
    expect(sentTo(api, "POST", "/budget-entries")).toEqual([
      expect.objectContaining({ name: "Rent", linkKind: "housing", paymentDay: 1 }),
    ]);
    expect(sentTo(api, "PATCH", `/budget-entries/${added.id}`)).toEqual([{ paymentDay: 2 }]);
    expect(sentTo(api, "PATCH", "/user-profile")).toEqual([
      { monthlyHousingCost: 1000 },
      { monthlyHousingCost: 1000 },
    ]);
  });

  it("a rent never sent, as the share failed first, is not put over another device's", async () => {
    const h = ownRent();
    const rent = h.budgetEntries.find((row) => row.name === "Rent");
    let tries = 0;
    const api = editable(h, {
      [`PATCH ${entryPath(h, "Rent")}`]: (body: unknown) =>
        ++tries === 1 ? fail("server") : answered(rent, body),
    });
    await budget(api);
    await screen.findByLabelText(HERO);
    await openEntry(/^Rent, £950 a month/);
    await user().press(screen.getByRole("radio", { name: "Joint" }));
    await saveRent("1000", "40");
    await saveRent("950", "40");
    expect(sentTo(api, "PATCH", entryPath(h, "Rent"))).toHaveLength(2);
    expect(sentTo(api, "PATCH", "/user-profile")).toEqual([]);
  });

  it.each([
    ["may have been stored: linked again", 500, [{ amount: 0, linkKind: "take_home" }]],
    ["was turned down for another device's: left alone", 412, []],
  ] as const)("pay typed back after a Save that %s", async (_case, status, putBack) => {
    const h = renterHousehold([
      { name: "Pay", category: "income", amount: 0, isIncome: true, linkKind: "take_home" },
    ]);
    const api = editable(
      { ...h, profile: { ...h.profile, country: "IE", monthlyTakeHome: 2085 } },
      {
        [`PATCH ${entryPath(h, "Pay")}`]: () => fail(status === 412 ? "client" : "server", status),
      },
    );
    await budget(api);
    await screen.findByTestId("budget-hero");
    await openEntry(/£2,085 a month/);
    for (const typed of ["2100", "2085"]) {
      await user().clear(screen.getByTestId("linked-entry-form-amount"));
      await user().type(screen.getByTestId("linked-entry-form-amount"), typed);
      await press("Save");
      await settle();
    }
    expect(sentTo(api, "PATCH", entryPath(h, "Pay"))).toEqual([
      { amount: 2100, frequency: "monthly", linkKind: null },
      ...putBack,
    ]);
  });

  it("an add that landed but was reported as failed is shown once when tried again", async () => {
    const h = renterHousehold();
    const salary = h.budgetEntries.find((row) => row.isIncome);
    const landed = {
      ...salary,
      id: "7d0f4c1e-3b52-4f0e-9a57-2f6f0d5c1a11",
      name: "Lodger rent",
      amount: 100,
    };
    let tries = 0;
    await budget(
      editable(h, {
        "POST /budget-entries": () => (++tries === 1 ? fail("server", 500) : landed),
        "GET /budget-entries": () => (tries > 0 ? [...h.budgetEntries, landed] : h.budgetEntries),
      }),
    );
    await screen.findByLabelText(HERO);
    await press("Edit budget");
    await addIncome("Lodger rent");
    await press("Save");
    await settle();
    expect(screen.getAllByRole("button", { name: /^Lodger rent, £100/ })).toHaveLength(1);
  });

  it("a shared rent shows the person's share, and the whole rent is changed under Housing", async () => {
    const h = ownRent();
    await budget(editable({ ...h, budgetEntries: withJoint(h.budgetEntries, "Rent") }));
    await screen.findByTestId("budget-hero");
    await openEntry(/^Rent, £475 a month/);
    expect(screen.queryByTestId("linked-entry-form-amount")).toBeNull();
    expect(screen.getByLabelText("Amount a month, £475")).toBeOnTheScreen();
    expect(screen.getByText(/use Edit your rent under Housing/)).toBeOnTheScreen();
    expect(screen.getByLabelText("Your share")).toHaveDisplayValue("50");
  });

  it("after a Save that failed, the amount the sheet opened with is sent when typed back", async () => {
    const api = editable(renterHousehold(), { "PATCH /user-profile": () => fail("server") });
    await budget(api);
    await screen.findByLabelText(HERO);
    await user().press(screen.getByTestId("budget-categories-housing"));
    await press("Edit your rent");
    for (const typed of ["980", "950"]) {
      await user().clear(screen.getByTestId("housing-form-amount"));
      await user().type(screen.getByTestId("housing-form-amount"), typed);
      await user().press(screen.getByTestId("housing-form-save"));
      await settle();
    }
    expect(sentTo(api, "PATCH", "/user-profile")).toEqual([
      { monthlyHousingCost: 980 },
      { monthlyHousingCost: 950 },
    ]);
  });

  it("a linked line saved unchanged sends nothing and closes", async () => {
    const h = renterHousehold(
      RENTER_BUDGET.map((row) =>
        row.name === "Rent" ? { ...row, amount: 0, linkKind: "housing" as const } : row,
      ),
    );
    const api = editable(h);
    await budget(api);
    await screen.findByLabelText(HERO);
    await openEntry(/^Rent, £950 a month/);
    await press("Save");
    await settle();
    expect(screen.queryByTestId("budget-entry-sheet")).toBeNull();
    expect(api.calls.some((c) => c.method !== "GET")).toBe(false);
  });

  it("Edit your rent under Housing saves the housing details", async () => {
    const api = editable(renterHousehold());
    await budget(api);
    await screen.findByLabelText(HERO);
    await user().press(screen.getByTestId("budget-categories-housing"));
    await press("Edit your rent");
    await user().press(screen.getByTestId("housing-form-save"));
    await settle();
    expect(sentTo(api, "PATCH", "/user-profile")).toEqual([]);
    expect(screen.queryByTestId("housing-form")).toBeNull();
    await press("Edit your rent");
    const amount = screen.getByTestId("housing-form-amount");
    await user().clear(amount);
    await user().type(amount, "980");
    await user().press(screen.getByTestId("housing-form-save"));
    await settle();
    expect(sentTo(api, "PATCH", "/user-profile")).toEqual([{ monthlyHousingCost: 980 }]);
  });

  it("adds a category of the person's own, and removes it while it is empty", async () => {
    const api = editable(withProfile({ customBudgetCategories: ["pets"] }));
    await budget(api);
    await screen.findByLabelText(HERO);
    await press("Edit budget");
    await press("Add category");
    await user().type(screen.getByTestId("add-category-name"), "Garden");
    await user().press(screen.getByTestId("add-category-save"));
    await settle();
    await press("Remove pets");
    await settle();
    expect(sentTo(api, "PATCH", "/user-profile")).toEqual([
      { customBudgetCategories: ["pets", "garden"] },
      { customBudgetCategories: ["garden"] },
    ]);
  });

  it("a category that is not saved says so and keeps the form", async () => {
    await budget(editable(renterHousehold(), { "PATCH /user-profile": () => fail("server") }));
    await screen.findByLabelText(HERO);
    await press("Edit budget");
    await press("Add category");
    await user().type(screen.getByTestId("add-category-name"), "Garden");
    await user().press(screen.getByTestId("add-category-save"));
    await settle();
    expect(screen.getByTestId("add-category-error")).toHaveTextContent(
      "We could not add that category. Nothing has changed. Try again.",
    );
    expect(screen.getByTestId("add-category-name")).toHaveDisplayValue("Garden");
  });

  it("changes what Breathing room counts, each change saved at once and the figure following", async () => {
    const h = renterHousehold();
    const current = h.accounts.find((a) => a.name === "Current account")?.id;
    const salary = h.budgetEntries.find((row) => row.name === "Salary after tax")?.id;
    const api = editable(h);
    await budget(api);
    await screen.findByLabelText(HERO);
    const before = summary();
    await press("Edit breathing room");
    await user().press(screen.getByRole("switch", { name: "Eating out" }));
    await settle();
    expect(sentTo(api, "PATCH", entryPath(h, "Eating out"))).toEqual([{ isEssential: true }]);
    await user().press(screen.getByTestId(`breathing-room-choices-account-${current}`));
    await settle();
    await user().press(screen.getByTestId(`breathing-room-choices-income-${salary}`));
    await settle();
    expect(sentTo(api, "PATCH", "/user-profile")).toEqual([
      { breathingRoomExcludedAccountIds: [current] },
      { breathingRoomKeptIncomeIds: [salary] },
    ]);
    await press("Done");
    expect(screen.queryByTestId("breathing-room-choices")).toBeNull();
    expect(summary()).not.toBe(before);
  });

  it("with income kept, the estimate says what is drawn from savings", async () => {
    const base = renterHousehold([
      ...RENTER_BUDGET,
      { name: "Child Benefit", category: "income", amount: 115, isIncome: true },
    ]);
    const benefit = base.budgetEntries.find((row) => row.name === "Child Benefit")?.id ?? "";
    const h = { ...base, profile: { ...base.profile, breathingRoomKeptIncomeIds: [benefit] } };
    await budget(editable(h));
    await screen.findByTestId("budget-hero");
    await openMoneyLasts();
    await openRunway();
    expect(screen.getByText("Drawn from savings a month")).toBeOnTheScreen();
    // Essentials of £1,615 less the £115 kept.
    expect(screen.getByTestId("runway-monthly")).toHaveTextContent("£1,500");
  });

  it("a link to Breathing room opens it, brings it into view and is taken once", async () => {
    const onShown = jest.fn();
    await budget(editable(renterHousehold()), NOW, { showRequest: "breathing-room", onShown });
    await screen.findByLabelText(HERO);
    expect(screen.getByLabelText(/^Breathing room, /)).toBeOnTheScreen();
    expect(onShown).not.toHaveBeenCalled();
    await fireEvent(screen.getByTestId("budget-shown-section"), "layout", {
      nativeEvent: { layout: { x: 0, y: 640, width: 390, height: 300 } },
    });
    expect(onShown).toHaveBeenCalledTimes(1);
  });

  it("an empty budget takes the request for Breathing room, so it is not kept for later", async () => {
    const onShown = jest.fn();
    await budget(editable(renterHousehold([])), NOW, { showRequest: "breathing-room", onShown });
    await fireEvent(await screen.findByTestId("budget-shown-section"), "layout", {
      nativeEvent: { layout: { x: 0, y: 200, width: 390, height: 300 } },
    });
    expect(onShown).toHaveBeenCalledTimes(1);
  });
});

const OFFLINE_SHELL: Shell = {
  offline: true,
  signOut: jest.fn(),
  retry: jest.fn(),
  marketingOrigin: "https://m.test.invalid",
  webAppOrigin: null,
};

/** A connection that a test can lose and get back while the page is open. */
function Connection({ children }: { children: ReactNode }) {
  const [offline, setOffline] = useState(false);
  return (
    <ShellContext.Provider value={{ ...OFFLINE_SHELL, offline }}>
      <Button label="Connection" testID="connection" onPress={() => setOffline(!offline)} />
      {children}
    </ShellContext.Provider>
  );
}

/** Every add answered as saved, and the checklist mark as the profile. */
function wizardRoutes(h: ReturnType<typeof renterHousehold>) {
  let n = 0;
  return routes(h, {
    "POST /budget-entries": (body) => {
      n += 1;
      return savedFrom({ ...h.budgetEntries[0] }, body, {
        id: `6f1c2a8e-0000-4000-8000-0000000001${String(n).padStart(2, "0")}`,
      });
    },
    "PATCH /user-profile/checklist": () => h.profile,
  });
}

describe("Budget setup wizard (S15)", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("a first budget: what is ticked with no amounts, then the editor", async () => {
    const h = renterHousehold([]);
    const api = fakeApi(wizardRoutes(h));
    const { probe } = await budget(api);
    const u = user();
    const start = await screen.findByRole("button", { name: "Add common budget items" });
    expect(probe.plusHeld()).toBe(false);
    await u.press(start);
    // The steps have their own Next, which the plus sat over.
    expect(probe.plusHeld()).toBe(true);
    await u.press(screen.getByRole("button", { name: "Next" }));
    expect(probe.plusHeld()).toBe(true);
    await u.press(screen.getByRole("checkbox", { name: "Rent or mortgage" }));
    await u.press(screen.getByRole("checkbox", { name: "Home insurance" }));
    await u.press(screen.getByRole("button", { name: "Add 2 items" }));
    await settle();
    expect(probe.plusHeld()).toBe(false);
    const posts = api.calls.filter((c) => c.method === "POST");
    // The saved rent is known, so the housing item reads it, as web's.
    expect(posts.map((c) => bodyField(c.body, "name"))).toEqual(["Rent", "Home insurance"]);
    expect(posts.every((c) => bodyField(c.body, "amount") === 0)).toBe(true);
    expect(api.calls.find((c) => c.path === "/user-profile/checklist")?.body).toEqual({
      step: "budget",
      completed: true,
    });
    // The amounts are filled in the editor.
    expect(screen.getByTestId("budget-editor")).toBeOnTheScreen();
  });

  it("a first budget: nursery and uniform added in set-up are under Children, then in the total", async () => {
    const h = renterHousehold([]);
    const api = fakeApi(wizardRoutes(h));
    await budget(api);
    const u = user();
    await u.press(await screen.findByRole("button", { name: "Add common budget items" }));
    await u.press(screen.getByRole("button", { name: "Next" }));
    await u.press(screen.getByRole("button", { name: /^Children/ }));
    await u.press(screen.getByRole("checkbox", { name: "Childcare or nursery" }));
    await u.press(screen.getByRole("checkbox", { name: "School uniform" }));
    await u.press(screen.getByRole("button", { name: "Add 2 items" }));
    await settle();
    expect(api.calls.filter((c) => c.method === "POST").map((c) => c.body)).toEqual([
      {
        category: "children",
        name: "Childcare or nursery",
        amount: 0,
        frequency: "monthly",
        isIncome: false,
        isEssential: true,
      },
      {
        category: "children",
        name: "School uniform",
        amount: 0,
        frequency: "annual",
        isIncome: false,
        isEssential: false,
      },
    ]);
    const children = within(screen.getByTestId("budget-editor-children"));
    expect(
      children.getByRole("button", { name: "Childcare or nursery, £0 a month" }),
    ).toBeOnTheScreen();
    expect(children.getByRole("button", { name: "School uniform, £0 a year" })).toBeOnTheScreen();
    // The same group is at the editor's foot, without the two just added.
    await u.press(screen.getByRole("button", { name: "Costs for children" }));
    expect(screen.queryByRole("button", { name: "Add school uniform" })).toBeNull();
    expect(screen.getByRole("button", { name: "Add school meals" })).toBeOnTheScreen();
  });

  it("yearly uniform counts a twelfth in the monthly figure for Children", async () => {
    const h = renterHousehold([
      { name: "Salary after tax", category: "income", amount: 2085, isIncome: true },
      { name: "Childcare or nursery", category: "children", amount: 850, isEssential: true },
      { name: "School uniform", category: "children", amount: 180, frequency: "annual" },
    ]);
    await budget(fakeApi(wizardRoutes(h)));
    // £850 + £180 / 12 (£15) = £865 a month.
    const list = within(await screen.findByTestId("budget-categories"));
    expect(list.getByText("Children")).toBeOnTheScreen();
    expect(list.getByText("£865")).toBeOnTheScreen();
  });

  it("a first budget in Ireland is not given council tax", async () => {
    const h = renterHousehold([]);
    const api = fakeApi({
      ...wizardRoutes(h),
      "GET /user-profile": () => ({ ...h.profile, country: "IE" }),
    });
    await budget(api);
    const u = user();
    await u.press(await screen.findByRole("button", { name: "Add common budget items" }));
    await u.press(screen.getByRole("button", { name: "Next" }));
    await u.press(screen.getByRole("button", { name: /^Bills/ }));
    expect(screen.queryByRole("checkbox", { name: "Council tax" })).toBeNull();
    await u.press(screen.getByRole("button", { name: "Select all in Bills" }));
    await u.press(screen.getByRole("button", { name: "Add 5 items" }));
    await settle();
    expect(
      api.calls.filter((c) => c.method === "POST").map((c) => bodyField(c.body, "name")),
    ).not.toContain("Council Tax");
  });

  it("a saved budget: Add common budget items adds only what is ticked", async () => {
    const h = renterHousehold();
    const api = fakeApi(wizardRoutes(h));
    const { probe } = await budget(api);
    await screen.findByLabelText(HERO);
    const u = user();
    // No button on the page (build spec, 10 Dec 2026): the plus menu's "On this page" has it.
    expect(screen.queryByRole("button", { name: "Add common budget items" })).toBeNull();
    expect(probe.actions().map(({ id, label, sameAs }) => [id, label, sameAs])).toEqual([
      ["add-common", "Add common budget items", undefined],
    ]);
    await probe.press("Add common budget items");
    await u.press(screen.getByRole("button", { name: /^Food and everyday/ }));
    expect(screen.getByRole("checkbox", { name: /^Groceries/ })).toBeDisabled();
    // While the wizard shows, the page has no action of its own.
    expect(probe.actions()).toEqual([]);
    await u.press(screen.getByRole("checkbox", { name: "Haircuts" }));
    await u.press(screen.getByTestId("budget-wizard-add"));
    await settle();
    const names = api.calls
      .filter((c) => c.method === "POST")
      .map((c) => bodyField(c.body, "name"));
    expect(names).toEqual(["Haircuts"]);
  });

  it("the tick list opens at its top, and so does the page after it", async () => {
    const h = renterHousehold();
    const { probe } = await budget(fakeApi(wizardRoutes(h)));
    await screen.findByLabelText(HERO);
    const scrollTo = jest.spyOn(ScrollView.prototype, "scrollTo");
    await probe.press("Add common budget items");
    expect(scrollTo).toHaveBeenLastCalledWith({ y: 0, animated: false });
    scrollTo.mockClear();
    await user().press(screen.getByRole("button", { name: "Next" }));
    expect(scrollTo).toHaveBeenLastCalledWith({ y: 0, animated: false });
    scrollTo.mockRestore();
  });

  it("a budget with no housing row: the housing item is added linked to the saved rent", async () => {
    const h = renterHousehold([
      { name: "Salary after tax", category: "income", amount: 2085, isIncome: true },
      { name: "Groceries", category: "expenses", amount: 250, isEssential: true },
    ]);
    const api = fakeApi(wizardRoutes(h));
    const { probe } = await budget(api);
    const u = user();
    await screen.findByTestId("budget-categories");
    await probe.press("Add common budget items");
    await u.press(screen.getByRole("checkbox", { name: "Rent or mortgage" }));
    await u.press(screen.getByTestId("budget-wizard-add"));
    await settle();
    expect(api.calls.find((c) => c.method === "POST")?.body).toEqual({
      category: "housing",
      name: "Rent",
      amount: 0,
      frequency: "monthly",
      isIncome: false,
      isEssential: true,
      linkKind: "housing",
    });
  });

  it.each([
    ["setup", renterHousehold([]), false],
    ["setup", renterHousehold([]), true],
    ["add", renterHousehold(), false],
    ["add", renterHousehold(), true],
  ])("the wizard (%s) holds at 200%% text (320 points wide: %s)", async (_mode, h, narrow) => {
    await expectScreenHoldsAtDoubleText(
      fakeApi(wizardRoutes(h)),
      <Budget
        onSignOut={jest.fn()}
        onOpenAccounts={jest.fn()}
        onOpenMortgage={jest.fn()}
        onOpenAccount={jest.fn()}
        onAddSalary={jest.fn()}
        onOpenGuide={jest.fn()}
        onOpenPlans={jest.fn()}
        marketingOrigin="https://m.test.invalid"
        now={NOW}
        openWizard
      />,
      { narrow, readyTestID: "budget-wizard" },
    );
    expect(screen.getByTestId("budget-wizard")).toBeOnTheScreen();
  });

  it.each([
    ["the empty state", renterHousehold([])],
    ["the page", renterHousehold()],
  ])("offline: no wizard from %s, where nothing saves", async (_where, h) => {
    const onWizardOpened = jest.fn();
    const probe = pageActionsProbe();
    const { ui } = withApi(
      <ShellContext.Provider value={OFFLINE_SHELL}>
        <Budget
          onSignOut={jest.fn()}
          onOpenAccounts={jest.fn()}
          onOpenMortgage={jest.fn()}
          onOpenAccount={jest.fn()}
          onAddSalary={jest.fn()}
          onOpenGuide={jest.fn()}
          onOpenPlans={jest.fn()}
          marketingOrigin="https://m.test.invalid"
          now={NOW}
          openWizard
          onWizardOpened={onWizardOpened}
        />
      </ShellContext.Provider>,
      fakeApi(wizardRoutes(h)).client,
    );
    await render(probe.wrap(ui));
    await settle();
    expect(screen.queryByText(/^Add common budget items$/)).toBeNull();
    expect(probe.actions()).toEqual([]);
    expect(screen.queryByTestId("budget-wizard")).toBeNull();
    // The request is dropped, so the wizard never opens unexpectedly once back online.
    expect(onWizardOpened).toHaveBeenCalledTimes(1);
  });

  it("losing the connection part way through the list keeps the ticks for when it is back", async () => {
    const { ui } = withApi(
      <Connection>
        <Budget
          onSignOut={jest.fn()}
          onOpenAccounts={jest.fn()}
          onOpenMortgage={jest.fn()}
          onOpenAccount={jest.fn()}
          onAddSalary={jest.fn()}
          onOpenGuide={jest.fn()}
          onOpenPlans={jest.fn()}
          marketingOrigin="https://m.test.invalid"
          now={NOW}
          openWizard
        />
      </Connection>,
      fakeApi(wizardRoutes(renterHousehold())).client,
    );
    await render(pageActionsProbe().wrap(ui));
    await settle();
    await user().press(screen.getByRole("checkbox", { name: "Home insurance" }));
    await fireEvent.press(screen.getByTestId("connection"));
    expect(screen.queryByTestId("budget-wizard")).toBeNull();
    await fireEvent.press(screen.getByTestId("connection"));
    await settle();
    expect(screen.getByRole("checkbox", { name: "Home insurance" })).toBeChecked();
  });

  it("offline: what Breathing room counts cannot be changed", async () => {
    const { ui } = withApi(
      <ShellContext.Provider value={OFFLINE_SHELL}>
        <Budget
          onSignOut={jest.fn()}
          onOpenAccounts={jest.fn()}
          onOpenMortgage={jest.fn()}
          onOpenAccount={jest.fn()}
          onAddSalary={jest.fn()}
          onOpenGuide={jest.fn()}
          onOpenPlans={jest.fn()}
          marketingOrigin="https://m.test.invalid"
          now={NOW}
        />
      </ShellContext.Provider>,
      fakeApi(routes(renterHousehold())).client,
    );
    await render(ui);
    await screen.findByLabelText(HERO);
    expect(screen.queryByTestId("breathing-room-edit")).toBeNull();
    expect(screen.queryByTestId("budget-link-notice")).toBeNull();
  });

  it("not set up: the wizard and Breathing room requests are dropped", async () => {
    const onWizardOpened = jest.fn();
    const onShown = jest.fn();
    const h = renterHousehold([]);
    await budget(
      fakeApi(wizardRoutes({ ...h, profile: { ...h.profile, onboardingCompleted: false } })),
      NOW,
      { openWizard: true, onWizardOpened, showRequest: "breathing-room", onShown },
    );
    await settle();
    await settle();
    expect(onShown).toHaveBeenCalled();
    expect(onWizardOpened).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId("budget-wizard")).toBeNull();
  });

  it("from Home's strip: the wizard opens once, and reopens on a new request", async () => {
    const onWizardOpened = jest.fn();
    const api = fakeApi(wizardRoutes(renterHousehold([])));
    const { ui } = withApi(
      <Budget
        onSignOut={jest.fn()}
        onOpenAccounts={jest.fn()}
        onOpenMortgage={jest.fn()}
        onOpenAccount={jest.fn()}
        onAddSalary={jest.fn()}
        onOpenGuide={jest.fn()}
        onOpenPlans={jest.fn()}
        marketingOrigin="https://m.test.invalid"
        now={NOW}
        openWizard
        onWizardOpened={onWizardOpened}
      />,
      api.client,
    );
    await render(ui);
    expect(await screen.findByRole("header", { name: "Set up your budget" })).toBeOnTheScreen();
    await settle();
    expect(onWizardOpened).toHaveBeenCalledTimes(1);
    await user().press(screen.getByRole("button", { name: "Cancel" }));
    expect(await screen.findByText("No budget yet")).toBeOnTheScreen();
    await render(
      withApi(
        <Budget
          onSignOut={jest.fn()}
          onOpenAccounts={jest.fn()}
          onOpenMortgage={jest.fn()}
          onOpenAccount={jest.fn()}
          onAddSalary={jest.fn()}
          onOpenGuide={jest.fn()}
          onOpenPlans={jest.fn()}
          marketingOrigin="https://m.test.invalid"
          now={NOW}
          openWizard={false}
          onWizardOpened={onWizardOpened}
        />,
        api.client,
      ).ui,
    );
    await render(
      withApi(
        <Budget
          onSignOut={jest.fn()}
          onOpenAccounts={jest.fn()}
          onOpenMortgage={jest.fn()}
          onOpenAccount={jest.fn()}
          onAddSalary={jest.fn()}
          onOpenGuide={jest.fn()}
          onOpenPlans={jest.fn()}
          marketingOrigin="https://m.test.invalid"
          now={NOW}
          openWizard
          onWizardOpened={onWizardOpened}
        />,
        api.client,
      ).ui,
    );
    expect(await screen.findByRole("header", { name: "Set up your budget" })).toBeOnTheScreen();
    expect(onWizardOpened).toHaveBeenCalledTimes(2);
  });
});

describe("the Add a budget expense quick action (?add=)", () => {
  // user() and settle() advance Jest's clock, so these tests run on fake timers like the rest.
  beforeEach(() => {
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it("opens the add sheet on everyday expenses once per request, and says it took it", async () => {
    const onAddHandled = jest.fn();
    await budget(fakeApi(routes(renterHousehold())), NOW, {
      addRequest: "expense-1",
      onAddHandled,
    });
    expect(await screen.findByTestId("budget-entry-sheet")).toBeOnTheScreen();
    // The add form's title names the category: everyday expenses ("Expenses").
    expect(screen.getByText("Add to expenses")).toBeOnTheScreen();
    expect(onAddHandled).toHaveBeenCalledTimes(1);
    await user().press(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByTestId("budget-entry-sheet")).toBeNull();
    // The same request again (a rerender before the route forgets it) opens nothing.
    await settle();
    expect(screen.queryByTestId("budget-entry-sheet")).toBeNull();
    expect(onAddHandled).toHaveBeenCalledTimes(1);
  });

  it("from the childcare calculator: a filled-in entry, saved only by Save, and taken once", async () => {
    leaveChildcareHandOver(401);
    const post = jest.fn((body: unknown) => savedFrom({ id: "childcare-1" }, body));
    const api = fakeApi(routes(renterHousehold(), { "POST /budget-entries": post }));
    await budget(api, NOW, { addRequest: "childcare-1" });
    expect(await screen.findByText("Add to children")).toBeOnTheScreen();
    expect(screen.getByTestId("budget-entry-form-name")).toHaveDisplayValue("Childcare or nursery");
    expect(screen.getByTestId("budget-entry-form-amount")).toHaveDisplayValue("401");
    expect(screen.getByTestId("budget-entry-form-note")).toHaveTextContent(
      "This is the calculator's estimate for one child. Change it to what is paid, then save.",
    );
    // Children is offered and chosen, though the budget has nothing under it yet.
    expect(screen.getByRole("radio", { name: "Children" })).toBeChecked();
    expect(peekChildcareHandOver()).toBeUndefined();
    expect(post).not.toHaveBeenCalled();
    await user().press(screen.getByRole("button", { name: "Save" }));
    await settle();
    expect(api.calls.find((c) => c.method === "POST")?.body).toEqual({
      category: "children",
      name: "Childcare or nursery",
      amount: 401,
      frequency: "monthly",
      isIncome: false,
      isEssential: true,
      ownership: "sole",
    });
  });

  it("from the childcare calculator: fills a childcare entry that has no amount yet", async () => {
    const h = renterHousehold();
    const [first] = h.budgetEntries;
    if (!first) {
      throw new Error("no entries");
    }
    const nursery = {
      ...first,
      id: "5a1f0c52-3c1e-4c8e-9a55-0d6f3f1f7a10",
      name: "Nursery",
      category: "children",
      amount: 0,
      isIncome: false,
      ownership: "sole" as const,
      linkKind: null,
    };
    leaveChildcareHandOver(401);
    const { queryClient } = await budget(
      fakeApi(routes({ ...h, budgetEntries: [...h.budgetEntries, nursery] })),
      NOW,
      {
        addRequest: "childcare-1",
      },
    );
    expect(await screen.findByText("Edit entry")).toBeOnTheScreen();
    expect(screen.getByTestId("budget-entry-form-name")).toHaveDisplayValue("Nursery");
    expect(screen.getByTestId("budget-entry-form-amount")).toHaveDisplayValue("401");
    // An amount saved elsewhere arrives while the sheet is open: it is said, and never replaced.
    await act(async () => {
      queryClient.setQueryData<Array<AppBudgetEntry>>(queryKeys.budgetEntries(), (rows) =>
        rows?.flatMap((r) =>
          r.id === nursery.id
            ? [
                { ...r, amount: 300, frequency: "monthly" as const },
                // Finished before the page's month, so not said to be there.
                {
                  ...r,
                  id: "5a1f0c52-3c1e-4c8e-9a55-0d6f3f1f7a11",
                  amount: 90,
                  endMonth: "2026-01",
                },
              ]
            : [r],
        ),
      );
    });
    expect(await screen.findByText("Add to children")).toBeOnTheScreen();
    expect(screen.getByTestId("budget-entry-form-note")).toHaveTextContent(
      /already has £300 a month for childcare/,
    );
    expect(screen.getByTestId("budget-entry-form-amount")).toHaveDisplayValue("401");
  });

  it("Add a budget expense never opens a cost the childcare calculator left behind", async () => {
    leaveChildcareHandOver(401);
    await budget(fakeApi(routes(renterHousehold())), NOW, { addRequest: "expense-1" });
    expect(await screen.findByText("Add to expenses")).toBeOnTheScreen();
  });

  it("a new request opens the sheet again on the page kept mounted as a tab", async () => {
    const api = fakeApi(routes(renterHousehold()));
    const ui = (addRequest: string) =>
      withApi(
        <Budget
          onSignOut={jest.fn()}
          onOpenAccounts={jest.fn()}
          onOpenMortgage={jest.fn()}
          onOpenAccount={jest.fn()}
          onAddSalary={jest.fn()}
          onOpenGuide={jest.fn()}
          onOpenPlans={jest.fn()}
          marketingOrigin="https://m.test.invalid"
          now={NOW}
          addRequest={addRequest}
        />,
        api.client,
      ).ui;
    const view = await render(ui("expense-1"));
    expect(await screen.findByTestId("budget-entry-sheet")).toBeOnTheScreen();
    await user().press(screen.getByRole("button", { name: "Cancel" }));
    await view.rerender(ui("expense-1"));
    expect(screen.queryByTestId("budget-entry-sheet")).toBeNull();
    await view.rerender(ui("expense-2"));
    expect(await screen.findByTestId("budget-entry-sheet")).toBeOnTheScreen();
  });

  it("offline: drops the request with no sheet, as nothing saves", async () => {
    const onAddHandled = jest.fn();
    const { ui } = withApi(
      <ShellContext.Provider value={OFFLINE_SHELL}>
        <Budget
          onSignOut={jest.fn()}
          onOpenAccounts={jest.fn()}
          onOpenMortgage={jest.fn()}
          onOpenAccount={jest.fn()}
          onAddSalary={jest.fn()}
          onOpenGuide={jest.fn()}
          onOpenPlans={jest.fn()}
          marketingOrigin="https://m.test.invalid"
          now={NOW}
          addRequest="expense-1"
          onAddHandled={onAddHandled}
        />
      </ShellContext.Provider>,
      fakeApi(routes(renterHousehold())).client,
    );
    await render(ui);
    await settle();
    expect(screen.getByLabelText(HERO)).toBeOnTheScreen();
    expect(screen.queryByTestId("budget-entry-sheet")).toBeNull();
    expect(onAddHandled).toHaveBeenCalledTimes(1);
  });
});

async function offlineBudget(api: Api, saved: ReadonlyArray<QueuedEdit> = []) {
  const phone = memoryOutboxDevice(saved);
  const queryClient = testQueryClient();
  const { ui } = withApi(
    <OutboxProvider device={phone.device} api={null} queryClient={queryClient} offline>
      <ShellContext.Provider value={OFFLINE_SHELL}>
        <Budget
          onSignOut={jest.fn()}
          onOpenAccounts={jest.fn()}
          onOpenMortgage={jest.fn()}
          onOpenAccount={jest.fn()}
          onAddSalary={jest.fn()}
          onOpenGuide={jest.fn()}
          onOpenPlans={jest.fn()}
          marketingOrigin="https://m.test.invalid"
          now={NOW}
        />
      </ShellContext.Provider>
    </OutboxProvider>,
    api.client,
    queryClient,
  );
  await render(ui);
  await settle();
  return phone;
}

/** The network is up, so the shell is online, and only a save finds Flump out of reach. */
async function unreachableBudget(api: Api, saved: ReadonlyArray<QueuedEdit> = []) {
  const phone = memoryOutboxDevice(saved);
  const queryClient = testQueryClient();
  const { ui } = withApi(
    <OutboxProvider
      device={phone.device}
      api={api.client}
      queryClient={queryClient}
      offline={false}
    >
      <Budget
        onSignOut={jest.fn()}
        onOpenAccounts={jest.fn()}
        onOpenMortgage={jest.fn()}
        onOpenAccount={jest.fn()}
        onAddSalary={jest.fn()}
        onOpenGuide={jest.fn()}
        onOpenPlans={jest.fn()}
        marketingOrigin="https://m.test.invalid"
        now={NOW}
      />
    </OutboxProvider>,
    api.client,
    queryClient,
  );
  await render(ui);
  await settle();
  return phone;
}

async function leftAfterRefusal({
  ticked = ["Rent or mortgage", "Home insurance"],
  resent = "unreachable",
  older = [],
}: {
  ticked?: ReadonlyArray<string>;
  resent?: "sent" | "refused" | "unreachable";
  older?: ReadonlyArray<QueuedEdit>;
}) {
  const h = renterHousehold([]);
  const names: Array<unknown> = [];
  const phone = await unreachableBudget(
    fakeApi({
      ...wizardRoutes(h),
      "POST /budget-entries": (body) => {
        names.push(bodyField(body, "name"));
        if (names.at(-1) === "Home insurance") {
          return fail("server", 500);
        }
        if (names.length === 1 || resent === "unreachable") {
          return fail("unavailable");
        }
        return resent === "refused"
          ? fail("client", 400)
          : savedFrom({ ...h.budgetEntries[0] }, body, {
              id: "6f1c2a8e-0000-4000-8000-000000000101",
            });
      },
      "PATCH /user-profile": () => fail("unavailable"),
    }),
    older,
  );
  const u = user();
  await u.press(await screen.findByRole("button", { name: "Add common budget items" }));
  await u.press(screen.getByRole("button", { name: "Next" }));
  for (const name of ticked) {
    await u.press(screen.getByRole("checkbox", { name }));
  }
  await u.press(screen.getByTestId("budget-wizard-add"));
  await settle();
  expect(screen.getByTestId("budget-wizard-error")).toBeOnTheScreen();
  const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
  await u.press(screen.getByRole("button", { name: "Back to budget" }));
  await confirmAlert(alert, "Leave without adding");
  await settle();
  alert.mockRestore();
  expect(screen.queryByTestId("budget-wizard")).toBeNull();
  return phone;
}

describe("budget edits kept on this phone while offline (11 December 2026)", () => {
  // user() and settle() advance Jest's clock, so these tests run on fake timers like the rest.
  beforeEach(() => {
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it("income added on the phone is not offered to Breathing room until it has been sent", async () => {
    await unreachableBudget(
      fakeApi(routes(renterHousehold(), { "POST /budget-entries": () => fail("unavailable") })),
    );
    await press("Edit budget");
    await addIncome("Lodger rent");
    expect(screen.getByRole("button", { name: /^Lodger rent, £100/ })).toBeOnTheScreen();
    await press("Finish editing");
    await press("Edit breathing room");
    const choices = within(screen.getByTestId("breathing-room-choices-sheet"));
    expect(choices.getByText("Salary after tax")).toBeOnTheScreen();
    expect(choices.queryByText("Lodger rent")).toBeNull();
  });

  it("an entry's change saves on the phone: nothing sent, the note and toast say so, the figures follow", async () => {
    const h = renterHousehold();
    const rent = h.budgetEntries.find((r) => r.name === "Rent");
    if (!rent) {
      throw new Error("no rent");
    }
    const api = fakeApi(routes(h));
    const phone = await offlineBudget(api);
    await screen.findByLabelText(HERO);
    await openEntry(/^Rent, £950 a month/);
    expect(screen.getByText(OFFLINE_EDITS.formNote)).toBeOnTheScreen();
    // An entry Flump has: deleting it needs a connection, so the form offers no Delete.
    expect(screen.queryByRole("button", { name: "Delete entry" })).toBeNull();
    const amount = screen.getByLabelText(/^Amount/);
    const u = user();
    await u.clear(amount);
    await u.type(amount, "1000");
    await u.press(screen.getByRole("button", { name: "Save" }));
    await settle();
    expect(api.calls.filter((c) => c.method !== "GET")).toEqual([]);
    expect(screen.getByText(OFFLINE_EDITS.kept)).toBeOnTheScreen();
    expect(screen.queryByTestId("budget-entry-sheet")).toBeNull();
    // 2,085 - (1,960 + 50) = 75 left over, as after an online save.
    expect(screen.getByLabelText(/^Left over, £75$/)).toBeOnTheScreen();
    expect(screen.getByText(OFFLINE_EDITS.notSent, { exact: false })).toBeOnTheScreen();
    const [kept] = phone.saved();
    expect(kept).toMatchObject({
      kind: "budget.update",
      target: rent.id,
      version: rent.updatedAt,
      base: { amount: 950 },
    });
    expect(kept?.body).toMatchObject({ amount: 1000 });
  });

  it("an entry's dates are kept on the phone too, and the figures follow", async () => {
    const h = renterHousehold();
    const rows = h.budgetEntries.map((r) =>
      r.name === "Rent" ? { ...r, endMonth: "2027-08" } : r,
    );
    const phone = await offlineBudget(fakeApi(routes({ ...h, budgetEntries: rows })));
    await screen.findByLabelText(HERO);
    await openEntry(/^Rent, £950 a month/);
    // The areas open to this person were never read here, so new dates are not offered.
    expect(screen.queryByRole("button", { name: "Change dates" })).toBeNull();
    await user().press(screen.getByRole("button", { name: "Remove dates" }));
    await user().press(screen.getByRole("button", { name: "Save" }));
    await settle();
    const [kept] = phone.saved();
    expect(kept?.base).toMatchObject({ endMonth: "2027-08" });
    expect(kept?.body).toMatchObject({ endMonth: null });
    expect(kept?.body).not.toHaveProperty("amount");
    expect(screen.queryByText("What changes next")).toBeNull();
    expect(screen.getByText(OFFLINE_EDITS.kept)).toBeOnTheScreen();
  });

  it("online when Flump cannot be reached (device check, 16 December 2026): the change is kept and the toast says so, never Saved", async () => {
    const h = renterHousehold();
    const rent = h.budgetEntries.find((r) => r.name === "Rent");
    if (!rent) {
      throw new Error("no rent");
    }
    const api = fakeApi(
      routes(h, { [`PATCH /budget-entries/${rent.id}`]: () => fail("unavailable") }),
    );
    const phone = await unreachableBudget(api);
    await screen.findByLabelText(HERO);
    await openEntry(/^Rent, £950 a month/);
    const amount = screen.getByLabelText(/^Amount/);
    const u = user();
    await u.clear(amount);
    await u.type(amount, "1000");
    const scrollTo = jest.spyOn(ScrollView.prototype, "scrollTo");
    // Only what the save does counts (an earlier test's calls may still be held).
    scrollTo.mockClear();
    await u.press(screen.getByRole("button", { name: "Save" }));
    await settle();
    expect(phone.saved()).toHaveLength(1);
    expect(screen.getByTestId("budget-toast")).toHaveTextContent(OFFLINE_EDITS.kept);
    // It stays in the page, at its top, so the page goes to it.
    expect(scrollTo).toHaveBeenCalledWith({ y: 0, animated: false });
    scrollTo.mockRestore();
    expect(screen.getByTestId("budget-toast")).not.toHaveTextContent(EDITOR.saved);
  });

  it("costs ticked while Flump cannot be reached: the top of the page says they are kept", async () => {
    const h = renterHousehold([]);
    const api = fakeApi({
      ...wizardRoutes(h),
      "POST /budget-entries": () => fail("unavailable"),
    });
    const phone = await unreachableBudget(api);
    const u = user();
    await u.press(await screen.findByRole("button", { name: "Add common budget items" }));
    await u.press(screen.getByRole("button", { name: "Next" }));
    await u.press(screen.getByRole("checkbox", { name: "Rent or mortgage" }));
    await u.press(screen.getByRole("checkbox", { name: "Home insurance" }));
    const scrollTo = jest.spyOn(ScrollView.prototype, "scrollTo");
    scrollTo.mockClear();
    await u.press(screen.getByRole("button", { name: "Add 2 items" }));
    await settle();
    expect(phone.saved()).toHaveLength(2);
    expect(screen.getByTestId("budget-editor")).toBeOnTheScreen();
    expect(screen.getByTestId("budget-toast")).toHaveTextContent(OFFLINE_EDITS.kept);
    expect(scrollTo).toHaveBeenCalled();
    for (const [to] of scrollTo.mock.calls) {
      expect(to).toMatchObject({ y: 0 });
    }
    scrollTo.mockRestore();
  });

  it("left after one was kept and the next refused: says one is kept", async () => {
    const phone = await leftAfterRefusal({});
    expect(phone.saved()).toHaveLength(1);
    expect(screen.getByTestId("budget-toast")).toHaveTextContent(OFFLINE_EDITS.kept);
  });

  it("a kept cost that was sent before the list was left brings no message", async () => {
    const phone = await leftAfterRefusal({ resent: "sent" });
    expect(phone.saved()).toEqual([]);
    expect(screen.queryByTestId("budget-toast")).toBeNull();
  });

  it("a kept cost that Flump then refused is not said to be on its way", async () => {
    const phone = await leftAfterRefusal({ resent: "refused" });
    expect(phone.saved()).toEqual([
      expect.objectContaining({ check: expect.objectContaining({ reason: "refused" }) }),
    ]);
    expect(screen.queryByTestId("budget-toast")).toBeNull();
  });

  it("an older change still waiting is not taken for a cost from the list", async () => {
    const phone = await leftAfterRefusal({
      ticked: ["Home insurance"],
      older: [
        {
          id: "older",
          kind: "profile.update",
          queuedAt: 0,
          target: PROFILE_ROW,
          body: { breathingRoomTargetMonths: 3 },
          base: { breathingRoomTargetMonths: null },
        },
      ],
    });
    expect(phone.saved().map(({ id }) => id)).toEqual(["older"]);
    expect(screen.queryByTestId("budget-toast")).toBeNull();
  });

  it("costs that were saved bring no message", async () => {
    await unreachableBudget(fakeApi(wizardRoutes(renterHousehold([]))));
    const u = user();
    await u.press(await screen.findByRole("button", { name: "Add common budget items" }));
    await u.press(screen.getByRole("button", { name: "Next" }));
    await u.press(screen.getByRole("checkbox", { name: "Home insurance" }));
    await u.press(screen.getByRole("button", { name: "Add 1 item" }));
    await settle();
    expect(screen.getByTestId("budget-editor")).toBeOnTheScreen();
    expect(screen.queryByTestId("budget-toast")).toBeNull();
  });

  it("says it is still to be sent only while it waits: once sent, the line goes", async () => {
    const h = renterHousehold();
    const rent = h.budgetEntries.find((r) => r.name === "Rent");
    if (!rent) {
      throw new Error("no rent");
    }
    let down = true;
    const api = fakeApi(
      routes(h, {
        [`PATCH /budget-entries/${rent.id}`]: () =>
          down ? fail("unavailable") : { ...rent, amount: 1000 },
      }),
    );
    const phone = await unreachableBudget(api);
    await screen.findByLabelText(HERO);
    await openEntry(/^Rent, £950 a month/);
    const amount = screen.getByLabelText(/^Amount/);
    const u = user();
    await u.clear(amount);
    await u.type(amount, "1000");
    await u.press(screen.getByRole("button", { name: "Save" }));
    await settle();
    await act(async () => jest.advanceTimersByTimeAsync(RETRY_FIRST_MS));
    expect(phone.saved()).toHaveLength(1);
    expect(screen.getByTestId("budget-toast")).toHaveTextContent(OFFLINE_EDITS.kept);
    down = false;
    await act(async () => jest.advanceTimersByTimeAsync(2 * RETRY_FIRST_MS));
    expect(phone.saved()).toEqual([]);
    await act(async () => jest.advanceTimersByTimeAsync(TOAST_MS));
    expect(screen.queryByTestId("budget-toast")).toBeNull();
  });

  it("a rent changed on the phone marks the line that reads it, in the editor and on the page", async () => {
    const h = renterHousehold(
      RENTER_BUDGET.map((row) =>
        row.name === "Rent" ? { ...row, amount: 0, linkKind: "housing" as const } : row,
      ),
    );
    await offlineBudget(fakeApi(routes(h)));
    await openEntry(/^Rent, £950 a month/);
    await user().clear(screen.getByTestId("linked-entry-form-amount"));
    await user().type(screen.getByTestId("linked-entry-form-amount"), "1000");
    await press("Save");
    await settle();
    expect(
      screen.getByRole("button", { name: /^Rent, £1,000 a month.*Not sent yet/ }),
    ).toBeOnTheScreen();
    await press("Finish editing");
    await user().press(screen.getByTestId("budget-categories-housing"));
    expect(screen.getByLabelText(/^Rent.*Not sent yet/)).toBeOnTheScreen();
  });

  it("an entry added offline can be deleted offline, and leaves nothing to send", async () => {
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
    const api = fakeApi(routes(renterHousehold()));
    const phone = await offlineBudget(api, [
      {
        id: "add1",
        kind: "budget.add",
        queuedAt: 0,
        target: "local-add1",
        body: { name: "Swimming", category: "expenses", amount: 30, frequency: "monthly" },
        idempotencyKey: "add1",
      },
    ]);
    // 125 - 30 = 95: the waiting add counts as soon as it is made.
    await screen.findByLabelText(/^Left over, £95$/);
    await openEntry(/^Swimming, £30 a month/);
    await user().press(screen.getByRole("button", { name: "Delete entry" }));
    await confirmAlert(alert, "Delete entry");
    await settle();
    expect(phone.saved()).toEqual([]);
    expect(api.calls.filter((c) => c.method !== "GET")).toEqual([]);
    expect(screen.getByLabelText(HERO)).toBeOnTheScreen();
  });
});

const wagesAndRent = (rent: number) => [
  { name: "Wages", category: "income", amount: 2000, isIncome: true },
  { name: "Rent", category: "housing", amount: rent, isEssential: true },
];

const budgetWithAreas = (
  h: ReturnType<typeof renterHousehold>,
  features: ReadonlyArray<string>,
  profile: { country?: string } = {},
) =>
  budget(
    fakeApi(
      routes(h, {
        "GET /features": () => ({ features }),
        "GET /user-profile": () => ({ ...h.profile, ...profile }),
      }),
    ),
  );

describe("the Year plan row", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it("opens Year plan, and is left out while that area is closed", async () => {
    const { onOpenYearPlan } = await budgetWithAreas(renterHousehold(), ["budget", "yearPlan"]);
    await user().press(await screen.findByTestId("budget-year-plan"));
    expect(onOpenYearPlan).toHaveBeenCalledTimes(1);
    await screen.unmount();
    await budgetWithAreas(renterHousehold(), ["budget"]);
    await settle();
    expect(screen.queryByTestId("budget-year-plan")).toBeNull();
  });
});

describe("the Plan a change card", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("opens Plan a change once the area is open for the person", async () => {
    const { onOpenPlans } = await budgetWithAreas(renterHousehold(), ["budget", "plans"]);
    await user().press(
      await screen.findByRole("link", {
        name: `${PLAN_A_CHANGE.title}, ${PLAN_A_CHANGE.intro}`,
      }),
    );
    expect(onOpenPlans).toHaveBeenCalledTimes(1);
  });

  it("is hidden while the area is closed, and while what is open is not known", async () => {
    await budgetWithAreas(renterHousehold(), ["budget"]);
    await screen.findByTestId("debt-help-link");
    expect(screen.queryByTestId("budget-plan-a-change")).toBeNull();
    await screen.unmount();
    await budget(
      fakeApi(routes(renterHousehold(), { "GET /features": () => fail("server", 500) })),
    );
    await screen.findByTestId("debt-help-link");
    expect(screen.queryByTestId("budget-plan-a-change")).toBeNull();
  });
});

describe("the Help with living costs note", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("is the same for a budget with money left, a short one and none, above the debt line", async () => {
    const notes: Array<string> = [];
    for (const rows of [wagesAndRent(950), wagesAndRent(2900), []]) {
      const { onOpenGuide } = await budgetWithAreas(renterHousehold(rows), [
        "budget",
        "helpSignposts",
      ]);
      const note = await screen.findByTestId("living-costs-help");
      const words = within(note).getAllByText(/./);
      notes.push(words.map((line) => String(line.props.children)).join(" | "));
      const order = screen
        .getAllByTestId(/^(living-costs-help|debt-help-link)$/)
        .map((node) => String(node.props.testID));
      expect(order).toEqual(["living-costs-help", "debt-help-link"]);
      await user().press(screen.getByRole("link", { name: /^Read the guide/ }));
      expect(onOpenGuide.mock.calls).toEqual([["help-with-living-costs"]]);
      await screen.unmount();
    }
    expect(notes[0]).toContain("Find a benefits calculator on GOV.UK");
    expect(new Set(notes).size).toBe(1);
  });

  it("is hidden while its area is off, outside the UK and in the setup wizard", async () => {
    await budgetWithAreas(renterHousehold(), ["budget"]);
    await screen.findByTestId("debt-help-link");
    expect(screen.queryByTestId("living-costs-help")).toBeNull();
    await screen.unmount();

    // The areas cannot be read: unknown counts as off.
    const unread = await budget(
      fakeApi(routes(renterHousehold(), { "GET /features": () => fail("unavailable", 503) })),
    );
    await screen.findByTestId("debt-help-link");
    await settle();
    expect(unread.queryClient.getQueryData(queryKeys.features())).toBeUndefined();
    expect(screen.queryByTestId("living-costs-help")).toBeNull();
    await screen.unmount();

    const abroad = await budgetWithAreas(renterHousehold(), ["budget", "helpSignposts"], {
      country: "IE",
    });
    await screen.findByText("Where your money goes");
    await settle();
    expect(abroad.queryClient.getQueryData(queryKeys.features())).toEqual({
      features: ["budget", "helpSignposts"],
    });
    expect(screen.queryByTestId("living-costs-help")).toBeNull();
    await screen.unmount();

    await budgetWithAreas(renterHousehold([]), ["budget", "helpSignposts"]);
    await screen.findByTestId("living-costs-help");
    await user().press(screen.getByTestId("budget-empty-action"));
    expect(screen.queryByTestId("living-costs-help")).toBeNull();
    expect(screen.getByTestId("debt-help-link")).toBeOnTheScreen();
  });
});

describe("outside the UK", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("asks for the typed take-home pay, not a salary, and has no MoneyHelper link", async () => {
    const h = renterHousehold([
      {
        name: "Take-home pay",
        category: "income",
        amount: 0,
        isIncome: true,
        linkKind: "take_home",
      },
      { name: "Rent", category: "housing", amount: 950, isEssential: true },
    ]);
    const { onAddSalary } = await budget(
      fakeApi(
        routes(h, {
          "GET /user-profile": () => ({
            ...h.profile,
            country: "IE",
            annualSalary: 32_000,
            monthlyTakeHome: null,
          }),
        }),
      ),
    );
    await user().press(await screen.findByRole("link", { name: "Add your take-home pay" }));
    expect(onAddSalary).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/salary/i)).toBeNull();
    expect(screen.queryByTestId("debt-help-link")).toBeNull();
  });
});

const householdOf = (over: object = {}) => ({
  household: {
    withName: "Sam",
    sharesJointSummary: false,
    sharesRetirementEstimate: false,
    sharesIncomeComparison: false,
    currenciesDiffer: false,
    ...over,
  },
  invitation: null,
});

/** The signed example with the person's Gym switch as given. */
const withGym = (shared: boolean) => ({
  ...SIGNED_EXAMPLE,
  yours: SIGNED_EXAMPLE.yours.map((own) => (own.line === GYM ? { ...own, shared } : own)),
});

const calls = (api: Api, method: string, path: string) =>
  api.calls.filter((c) => c.method === method && c.path === path);

const gym = () => screen.getByRole("switch", { name: "Share Gym" });

const showHousehold = async () => {
  await fireEvent.press(await screen.findByTestId("budget-view-switch-household"));
  await settle();
};

describe("the shared budget: the Me / Household switch (E34 C5)", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("no switch when the backend's household switch is off (404), or in no household", async () => {
    for (const probe of [
      () => fail("not-found", 404),
      () => ({ household: null, invitation: null }),
    ]) {
      const api = fakeApi(routes(renterHousehold(), { "GET /household": probe }));
      const { unmount } = await budget(api);
      expect(await screen.findByLabelText(HERO)).toBeOnTheScreen();
      await settle();
      expect(calls(api, "GET", "/household")).toHaveLength(1);
      expect(screen.queryByTestId("budget-view-switch")).toBeNull();
      await unmount();
    }
  });

  it("offline: no switch and no household request, even for a member", async () => {
    const api = fakeApi(routes(renterHousehold(), { "GET /household": () => householdOf() }));
    const { ui } = withApi(
      <ShellContext.Provider value={OFFLINE_SHELL}>
        <Budget
          onSignOut={jest.fn()}
          onOpenAccounts={jest.fn()}
          onOpenMortgage={jest.fn()}
          onOpenAccount={jest.fn()}
          onAddSalary={jest.fn()}
          onOpenGuide={jest.fn()}
          onOpenPlans={jest.fn()}
          marketingOrigin="https://m.test.invalid"
          now={NOW}
        />
      </ShellContext.Provider>,
      api.client,
    );
    await render(ui);
    expect(await screen.findByLabelText(HERO)).toBeOnTheScreen();
    await settle();
    expect(api.calls.filter((c) => c.path.startsWith("/household"))).toHaveLength(0);
    expect(screen.queryByTestId("budget-view-switch")).toBeNull();
  });

  it("Me is today's page; Household reads the shared budget only when chosen, and Me goes back", async () => {
    const api = fakeApi(
      routes(renterHousehold(), {
        "GET /household": () => householdOf(),
        "GET /household/budget": () => SIGNED_EXAMPLE,
      }),
    );
    await budget(api);
    expect(await screen.findByLabelText(HERO)).toBeOnTheScreen();
    expect(await screen.findByTestId("budget-view-switch")).toBeOnTheScreen();
    expect(calls(api, "GET", "/household/budget")).toHaveLength(0);

    await showHousehold();
    expect(
      within(await screen.findByTestId("budget-household-total")).getByText("£1,970"),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId("budget-hero")).toBeNull();
    expect(screen.queryByRole("button", { name: "Edit budget" })).toBeNull();

    await fireEvent.press(screen.getByTestId("budget-view-switch-me"));
    await settle();
    expect(screen.getByLabelText(HERO)).toBeOnTheScreen();
    expect(screen.queryByTestId("budget-household")).toBeNull();
  });

  it("no switch while the person edits their own budget", async () => {
    await budget(fakeApi(routes(renterHousehold(), { "GET /household": () => householdOf() })));
    expect(await screen.findByTestId("budget-view-switch")).toBeOnTheScreen();
    await press("Edit budget");
    expect(screen.queryByTestId("budget-view-switch")).toBeNull();
  });

  it("two currencies: the shared budget is read and shown, converted", async () => {
    const api = fakeApi(
      routes(renterHousehold(), {
        "GET /household": () => householdOf({ currenciesDiffer: true }),
        "GET /household/budget": () => CONVERTED_EXAMPLE,
      }),
    );
    await budget(api);
    await showHousehold();
    expect(await screen.findByTestId("budget-household-conversion")).toBeOnTheScreen();
    expect(
      within(screen.getByTestId("budget-household-total")).getByText("£760"),
    ).toBeOnTheScreen();
  });

  it("a line's switch sends that line only, then shows what the server now says", async () => {
    let shared = true;
    const api = fakeApi(
      routes(renterHousehold(), {
        "GET /household": () => householdOf(),
        "GET /household/budget": () => withGym(shared),
        "POST /household/shared-budget-lines": () => {
          shared = false;
          return { line: GYM, shared };
        },
      }),
    );
    await budget(api);
    await showHousehold();
    expect(gym()).toBeChecked();
    await fireEvent.press(gym());
    await settle();
    expect(calls(api, "POST", "/household/shared-budget-lines").map((c) => c.body)).toEqual([
      { line: GYM, shared: false },
    ]);
    expect(calls(api, "GET", "/household/budget")).toHaveLength(2);
    expect(gym()).not.toBeChecked();
    expect(screen.queryByTestId("budget-household-share-error")).toBeNull();
  });

  it.each([
    ["refused", 400, HOUSEHOLD_SHARING.failed],
    ["from an old sign-in", 403, "For your security, sign in again, then try again."],
    ["with no clear answer", 503, HOUSEHOLD_SHARING.unconfirmed],
  ] as const)("a save %s keeps the saved choice and says so", async (_name, status, words) => {
    const api = fakeApi(
      routes(renterHousehold(), {
        "GET /household": () => householdOf(),
        "GET /household/budget": () => withGym(true),
        "POST /household/shared-budget-lines": () =>
          fail(
            status === 503 ? "unavailable" : "client",
            status,
            status === 403 ? "recent_login_required" : undefined,
          ),
      }),
    );
    await budget(api);
    await showHousehold();
    await fireEvent.press(gym());
    await settle();
    expect(gym()).toBeChecked();
    expect(screen.getByTestId("budget-household-share-error")).toHaveTextContent(words);
  });

  it("a save that landed but lost its reply is not called a failure", async () => {
    let shared = true;
    const api = fakeApi(
      routes(renterHousehold(), {
        "GET /household": () => householdOf(),
        "GET /household/budget": () => withGym(shared),
        "POST /household/shared-budget-lines": () => {
          shared = false;
          return fail("unavailable");
        },
      }),
    );
    await budget(api);
    await showHousehold();
    await fireEvent.press(gym());
    await settle();
    expect(gym()).not.toBeChecked();
    expect(screen.queryByTestId("budget-household-share-error")).toBeNull();
  });

  it("a read that fails after an earlier one drops what was held, the other person's lines too", async () => {
    let ended = false;
    const api = fakeApi(
      routes(renterHousehold(), {
        "GET /household": () => householdOf(),
        "GET /household/budget": () => (ended ? fail("not-found", 404) : SIGNED_EXAMPLE),
        "POST /household/shared-budget-lines": () => fail("not-found", 404),
      }),
    );
    await budget(api);
    await showHousehold();
    expect(screen.getByLabelText("Groceries, £390.00, Added by Sam")).toBeOnTheScreen();
    ended = true;
    await fireEvent.press(gym());
    await settle();
    await act(async () => jest.advanceTimersByTimeAsync(10_000));
    expect(screen.getByTestId("budget-household-error")).toBeOnTheScreen();
    expect(screen.queryByText(/Added by Sam/)).toBeNull();
    ended = false;
    await fireEvent.press(screen.getByTestId("budget-household-retry"));
    await settle();
    expect(screen.getByLabelText("Groceries, £390.00, Added by Sam")).toBeOnTheScreen();
  });

  it("when the other person has left, the page goes back to the person's own budget", async () => {
    let ended = false;
    const api = fakeApi(
      routes(renterHousehold(), {
        "GET /household": () => (ended ? { household: null, invitation: null } : householdOf()),
        "GET /household/budget": () =>
          ended ? fail("not-found", 404, "household_not_found") : SIGNED_EXAMPLE,
        "POST /household/shared-budget-lines": () => fail("not-found", 404, "household_not_found"),
      }),
    );
    await budget(api);
    await showHousehold();
    ended = true;
    await fireEvent.press(gym());
    await act(async () => jest.advanceTimersByTimeAsync(10_000));
    expect(screen.queryByTestId("budget-household-error")).toBeNull();
    expect(screen.queryByTestId("budget-view-switch")).toBeNull();
    expect(screen.queryByText(/Added by Sam/)).toBeNull();
    expect(screen.getByLabelText(HERO)).toBeOnTheScreen();
  });

  it("when the household has ended, Try again closes the view", async () => {
    let ended = false;
    const api = fakeApi(
      routes(renterHousehold(), {
        "GET /household": () => (ended ? { household: null, invitation: null } : householdOf()),
        "GET /household/budget": () => (ended ? fail("not-found", 404) : SIGNED_EXAMPLE),
        "POST /household/shared-budget-lines": () => fail("not-found", 404),
      }),
    );
    await budget(api);
    await showHousehold();
    ended = true;
    await fireEvent.press(gym());
    await act(async () => jest.advanceTimersByTimeAsync(10_000));
    await fireEvent.press(screen.getByTestId("budget-household-retry"));
    await act(async () => jest.advanceTimersByTimeAsync(10_000));
    expect(screen.queryByTestId("budget-view-switch")).toBeNull();
    expect(screen.getByLabelText(HERO)).toBeOnTheScreen();
  });

  it("reads the shared budget again after a change of the person's own, or on opening it again", async () => {
    const h = renterHousehold();
    const api = fakeApi(
      routes(h, {
        "GET /household": () => householdOf(),
        "GET /household/budget": () => SIGNED_EXAMPLE,
        "POST /budget-entries": (body: unknown) =>
          answered(h.budgetEntries.at(-1), body, { id: "6f1c2a8e-0000-4000-8000-000000000001" }),
      }),
    );
    // The "Add a budget expense" quick action opens its sheet over whichever view is showing.
    await budget(api, NOW, { addRequest: "1" });
    await showHousehold();
    expect(calls(api, "GET", "/household/budget")).toHaveLength(1);
    await user().type(screen.getByLabelText(/^Name/), "Window cleaner");
    await user().type(screen.getByLabelText(/^Amount/), "12");
    await press("Save");
    await settle();
    expect(calls(api, "POST", "/budget-entries")).toHaveLength(1);
    expect(calls(api, "GET", "/household/budget")).toHaveLength(2);
    // Straight there and back, with nothing changed on this phone: the other person's may have.
    await fireEvent.press(screen.getByTestId("budget-view-switch-me"));
    await showHousehold();
    expect(calls(api, "GET", "/household/budget")).toHaveLength(3);
  });
});
