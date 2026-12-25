import { FEATURE_KEYS } from "@flump/api-contract";
import { AI_SET_UP, SET_UP_START } from "@flump/copy/aiSetUp";
import { CLEAR_VIEW } from "@flump/copy/clearView";
import {
  COMMITTED_BATCH,
  EXISTING_ACCOUNTS,
  PREVIEW,
  STAGED_BATCH,
} from "@flump/finance-engine/imports-fixtures";
import { selectPayPage } from "@flump/finance-engine/pay";
import { fireEvent, userEvent, within } from "@testing-library/react-native";
import { router as appRouter, Stack } from "expo-router";
import { act, renderRouter, screen, testRouter, waitFor } from "expo-router/testing-library";
import { Alert, BackHandler, DeviceEventEmitter, Dimensions, Linking } from "react-native";
import TabsLayout from "../../app/(app)/(tabs)/_layout";
import AccountsTab from "../../app/(app)/(tabs)/accounts";
import BudgetTab from "../../app/(app)/(tabs)/budget";
import DebtTab from "../../app/(app)/(tabs)/debt";
import HomeTab from "../../app/(app)/(tabs)/index";
import InvoicingTab from "../../app/(app)/(tabs)/invoicing";
import MoreTab from "../../app/(app)/(tabs)/more";
import MortgageTab from "../../app/(app)/(tabs)/mortgage";
import PayTab from "../../app/(app)/(tabs)/pay";
import PensionTab from "../../app/(app)/(tabs)/pension";
import RetirementTab from "../../app/(app)/(tabs)/retirement";
import SavingsTab from "../../app/(app)/(tabs)/savings";
import TaxTab from "../../app/(app)/(tabs)/tax";
import NotFoundRoute from "../../app/(app)/+not-found";
import * as signedInLayout from "../../app/(app)/_layout";
import AccountDetailRoute from "../../app/(app)/accounts/[id]";
import NetWorthHistoryRoute from "../../app/(app)/accounts/history";
import YourYearRoute from "../../app/(app)/accounts/your-year";
import AiSetUpRoute from "../../app/(app)/ai-set-up";
import BusinessBarLayout from "../../app/(app)/business/(bar)/_layout";
import BusinessCostsRoute from "../../app/(app)/business/(bar)/costs";
import BusinessRoute from "../../app/(app)/business/(bar)/index";
import BusinessMoreRoute from "../../app/(app)/business/(bar)/more";
import BusinessPaymentsRoute from "../../app/(app)/business/(bar)/payments";
import BusinessLayout, {
  unstable_settings as businessSettings,
} from "../../app/(app)/business/_layout";
import BusinessDatesRoute from "../../app/(app)/business/dates";
import BusinessMoneyInRoute from "../../app/(app)/business/money-in";
import BusinessPeopleRoute from "../../app/(app)/business/people";
import CalculatorRoute from "../../app/(app)/calculators/[slug]";
import CheckInRoute from "../../app/(app)/check-in";
import SendFeedbackRoute from "../../app/(app)/feedback";
import HelpAnswerRoute from "../../app/(app)/help/[id]";
import HelpTopicRoute from "../../app/(app)/help/topic/[topic]";
import ImportReviewRoute from "../../app/(app)/imports/[id]";
import ImportsRoute from "../../app/(app)/imports/index";
import LearnGuideRoute from "../../app/(app)/learn/[slug]";
import OnboardingRoute from "../../app/(app)/onboarding";
import MorePageRoute from "../../app/(app)/page/[key]";
import PlanRoute from "../../app/(app)/plan-a-change/[id]";
import PlanAChangeRoute from "../../app/(app)/plan-a-change/index";
import ProfileRoute from "../../app/(app)/profile";
import SearchRoute from "../../app/(app)/search";
import SelfAssessmentSourceRoute from "../../app/(app)/self-assessment/[source]";
import SettingsChangeEmailRoute from "../../app/(app)/settings/change-email";
import SettingsChangePinRoute from "../../app/(app)/settings/change-pin";
import SettingsDeleteAccountRoute from "../../app/(app)/settings/delete-account";
import SettingsRoute from "../../app/(app)/settings/index";
import SettingsPhoneRoute from "../../app/(app)/settings/phone";
import SettingsPlanRoute from "../../app/(app)/settings/plan";
import SettingsPreferencesRoute from "../../app/(app)/settings/preferences";
import SettingsProfileRoute from "../../app/(app)/settings/profile";
import SettingsSecurityRoute from "../../app/(app)/settings/security";
import SettingsWidgetsRoute from "../../app/(app)/settings/widgets";
import SplitCostsRoute from "../../app/(app)/split-costs/index";
import AuthCallback from "../../app/auth/callback";
import type { Session } from "../auth/session";
import type { SessionState } from "../auth/sessionMachine";
import { SessionProvider } from "../auth/SessionProvider";
import type { AppSession } from "../auth/SessionProvider";
import { Text } from "../components/Text/Text";
import { signOutConfirmMessage } from "../copy/auth";
import { DISCARD } from "../copy/forms";
import type { ApiClient } from "../data/apiClient";
import { ApiProvider } from "../data/ApiProvider";
import { ACME } from "../data/businessTestData";
import { fail, fakeApi, fakePage, testQueryClient } from "../data/fakeApi";
import type { FakeRoute } from "../data/fakeApi";
import { onTheWire } from "../data/importsTestData";
import { queryKeys } from "../data/queryKeys";
import { PLAN_ID, savedPlan } from "../data/savedPlansTestData";
import { renterHousehold } from "../features/budget/budgetTestData";
import { household, routes } from "../features/check-in/checkInTestData";
import { ownerHousehold } from "../features/mortgage/mortgageTestData";
import {
  OWNER_PLAN,
  ownerRetirementHousehold,
  retirementPlanDto,
} from "../features/retirement/retirementTestData";
import { answerAlert } from "../testing/answerAlert";
import { savedFrom } from "../testing/bodies";
import { fingerOn } from "../testing/drag";
import { fakeAppLock, TEST_PIN } from "../testing/fakeAppLock";
import { fakeWidgetFigures } from "../testing/fakeWidgetFigures";
import { stringProp } from "../testing/hostTree";
import { ThemeProvider } from "../theme/ThemeProvider/ThemeProvider";
import { linkedPath } from "./nativeIntent";
import { recentPages } from "./recentPages";

/**
 * The signed-in routes as the app wires them (E12 S4, plan 9.7): the real route files under a root
 * that holds a fake session, so the tabs, More, `flump://` links and the session states
 * are tested together. The check-in route is a stand-in; it has its own tests.
 */
function fakeSession(initial: SessionState) {
  let state = initial;
  const listeners = new Set<(s: SessionState) => void>();
  const session = {
    getState: () => state,
    subscribe: (l: (s: SessionState) => void) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    restore: jest.fn(async () => {}),
    retry: jest.fn(async () => {}),
    signIn: jest.fn(async () => {}),
    signOut: jest.fn(async () => {}),
    getAccessToken: () => null,
    refresh: jest.fn(),
    reauthenticate: jest.fn(async () => "confirmed" as const),
  };
  const set = (next: SessionState) => {
    state = next;
    for (const l of listeners) {
      l(state);
    }
  };
  return { session: session as unknown as Session & typeof session, set };
}

/** What the test root holds; set by `openApp` before each render. */
let current: {
  app: AppSession;
  client: ApiClient;
  queryClient: ReturnType<typeof testQueryClient>;
};

function Root() {
  return (
    <ThemeProvider scheme="light">
      <SessionProvider app={current.app}>
        <ApiProvider client={current.client} queryClient={current.queryClient}>
          <Stack screenOptions={{ headerShown: false }} />
        </ApiProvider>
      </SessionProvider>
    </ThemeProvider>
  );
}

/** The household every route test reads unless it passes its own: the check-in fixture's six accounts. */
let data = household();

const withPlus = (features: Array<string>): Record<string, FakeRoute> => ({
  "GET /features": () => ({ features }),
  "GET /me/entitlements": () => ({ plus: false, until: null, source: null, shared: false }),
});

async function openApp(
  initialUrl: string,
  initial: SessionState = { status: "signedIn" },
  h = data,
  seed?: (queryClient: ReturnType<typeof testQueryClient>) => void,
  overrides: Record<string, FakeRoute> = {},
  appOver: Partial<AppSession> = {},
) {
  const app = fakeSession(initial);
  const api = fakeApi(
    routes(h, {
      "GET /retirement-plan": () => ({ plan: retirementPlanDto(h.profile.userId, OWNER_PLAN) }),
      "GET /mcp-tokens": () => [],
      "GET /tax-records": () => [],
      "GET /invoicing/settings": () => ({
        settings: {
          id: null,
          defaultHourlyRate: null,
          businessName: null,
          businessAddress: null,
          businessEmail: null,
          vatNumber: null,
          invoicePrefix: "INV-",
          nextInvoiceSequence: 1,
          defaultPaymentTermsDays: 30,
          createdAt: null,
          updatedAt: null,
        },
      }),
      "GET /work-logs": () => fakePage({ entries: [], nextCursor: null }, null),
      "GET /invoices": () => fakePage({ invoices: [], nextCursor: null }, null),
      ...overrides,
    }),
  );
  const queryClient = testQueryClient();
  seed?.(queryClient);
  current = {
    app: {
      session: app.session,
      api: api.client,
      marketingOrigin: "https://site.test.invalid",
      webAppOrigin: "https://app.test.invalid",
      apiBaseUrl: "https://api.test.invalid",
      ...appOver,
    },
    client: api.client,
    queryClient,
  };
  const router = await renderRouter(
    {
      _layout: Root,
      "(app)/_layout": signedInLayout,
      "(app)/(tabs)/_layout": TabsLayout,
      "(app)/(tabs)/index": HomeTab,
      "(app)/(tabs)/accounts": AccountsTab,
      "(app)/(tabs)/budget": BudgetTab,
      "(app)/(tabs)/pay": PayTab,
      "(app)/(tabs)/tax": TaxTab,
      "(app)/(tabs)/invoicing": InvoicingTab,
      "(app)/(tabs)/savings": SavingsTab,
      "(app)/(tabs)/pension": PensionTab,
      "(app)/(tabs)/retirement": RetirementTab,
      "(app)/(tabs)/debt": DebtTab,
      "(app)/(tabs)/mortgage": MortgageTab,
      "(app)/(tabs)/more": MoreTab,
      "(app)/accounts/[id]": AccountDetailRoute,
      "(app)/accounts/history": NetWorthHistoryRoute,
      "(app)/accounts/your-year": YourYearRoute,
      // The signed-in stack declares the account form's two screens, so the map has them too.
      "(app)/accounts/new": () => <Text>Add account stand-in</Text>,
      "(app)/accounts/[id]/edit": () => <Text>Edit account stand-in</Text>,
      "(app)/page/[key]": MorePageRoute,
      "(app)/plan-a-change/index": PlanAChangeRoute,
      "(app)/plan-a-change/[id]": PlanRoute,
      "(app)/profile": ProfileRoute,
      "(app)/calculators/[slug]": CalculatorRoute,
      "(app)/imports/index": ImportsRoute,
      "(app)/split-costs/index": SplitCostsRoute,
      "(app)/split": () => <Text>Shared group stand-in</Text>,
      "(app)/business/_layout": {
        default: BusinessLayout,
        unstable_settings: businessSettings,
      },
      "(app)/business/(bar)/_layout": BusinessBarLayout,
      "(app)/business/(bar)/index": BusinessRoute,
      "(app)/business/(bar)/costs": BusinessCostsRoute,
      "(app)/business/(bar)/payments": BusinessPaymentsRoute,
      "(app)/business/money-in": BusinessMoneyInRoute,
      "(app)/business/dates": BusinessDatesRoute,
      "(app)/business/people": BusinessPeopleRoute,
      "(app)/business/(bar)/more": BusinessMoreRoute,
      "(app)/imports/[id]": ImportReviewRoute,
      "(app)/learn/[slug]": LearnGuideRoute,
      "(app)/self-assessment/[source]": SelfAssessmentSourceRoute,
      "(app)/settings/index": SettingsRoute,
      "(app)/settings/preferences": SettingsPreferencesRoute,
      "(app)/settings/profile": SettingsProfileRoute,
      "(app)/settings/phone": SettingsPhoneRoute,
      "(app)/settings/widgets": SettingsWidgetsRoute,
      "(app)/settings/plan": SettingsPlanRoute,
      "(app)/settings/security": SettingsSecurityRoute,
      "(app)/settings/change-email": SettingsChangeEmailRoute,
      "(app)/settings/change-pin": SettingsChangePinRoute,
      "(app)/settings/delete-account": SettingsDeleteAccountRoute,
      "(app)/search": SearchRoute,
      "(app)/help/[id]": HelpAnswerRoute,
      "(app)/help/topic/[topic]": HelpTopicRoute,
      "(app)/feedback": SendFeedbackRoute,
      "(app)/+not-found": NotFoundRoute,
      "(app)/check-in": CheckInRoute,
      "(app)/onboarding": OnboardingRoute,
      "(app)/ai-set-up": AiSetUpRoute,
      "auth/callback": AuthCallback,
    },
    { initialUrl },
  );
  // Online, the tab bar waits for the profile before it draws, so let the fake read answer first.
  if (initial.status === "signedIn" && !("GET /user-profile" in overrides)) {
    await waitFor(() =>
      expect(queryClient.getQueryState(queryKeys.userProfile())?.status).toBe("success"),
    );
    // renderRouter runs on fake timers, and the query tells its readers on the next tick.
    await act(async () => {
      jest.advanceTimersByTime(0);
    });
  }
  return { app, router, api };
}

/** The household routes asked, in order (the pay rise tool, E34 C6). */
const householdReads = (api: Awaited<ReturnType<typeof openApp>>["api"]) =>
  api.calls.filter((c) => c.path.startsWith("/household")).map((c) => c.path);
const householdLine = () => screen.queryByTestId("pay-rise-household-child-benefit");
async function includeChildBenefit() {
  const u = userEvent.setup();
  await u.press(await screen.findByTestId("pay-rise-options-toggle"));
  await u.press(screen.getByTestId("pay-rise-child-benefit"));
}

/** The business's name as the switch draws it, or null. */
const drawnName = () => within(screen.getByTestId("space-switch")).queryByText(ACME.business.name);

const NO_BUSINESS = { ...ACME, business: null };

const MENU_PARTS = new Set([
  "sidebar-space",
  "sidebar-add",
  "sidebar-row-home",
  "sidebar-row-settings",
]);
/** The parts of the tablet's menu that wait as the app opens, top to bottom. */
const menuParts = () =>
  screen
    .queryAllByTestId(/^sidebar-/)
    .map((node) => stringProp(node, "testID"))
    .filter((id) => id !== undefined && MENU_PARTS.has(id));

const areaLink = (key: string) => screen.findByTestId(`area-tab-${key}`);

const tab = (name: string) => screen.getByRole("tab", { name });

/** A `flump://` link pressed with the app open and no sheet up, as Expo Router's listener opens it. */
async function openLink(url: string) {
  const path = linkedPath(url);
  await act(async () => {
    if (path !== null) {
      const asLink: object = { __internal__popToNavigator: true };
      appRouter.navigate(path, asLink);
    }
  });
}

/** A route in the router's state, as far as these tests read it. */
interface RouteNode {
  readonly name?: string;
  readonly state?: { readonly index?: number; readonly routes: ReadonlyArray<RouteNode> };
}

/** The router's whole state, below expo-router's own `__root` route. */
const routerTree = (router: Awaited<ReturnType<typeof openApp>>["router"]) =>
  router.getRouterState() as RouteNode["state"] | undefined;

/**
 * The focused signed-in stack's route names, bottom first. One `(tabs)` at the bottom means Back
 * never lands on a second copy of the tabs. (`canGoBack` cannot say this: on any tab but Home the
 * tabs' own Back to Home makes it true.)
 */
function appStack(router: Awaited<ReturnType<typeof openApp>>["router"]): Array<string> {
  type Node = RouteNode;
  // Down the focused route at each level, so with two `(app)` routes at the root it reads the one shown.
  const find = (node: Node | undefined): Node | undefined => {
    if (!node || node.name === "(app)") {
      return node;
    }
    const routes = node.state?.routes ?? [];
    return find(routes[node.state?.index ?? routes.length - 1]);
  };
  return find({ state: routerTree(router) })?.state?.routes.map((r) => r.name ?? "") ?? [];
}

/**
 * Android opens the app at the sign-in redirect too; its `<Redirect href="/">` leaves a second
 * `(app)` on the root stack, so `router.canDismiss()` is true even on a tab.
 */
async function withRootHistory(h = household()) {
  const opened = await openApp("/", { status: "signedIn" }, h);
  await act(async () => appRouter.push("/auth/callback"));
  await screen.findByTestId("home");
  // The root layout's stack, inside expo-router's own `__root` route.
  const rootStack = routerTree(opened.router)?.routes[0]?.state?.routes.map((r) => r.name);
  expect(rootStack).toEqual(["(app)", "(app)"]);
  expect(appRouter.canDismiss()).toBe(true);
  return opened;
}

/** A failed read of the business is tried again, long after the test has ended. */
const retriesBusiness = (queryClient: ReturnType<typeof testQueryClient>) =>
  queryClient.setQueryDefaults(queryKeys.business(), { retry: 1, retryDelay: 60_000 });

/** A read that answers only when the test says so. */
function held<T>(value: T) {
  let answer: ((body: T) => void) | undefined;
  const answered = new Promise<T>((resolve) => {
    answer = resolve;
  });
  return { route: () => answered, release: () => answer?.(value) };
}

const noRouterPage = () => {
  expect(screen.queryByText(/Unmatched Route/)).toBeNull();
  expect(screen.queryByText(/Sitemap/)).toBeNull();
};

const openDatesReminder = () =>
  act(async () => appRouter.push("/business/dates", { withAnchor: true }));

const backButton = () => screen.queryByRole("button", { name: "Back" });

const ownPage = () =>
  expect(screen.getByText("The link may be old or mistyped.")).toBeOnTheScreen();

// A phone's window: Jest's own (750 wide) is a tablet's, which has the sidebar, not the tab bar
// (tablet plan, piece 2; its routes are tested at the end of this file).
beforeEach(() => {
  jest
    .spyOn(Dimensions, "get")
    .mockReturnValue({ width: 390, height: 844, scale: 3, fontScale: 1 });
});
afterEach(() => jest.restoreAllMocks());

/** A profile whose set-up has not begun. */
const BEFORE_SETUP = {
  userId: "u1",
  onboardingCompleted: false,
  introsSeen: [],
  updatedAt: "2026-11-01T10:00:00.000Z",
};
/** Opens the app before set-up, which goes to the tour, and presses the way straight in, its save answered by `patch`. */
async function goStraightIn(patch: FakeRoute) {
  const h = household();
  const { router } = await openApp(
    "/",
    { status: "signedIn" },
    { ...h, profile: { ...h.profile, ...BEFORE_SETUP } },
    undefined,
    {
      "GET /features": () => ({ features: [...FEATURE_KEYS] }),
      "GET /split-groups": () => ({ groups: [] }),
      // Nothing added yet, so Home keeps the way back to set-up.
      "GET /accounts": () => [],
      "GET /budget-entries": () => [],
      "PATCH /user-profile": patch,
    },
  );
  const user = userEvent.setup();
  await user.press(await screen.findByRole("button", { name: "Get started" }));
  await user.press(screen.getByRole("checkbox", { name: "Splitting costs with others" }));
  await user.press(screen.getByRole("button", { name: "Go straight to Group expenses" }));
  return router;
}

describe("the signed-in routes", () => {
  beforeEach(() => {
    data = household();
    jest.useRealTimers();
    jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    // Calls from an earlier test are not this test's.
    jest.mocked(Linking.openURL).mockClear();
  });
  afterEach(() => jest.restoreAllMocks());

  it("opens on Clear view for a person who chose it, with its title and no bubbles", async () => {
    await openApp("/", { status: "signedIn" }, data, undefined, {
      "GET /user-profile": () => ({ ...data.profile, clearView: true }),
    });
    expect(await screen.findByTestId("clear-view-figures")).toBeOnTheScreen();
    expect(screen.getByTestId("page-title")).toHaveTextContent(CLEAR_VIEW.title);
    expect(screen.queryByTestId("home")).toBeNull();
    for (const bubbles of ["header-orbs", "page-foot-bubbles"]) {
      expect(screen.queryByTestId(bubbles, { includeHiddenElements: true })).toBeNull();
    }
    expect(screen.getByTestId("tab-budget")).toBeOnTheScreen();
  });

  it("never draws Home first while the areas are still being read", async () => {
    const areas: { answer?: (value: unknown) => void } = {};
    await openApp("/", { status: "signedIn" }, data, undefined, {
      "GET /user-profile": () => ({ ...data.profile, clearView: true }),
      "GET /features": () =>
        new Promise((resolve) => {
          areas.answer = resolve;
        }),
    });
    expect(await screen.findByRole("progressbar")).toBeOnTheScreen();
    expect(screen.queryByTestId("home")).toBeNull();
    expect(screen.queryByTestId("header-orbs", { includeHiddenElements: true })).toBeNull();
    await act(async () => areas.answer?.({ features: ["clearView", "budget"] }));
    expect(await screen.findByTestId("clear-view-figures")).toBeOnTheScreen();
  });

  it("opens on Home while Clear view is closed to the person, whatever they chose", async () => {
    await openApp("/", { status: "signedIn" }, data, undefined, {
      "GET /user-profile": () => ({ ...data.profile, clearView: true }),
      "GET /features": () => ({ features: ["budget", "accountsList"] }),
    });
    expect(await screen.findByTestId("home-hero")).toBeOnTheScreen();
    expect(screen.queryByTestId("clear-view")).toBeNull();
  });

  it("opens on Home with the tab bar, Home selected", async () => {
    const { router } = await openApp("/");
    expect(router.getPathname()).toBe("/");
    expect(await screen.findByTestId("home-hero")).toBeOnTheScreen();
    expect(screen.getAllByRole("tab").map((t) => stringProp(t, "testID"))).toEqual([
      "tab-home",
      "tab-budget",
      "tab-taxAndPay",
      "tab-savings",
      "tab-more",
    ]);
    expect(tab("Home").props.accessibilityState).toMatchObject({ selected: true });
  });

  it("the Budget tab is the app's own page (S10): the canned household's empty budget", async () => {
    const { router } = await openApp("/");
    const user = userEvent.setup();
    await user.press(tab("Budget"));
    expect(router.getPathname()).toBe("/budget");
    expect(tab("Budget").props.accessibilityState).toMatchObject({ selected: true });
    expect(await screen.findByText("No budget yet")).toBeOnTheScreen();
    expect(screen.queryByText(/This page is not in the app yet/)).toBeNull();
    // S15: the empty budget's action opens the app's own setup wizard, never the website.
    await user.press(screen.getByRole("button", { name: "Add common budget items" }));
    expect(await screen.findByText("Set up your budget")).toBeOnTheScreen();
    expect(Linking.openURL).not.toHaveBeenCalled();
  });

  it("the Income tab is the app's own page (S13): the canned profile has no salary yet", async () => {
    const { router } = await openApp("/");
    await userEvent.setup().press(tab("Income"));
    expect(router.getPathname()).toBe("/pay");
    expect(tab("Income").props.accessibilityState).toMatchObject({ selected: true });
    expect(
      await screen.findByText(
        "Add your salary before tax to see an estimate of your take-home pay.",
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByText(/This page is not in the app yet/)).toBeNull();
  });

  it("the header's menu button opens More, which has no menu button of its own", async () => {
    const { router } = await openApp("/budget");
    await userEvent.setup().press(screen.getByRole("button", { name: "Open More" }));
    expect(router.getPathname()).toBe("/more");
    expect(tab("More").props.accessibilityState).toMatchObject({ selected: true });
    expect(screen.queryByRole("button", { name: "Open More" })).toBeNull();
  });

  it("Settings' Connect AI row opens the app's Connect AI screen, not the browser (S16)", async () => {
    const { router } = await openApp("/settings");
    const user = userEvent.setup();
    await user.press(screen.getByRole("link", { name: "Connect AI" }));
    expect(router.getPathname()).toBe("/page/connectAi");
    expect(await screen.findByTestId("connect-ai")).toBeOnTheScreen();
    expect(screen.queryByText(/This page is not in the app yet/)).toBeNull();
    expect(Linking.openURL).not.toHaveBeenCalled();
  });

  it("flump://page/takeHome redirects to /pay instead of showing ComingSoon", async () => {
    const { router } = await openApp("/page/takeHome");
    expect(router.getPathname()).toBe("/pay");
    expect(await screen.findByTestId("pay")).toBeOnTheScreen();
    expect(screen.queryByTestId("coming-soon-takeHome")).toBeNull();
    expect(Linking.openURL).not.toHaveBeenCalled();
  });

  it("Home's Budget card opens the Budget tab's setup wizard in the app when nothing is saved", async () => {
    const h = household();
    const { router } = await openApp(
      "/",
      { status: "signedIn" },
      {
        ...h,
        profile: {
          ...h.profile,
          dashboardWidgets: ["budget"],
          setupChecklistCompletedSteps: ["budget"],
        },
      },
    );
    await userEvent.setup().press(await screen.findByTestId("home-card-budget-link"));
    expect(router.getPathname()).toBe("/budget");
    expect(await screen.findByTestId("budget-wizard")).toBeOnTheScreen();
    expect(Linking.openURL).not.toHaveBeenCalled();
  });

  it("Home's section cards open their pages in the app", async () => {
    const h = household([{ name: "Easy access", type: "Saving", balance: 3200 }]);
    const { router } = await openApp(
      "/",
      { status: "signedIn" },
      { ...h, profile: { ...h.profile, dashboardWidgets: ["savings"] } },
    );
    await userEvent.setup().press(await screen.findByTestId("home-card-savings-link"));
    expect(router.getPathname()).toBe("/savings");
    expect(Linking.openURL).not.toHaveBeenCalled();
  });

  it("/pay?edit=1 opens the pay details sheet", async () => {
    const { router } = await openApp("/pay?edit=1");
    expect(router.getPathname()).toBe("/pay");
    expect(await screen.findByTestId("pay-details-sheet")).toBeOnTheScreen();
    expect(Linking.openURL).not.toHaveBeenCalled();
  });

  it("Cards and loans' UK debt calculators link opens the app's Calculators list", async () => {
    const { router } = await openApp("/page/debt");
    await userEvent.setup().press(await screen.findByRole("link", { name: "UK debt calculators" }));
    expect(router.getPathname()).toBe("/page/tools");
    expect(await screen.findByTestId("calculators")).toBeOnTheScreen();
    expect(Linking.openURL).not.toHaveBeenCalled();
  });

  it("a debt's Set a month to finish by opens its page to set one, and Back returns", async () => {
    const { router } = await openApp("/page/debt");
    await userEvent
      .setup()
      .press(await screen.findByRole("link", { name: "Set a month to finish by for Credit card" }));
    expect(router.getPathname()).toBe(`/accounts/${data.idOf("Credit card")}`);
    expect(router.getSearchParams()).toMatchObject({ payoff: "1", opener: "debt" });
    expect(await screen.findByRole("button", { name: "Set a month" })).toBeOnTheScreen();
    await act(async () => appRouter.back());
    expect(router.getPathname()).toBe("/page/debt");
  });

  it("Settings Security has no Connect AI row: Connect AI is its own Settings page, as on web", async () => {
    await openApp("/settings/security");
    expect(await screen.findByTestId("settings-security")).toBeOnTheScreen();
    expect(screen.queryByRole("link", { name: "Connect AI" })).toBeNull();
  });

  describe("Settings Plan, while the plus area is", () => {
    it("open: the row opens /settings/plan with the plan on it", async () => {
      const { router } = await openApp(
        "/settings",
        undefined,
        undefined,
        undefined,
        withPlus(["plus"]),
      );
      await userEvent.setup().press(await screen.findByRole("link", { name: "Plan" }));
      expect(router.getPathname()).toBe("/settings/plan");
      expect(await screen.findByTestId("settings-plan-name")).toHaveTextContent("Flump");
    });

    it("closed: no row, a link to it opens Settings, and the plan is never read", async () => {
      const { router, api } = await openApp(
        "/settings/plan",
        undefined,
        undefined,
        undefined,
        withPlus([]),
      );
      await waitFor(() => expect(router.getPathname()).toBe("/settings"));
      expect(await screen.findByRole("link", { name: "Data" })).toBeOnTheScreen();
      expect(screen.queryByRole("link", { name: "Plan" })).toBeNull();
      expect(api.calls.some((c) => c.path === "/me/entitlements")).toBe(false);
    });
  });

  it("More's Settings row opens the Settings list, whose rows open their pages (S9)", async () => {
    const { router } = await openApp("/more");
    const user = userEvent.setup();
    await user.press(screen.getByRole("link", { name: "Settings" }));
    expect(router.getPathname()).toBe("/settings");
    expect(screen.getByRole("header", { name: "Settings" })).toBeOnTheScreen();
    await user.press(screen.getByRole("link", { name: "This phone" }));
    expect(router.getPathname()).toBe("/settings/phone");
    expect(screen.getByRole("radio", { name: "System" })).toBeOnTheScreen();
  });

  it("This phone opens Home screen, where turning figures on puts them on the home screen (F4)", async () => {
    const { figures, shown, hideAmounts } = await fakeWidgetFigures();
    const { router } = await openApp(
      "/settings/phone",
      undefined,
      undefined,
      undefined,
      undefined,
      {
        widgetFigures: figures,
      },
    );
    const user = userEvent.setup();
    await user.press(await screen.findByRole("link", { name: "Home screen" }));
    expect(router.getPathname()).toBe("/settings/widgets");
    expect(shown.get("oneFigure")?.value).toBe("Off");
    expect(screen.queryByTestId("widget-oneFigure")).toBeNull();
    await user.press(screen.getByTestId("widget-figures-switch"));
    await user.press(await screen.findByTestId("widget-pick-oneFigure"));
    await user.press(screen.getByTestId("widget-pick-oneFigure-option-netWorth"));
    await waitFor(() => expect(shown.get("oneFigure")?.value).toMatch(/£/));
    expect(
      (await screen.findByTestId("widget-oneFigure-preview")).props.accessibilityLabel,
    ).toEqual(expect.stringContaining(`${shown.get("oneFigure")?.value}`));
    await act(async () => hideAmounts.set("on"));
    expect(shown.get("oneFigure")?.value).toBe("Hidden");
    expect(screen.getByTestId("widget-hidden-rule")).toHaveTextContent(/says Hidden/);
  });

  it("with no widgets in the build, This phone has no Home screen row and the link goes there", async () => {
    const { router } = await openApp("/settings/widgets");
    await waitFor(() => expect(router.getPathname()).toBe("/settings/phone"));
    expect(screen.queryByRole("link", { name: "Home screen" })).toBeNull();
  });

  it("Profile and Settings are tabs: one takes the other's place, and Back leaves both", async () => {
    const { router } = await openApp("/more");
    const user = userEvent.setup();
    await user.press(await screen.findByRole("link", { name: "Profile" }));
    expect(router.getPathname()).toBe("/profile");
    expect(await screen.findByTestId("profile-money-basics")).toBeOnTheScreen();
    expect(await areaLink("profile")).toBeSelected();
    await user.press(await areaLink("settings"));
    expect(appStack(router)).toEqual(["(tabs)", "settings/index"]);
    expect(await areaLink("settings")).toBeSelected();
    expect(screen.getByRole("link", { name: "Settings" })).toHaveProp(
      "accessibilityHint",
      "Profile pages, 2 of 2",
    );
    await user.press(await areaLink("profile"));
    expect(appStack(router)).toEqual(["(tabs)", "profile"]);
    await user.press(screen.getByRole("button", { name: "Back" }));
    expect(router.getPathname()).toBe("/more");
  });

  it("a tab goes back to its page where a link put this one on top of it, not to a second copy", async () => {
    const { router } = await openApp("/profile");
    await act(async () => appRouter.push("/settings"));
    await userEvent.setup().press(await areaLink("profile"));
    expect(appStack(router)).toEqual(["(tabs)", "profile"]);
  });

  it("a page under Settings has no tabs, only Back to the list", async () => {
    await openApp("/settings/security");
    expect(await screen.findByTestId("settings-security")).toBeOnTheScreen();
    expect(screen.queryByTestId("area-tabs")).toBeNull();
  });

  it("More's Home tile opens the Home tab, and Mortgage estimates its own page", async () => {
    const { router } = await openApp("/more");
    const user = userEvent.setup();
    await user.press(await screen.findByRole("link", { name: "Mortgage estimates" }));
    expect(router.getPathname()).toBe("/page/mortgage-estimates");
    await user.press(screen.getByRole("button", { name: "Back" }));
    await user.press(screen.getByRole("link", { name: "Home" }));
    expect(router.getPathname()).toBe("/");
    expect(tab("Home").props.accessibilityState).toMatchObject({ selected: true });
  });

  it("Profile's Edit pay details opens the Income tab's sheet in the one set of tabs", async () => {
    const { router } = await openApp("/profile");
    await userEvent.setup().press(await screen.findByTestId("profile-edit-pay"));
    expect(router.getPathname()).toBe("/pay");
    expect(await screen.findByTestId("pay-details-sheet")).toBeOnTheScreen();
    expect(appStack(router)).toEqual(["(tabs)"]);
    expect(tab("Income").props.accessibilityState).toMatchObject({ selected: true });
  });

  it("Profile's Change email opens its page, and goes back to Profile once the email has changed", async () => {
    const { router } = await openApp(
      "/profile",
      undefined,
      undefined,
      undefined,
      {},
      {
        accountData: PANE_ACCOUNT_DATA,
      },
    );
    const user = userEvent.setup();
    await user.press(await screen.findByTestId("settings-profile-change-email"));
    expect(router.getPathname()).toBe("/settings/change-email");
    await user.type(await screen.findByTestId("change-email-address"), "new@example.com");
    await user.press(screen.getByTestId("change-email-submit"));
    await user.type(await screen.findByTestId("change-email-code"), "123456");
    await user.press(screen.getByTestId("change-email-submit"));
    await user.press(await screen.findByTestId("change-email-back"));
    expect(router.getPathname()).toBe("/profile");
  });

  it("Profile's Security row opens Security, where the PIN is changed, and Back returns", async () => {
    const { lock, pin } = fakeAppLock();
    await lock.start();
    await lock.unlockWithPin(TEST_PIN);
    const { router } = await openApp(
      "/profile",
      undefined,
      undefined,
      undefined,
      {},
      { appLock: lock },
    );
    const user = userEvent.setup();
    await user.press(await screen.findByTestId("settings-row-security"));
    expect(router.getPathname()).toBe("/settings/security");
    await user.press(await screen.findByTestId("settings-change-pin"));
    expect(router.getPathname()).toBe("/settings/change-pin");
    for (const [field, digits] of [
      ["current-pin", TEST_PIN],
      ["new-pin", "804462"],
      ["new-pin", "804462"],
    ] as const) {
      const input = await screen.findByTestId(field);
      await act(async () => {
        await fireEvent.changeText(input, digits);
      });
    }
    await user.press(await screen.findByTestId("change-pin-back"));
    expect(router.getPathname()).toBe("/settings/security");
    expect(await pin.check("804462")).toEqual({ result: "right" });
    await act(async () => appRouter.back());
    expect(router.getPathname()).toBe("/profile");
  });

  it("a forgotten PIN replaced from Change PIN comes back on Security, not on the old PIN", async () => {
    const { lock } = fakeAppLock({ kind: null });
    await lock.start();
    await lock.unlockWithPin(TEST_PIN);
    const { router } = await openApp(
      "/settings/security",
      undefined,
      undefined,
      undefined,
      {},
      { appLock: lock },
    );
    const user = userEvent.setup();
    await user.press(await screen.findByTestId("settings-change-pin"));
    await user.press(await screen.findByTestId("change-pin-replace"));
    for (const digits of ["804462", "804462"]) {
      const input = await screen.findByTestId("new-pin");
      await act(async () => {
        await fireEvent.changeText(input, digits);
      });
    }
    expect(await screen.findByTestId("settings-app-lock")).toBeOnTheScreen();
    expect(router.getPathname()).toBe("/settings/security");
  });

  it.each([true, false])(
    "Change PIN offers Face ID only while Flump does not use it (used: %s)",
    async (used) => {
      const { lock, pin } = fakeAppLock({ biometricsOn: used });
      await lock.start();
      await lock.unlockWithPin(TEST_PIN);
      const { router } = await openApp(
        "/settings/security",
        undefined,
        undefined,
        undefined,
        {},
        { appLock: lock },
      );
      const user = userEvent.setup();
      await user.press(await screen.findByTestId("settings-change-pin"));
      for (const [field, digits] of [
        ["current-pin", TEST_PIN],
        ["new-pin", "804462"],
        ["new-pin", "804462"],
      ] as const) {
        const input = await screen.findByTestId(field);
        await act(async () => {
          await fireEvent.changeText(input, digits);
        });
      }
      await screen.findByTestId("change-pin-done");
      if (used) {
        expect(screen.queryByTestId("change-pin-offer")).toBeNull();
        return;
      }
      await user.press(screen.getByTestId("change-pin-offer"));
      expect(await screen.findByTestId("settings-app-lock")).toBeOnTheScreen();
      expect(router.getPathname()).toBe("/settings/security");
      expect(await pin.read()).toMatchObject({ biometrics: true });
    },
  );

  it("a sign-in confirmed with a page opened over Change PIN goes on to choosing a PIN at once", async () => {
    const { lock } = fakeAppLock({ kind: null });
    await lock.start();
    await lock.unlockWithPin(TEST_PIN);
    await openApp("/settings/security", undefined, undefined, undefined, {}, { appLock: lock });
    const signIn = Promise.withResolvers<"confirmed">();
    jest.spyOn(current.app.session, "reauthenticate").mockReturnValueOnce(signIn.promise);
    const user = userEvent.setup();
    await user.press(await screen.findByTestId("settings-change-pin"));
    await user.press(await screen.findByTestId("change-pin-replace"));
    await act(async () => appRouter.push("/settings/preferences"));
    expect(lock.getPhase()).toBe("unlocked");
    await act(async () => signIn.resolve("confirmed"));
    expect(lock.getPhase()).toBe("setPin");
    expect(await screen.findByTestId("new-pin")).toBeOnTheScreen();
  });

  it("flump://settings/profile lands on Profile and ?focus=net-worth lands on Preferences", async () => {
    const first = await openApp("/settings/profile");
    expect(first.router.getPathname()).toBe("/profile");
    expect(await screen.findByTestId("profile-money-basics")).toBeOnTheScreen();
    await screen.unmount();
    const second = await openApp("/settings/profile?focus=net-worth");
    expect(second.router.getPathname()).toBe("/settings/preferences");
    expect(second.router.getSearchParams()).toEqual({ focus: "net-worth" });
    expect(await screen.findByText("What counts in your net worth")).toBeOnTheScreen();
  });

  it("Retirement's Add your year of birth opens Profile at it; once saved, Back shows the estimate", async () => {
    const h = ownerRetirementHousehold();
    const noYear = { ...h, profile: { ...h.profile, birthYear: null } };
    const { router } = await openApp(
      "/page/retirement",
      { status: "signedIn" },
      noYear,
      undefined,
      {
        "PATCH /user-profile": () => ({ ...noYear.profile, birthYear: 1982 }),
      },
    );
    const user = userEvent.setup();
    await user.press(await screen.findByText("Add your year of birth"));
    expect(router.getPathname()).toBe("/profile");
    expect(router.getSearchParams()).toMatchObject({ focus: "birth-year" });
    const year = await screen.findByTestId("settings-birthYear");
    await fireEvent.changeText(year, "1982");
    await fireEvent(year, "blur");
    expect(await screen.findByTestId("settings-saved")).toHaveTextContent("Saved");
    await act(async () => appRouter.back());
    expect(router.getPathname()).toBe("/page/retirement");
    expect(screen.queryByText("Add your year of birth")).toBeNull();
    expect(screen.getByTestId("retirement-strip")).toBeOnTheScreen();
  });

  it("Edit pay details' Open Profile opens Profile at the year of birth", async () => {
    const { router } = await openApp("/pay?edit=1");
    await userEvent.setup().press(await screen.findByRole("link", { name: "Open Profile" }));
    expect(router.getPathname()).toBe("/profile");
    expect(router.getSearchParams()).toEqual({ focus: "birth-year" });
  });

  it("not set up: Finish setting up opens the app's own setup, never the browser (S15)", async () => {
    const h = household();
    const notSetUp = { ...h, profile: { ...h.profile, onboardingCompleted: false } };
    const { router } = await openApp("/", { status: "signedIn" }, notSetUp);
    await userEvent.setup().press(await screen.findByRole("button", { name: "Finish setting up" }));
    expect(await screen.findByTestId("onboarding")).toBeOnTheScreen();
    expect(router.getPathname()).toBe("/onboarding");
    expect(Linking.openURL).not.toHaveBeenCalled();
  });

  it("never set up: opens straight on set-up over the tabs, and Back comes to Home, once", async () => {
    const h = household();
    const { router } = await openApp(
      "/",
      { status: "signedIn" },
      { ...h, profile: { ...h.profile, ...BEFORE_SETUP } },
    );
    expect(await screen.findByTestId("intro-tour")).toBeOnTheScreen();
    expect(router.getPathname()).toBe("/onboarding");
    expect(screen.queryByTestId("header-back")).toBeNull();
    // Nothing of Home shows while the tour slides over it.
    expect(
      screen.queryByRole("button", { name: "Finish setting up", includeHiddenElements: true }),
    ).toBeNull();
    await userEvent.setup().press(screen.getByTestId("intro-tour-bar-back"));
    expect(router.getPathname()).toBe("/");
    expect(await screen.findByRole("button", { name: "Finish setting up" })).toBeOnTheScreen();
    expect(appStack(router)).toEqual(["(tabs)"]);
  });

  it("opened again from a page over it, set-up comes to the front as it was left, never twice", async () => {
    const h = household();
    const { router } = await openApp(
      "/",
      { status: "signedIn" },
      { ...h, profile: { ...h.profile, ...BEFORE_SETUP } },
    );
    await userEvent.setup().press(await screen.findByRole("button", { name: "Get started" }));
    await act(async () => appRouter.push("/settings"));
    await act(async () => appRouter.push("/onboarding"));
    expect(router.getPathname()).toBe("/onboarding");
    expect(appStack(router).filter((name) => name === "onboarding")).toHaveLength(1);
    expect(screen.getByTestId("setup-question")).toBeOnTheScreen();
  });

  it("the phone's Back closes a page opened over the tour, then goes back in the tour", async () => {
    const listeners = new Set<Parameters<typeof BackHandler.addEventListener>[1]>();
    jest.spyOn(BackHandler, "addEventListener").mockImplementation((_event, listener) => {
      listeners.add(listener);
      return { remove: () => void listeners.delete(listener) };
    });
    const pressBack = () =>
      act(async () => {
        [...listeners]
          .toReversed()
          .some((pressed) => pressed({ type: "hardwareBackPress", timeStamp: 0 }) === true);
      });
    const h = household();
    const { router } = await openApp(
      "/",
      { status: "signedIn" },
      { ...h, profile: { ...h.profile, ...BEFORE_SETUP } },
    );
    await userEvent.setup().press(await screen.findByRole("button", { name: "Get started" }));
    await act(async () => appRouter.push("/settings"));
    await pressBack();
    expect(router.getPathname()).toBe("/onboarding");
    expect(screen.getByTestId("setup-question")).toBeOnTheScreen();
    await pressBack();
    expect(router.getPathname()).toBe("/onboarding");
    expect(screen.queryByTestId("setup-question")).toBeNull();
  });

  it.each([
    ["has seen the tour", { introsSeen: ["tour"] }],
    ["has finished set-up", { onboardingCompleted: true }],
  ])("someone who %s stays on Home", async (_who, profile) => {
    const h = household();
    const { router } = await openApp(
      "/",
      { status: "signedIn" },
      { ...h, profile: { ...h.profile, ...BEFORE_SETUP, ...profile } },
    );
    expect(await screen.findByTestId("page-title")).toBeOnTheScreen();
    expect(router.getPathname()).toBe("/");
  });

  describe("straight to Group expenses, with no figures typed", () => {
    it("opens it in set-up's place, over the tabs", async () => {
      const router = await goStraightIn((body) =>
        savedFrom(BEFORE_SETUP, body, { updatedAt: "2026-11-01T10:00:01.000Z" }),
      );
      await waitFor(() => expect(router.getPathname()).toBe("/split-costs"));
      await act(async () => appRouter.back());
      expect(router.getPathname()).toBe("/");
      expect(await screen.findByTestId("finish-setup-row")).toBeOnTheScreen();
    });

    it("opens nothing when the person went back before it was saved", async () => {
      let answer: (() => void) | undefined;
      const router = await goStraightIn(
        (body) =>
          new Promise((resolve) => {
            answer = () => resolve(savedFrom(BEFORE_SETUP, body));
          }),
      );
      await act(async () => appRouter.back());
      await act(async () => answer?.());
      expect(router.getPathname()).toBe("/");
      expect(screen.queryByTestId("onboarding")).toBeNull();
    });

    it("shows set-up on the way back from a page opened over it while it saved", async () => {
      let answer: (() => void) | undefined;
      const router = await goStraightIn(
        (body) =>
          new Promise((resolve) => {
            answer = () => resolve(savedFrom(BEFORE_SETUP, body));
          }),
      );
      await act(async () => appRouter.push("/settings"));
      await act(async () => answer?.());
      expect(router.getPathname()).toBe("/settings");
      await act(async () => appRouter.back());
      expect(router.getPathname()).toBe("/onboarding");
      expect(await screen.findByTestId("onboarding")).toBeOnTheScreen();
      expect(screen.queryByTestId("intro-tour")).toBeNull();
    });
  });

  describe("bringing figures in with an AI app", () => {
    const AI_AREAS = ["aiSetUp", "connectAi", "imports", "plus", "accountsList"];
    const withAi = (features = AI_AREAS): Record<string, FakeRoute> => ({
      "GET /features": () => ({ features }),
      "GET /me/entitlements": () => ({ plus: true, until: null, source: null, shared: false }),
      "GET /mcp-connections": () => fakePage([], null),
      "GET /imports": () => [],
    });
    const openAi = (over = withAi(), h = household()) =>
      openApp("/ai-set-up", { status: "signedIn" }, h, undefined, over);

    it("opens on its own page once set-up is done, and starts again on the next visit", async () => {
      const { router } = await openAi();
      await userEvent.setup().press(await screen.findByRole("radio", { name: /^Claude/ }));
      await userEvent.setup().press(screen.getByRole("button", { name: AI_SET_UP.next }));
      expect(await screen.findByText(AI_SET_UP.before.hasPlus)).toBeOnTheScreen();
      await userEvent.setup().press(screen.getByRole("button", { name: AI_SET_UP.close }));
      await waitFor(() => expect(router.getPathname()).toBe("/"));
      await act(async () => appRouter.push("/ai-set-up"));
      expect(await screen.findByRole("radio", { name: /^Claude/ })).not.toBeChecked();
    });

    it("goes Home while the switch is off", async () => {
      const { router } = await openAi(withAi(AI_AREAS.slice(1)));
      await waitFor(() => expect(router.getPathname()).toBe("/"));
    });

    it("goes to set-up when that is not finished", async () => {
      const h = household();
      const profile = { ...h.profile, onboardingCompleted: false, introsSeen: ["tour"] };
      const { router } = await openAi(withAi(), { ...h, profile });
      await waitFor(() => expect(router.getPathname()).toBe("/onboarding"));
      expect(await screen.findByText(SET_UP_START.title)).toBeOnTheScreen();
    });
  });

  it("setup already finished: /onboarding goes to Home (S15)", async () => {
    const { router } = await openApp("/onboarding");
    expect(await screen.findByTestId("home")).toBeOnTheScreen();
    expect(router.getPathname()).toBe("/");
    expect(appStack(router)).toEqual(["(tabs)"]);
  });

  it("/budget?setup=common opens the budget wizard once (S15)", async () => {
    await openApp("/budget?setup=common");
    expect(await screen.findByTestId("budget-wizard")).toBeOnTheScreen();
  });

  it("Pay details Open Your pension navigates to /page/pension; Pension Set your region opens /pay?edit=1", async () => {
    const h = household([{ name: "Pension pot", type: "Pension", balance: 25_000 }]);
    h.profile.annualSalary = 115_000;
    h.profile.employmentType = "employed";
    h.profile.taxRegion = null;
    const { router } = await openApp("/pay", { status: "signedIn" }, h);
    await userEvent.setup().press(await screen.findByRole("button", { name: "Edit pay details" }));
    expect(await screen.findByTestId("pay-details-sheet")).toBeOnTheScreen();
    await userEvent.setup().press(screen.getByRole("link", { name: "Open Your pension" }));
    expect(router.getPathname()).toBe("/page/pension");
    expect(await screen.findByTestId("pension")).toBeOnTheScreen();

    await userEvent.setup().press(await screen.findByRole("button", { name: "About Tax region" }));
    await userEvent.setup().press(screen.getByRole("link", { name: "Set your region" }));
    expect(router.getPathname()).toBe("/pay");
    expect(await screen.findByTestId("pay-details-sheet")).toBeOnTheScreen();
    // Back to the one set of tabs beneath /page/pension, not a second set on top of it.
    expect(appStack(router)).toEqual(["(tabs)"]);
    expect(Linking.openURL).not.toHaveBeenCalled();
  });

  it("flump://page/settings opens the Settings list, not a placeholder (S9)", async () => {
    const { router } = await openApp("/page/settings");
    expect(await screen.findByTestId("settings")).toBeOnTheScreen();
    expect(router.getPathname()).toBe("/settings");
    expect(screen.queryByText(/This page is not in the app yet/)).toBeNull();
  });

  it("Accounts' Change what counts opens Settings > Preferences, never the browser (S9)", async () => {
    // The profile leaves the student loan out, so the line offers to change what counts.
    const { router } = await openApp(
      "/accounts",
      { status: "signedIn" },
      household([
        { name: "Current account", type: "Current", balance: 3000, oct: 2800 },
        { name: "Student loan", type: "Student Loan", balance: -38_500, oct: -38_620 },
      ]),
    );
    await userEvent.setup().press(await screen.findByRole("link", { name: "Change what counts" }));
    expect(router.getPathname()).toBe("/settings/preferences");
    expect(router.getSearchParams()).toEqual({ focus: "net-worth" });
    expect(await screen.findByText("What counts in your net worth")).toBeOnTheScreen();
    expect(Linking.openURL).not.toHaveBeenCalled();
  });

  it.each([
    ["/budget", "Budget"],
    ["/more", "More"],
  ])("flump:/%s opens that tab", async (url, name) => {
    await openApp(url);
    expect(tab(name).props.accessibilityState).toMatchObject({ selected: true });
  });

  it.each([
    ["/accounts", "Your accounts"],
    ["/budget", "Your budget"],
    ["/page/mortgage", "Your mortgage"],
    ["/page/pension", "Your pension"],
    ["/page/debt", "Cards and loans"],
    ["/pay", "Income"],
    ["/page/savings", "Your savings"],
    ["/page/retirement", "Your retirement"],
    ["/page/tax", "Self Assessment"],
    ["/page/invoicing", "Work log and invoicing"],
    ["/self-assessment/rental?year=2026-27", "Rental property"],
  ])("%s carries web's page title in the header, said once", async (url, title) => {
    await openApp(url);
    expect(await screen.findAllByRole("header", { name: title })).toHaveLength(1);
  });

  it("flump://page/<key> into an area not open yet says it is coming soon, as web does", async () => {
    await openApp("/page/mortgage", { status: "signedIn" }, data, undefined, {
      "GET /features": () => ({ features: ["pay", "budget"] }),
    });
    expect(
      await screen.findByRole("header", { name: "Mortgage is coming soon" }),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId("mortgage")).toBeNull();
    expect(screen.queryByTestId("page-not-found")).toBeNull();
  });

  it.each([
    ["/accounts", "GET /account-details", "Accounts is coming soon"],
    ["/budget?setup=common", "GET /budget-entries", "Budget is coming soon"],
  ])(
    "the %s tab in an area not open yet says it is coming soon and never reads the page",
    async (url, read, heading) => {
      const reads = { count: 0 };
      const countRead = () => {
        reads.count += 1;
        return [];
      };
      await openApp(url, { status: "signedIn" }, data, undefined, {
        "GET /features": () => ({ features: ["pay", "calculators"] }),
        [read]: countRead,
      });
      expect(await screen.findByRole("header", { name: heading })).toBeOnTheScreen();
      expect(screen.queryByTestId("accounts")).toBeNull();
      expect(screen.queryByTestId("budget")).toBeNull();
      expect(reads.count).toBe(0);
    },
  );

  it("flump://accounts/your-year says it is coming soon while closed", async () => {
    await openApp("/accounts/your-year", { status: "signedIn" }, data, undefined, {
      "GET /features": () => ({ features: ["pay", "accountsList"] }),
    });
    expect(
      await screen.findByRole("header", { name: "Your year is coming soon" }),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId("your-year")).toBeNull();
  });

  it("flump://check-in says it is coming soon while closed", async () => {
    await openApp("/check-in", { status: "signedIn" }, data, undefined, {
      "GET /features": () => ({ features: ["pay", "accountsList"] }),
    });
    expect(
      await screen.findByRole("header", { name: "Monthly check-in is coming soon" }),
    ).toBeOnTheScreen();
  });

  it("/budget?setup=common while Budget is not open yet drops the request, so the wizard never opens later", async () => {
    const { router } = await openApp(
      "/budget?setup=common",
      { status: "signedIn" },
      data,
      undefined,
      {
        "GET /features": () => ({ features: ["pay"] }),
      },
    );
    expect(await screen.findByTestId("area-coming-soon")).toBeOnTheScreen();
    await waitFor(() => expect(router.getSearchParams().setup).toBeUndefined());
  });

  it("More leaves out a chosen page not open yet, and lists the open ones", async () => {
    await openApp("/more", { status: "signedIn" }, data, undefined, {
      "GET /features": () => ({ features: ["pay", "budget", "calculators"] }),
    });
    await waitFor(() => expect(screen.queryByTestId("more-row-accounts")).toBeNull());
    expect(screen.queryByTestId("more-row-pension")).toBeNull();
    expect(screen.getByTestId("more-row-tools")).toBeOnTheScreen();
    expect(screen.queryByText(/coming soon/i)).toBeNull();
  });

  it.each([
    ["lists Connect AI while it is open to the person", [...FEATURE_KEYS]],
    [
      "leaves Connect AI out while it is for others only",
      FEATURE_KEYS.filter((key) => key !== "connectAi"),
    ],
  ])("Settings %s", async (_name, features) => {
    await openApp("/settings", { status: "signedIn" }, data, undefined, {
      "GET /features": () => ({ features }),
    });
    expect(await screen.findByTestId("settings-row-data")).toBeOnTheScreen();
    await waitFor(() =>
      expect(screen.queryAllByTestId("settings-row-connect-ai")).toHaveLength(
        features.includes("connectAi") ? 1 : 0,
      ),
    );
  });

  it("a cold open of Home reads the connected apps once, though the page gains focus as it opens", async () => {
    const apps = held(fakePage([], null));
    const { api } = await openApp("/", { status: "signedIn" }, data, undefined, {
      "GET /mcp-connections": apps.route,
    });
    await act(async () => apps.release());
    expect(await screen.findByTestId("home-hero")).toBeOnTheScreen();
    expect(api.calls.filter((call) => call.path === "/mcp-connections")).toHaveLength(1);
  });

  it("flump://page/<key> waits for the first flags read, so a closed area's page is never drawn", async () => {
    const flags = held({ features: ["pay", "budget"] });
    await openApp("/page/mortgage", { status: "signedIn" }, data, undefined, {
      "GET /features": flags.route,
    });
    expect(screen.queryByTestId("mortgage")).toBeNull();
    expect(screen.queryByTestId("area-coming-soon")).toBeNull();
    await act(async () => flags.release());
    expect(await screen.findByTestId("area-coming-soon")).toBeOnTheScreen();
  });

  it("flump://page/<key> opens its page when the flags cannot be read, reading them a bounded number of times", async () => {
    const { api } = await openApp("/page/pension", { status: "signedIn" }, data, undefined, {
      "GET /features": () => fail("not-found", 404),
    });
    expect(await screen.findByTestId("pension")).toBeOnTheScreen();
    expect(screen.queryByTestId("page-not-found")).toBeNull();
    // Each screen that reads the flags may ask once as it mounts; a wait that kept unmounting the
    // page asked again and again (81 reads in 12 seconds on an iPad).
    expect(api.calls.filter((call) => call.path === "/features").length).toBeLessThanOrEqual(4);
  });

  it("flump://page/retirement is the app's own Retirement plan, not a placeholder (S21)", async () => {
    const { router } = await openApp("/page/retirement");
    expect(router.getPathname()).toBe("/page/retirement");
    expect(await screen.findByTestId("retirement")).toBeOnTheScreen();
    expect(screen.queryByText(/This page is not in the app yet/)).toBeNull();
  });

  it("flump://page/mortgage-estimates is the app's own screen, with web's title and a tile in More (S22)", async () => {
    const { router } = await openApp("/page/mortgage-estimates");
    expect(router.getPathname()).toBe("/page/mortgage-estimates");
    expect(await screen.findByTestId("mortgage-estimates")).toBeOnTheScreen();
    expect(await screen.findAllByRole("header", { name: "Mortgage estimates" })).toHaveLength(1);
    expect(screen.queryByText(/This page is not in the app yet/)).toBeNull();
    expect(screen.queryByText("Page not found")).toBeNull();
  });

  it("Mortgage estimates' Open Income and Open Budget select their tab in the one set of tabs", async () => {
    const user = userEvent.setup();
    const pay = await openApp("/page/mortgage-estimates");
    await user.press(await screen.findByRole("button", { name: "Open Income" }));
    expect(pay.router.getPathname()).toBe("/pay");
    expect(appStack(pay.router)).toEqual(["(tabs)"]);

    await screen.unmount();
    const budget = await openApp("/page/mortgage-estimates");
    await user.press(await screen.findByRole("button", { name: "Open Budget" }));
    expect(budget.router.getPathname()).toBe("/budget");
    expect(appStack(budget.router)).toEqual(["(tabs)"]);
    expect(tab("Budget").props.accessibilityState).toMatchObject({ selected: true });
  });

  it("Mortgage estimates' rate change link opens Mortgage on top, its what-if on the rate change tool, then forgets the request", async () => {
    // The home owner: a complete residential mortgage, so Mortgage has its what-if.
    const { router } = await openApp(
      "/page/mortgage-estimates",
      { status: "signedIn" },
      ownerHousehold(),
    );
    await userEvent.setup().press(
      await screen.findByRole("link", {
        name: "See what a rate change would do to your mortgage",
      }),
    );
    expect(router.getPathname()).toBe("/page/mortgage");
    expect(await screen.findByTestId("mortgage-what-if-rate")).toBeOnTheScreen();
    // Taken once: the route no longer asks, so a later visit starts on overpayment.
    expect(router.getSearchParams()).toEqual({ key: "mortgage" });
    // Back returns to the estimates.
    await act(async () => appRouter.back());
    expect(await screen.findByTestId("mortgage-estimates")).toBeOnTheScreen();
  });

  it("flump://page/connectAi opens the app's Connect AI screen, not a placeholder (S16)", async () => {
    const { router } = await openApp("/page/connectAi");
    expect(router.getPathname()).toBe("/page/connectAi");
    expect(await screen.findByTestId("connect-ai")).toBeOnTheScreen();
    expect(screen.queryByText(/This page is not in the app yet/)).toBeNull();
    // Opened cold, the tabs are still beneath it: Back goes to them, not out of the app.
    expect(testRouter.canGoBack()).toBe(true);
    await act(async () => appRouter.back());
    expect(screen.queryByTestId("connect-ai")).toBeNull();
    expect(tab("Home").props.accessibilityState).toMatchObject({ selected: true });
  });

  it("Connect AI's guide opens the site marked as from the app, so it shows no way to prices", async () => {
    await openApp("/page/connectAi");
    const user = userEvent.setup();
    const open = jest.spyOn(require("react-native").Linking, "openURL").mockResolvedValue(true);
    await user.press(screen.getByTestId("mcp-guide-link"));
    expect(open).toHaveBeenCalledWith(
      expect.stringMatching(/\/features\/ai-connection\?app=1#setup$/),
    );
    open.mockRestore();
  });

  it("flump://page/tax is the app's own Self Assessment, not a placeholder (S13)", async () => {
    const { router } = await openApp("/page/tax");
    expect(router.getPathname()).toBe("/page/tax");
    expect(await screen.findByTestId("self-assessment")).toBeOnTheScreen();
    expect(screen.queryByText(/This page is not in the app yet/)).toBeNull();
  });

  it("flump://page/invoicing is the app's own Work log and invoicing, not a placeholder (S23)", async () => {
    const { router } = await openApp("/page/invoicing");
    expect(router.getPathname()).toBe("/page/invoicing");
    expect(await screen.findByTestId("invoicing")).toBeOnTheScreen();
    expect(screen.queryByText(/This page is not in the app yet/)).toBeNull();
  });

  it("a widget's Add expense link lands on the one Budget tab at its add sheet (F4)", async () => {
    const { router } = await openApp("/page/budget?add=expense-1-1");
    expect(router.getPathname()).toBe("/budget");
    expect(await screen.findByTestId("budget-entry-sheet")).toBeOnTheScreen();
  });

  it("More shows Work log and invoicing with the invoicing switch on and opens it (S23)", async () => {
    const se = household();
    se.profile = {
      ...se.profile,
      enabledPages: ["accounts", "budget", "debt", "savings", "pension", "mortgage", "invoicing"],
    };
    const { router } = await openApp("/more", { status: "signedIn" }, se);
    await userEvent
      .setup()
      .press(await screen.findByRole("link", { name: "Work log and invoicing" }));
    expect(router.getPathname()).toBe("/page/invoicing");
    expect(await screen.findByTestId("invoicing")).toBeOnTheScreen();
  });

  it("Home offers Log work only with the invoicing switch on, opening the add sheet", async () => {
    const employed = household();
    employed.profile = { ...employed.profile, employmentType: "self-employed" };
    await openApp("/", { status: "signedIn" }, employed);
    await screen.findByTestId("home");
    expect(screen.queryByTestId("work-log-row")).toBeNull();
    await screen.unmount();

    const withInvoicing = household();
    withInvoicing.profile = {
      ...withInvoicing.profile,
      employmentType: "employed",
      enabledPages: ["accounts", "budget", "debt", "savings", "pension", "mortgage", "invoicing"],
    };
    const { router } = await openApp("/", { status: "signedIn" }, withInvoicing);
    await userEvent.setup().press(await screen.findByRole("button", { name: "Log work" }));
    expect(router.getPathname()).toBe("/page/invoicing");
    expect(await screen.findByTestId("work-log-sheet")).toBeOnTheScreen();
  });

  it("Self Assessment self-employed source screen opens Work log and invoicing (S23)", async () => {
    const se = household();
    se.profile = {
      ...se.profile,
      employmentType: "self-employed",
      enabledPages: ["accounts", "budget", "debt", "savings", "pension", "mortgage", "tax"],
    };
    const { router } = await openApp(
      "/self-assessment/self-employed?year=2026-27",
      { status: "signedIn" },
      se,
    );
    await userEvent.setup().press(await screen.findByTestId("self-assessment-source-invoicing"));
    expect(router.getPathname()).toBe("/page/invoicing");
  });

  it("an unknown Self Assessment source says so and offers one way back, to More", async () => {
    const { router } = await openApp("/self-assessment/lottery");
    noRouterPage();
    expect(screen.getByRole("header", { name: "We could not find that page" })).toBeOnTheScreen();
    await userEvent.setup().press(screen.getByRole("button", { name: "Go to More" }));
    expect(router.getPathname()).toBe("/more");
    expect(appStack(router)).toEqual(["(tabs)"]);
  });

  it("flump://page/tools is the app's Calculators list, each tool opening in the app (S14)", async () => {
    const { router } = await openApp("/page/tools");
    expect(await screen.findAllByRole("header", { name: "Money calculators" })).toHaveLength(1);
    expect(screen.queryByText(/This page is not in the app yet/)).toBeNull();
    await userEvent
      .setup()
      .press(screen.getByTestId("tool-list-overdraft-cost-and-payoff-calculator"));
    expect(router.getPathname()).toBe("/calculators/overdraft-cost-and-payoff-calculator");
    expect(
      await screen.findAllByRole("header", { name: "Overdraft interest cost calculator" }),
    ).toHaveLength(1);
    expect(screen.getByTestId("calculator-overdraft-cost-and-payoff-calculator")).toBeOnTheScreen();
  });

  it("the childcare calculator's Add to budget opens Budget's add sheet filled in, with no amount in the link", async () => {
    const { router, api } = await openApp("/calculators/childcare-cost-calculator");
    await userEvent.setup().press(await screen.findByRole("button", { name: "Add to budget" }));
    expect(router.getPathname()).toBe("/budget");
    // The whole link, so an amount cannot be in it. `add` is made from the clock, whose digits may hold 401.
    expect(router.getSearchParams()).toEqual({
      slug: "childcare-cost-calculator",
      add: expect.stringMatching(/^childcare-\d{13}-\d{1,2}$/),
    });
    expect(await screen.findByTestId("budget-entry-form-amount")).toHaveDisplayValue("401");
    expect(api.calls.filter((call) => call.method === "POST")).toEqual([]);
  });

  it.each([
    ["offline", "restoredOffline", ["calculators", "budget"]],
    ["with Budget not open yet", "signedIn", ["calculators"]],
  ] as const)(
    "%s, the childcare calculator has no Add to budget",
    async (_when, status, features) => {
      await openApp("/calculators/childcare-cost-calculator", { status }, data, undefined, {
        "GET /features": () => ({ features }),
      });
      expect(await screen.findByTestId("childcare-support")).toBeOnTheScreen();
      await waitFor(() =>
        expect(screen.queryByRole("button", { name: "Add to budget" })).toBeNull(),
      );
    },
  );

  it.each(["/page/tools", "/calculators/overdraft-cost-and-payoff-calculator"])(
    "restored offline, %s still works: it reads nothing (S14 ruling 7)",
    async (url) => {
      await openApp(url, { status: "restoredOffline" });
      expect(screen.queryByRole("header", { name: "We could not reach Flump" })).toBeNull();
      expect(
        await screen.findByText(
          url === "/page/tools" ? "Free to use." : "Estimated interest a year",
        ),
      ).toBeOnTheScreen();
    },
  );

  it("a link that claims to come from Pay seeds nothing: web's examples", async () => {
    // A hostile link: figures past every limit, and a claim to come from Pay.
    await openApp(
      "/calculators/uk-pay-rise-take-home-calculator?from=pay&salary=1e300&pension=-50&region=SCOTLAND&year=2030%2F31",
    );
    expect(await screen.findByTestId("tool-inputs-grossPay")).toHaveDisplayValue("39,000");
    // Web's example: £720 of the next £1,000 (worked by hand in Calculator.payRise.test.tsx).
    expect(screen.getByTestId("tool-outcome-headline-figure")).toHaveTextContent("£720");
  });

  describe("the pay rise tool's household answer (E34 C6)", () => {
    const PAY_RISE_URL = "/calculators/uk-pay-rise-take-home-calculator";
    const MEMBER = {
      household: {
        sharesJointSummary: false,
        withName: "Sam",
        sharesRetirementEstimate: false,
        sharesIncomeComparison: true,
      },
      invitation: null,
    };
    const householdRoutes = {
      "GET /household": () => MEMBER,
      "GET /household/child-benefit-charge": () => ({ higherIncome: "other", taxYear: "2026/27" }),
    };

    it("a household member with an answer sees whose the charge is", async () => {
      const { api } = await openApp(PAY_RISE_URL, undefined, undefined, undefined, householdRoutes);
      await waitFor(() =>
        expect(householdReads(api)).toEqual(["/household", "/household/child-benefit-charge"]),
      );
      await includeChildBenefit();
      await waitFor(() =>
        expect(householdLine()).toHaveTextContent(
          /^Based on both saved incomes, the Child Benefit charge falls on the other member/,
        ),
      );
    });

    it("a member who has not shared can switch the comparison on in the tool (no Settings tab)", async () => {
      const { api } = await openApp(PAY_RISE_URL, undefined, undefined, undefined, {
        ...householdRoutes,
        "GET /household": () => ({
          ...MEMBER,
          household: { ...MEMBER.household, sharesIncomeComparison: false },
        }),
        "POST /household/income-comparison-sharing": () => ({ sharesIncomeComparison: true }),
      });
      await waitFor(() => expect(householdReads(api)).toEqual(["/household"]));
      const name = "Compare my income for the Child Benefit charge";
      expect(screen.queryByRole("switch", { name })).toBeNull();
      await includeChildBenefit();
      expect(householdLine()).toBeNull();
      await userEvent.setup().press(await screen.findByRole("switch", { name }));
      await waitFor(() => expect(householdLine()).toHaveTextContent(/falls on the other member/));
      expect(screen.getByRole("switch", { name, checked: true })).toBeOnTheScreen();
      // The switch is about Child Benefit only, so it goes when Child Benefit does.
      await userEvent.setup().press(screen.getByTestId("pay-rise-child-benefit"));
      expect(screen.queryByRole("switch", { name })).toBeNull();
    });

    it("the switch is not offered while the country cannot be read", async () => {
      const { api } = await openApp(PAY_RISE_URL, undefined, undefined, undefined, {
        ...householdRoutes,
        "GET /user-profile": () => fail("unavailable", 503),
        "GET /household": () => ({
          ...MEMBER,
          household: { ...MEMBER.household, sharesIncomeComparison: false },
        }),
      });
      await waitFor(() => expect(householdReads(api)).toEqual(["/household"]));
      await includeChildBenefit();
      expect(screen.queryByTestId("income-comparison-sharing")).toBeNull();
    });

    it("outside the UK the switch is not offered, but someone already sharing can stop", async () => {
      let shares = true;
      const abroad = household();
      const { api } = await openApp(PAY_RISE_URL, undefined, undefined, undefined, {
        ...householdRoutes,
        "GET /user-profile": () => ({ ...abroad.profile, country: "IE", currency: "EUR" }),
        "GET /household": () => ({
          ...MEMBER,
          household: { ...MEMBER.household, sharesIncomeComparison: shares },
        }),
        "POST /household/income-comparison-sharing": () => {
          shares = false;
          return { sharesIncomeComparison: false };
        },
      });
      await waitFor(() => expect(householdReads(api)).toHaveLength(2));
      await includeChildBenefit();
      await userEvent.setup().press(await screen.findByTestId("income-comparison-sharing-switch"));
      await waitFor(() => expect(screen.queryByTestId("income-comparison-sharing")).toBeNull());
      expect(shares).toBe(false);
    });

    it("the backend's household switch off (404): the charge is not asked and no line shows", async () => {
      const { api } = await openApp(PAY_RISE_URL);
      await waitFor(() => expect(householdReads(api)).toEqual(["/household"]));
      await includeChildBenefit();
      expect(householdLine()).toBeNull();
    });

    it("rollout flags that leave out household: nothing is asked", async () => {
      const { api } = await openApp(PAY_RISE_URL, undefined, undefined, undefined, {
        ...householdRoutes,
        "GET /features": () => ({ features: ["pay", "calculators"] }),
      });
      await includeChildBenefit();
      expect(householdReads(api)).toEqual([]);
      expect(householdLine()).toBeNull();
    });

    it("restored offline: nothing is asked and the tool still works", async () => {
      const { api } = await openApp(
        PAY_RISE_URL,
        { status: "restoredOffline" },
        undefined,
        undefined,
        householdRoutes,
      );
      await includeChildBenefit();
      expect(householdReads(api)).toEqual([]);
      expect(householdLine()).toBeNull();
      expect(screen.getByTestId("tool-outcome-headline-figure")).toHaveTextContent("£720");
    });

    it("another calculator asks nothing of the household", async () => {
      const { api } = await openApp(
        "/calculators/overdraft-cost-and-payoff-calculator",
        undefined,
        undefined,
        undefined,
        householdRoutes,
      );
      expect(await screen.findByText("Estimated interest a year")).toBeOnTheScreen();
      expect(householdReads(api)).toEqual([]);
    });
  });

  it("an unknown calculator says so and offers one way back, to More", async () => {
    const { router } = await openApp("/calculators/nope");
    expect(screen.getByRole("header", { name: "We could not find that page" })).toBeOnTheScreen();
    await userEvent.setup().press(screen.getByRole("button", { name: "Go to More" }));
    expect(router.getPathname()).toBe("/more");
    expect(appStack(router)).toEqual(["(tabs)"]);
  });

  it("flump://imports is the app's own list of imports, and a row opens that import's review", async () => {
    const { router } = await openApp("/imports", { status: "signedIn" }, data, undefined, {
      "GET /imports": () => [onTheWire(STAGED_BATCH)],
      [`GET /imports/${STAGED_BATCH.batchId}`]: () => onTheWire(STAGED_BATCH),
      "GET /accounts": () => EXISTING_ACCOUNTS,
      [`POST /imports/${STAGED_BATCH.batchId}/preview`]: () => PREVIEW,
    });
    expect(await screen.findByTestId("imports")).toBeOnTheScreen();
    expect(screen.queryByText(/This page is not in the app yet/)).toBeNull();
    await userEvent.setup().press(await screen.findByTestId(`import-open-${STAGED_BATCH.batchId}`));
    expect(router.getPathname()).toBe(`/imports/${STAGED_BATCH.batchId}`);
    expect(await screen.findByTestId("import-review")).toBeOnTheScreen();
  });

  it("flump://imports/<id> opens that import's review", async () => {
    const id = STAGED_BATCH.batchId;
    await openApp(`/imports/${id}`, { status: "signedIn" }, data, undefined, {
      [`GET /imports/${id}`]: () => onTheWire(COMMITTED_BATCH),
      "GET /accounts": () => EXISTING_ACCOUNTS,
    });
    expect(await screen.findByTestId("import-result")).toBeOnTheScreen();
  });

  it("flump://imports/<something that is not an import> says it was not found, with one way back", async () => {
    const { api } = await openApp("/imports/nope");
    expect(await screen.findByText("This import was not found")).toBeOnTheScreen();
    expect(api.calls.some((c) => c.path.startsWith("/imports/"))).toBe(false);
  });

  it("flump://page/imports (the Imports row in More) opens the list of imports", async () => {
    const { router } = await openApp("/page/imports", { status: "signedIn" }, data, undefined, {
      "GET /imports": () => [],
    });
    expect(await screen.findByTestId("imports")).toBeOnTheScreen();
    expect(router.getPathname()).toBe("/imports");
  });

  it("More lists Group expenses under Budget once it is open and picked, and its row opens the groups", async () => {
    data.profile.enabledPages = ["budget", "splitCosts"];
    const { router } = await openApp("/more", { status: "signedIn" }, data, undefined, {
      "GET /features": () => ({ features: [...FEATURE_KEYS] }),
      "GET /split-groups": () => ({ groups: [] }),
    });
    await userEvent.setup().press(await screen.findByRole("link", { name: "Group expenses" }));
    expect(await screen.findByText("Start your first group")).toBeOnTheScreen();
    expect(router.getPathname()).toBe("/split-costs");
    // Back goes to More: the redirect leaves no page of its own behind.
    expect(appStack(router)).toEqual(["(tabs)", "split-costs/index"]);
  });

  it("the Budget tab's Year plan row opens the page over the tabs, and Back returns", async () => {
    const { router } = await openApp("/budget", { status: "signedIn" }, data, undefined, {
      "GET /features": () => ({ features: [...FEATURE_KEYS] }),
      "GET /budget-entries": () => renterHousehold().budgetEntries,
    });
    await userEvent.setup().press(await screen.findByTestId("budget-year-plan"));
    expect(await screen.findByTestId("year-plan-months")).toBeOnTheScreen();
    expect(router.getPathname()).toBe("/page/yearPlan");
    expect(appStack(router)).toEqual(["(tabs)", "page/[key]"]);
    await act(async () => appRouter.back());
    expect(router.getPathname()).toBe("/budget");
  });

  it("More lists Business once it is open and picked, and its row opens the company's page", async () => {
    data.profile.enabledPages = ["budget", "business"];
    const { router } = await openApp("/more", { status: "signedIn" }, data, undefined, {
      "GET /features": () => ({ features: [...FEATURE_KEYS] }),
      "GET /business": () => ({ business: null, costs: [], payments: [] }),
    });
    await userEvent.setup().press(await screen.findByRole("link", { name: "Business" }));
    expect(await screen.findByTestId("business")).toBeOnTheScreen();
    expect(router.getPathname()).toBe("/business");
    // Back goes to More: the redirect leaves no page of its own behind.
    expect(appStack(router)).toEqual(["(tabs)", "business"]);
  });

  it("titles the Business page with the company's name", async () => {
    await openApp("/business", { status: "signedIn" }, data, undefined, {
      "GET /features": () => ({ features: [...FEATURE_KEYS] }),
      "GET /business": () => ({ ...ACME, costs: [], payments: [] }),
    });
    expect(await screen.findByText("No active costs")).toBeOnTheScreen();
    expect(screen.getAllByRole("header", { name: "Acme Ltd" })).toHaveLength(1);
    expect(screen.queryByRole("header", { name: "Business" })).toBeNull();
  });

  describe("the switch between Personal and the business", () => {
    it("has no switch, and one plain page with Back, until the business has a name", async () => {
      await openWithBusiness("/business", { business: null, costs: [], payments: [] });
      expect(await screen.findByTestId("business-start")).toBeOnTheScreen();
      expect(screen.getByRole("button", { name: "Back" })).toBeOnTheScreen();
      expect(screen.queryByTestId("space-switch")).toBeNull();
      expect(screen.queryByTestId("tab-costs")).toBeNull();
      expect(screen.queryByRole("button", { name: "Quick actions" })).toBeNull();
    });

    it("keeps the pages of a business switched off in Settings in reach, and Back leaves from any", async () => {
      const { router } = await openWithBusiness("/more", undefined, ["budget"]);
      await screen.findByTestId("more-row-settings");
      await act(async () => appRouter.push("/business"));
      const user = userEvent.setup();
      await user.press(await screen.findByTestId("tab-payments"));
      await user.press(screen.getByTestId("tab-costs"));
      expect(await screen.findByRole("header", { name: "Active costs" })).toBeOnTheScreen();
      expect(screen.queryByTestId("space-switch")).toBeNull();
      expect(within(screen.getByTestId("business-bar")).queryByTestId("tab-more")).toBeNull();
      await user.press(screen.getByRole("button", { name: "Back" }));
      expect(router.getPathname()).toBe("/more");
      expect(appStack(router)).toEqual(["(tabs)"]);
    });

    it("opens the business's More from a link once its name is read", async () => {
      const { router } = await openWithBusiness("/business/more");
      expect(await screen.findByTestId("more-row-settings")).toBeOnTheScreen();
      expect(router.getPathname()).toBe("/business/more");
    });

    it("sends that link to the business when it has no name yet", async () => {
      const { router } = await openWithBusiness("/business/more", {
        business: null,
        costs: [],
        payments: [],
      });
      expect(await screen.findByTestId("business-start")).toBeOnTheScreen();
      expect(router.getPathname()).toBe("/business");
    });

    it("goes to the business, round its own tabs, and back", async () => {
      const { router } = await openWithBusiness("/more");
      const user = userEvent.setup();
      expect(await theSwitch()).toHaveProp(
        "accessibilityLabel",
        "Personal. Switch between personal and business",
      );
      // It has its own menu now, so the person's leaves it out.
      expect(screen.queryByRole("link", { name: "Business" })).toBeNull();
      await user.press(await theSwitch());
      await user.press(screen.getByTestId("space-switch-business"));
      expect(await screen.findByTestId("business-year")).toBeOnTheScreen();
      expect(appStack(router)).toEqual(["(tabs)", "business"]);
      expect(screen.queryByRole("button", { name: "Back" })).toBeNull();

      await user.press(screen.getByTestId("tab-costs"));
      expect(await screen.findByRole("header", { name: "Active costs" })).toBeOnTheScreen();
      expect(router.getPathname()).toBe("/business/costs");
      await user.press(screen.getByTestId("tab-payments"));
      expect(await screen.findByRole("header", { name: "All payments" })).toBeOnTheScreen();
      expect(router.getPathname()).toBe("/business/payments");
      await user.press(screen.getByTestId("tab-more"));
      expect(await screen.findByTestId("more-row-settings")).toBeOnTheScreen();
      expect(screen.queryByTestId("more-row-budget")).toBeNull();
      await user.press(screen.getByTestId("more-row-money-in"));
      expect(await screen.findByRole("header", { name: "All money in" })).toBeOnTheScreen();
      expect(router.getPathname()).toBe("/business/money-in");
      await user.press(backButton()!);
      expect(router.getPathname()).toBe("/business/more");
      await user.press(await screen.findByTestId("more-row-dates"));
      expect(await screen.findByRole("header", { name: "Dates" })).toBeOnTheScreen();
      expect(router.getPathname()).toBe("/business/dates");
      await act(async () => appRouter.back());
      expect(router.getPathname()).toBe("/business/more");
      await user.press(await screen.findByTestId("more-row-people"));
      expect(router.getPathname()).toBe("/business/people");
      await act(async () => appRouter.back());
      expect(router.getPathname()).toBe("/business/more");
      expect(appStack(router)).toEqual(["(tabs)", "business"]);

      await user.press(await theSwitch());
      await user.press(screen.getByTestId("space-switch-personal"));
      expect(router.getPathname()).toBe("/");
      expect(appStack(router)).toEqual(["(tabs)"]);
    });

    it("goes back to the business's Home from a page Home or a link opened", async () => {
      const { router } = await openWithBusiness("/business/dates");
      const user = userEvent.setup();
      expect(await screen.findByTestId("business-add-date")).toBeOnTheScreen();
      await user.press(backButton()!);
      expect(router.getPathname()).toBe("/business");
      await act(async () => appRouter.navigate("/business/money-in"));
      await user.press(backButton()!);
      expect(router.getPathname()).toBe("/business");
      expect(appStack(router)).toEqual(["(tabs)", "business"]);
    });

    it("opens Dates from a reminder with the business under it, or over the page in use", async () => {
      const { router } = await openWithBusiness("/more");
      await openDatesReminder();
      const user = userEvent.setup();
      await user.press(backButton()!);
      await user.press(await screen.findByTestId("tab-costs"));
      await openDatesReminder();
      expect(router.getPathname()).toBe("/business/dates");
      await user.press(backButton()!);
      expect(router.getPathname()).toBe("/business/costs");
    });

    it.each([
      ["/business/payments", "All payments"],
      ["/business/money-in", "All money in"],
    ])("offers only the business's adds inside it: %s", async (path, heading) => {
      await openWithBusiness(path);
      await screen.findByRole("header", { name: heading });
      await openMenu();
      expect(menuIds()).toEqual(
        expect.arrayContaining([
          "quick-actions-page-business-payment",
          "quick-actions-page-business-cost",
          "quick-actions-page-business-money-in",
          "quick-actions-page-business-date",
        ]),
      );
      expect(menuIds()).toHaveLength(4);
      expect(screen.queryByTestId("quick-actions-choose")).toBeNull();
      await userEvent.setup().press(screen.getByTestId("quick-actions-page-business-cost"));
      expect(await screen.findByTestId("business-cost-form-name")).toBeOnTheScreen();
    });
  });

  it("restored offline, the imports list says so and reads nothing", async () => {
    const { api } = await openApp("/imports", { status: "restoredOffline" });
    expect(await screen.findByText("We could not reach Flump")).toBeOnTheScreen();
    expect(api.calls.some((c) => c.path.startsWith("/imports"))).toBe(false);
  });

  it("flump://page/learn is the app's Money guides list, each guide opening in the app", async () => {
    const { router } = await openApp("/page/learn");
    expect(await screen.findAllByRole("header", { name: "Money guides" })).toHaveLength(1);
    expect(screen.queryByText(/This page is not in the app yet/)).toBeNull();
    await userEvent.setup().press(screen.getByTestId("learn-list-reading-your-payslip"));
    expect(router.getPathname()).toBe("/learn/reading-your-payslip");
    expect(await screen.findAllByRole("header", { name: "Reading your payslip" })).toHaveLength(1);
    expect(screen.getByTestId("learn-guide-reading-your-payslip")).toBeOnTheScreen();
  });

  it("a guide's foot opens the app's own help page, as web's /learn/help", async () => {
    const { router } = await openApp("/learn/understanding-debt");
    await userEvent.setup().press(await screen.findByTestId("learn-guide-help"));
    expect(router.getPathname()).toBe("/page/moneyHelp");
    expect(
      await screen.findAllByRole("header", { name: "Where to get help with money" }),
    ).toHaveLength(1);
    expect(screen.getByTestId("money-help")).toBeOnTheScreen();
  });

  it("restored offline, a money guide still shows: it reads nothing", async () => {
    await openApp("/learn/understanding-debt", { status: "restoredOffline" });
    expect(screen.queryByRole("header", { name: "We could not reach Flump" })).toBeNull();
    expect(await screen.findByTestId("learn-guide-understanding-debt")).toBeOnTheScreen();
  });

  it("an unknown guide says so and offers one way back, to More", async () => {
    const { router } = await openApp("/learn/nope");
    expect(screen.getByRole("header", { name: "We could not find that page" })).toBeOnTheScreen();
    await userEvent.setup().press(screen.getByRole("button", { name: "Go to More" }));
    expect(router.getPathname()).toBe("/more");
    expect(appStack(router)).toEqual(["(tabs)"]);
  });

  it("an unknown page says so and offers one way back, to More", async () => {
    const { router } = await openApp("/page/nope");
    expect(screen.getByRole("header", { name: "We could not find that page" })).toBeOnTheScreen();
    await userEvent.setup().press(screen.getByRole("button", { name: "Go to More" }));
    expect(router.getPathname()).toBe("/more");
    expect(appStack(router)).toEqual(["(tabs)"]);
  });

  describe("a link the app does not know", () => {
    it("cold: its own page inside the app, with one way back, to Home", async () => {
      const { router } = await openApp("/nope");
      ownPage();
      noRouterPage();
      expect(screen.getAllByRole("button", { name: /Go to/ })).toHaveLength(1);
      await userEvent.setup().press(screen.getByRole("button", { name: "Go to Home" }));
      expect(router.getPathname()).toBe("/");
      expect(appStack(router)).toEqual(["(tabs)"]);
      expect(tab("Home").props.accessibilityState).toMatchObject({ selected: true });
    });

    it("warm: opened while the app is on a tab, the same page, and Back returns to the tab", async () => {
      await openApp("/budget");
      // An unknown path is, by definition, not one of the typed routes.
      // @ts-expect-error -- typed routes accept only known paths, and this test opens an unknown one on purpose
      await act(async () => appRouter.push("/nope/deeper"));
      ownPage();
      noRouterPage();
      await act(async () => appRouter.back());
      expect(tab("Budget").props.accessibilityState).toMatchObject({ selected: true });
    });

    it.each<[SessionState, string]>([
      [{ status: "signedOut", notice: null }, "Sign in"],
      [{ status: "sessionEnded" }, "You have been signed out"],
      [{ status: "termsRequired" }, "Please check our terms and privacy notice"],
    ])("cold, %j: the gate's screen comes first, never the page", async (state, shown) => {
      await openApp("/nope", state);
      expect(screen.getAllByText(shown).length).toBeGreaterThan(0);
      expect(screen.queryByText("The link may be old or mistyped.")).toBeNull();
      noRouterPage();
    });

    it.each<[SessionState, string]>([
      [{ status: "sessionEnded" }, "You have been signed out"],
      [{ status: "termsRequired" }, "Please check our terms and privacy notice"],
    ])("warm, then %j: the gate's screen replaces the page", async (state, heading) => {
      const { app } = await openApp("/nope");
      ownPage();
      await act(async () => app.set(state));
      expect(screen.getByRole("header", { name: heading })).toBeOnTheScreen();
      expect(screen.queryByText("The link may be old or mistyped.")).toBeNull();
    });

    it("restored offline: the page still shows, it needs no data", async () => {
      await openApp("/nope", { status: "restoredOffline" });
      ownPage();
    });

    it("signed out, then signed in: lands on the page", async () => {
      const { app } = await openApp("/nope", { status: "signedOut", notice: null });
      await act(async () => app.set({ status: "signedIn" }));
      ownPage();
    });
  });

  it("a link opened signed out shows sign-in, then its own screen once signed in", async () => {
    const { app, router } = await openApp("/page/connectAi", {
      status: "signedOut",
      notice: null,
    });
    expect(screen.getByRole("button", { name: "Sign in" })).toBeOnTheScreen();
    expect(screen.queryByRole("tab")).toBeNull();
    await act(async () => app.set({ status: "signedIn" }));
    expect(router.getPathname()).toBe("/page/connectAi");
    expect(await screen.findByTestId("connect-ai")).toBeOnTheScreen();
  });

  it("restored offline: the tabs stay, Home says so with Try again, More still works", async () => {
    const { app } = await openApp("/", { status: "restoredOffline" });
    const user = userEvent.setup();
    expect(screen.getByRole("header", { name: "We could not reach Flump" })).toBeOnTheScreen();
    await user.press(screen.getByRole("button", { name: "Try again" }));
    expect(app.session.retry).toHaveBeenCalledTimes(1);
    await user.press(tab("More"));
    expect(screen.getByRole("button", { name: "Sign out" })).toBeOnTheScreen();
  });

  it.each([
    ["/pay?edit=1", "pay-details-sheet", "pay-hero"],
    ["/budget?setup=common", "budget-wizard", "budget-empty"],
  ])(
    "restored offline, %s drops its request, so it does not open once Flump is reached",
    async (url, opened, page) => {
      const { app } = await openApp(url, { status: "restoredOffline" });
      expect(screen.getByRole("header", { name: "We could not reach Flump" })).toBeOnTheScreen();
      await act(async () => app.set({ status: "signedIn" }));
      expect(await screen.findByTestId(page)).toBeOnTheScreen();
      // The page's own effects (where the request would open its sheet) have run.
      await act(async () => undefined);
      expect(screen.queryByTestId(opened)).toBeNull();
    },
  );

  it.each<[SessionState, string]>([
    [{ status: "sessionEnded" }, "You have been signed out"],
    [{ status: "termsRequired" }, "Please check our terms and privacy notice"],
  ])("%j replaces the tabs with its own screen", async (state, heading) => {
    const { app } = await openApp("/accounts");
    expect(screen.getAllByRole("tab")).toHaveLength(5);
    await act(async () => app.set(state));
    expect(screen.queryByRole("tab")).toBeNull();
    expect(screen.getByRole("header", { name: heading })).toBeOnTheScreen();
  });

  it("Sign out in More goes through S2b's confirm dialog: Cancel keeps the session, Sign out ends it", async () => {
    const alert = jest
      .spyOn(require("react-native").Alert, "alert")
      .mockImplementation(() => {}) as jest.SpyInstance;
    const { app } = await openApp("/more");
    const user = userEvent.setup();
    const ask = async () => {
      await user.press(screen.getByRole("button", { name: "Sign out" }));
      const call = alert.mock.calls.at(-1) ?? [];
      return call as [string, string, Array<{ text: string; onPress?: () => void }>];
    };
    const [title, message, buttons] = await ask();
    // The dialog's own words for this platform (Jest runs as iOS), not a direct sign-out.
    expect([title, message]).toEqual(["Sign out of Flump?", signOutConfirmMessage("ios")]);
    expect(app.session.signOut).not.toHaveBeenCalled();
    await act(async () => buttons.find((b) => b.text === "Cancel")?.onPress?.());
    expect(app.session.signOut).not.toHaveBeenCalled();
    const [, , again] = await ask();
    await act(async () => again.find((b) => b.text === "Sign out")?.onPress?.());
    expect(app.session.signOut).toHaveBeenCalledTimes(1);
  });

  it("the check-in row on Home opens the check-in", async () => {
    const { router } = await openApp("/");
    const action = await screen.findByTestId("check-in-row-action", {}, { timeout: 3000 });
    await userEvent.setup().press(action);
    expect(router.getPathname()).toBe("/check-in");
  });

  describe("accounts (S6)", () => {
    it("Home's Your accounts lists the accounts; a row opens its page, with Back to the list", async () => {
      const { router } = await openApp("/");
      const user = userEvent.setup();
      // Accounts is not a default tab (owner, 12 Dec 2026): Home links it under the hero.
      await user.press(await screen.findByRole("link", { name: "Your accounts" }));
      expect(router.getPathname()).toBe("/accounts");
      const row = await screen.findByRole("link", { name: /^Mortgage, £185,000/ });
      await user.press(row);
      expect(router.getPathname()).toBe(`/accounts/${data.idOf("Mortgage")}`);
      expect(await screen.findByTestId("account-detail-hero")).toBeOnTheScreen();
      expect(screen.getByRole("header", { name: "Mortgage" })).toBeOnTheScreen();
      await act(async () => appRouter.back());
      expect(router.getPathname()).toBe("/accounts");
    });

    it("the list's link opens net worth history", async () => {
      const { router } = await openApp("/accounts");
      const user = userEvent.setup();
      await user.press(await screen.findByRole("link", { name: "See how it has changed" }));
      expect(router.getPathname()).toBe("/accounts/history");
      expect(screen.getByRole("header", { name: "Net worth history" })).toBeOnTheScreen();
    });

    it("flump://accounts/<id> opens that account cold, with Back to the tabs", async () => {
      const { router } = await openApp(`/accounts/${data.idOf("Current account")}`);
      expect(router.getPathname()).toBe(`/accounts/${data.idOf("Current account")}`);
      expect(await screen.findByTestId("account-detail-hero")).toBeOnTheScreen();
      expect(testRouter.canGoBack()).toBe(true);
    });

    it("flump://accounts/history opens history cold", async () => {
      const { router } = await openApp("/accounts/history");
      expect(router.getPathname()).toBe("/accounts/history");
      expect(await screen.findByTestId("history-hero")).toBeOnTheScreen();
      expect(testRouter.canGoBack()).toBe(true);
    });

    it("flump://accounts/your-year opens Your year cold", async () => {
      const { router } = await openApp("/accounts/your-year");
      expect(router.getPathname()).toBe("/accounts/your-year");
      expect(await screen.findByTestId("your-year")).toBeOnTheScreen();
      expect(testRouter.canGoBack()).toBe(true);
    });

    it("an unknown id says so, and Back to accounts opens the list", async () => {
      const { router } = await openApp("/accounts/not-an-account");
      expect(await screen.findByText("We cannot find that account.")).toBeOnTheScreen();
      await userEvent.setup().press(screen.getByRole("button", { name: "Back to accounts" }));
      expect(router.getPathname()).toBe("/accounts");
      expect(appStack(router)).toEqual(["(tabs)"]);
    });

    it("signed out, an account link shows sign-in, then the account once signed in", async () => {
      const id = data.idOf("Current account");
      const { app, router } = await openApp(`/accounts/${id}`, {
        status: "signedOut",
        notice: null,
      });
      expect(screen.getByRole("button", { name: "Sign in" })).toBeOnTheScreen();
      await act(async () => app.set({ status: "signedIn" }));
      expect(router.getPathname()).toBe(`/accounts/${id}`);
      expect(await screen.findByTestId("account-detail-hero")).toBeOnTheScreen();
    });

    it.each(["/accounts", "/accounts/history", "/accounts/some-id"])(
      "restored offline, %s says so with Try again",
      async (url) => {
        const { app } = await openApp(url, { status: "restoredOffline" });
        expect(screen.getByRole("header", { name: "We could not reach Flump" })).toBeOnTheScreen();
        await userEvent.setup().press(screen.getByRole("button", { name: "Try again" }));
        expect(app.session.retry).toHaveBeenCalledTimes(1);
      },
    );
  });

  describe("custom phone tabs", () => {
    it("shows the resolved phoneTabs, opens a picked section as a selected tab, and More lists every page, the tabs included", async () => {
      const h = household();
      h.profile.phoneTabs = ["debt", "pension", "mortgage"];
      const { router } = await openApp("/", { status: "signedIn" }, h);
      await screen.findByTestId("tab-debt");
      expect(screen.getAllByRole("tab").map((t) => stringProp(t, "testID"))).toEqual([
        "tab-home",
        "tab-debt",
        "tab-pension",
        "tab-mortgage",
        "tab-more",
      ]);

      const user = userEvent.setup();
      await user.press(tab("Debt"));
      expect(router.getPathname()).toBe("/debt");
      expect(tab("Debt").props.accessibilityState).toMatchObject({ selected: true });
      expect(await screen.findAllByRole("header", { name: "Cards and loans" })).toHaveLength(1);

      await user.press(tab("More"));
      expect(screen.getByRole("link", { name: "Accounts" })).toBeOnTheScreen();
      expect(screen.getByRole("link", { name: "Budget" })).toBeOnTheScreen();
      expect(screen.getByRole("link", { name: "Income" })).toBeOnTheScreen();
      expect(screen.getByRole("link", { name: "Savings" })).toBeOnTheScreen();
      expect(screen.getByRole("link", { name: "Retirement" })).toBeOnTheScreen();
      expect(screen.getByRole("link", { name: "Cards and loans" })).toBeOnTheScreen();
      expect(screen.getByRole("link", { name: "Pension" })).toBeOnTheScreen();
      expect(screen.getByRole("link", { name: "Mortgage" })).toBeOnTheScreen();

      await user.press(screen.getByRole("link", { name: "Accounts" }));
      expect(router.getPathname()).toBe("/accounts");
    });

    it("Work log as a tab: Home's Log work opens its add sheet on the tab", async () => {
      const h = household();
      h.profile = {
        ...h.profile,
        enabledPages: ["accounts", "budget", "debt", "savings", "pension", "mortgage", "invoicing"],
        phoneTabs: ["invoicing", "accounts", "budget"],
      };
      const { router } = await openApp("/", { status: "signedIn" }, h);
      await screen.findByTestId("tab-invoicing");
      await userEvent.setup().press(await screen.findByRole("button", { name: "Log work" }));
      expect(await screen.findByTestId("work-log-sheet")).toBeOnTheScreen();
      expect(router.getPathname()).toBe("/invoicing");
      expect(tab("Work log").props.accessibilityState).toMatchObject({ selected: true });

      // A second press, with the tab already open, opens the sheet again.
      const user = userEvent.setup();
      await user.press(screen.getByTestId("work-log-entry-form-cancel"));
      await waitFor(() => expect(screen.queryByTestId("work-log-sheet")).toBeNull());
      await user.press(tab("Home"));
      await user.press(await screen.findByRole("button", { name: "Log work" }));
      expect(await screen.findByTestId("work-log-sheet")).toBeOnTheScreen();
      expect(router.getPathname()).toBe("/invoicing");
    });

    it("skips Work log for someone who does not work for themselves", async () => {
      const h = household();
      h.profile = {
        ...h.profile,
        employmentType: "employed",
        phoneTabs: ["invoicing", "debt", "mortgage"],
      };
      await openApp("/", { status: "signedIn" }, h);
      await screen.findByTestId("tab-debt");
      expect(screen.queryByTestId("tab-invoicing")).toBeNull();
    });

    it("skips a switched-off pick and fills the gap from the defaults", async () => {
      const h = household();
      h.profile.phoneTabs = ["tax", "debt", "mortgage"];
      h.profile.enabledPages = [];
      await openApp("/", { status: "signedIn" }, h);
      await screen.findByTestId("tab-debt");
      expect(screen.getAllByRole("tab").map((t) => stringProp(t, "testID"))).toEqual([
        "tab-home",
        "tab-debt",
        "tab-mortgage",
        "tab-budget",
        "tab-more",
      ]);
    });

    it("flump://page/debt redirects to the Debt tab when Debt is a tab, and stacks when it is not", async () => {
      const custom = household();
      custom.profile.phoneTabs = ["debt", "pension", "mortgage"];
      const asTab = await openApp("/page/debt", { status: "signedIn" }, custom);
      await screen.findByTestId("tab-debt");
      expect(asTab.router.getPathname()).toBe("/debt");
      expect(tab("Debt").props.accessibilityState).toMatchObject({ selected: true });
      expect(await screen.findAllByRole("header", { name: "Cards and loans" })).toHaveLength(1);

      const defaults = household();
      await screen.unmount();
      const stacked = await openApp("/page/debt", { status: "signedIn" }, defaults);
      expect(stacked.router.getPathname()).toBe("/page/debt");
      expect(await screen.findAllByRole("header", { name: "Cards and loans" })).toHaveLength(1);
      expect(screen.queryByRole("tab")).toBeNull();
    });

    describe("the row of an area's pages", () => {
      it("moves between Savings, Pension and Retirement in the tabs, Savings marked throughout", async () => {
        const { router } = await openApp("/savings");
        const user = userEvent.setup();
        expect(await areaLink("savings")).toBeSelected();
        await user.press(await areaLink("pension"));
        expect(router.getPathname()).toBe("/pension");
        expect(appStack(router)).toEqual(["(tabs)"]);
        expect(await areaLink("pension")).toBeSelected();
        expect(tab("Savings").props.accessibilityState).toMatchObject({ selected: true });
        await user.press(await areaLink("retirement"));
        expect(router.getPathname()).toBe("/retirement");
        // The marked tab stands for the area, so from another of its pages it goes to its own.
        await user.press(tab("Savings"));
        expect(router.getPathname()).toBe("/savings");
      });

      it("with no tab for the area, one page takes the other's place, so Back leaves the area", async () => {
        const { router } = await openApp("/page/debt");
        await userEvent.setup().press(await areaLink("mortgage"));
        expect(router.getPathname()).toBe("/page/mortgage");
        expect(appStack(router)).toEqual(["(tabs)", "page/[key]"]);
        expect(await areaLink("mortgage-estimates")).toBeOnTheScreen();
      });

      it("Mortgage estimates opened from Mortgage, then Mortgage in the row: Back leaves the area", async () => {
        const { router } = await openApp("/page/mortgage");
        await areaLink("mortgage");
        await act(async () => appRouter.push("/page/mortgage-estimates"));
        expect(appStack(router)).toEqual(["(tabs)", "page/[key]", "page/[key]"]);
        // The page beneath keeps its own row, hidden from a screen reader and from this query.
        await userEvent.setup().press(await areaLink("mortgage"));
        expect(router.getPathname()).toBe("/page/mortgage");
        expect(appStack(router)).toEqual(["(tabs)", "page/[key]"]);
      });

      it("a page with no tab of its own is stacked on the tab, so Back returns to it", async () => {
        const h = household();
        h.profile.enabledPages = ["budget", "business"];
        const { router } = await openApp("/pay", { status: "signedIn" }, h, undefined, {
          "GET /features": () => ({ features: [...FEATURE_KEYS] }),
          "GET /business": () => ({ business: null, costs: [], payments: [] }),
        });
        await userEvent.setup().press(await areaLink("business"));
        await waitFor(() => expect(router.getPathname()).toBe("/business"));
        expect(appStack(router)).toEqual(["(tabs)", "business"]);
        await act(async () => appRouter.back());
        expect(router.getPathname()).toBe("/pay");
      });

      it("leaves out a page not open yet", async () => {
        const h = household();
        h.profile.enabledPages = ["budget", "tax", "invoicing"];
        await openApp("/pay", { status: "signedIn" }, h, undefined, {
          "GET /features": () => ({ features: ["pay", "budget", "workLog"] }),
        });
        await areaLink("invoicing");
        expect(screen.getAllByTestId(/^area-tab-/).map((t) => stringProp(t, "testID"))).toEqual([
          "area-tab-takeHome",
          "area-tab-invoicing",
        ]);
      });

      it("a link from another page still stacks Pension, whose row goes back to the Savings tab", async () => {
        const { router } = await openApp("/page/pension");
        expect(router.getPathname()).toBe("/page/pension");
        await userEvent.setup().press(await areaLink("savings"));
        expect(router.getPathname()).toBe("/savings");
        expect(appStack(router)).toEqual(["(tabs)"]);
      });

      it("shows none on Home, nor in an area with one page on", async () => {
        const h = household();
        h.profile.enabledPages = ["budget"];
        await openApp("/pay", { status: "signedIn" }, h);
        await screen.findByTestId("tab-bar");
        expect(screen.queryByTestId("area-tabs")).toBeNull();
      });
    });

    it("flump://page/debt with Debt on the bar goes to the one set of tabs, not a second copy", async () => {
      const custom = household();
      custom.profile.phoneTabs = ["debt", "pension", "mortgage"];
      const { router } = await openApp("/page/debt", { status: "signedIn" }, custom);
      await screen.findByTestId("tab-debt");
      expect(router.getPathname()).toBe("/debt");
      expect(appStack(router)).toEqual(["(tabs)"]);
      expect(tab("Debt").props.accessibilityState).toMatchObject({ selected: true });
    });

    it("opened warm, /page/debt with Debt on the bar selects the tab beneath, not a second copy", async () => {
      const custom = household();
      custom.profile.phoneTabs = ["debt", "pension", "mortgage"];
      const { router } = await openApp("/", { status: "signedIn" }, custom);
      await screen.findByTestId("tab-debt");
      await act(async () => appRouter.push("/page/debt"));
      expect(router.getPathname()).toBe("/debt");
      expect(appStack(router)).toEqual(["(tabs)"]);
    });

    it("the old flump://page/takeHome and /page/accounts open their tab in the one set of tabs", async () => {
      const takeHome = await openApp("/page/takeHome");
      await screen.findByTestId("tab-home");
      expect(takeHome.router.getPathname()).toBe("/pay");
      expect(appStack(takeHome.router)).toEqual(["(tabs)"]);

      await screen.unmount();
      const accounts = await openApp("/page/accounts");
      await screen.findByTestId("tab-home");
      expect(accounts.router.getPathname()).toBe("/accounts");
      expect(appStack(accounts.router)).toEqual(["(tabs)"]);
    });

    it("a link to a page on the bar selects its tab: Pension's retirement plan link with Retirement a tab", async () => {
      const h = household();
      h.profile.phoneTabs = ["pension", "retirement", "debt"];
      const { router } = await openApp("/pension", { status: "signedIn" }, h);
      const user = userEvent.setup();
      await user.press(await screen.findByRole("link", { name: "Open your retirement plan" }));
      expect(router.getPathname()).toBe("/retirement");
      expect(appStack(router)).toEqual(["(tabs)"]);
      expect(tab("Retirement").props.accessibilityState).toMatchObject({ selected: true });
    });

    it("a link to a page off the bar still stacks it with Back: Pension's link with the default tabs", async () => {
      const { router } = await openApp("/page/pension");
      const user = userEvent.setup();
      await user.press(await screen.findByRole("link", { name: "Open your retirement plan" }));
      expect(router.getPathname()).toBe("/page/retirement");
      expect(appStack(router)).toEqual(["(tabs)", "page/[key]", "page/[key]"]);
    });

    it("with history in the root stack, Pension's retirement plan link on a tab selects the Retirement tab", async () => {
      const h = household();
      h.profile.phoneTabs = ["pension", "retirement", "debt"];
      const { router } = await withRootHistory(h);
      const user = userEvent.setup();
      await user.press(tab("Pension"));
      await user.press(await screen.findByRole("link", { name: "Open your retirement plan" }));
      expect(router.getPathname()).toBe("/retirement");
      expect(tab("Retirement").props.accessibilityState).toMatchObject({ selected: true });
    });

    it("with history in the root stack, More's Accounts row opens the Accounts tab", async () => {
      // Budget and Pay rows take the same path (useOpenPage, then useOpenTab); one row keeps the
      // test quick when the suite runs on four workers.
      const h = household();
      h.profile.phoneTabs = ["pension", "retirement", "debt"];
      const { router } = await withRootHistory(h);
      const user = userEvent.setup();
      await user.press(tab("More"));
      await user.press(screen.getByRole("link", { name: "Accounts" }));
      expect(router.getPathname()).toBe("/accounts");
      expect(appStack(router)).toEqual(["(tabs)"]);
    });

    it("online, the bar waits for the rollout flags; a closed area's tab gives way to an open one", async () => {
      const h = household();
      h.profile.phoneTabs = ["debt", "pension", "mortgage"];
      const flags = held({ features: ["pay", "budget", "accountsList", "debt", "mortgage"] });
      await openApp("/", { status: "signedIn" }, h, undefined, { "GET /features": flags.route });
      await screen.findByTestId("home");
      expect(screen.queryByRole("tab")).toBeNull();
      await act(async () => flags.release());
      await screen.findByTestId("tab-debt");
      expect(screen.getAllByRole("tab").map((t) => stringProp(t, "testID"))).toEqual([
        "tab-home",
        "tab-debt",
        "tab-mortgage",
        "tab-budget",
        "tab-more",
      ]);
    });

    it("online, the bar waits for the profile instead of drawing the defaults first", async () => {
      const h = household();
      h.profile.phoneTabs = ["debt", "pension", "mortgage"];
      const profile = held(h.profile);
      await openApp("/", { status: "signedIn" }, h, undefined, {
        "GET /user-profile": profile.route,
      });
      expect(screen.queryByRole("tab")).toBeNull();
      await act(async () => profile.release());
      await screen.findByTestId("tab-debt");
      expect(screen.getAllByRole("tab").map((t) => stringProp(t, "testID"))).toEqual([
        "tab-home",
        "tab-debt",
        "tab-pension",
        "tab-mortgage",
        "tab-more",
      ]);
    });

    it("online, a profile that cannot be read draws the default tabs", async () => {
      await openApp("/", { status: "signedIn" }, data, undefined, {
        "GET /user-profile": () => fail("client", 403),
      });
      await screen.findByTestId("tab-savings");
      expect(screen.getAllByRole("tab").map((t) => stringProp(t, "testID"))).toEqual([
        "tab-home",
        "tab-budget",
        "tab-taxAndPay",
        "tab-savings",
        "tab-more",
      ]);
    });

    it("online, a profile read whose first attempt fails draws the default tabs before its retries end", async () => {
      const h = household();
      h.profile.phoneTabs = ["debt", "pension", "mortgage"];
      // Unavailable is retried twice (1 s, then 2 s apart; on a phone each attempt may also wait
      // 15 s for its timeout): the first answer fails, the retries would succeed.
      let attempts = 0;
      await openApp("/", { status: "signedIn" }, h, undefined, {
        "GET /user-profile": () => {
          attempts += 1;
          return attempts === 1 ? fail("unavailable") : h.profile;
        },
      });
      await screen.findByTestId("tab-savings");
      const state = current.queryClient.getQueryState(queryKeys.userProfile());
      // Drawn after one failed attempt, while the read is still pending its retry.
      expect(attempts).toBe(1);
      expect(state?.status).toBe("pending");
      expect(state?.fetchFailureCount).toBe(1);
      expect(screen.getAllByRole("tab").map((t) => stringProp(t, "testID"))).toEqual([
        "tab-home",
        "tab-budget",
        "tab-taxAndPay",
        "tab-savings",
        "tab-more",
      ]);
      // The retry answers: the saved tabs replace the defaults.
      await act(async () => {
        jest.advanceTimersByTime(1000);
      });
      await screen.findByTestId("tab-debt");
      expect(attempts).toBe(2);
    });

    it("/page/debt shows the Debt page, not a bare header, until the profile says whether Debt is a tab", async () => {
      const h = household();
      h.profile.phoneTabs = ["debt", "pension", "mortgage"];
      const profile = held(h.profile);
      const { router } = await openApp("/page/debt", { status: "signedIn" }, h, undefined, {
        "GET /user-profile": profile.route,
      });
      expect(router.getPathname()).toBe("/page/debt");
      expect(await screen.findByTestId("debt")).toBeOnTheScreen();
      expect(screen.getAllByRole("header", { name: "Cards and loans" })).toHaveLength(1);
      // Nothing is decided yet: no bar, still the stacked page.
      expect(screen.queryByRole("tab")).toBeNull();
      await act(async () => profile.release());
      await screen.findByTestId("tab-debt");
      expect(router.getPathname()).toBe("/debt");
      expect(appStack(router)).toEqual(["(tabs)"]);
      expect(screen.getAllByRole("header", { name: "Cards and loans" })).toHaveLength(1);
    });

    it("while /page/debt switches to the Debt tab, the stacked screen shows the Debt page, not a blank", async () => {
      const h = household();
      h.profile.phoneTabs = ["debt", "pension", "mortgage"];
      const { router } = await openApp("/", { status: "signedIn" }, h);
      await screen.findByTestId("tab-debt");
      // Holds the switch, as a slow phone does for a second or more. (The first render binds the
      // imperative router, so the spy goes on after it.)
      const dismissTo = jest.spyOn(appRouter, "dismissTo").mockImplementation(() => {});
      await act(async () => appRouter.push("/page/debt"));
      await waitFor(() => expect(dismissTo).toHaveBeenCalledWith("/debt"));
      expect(router.getPathname()).toBe("/page/debt");
      expect(await screen.findByTestId("debt")).toBeOnTheScreen();
      expect(screen.getAllByRole("header", { name: "Cards and loans" })).toHaveLength(1);
    });

    it("while /page/takeHome switches to the Income tab, the stacked screen shows a named progress indicator", async () => {
      const { router } = await openApp("/");
      await screen.findByTestId("tab-home");
      const dismissTo = jest.spyOn(appRouter, "dismissTo").mockImplementation(() => {});
      await act(async () => appRouter.push("/page/takeHome"));
      await waitFor(() => expect(dismissTo).toHaveBeenCalledWith("/pay"));
      expect(router.getPathname()).toBe("/page/takeHome");
      expect(screen.getByRole("progressbar", { name: "Loading" })).toBeOnTheScreen();
      expect(screen.getAllByRole("header", { name: "Income" })).toHaveLength(1);
      expect(screen.queryByTestId("coming-soon-takeHome")).toBeNull();
    });

    it("flump://debt with Debt off the bar opens /page/debt over Home, with Back to Home", async () => {
      const { router } = await openApp("/debt");
      expect(await screen.findAllByRole("header", { name: "Cards and loans" })).toHaveLength(1);
      expect(router.getPathname()).toBe("/page/debt");
      // It stays there: /page/debt sends a key to its tab only while it is on the bar.
      expect(appStack(router)).toEqual(["(tabs)", "page/[key]"]);
      await act(async () => appRouter.back());
      expect(router.getPathname()).toBe("/");
      expect(tab("Home").props.accessibilityState).toMatchObject({ selected: true });
    });

    it.each([
      ["debt", "/settings"],
      ["mortgage", "/settings"],
      ["debt", "/accounts/history"],
    ] as const)(
      "flump://%s pressed on %s opens over it in one step, never through an empty tab",
      async (key, from) => {
        const { router } = await openApp("/");
        await screen.findByTestId("home");
        await act(async () => appRouter.push(from));
        const before = appStack(router);
        await openLink(`flump://${key}`);
        expect(router.getPathname()).toBe(`/page/${key}`);
        // The page it was pressed on is still beneath: it was never swapped for the tab.
        expect(appStack(router)).toEqual([...before, "page/[key]"]);
        await act(async () => appRouter.back());
        expect(router.getPathname()).toBe(from);
      },
    );

    it("flump://debt pressed on another page off the bar opens over it", async () => {
      const { router } = await openApp("/");
      await screen.findByTestId("home");
      await act(async () => appRouter.push("/page/mortgage"));
      await openLink("flump://debt");
      expect(router.getPathname()).toBe("/page/debt");
      expect(appStack(router)).toEqual(["(tabs)", "page/[key]", "page/[key]"]);
      await act(async () => appRouter.back());
      expect(router.getPathname()).toBe("/page/mortgage");
    });

    it("flump://debt with Debt on the bar still goes to its tab", async () => {
      const h = household();
      h.profile.phoneTabs = ["debt", "pension", "mortgage"];
      const { router } = await openApp("/", { status: "signedIn" }, h);
      await screen.findByTestId("tab-debt");
      await act(async () => appRouter.push("/settings"));
      await openLink("flump://debt");
      expect(router.getPathname()).toBe("/debt");
      expect(appStack(router)).toEqual(["(tabs)"]);
    });

    it("flump://pension opens in the tabs from a closed app too, with Savings on the bar", async () => {
      const { router } = await openApp("/pension");
      expect(await screen.findAllByRole("header", { name: "Your pension" })).toHaveLength(1);
      expect(router.getPathname()).toBe("/pension");
      expect(appStack(router)).toEqual(["(tabs)"]);
    });

    it("flump://pension opens in the tabs while Savings, its area's first page, is on the bar", async () => {
      const { router } = await openApp("/");
      await screen.findByTestId("home");
      await act(async () => appRouter.push("/settings"));
      await openLink("flump://pension");
      expect(router.getPathname()).toBe("/pension");
      expect(await screen.findAllByRole("header", { name: "Your pension" })).toHaveLength(1);
    });

    it("flump://tax with Self Assessment switched off opens /page/tax, as /page/tax does", async () => {
      const h = household();
      h.profile.enabledPages = [];
      const { router } = await openApp("/tax", { status: "signedIn" }, h);
      expect(await screen.findAllByRole("header", { name: "Self Assessment" })).toHaveLength(1);
      expect(router.getPathname()).toBe("/page/tax");
      expect(appStack(router)).toEqual(["(tabs)", "page/[key]"]);
    });

    it("a tab taken off the bar while open stays in view, and moves to /page/<key> when it is next seen", async () => {
      const h = household();
      h.profile.phoneTabs = ["debt", "pension", "mortgage"];
      const { router } = await openApp("/debt", { status: "signedIn" }, h);
      await screen.findByTestId("tab-debt");
      const heading = screen.getByRole("header", { name: "Cards and loans" });
      await act(async () => {
        current.queryClient.setQueryData(queryKeys.userProfile(), {
          ...h.profile,
          phoneTabs: null,
        });
      });
      // The default tabs are back on the bar; the page in view is not pulled from under the person.
      await waitFor(() => expect(screen.queryByTestId("tab-debt")).toBeNull());
      expect(router.getPathname()).toBe("/debt");
      expect(appStack(router)).toEqual(["(tabs)"]);
      expect(screen.getByRole("header", { name: "Cards and loans" })).toBe(heading);
      // Left, then seen again, it opens stacked over Home.
      await userEvent.setup().press(tab("Home"));
      await act(async () => appRouter.navigate("/debt"));
      await waitFor(() => expect(router.getPathname()).toBe("/page/debt"));
      expect(appStack(router)).toEqual(["(tabs)", "page/[key]"]);
    });

    it("deep links to /budget?setup=common, /pay?edit=1, /accounts and /page/accounts keep working when not tabs", async () => {
      const h = household();
      h.profile.phoneTabs = ["debt", "pension", "mortgage"];

      const budget = await openApp("/budget?setup=common", { status: "signedIn" }, h);
      expect(budget.router.getPathname()).toBe("/budget");
      expect(await screen.findByTestId("budget-wizard")).toBeOnTheScreen();

      await screen.unmount();
      const pay = await openApp("/pay?edit=1", { status: "signedIn" }, h);
      expect(pay.router.getPathname()).toBe("/pay");
      expect(await screen.findByTestId("pay-details-sheet")).toBeOnTheScreen();

      await screen.unmount();
      const accounts = await openApp("/page/accounts", { status: "signedIn" }, h);
      expect(accounts.router.getPathname()).toBe("/accounts");
      expect(await screen.findAllByRole("header", { name: "Your accounts" })).toHaveLength(1);
    });

    it("offline from cache shows the cached phoneTabs without fetching, else the defaults", async () => {
      const h = household();
      h.profile.phoneTabs = ["debt", "pension", "mortgage"];
      await openApp("/", { status: "restoredOffline" }, h, (queryClient) => {
        queryClient.setQueryData(queryKeys.userProfile(), h.profile);
      });
      expect(screen.getAllByRole("tab").map((t) => stringProp(t, "testID"))).toEqual([
        "tab-home",
        "tab-debt",
        "tab-pension",
        "tab-mortgage",
        "tab-more",
      ]);

      await screen.unmount();
      await openApp("/", { status: "restoredOffline" }, h);
      expect(screen.getAllByRole("tab").map((t) => stringProp(t, "testID"))).toEqual([
        "tab-home",
        "tab-budget",
        "tab-taxAndPay",
        "tab-savings",
        "tab-more",
      ]);
    });
  });
});

/** The app for a person with Business on, whose business is `business`. */
const openWithBusiness = (
  at: string,
  business: object = { ...ACME },
  enabledPages = ["budget", "business"],
) => {
  data.profile.enabledPages = enabledPages;
  return openApp(at, { status: "signedIn" }, data, undefined, {
    "GET /features": () => ({ features: [...FEATURE_KEYS] }),
    "GET /business": () => business,
  });
};
const theSwitch = () => screen.findByTestId("space-switch");

async function measureTabBar(height: number) {
  for (const bar of screen.queryAllByTestId("tab-bar-dock", { includeHiddenElements: true })) {
    if (bar.parent) {
      const layout = { x: 0, y: 0, width: 390, height };
      await fireEvent(bar.parent, "layout", { nativeEvent: { layout } });
    }
  }
}

/** Opens the plus drawn last: a stacked page's own, over the tabs kept mounted beneath. */
async function openMenu() {
  await measureTabBar(80);
  const buttons = screen.getAllByRole("button", { name: "Quick actions" });
  const button = buttons.at(-1);
  if (!button) {
    throw new Error("No quick actions plus");
  }
  await userEvent.setup().press(button);
}

/** The plus menu's items, in order: the page's own, then the quick actions. */
function menuIds(): Array<string> {
  return screen
    .getAllByTestId(/^quick-actions-(page|item)-/)
    .map((node) => String(node.props.testID))
    .filter((id) => !id.endsWith("-tile"));
}

describe("the quick actions plus (build spec, 10 Dec 2026)", () => {
  it("on Accounts: the page's Add account first, then the defaults less the one it repeats", async () => {
    const { router } = await openApp("/accounts");
    await screen.findByTestId("accounts-hero");
    // No in-page main button: the check-in stays under the hero.
    expect(screen.queryByTestId("accounts-add-account")).toBeNull();
    expect(screen.getByRole("button", { name: "Start monthly check-in" })).toBeOnTheScreen();
    await openMenu();
    expect(menuIds()).toEqual([
      "quick-actions-page-add-account",
      "quick-actions-item-addExpense",
      "quick-actions-item-checkIn",
    ]);
    await userEvent.setup().press(screen.getByTestId("quick-actions-page-add-account"));
    expect(router.getPathname()).toBe("/accounts/new");
  });

  it("is not drawn until the tab bar it sits on has been measured, then is in its place", async () => {
    await openApp("/");
    await screen.findByTestId("home");
    expect(screen.queryByTestId("quick-actions-button")).toBeNull();
    await measureTabBar(80);
    expect(screen.getByTestId("quick-actions-button")).toHaveStyle({ bottom: 92 });
  });

  it("on Home: no page action; Add a budget expense opens Budget's add sheet on everyday expenses", async () => {
    const { router } = await openApp("/");
    await screen.findByTestId("home");
    await openMenu();
    expect(screen.queryByTestId("quick-actions-on-page")).toBeNull();
    expect(menuIds()).toEqual([
      "quick-actions-item-addExpense",
      "quick-actions-item-addAccount",
      "quick-actions-item-checkIn",
    ]);
    await userEvent.setup().press(screen.getByTestId("quick-actions-item-addExpense"));
    expect(router.getPathname()).toBe("/budget");
    expect(await screen.findByTestId("budget-entry-sheet")).toBeOnTheScreen();
    expect(screen.getByText("Add to expenses")).toBeOnTheScreen();
  });

  it("Start monthly check-in opens the check-in, and Choose quick actions the Settings picker", async () => {
    const { router } = await openApp("/");
    await screen.findByTestId("home");
    await openMenu();
    await userEvent.setup().press(screen.getByTestId("quick-actions-item-checkIn"));
    expect(router.getPathname()).toBe("/check-in");
    await act(async () => appRouter.back());
    await openMenu();
    await userEvent.setup().press(screen.getByTestId("quick-actions-choose"));
    expect(router.getPathname()).toBe("/settings/preferences");
    expect(router.getSearchParams()).toMatchObject({ focus: "quick-actions" });
  });

  it("follows the saved pick, hides a switched-off page's action, and Log work for the employed", async () => {
    const h = household();
    h.profile = {
      ...h.profile,
      employmentType: "employed",
      enabledPages: ["accounts", "budget", "savings", "pension", "mortgage"],
      quickActions: ["addDebt", "logWork", "addPensionPot", "addSavingsAccount"],
    };
    const { router } = await openApp("/", { status: "signedIn" }, h);
    await screen.findByTestId("home");
    await openMenu();
    // Debt is switched off; Log work needs the invoicing switch on.
    expect(menuIds()).toEqual([
      "quick-actions-item-addPensionPot",
      "quick-actions-item-addSavingsAccount",
    ]);
    await userEvent.setup().press(screen.getByTestId("quick-actions-item-addPensionPot"));
    expect(router.getPathname()).toBe("/accounts/new");
    expect(router.getSearchParams()).toMatchObject({ type: "Pension" });
  });

  it("on a page stacked over the tabs (Pension off the bar), its own plus has the page's action", async () => {
    const { router } = await openApp("/page/pension");
    await screen.findByTestId("pension");
    await openMenu();
    expect(screen.getByTestId("quick-actions-page-add-pot")).toBeOnTheScreen();
    await userEvent.setup().press(screen.getByTestId("quick-actions-page-add-pot"));
    expect(router.getPathname()).toBe("/accounts/new");
    expect(router.getSearchParams()).toMatchObject({ type: "Pension" });
  });

  it("Log work, with the invoicing switch on, opens Work log and invoicing at its add sheet", async () => {
    const h = household();
    h.profile = {
      ...h.profile,
      enabledPages: ["accounts", "budget", "debt", "savings", "pension", "mortgage", "invoicing"],
      quickActions: ["logWork"],
    };
    const { router } = await openApp("/", { status: "signedIn" }, h);
    await screen.findByTestId("home");
    await openMenu();
    expect(menuIds()).toEqual(["quick-actions-item-logWork"]);
    await userEvent.setup().press(screen.getByTestId("quick-actions-item-logWork"));
    expect(router.getPathname()).toBe("/page/invoicing");
  });

  it("restored offline: no plus, as every action writes", async () => {
    await openApp("/", { status: "restoredOffline" });
    expect(screen.getByRole("header", { name: "We could not reach Flump" })).toBeOnTheScreen();
    expect(screen.getByTestId("tab-bar-dock")).toBeOnTheScreen();
    await measureTabBar(80);
    expect(screen.queryByRole("button", { name: "Quick actions" })).toBeNull();
  });
});

/** Settings' detail pane showing this page, beside the list on a wide page. */
/** Account data actions, so the Data pane's Delete account opens its page (it waits without them). */
const PANE_ACCOUNT_DATA: AppSession["accountData"] = {
  exportData: jest.fn(async () => "shared" as const),
  yearPack: jest.fn(async () => "shared" as const),
  deleteAccount: jest.fn(async () => "deleted" as const),
  resetFinancialData: jest.fn(async () => ({
    status: "reset" as const,
    profile: { onboardingCompleted: false },
  })),
  startEmailChange: jest.fn(async () => ({ ok: true as const })),
  confirmEmailChange: jest.fn(async () => ({ ok: true as const, email: "new@example.com" })),
};

const settingsPane = (key: string) => within(screen.getByTestId(`settings-pane-${key}`));

/** Sets the window's size and tells the app, as a turn or a Split View resize does. */
function windowOf(width: number, height: number) {
  const size = { width, height, scale: 2, fontScale: 1 };
  jest.spyOn(Dimensions, "get").mockReturnValue(size);
  DeviceEventEmitter.emit("didUpdateDimensions", { window: size, screen: size });
}

describe("the tablet sidebar (tablet plan, piece 2)", () => {
  beforeEach(() => {
    data = household();
    jest.useRealTimers();
    // An 11-inch iPad in landscape.
    jest
      .spyOn(Dimensions, "get")
      .mockReturnValue({ width: 1180, height: 820, scale: 2, fontScale: 1 });
  });

  it("replaces the tab bar, the plus and the menu button, with Home current", async () => {
    await openApp("/");
    await screen.findByTestId("home");
    expect(screen.getByTestId("sidebar")).toBeOnTheScreen();
    expect(screen.queryByTestId("tab-bar")).toBeNull();
    expect(screen.queryByRole("button", { name: "Quick actions" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Open More" })).toBeNull();
    expect(screen.getByTestId("sidebar-row-home")).toBeSelected();
    expect(screen.getByTestId("sidebar-add")).toBeOnTheScreen();
  });

  it("opens a page that is not on the phone's bar as its tab, with its row current", async () => {
    const { router } = await openApp("/");
    await screen.findByTestId("home");
    await userEvent.setup().press(screen.getByTestId("sidebar-group-savingsAndPension"));
    await userEvent.setup().press(screen.getByTestId("sidebar-row-pension"));
    expect(router.getPathname()).toBe("/pension");
    expect(appStack(router)).toEqual(["(tabs)"]);
    expect(await screen.findByTestId("pension")).toBeOnTheScreen();
    expect(screen.getByTestId("sidebar-row-pension")).toBeSelected();
  });

  it("opens one search, however often its row is pressed", async () => {
    const { router } = await openApp("/", { status: "signedIn" }, data, undefined, {
      "GET /features": () => ({ features: [...FEATURE_KEYS] }),
    });
    const user = userEvent.setup();
    await user.press(await screen.findByTestId("sidebar-row-search"));
    await act(async () => appRouter.push("/help/add-a-bill"));
    await user.press(screen.getByTestId("sidebar-row-search"));
    expect(appStack(router)).toEqual(["(tabs)", "search"]);
    expect(screen.getByTestId("sidebar-row-search")).toBeSelected();
  });

  it("flump://page/pension opens the Pension tab, its group open", async () => {
    const { router } = await openApp("/page/pension");
    await waitFor(() => expect(router.getPathname()).toBe("/pension"));
    expect(appStack(router)).toEqual(["(tabs)"]);
    expect(screen.getByTestId("sidebar-group-savingsAndPension")).toBeExpanded();
    expect(screen.getByTestId("sidebar-row-pension")).toBeSelected();
  });

  it("from a page pushed over the tabs, a page row goes back to the tabs and selects it", async () => {
    const { router } = await openApp("/");
    await screen.findByTestId("home");
    await act(async () => appRouter.push("/accounts/history"));
    expect(appStack(router)).toEqual(["(tabs)", "accounts/history"]);
    const user = userEvent.setup();
    await user.press(screen.getByTestId("sidebar-group-budget"));
    await user.press(screen.getByTestId("sidebar-row-budget"));
    expect(router.getPathname()).toBe("/budget");
    expect(appStack(router)).toEqual(["(tabs)"]);
  });

  it.each([
    [
      "a sidebar row of its own once it is open and picked: no Back",
      true,
      ["budget", "splitCosts"],
    ],
    ["no row until it is picked: Back stays", true, ["budget"]],
    ["no row while it is not open yet: Back stays", false, ["budget", "splitCosts"]],
  ])("Group expenses has %s", async (_name, open, enabledPages) => {
    data.profile.enabledPages = enabledPages;
    await openApp("/split-costs", { status: "signedIn" }, data, undefined, {
      "GET /split-groups": () => ({ groups: [] }),
      "GET /features": () => ({
        features: FEATURE_KEYS.filter((key) => open || key !== "splitCosts"),
      }),
    });
    await screen.findByText(open ? "Start your first group" : /coming soon/i);
    expect(backButton() === null).toBe(open && enabledPages.includes("splitCosts"));
  });

  it.each([
    ["a sidebar row of its own once it is open and picked: no Back", true, ["budget", "business"]],
    ["no row until it is picked: Back stays", true, ["budget"]],
    ["no row while it is not open yet: Back stays", false, ["budget", "business"]],
  ])("Business has %s", async (_name, open, enabledPages) => {
    data.profile.enabledPages = enabledPages;
    await openApp("/business", { status: "signedIn" }, data, undefined, {
      "GET /business": () => ({ business: null, costs: [], payments: [] }),
      "GET /features": () => ({
        features: FEATURE_KEYS.filter((key) => open || key !== "business"),
      }),
    });
    await (open ? screen.findByTestId("business") : screen.findByText(/coming soon/i));
    expect(backButton() === null).toBe(open && enabledPages.includes("business"));
  });

  it("switches from the sidebar, whose rows are then the business's", async () => {
    data.profile.enabledPages = ["budget", "business"];
    const { router } = await openApp("/", { status: "signedIn" }, data, undefined, {
      "GET /business": () => ({ ...ACME }),
      "GET /features": () => ({ features: [...FEATURE_KEYS] }),
    });
    const user = userEvent.setup();
    // The one switch is in the sidebar, not in the page's header too.
    await user.press(await screen.findByTestId("space-switch"));
    await user.press(screen.getByTestId("space-switch-business"));
    expect(await screen.findByTestId("business-year")).toBeOnTheScreen();
    expect(screen.queryByTestId("sidebar-row-budget")).toBeNull();
    expect(screen.queryByTestId("sidebar-row-search")).toBeNull();
    expect(screen.getByTestId("sidebar-row-home")).toBeSelected();
    await user.press(screen.getByTestId("sidebar-row-costs"));
    expect(router.getPathname()).toBe("/business/costs");
    // Collapsed, the switch keeps its icon alone.
    expect(drawnName()).not.toBeNull();
    await user.press(screen.getByRole("button", { name: "Collapse menu" }));
    expect(drawnName()).toBeNull();
    await user.press(screen.getByRole("button", { name: "Expand menu" }));
    expect(screen.getByTestId("sidebar-row-costs")).toBeSelected();
    for (const [key, heading] of [
      ["money-in", "All money in"],
      ["dates", "Coming up"],
    ] as const) {
      await user.press(screen.getByTestId(`sidebar-row-${key}`));
      expect(await screen.findByRole("header", { name: heading })).toBeOnTheScreen();
      expect(screen.getByTestId(`sidebar-row-${key}`)).toBeSelected();
    }
    expect(backButton()).toBeNull();
    await user.press(screen.getByTestId("sidebar-row-payments"));
    expect(router.getPathname()).toBe("/business/payments");
    await user.press(screen.getByTestId("sidebar-row-dates"));
    await act(async () => appRouter.back());
    expect(router.getPathname()).toBe("/business/payments");
    // Settings is the person's, and Back returns to the business.
    await user.press(screen.getByTestId("sidebar-row-settings"));
    expect(appStack(router)).toEqual(["(tabs)", "business", "settings/index"]);
    expect(backButton()).not.toBeNull();
    // Switching from a page over the business leaves none of it behind.
    await user.press(screen.getByTestId("space-switch"));
    await user.press(screen.getByTestId("space-switch-business"));
    expect(appStack(router)).toEqual(["(tabs)", "business"]);
  });

  it("leaves the business from its Dates for Settings, with Business switched off", async () => {
    const { router } = await openWithBusiness("/", undefined, ["budget"]);
    await act(async () => appRouter.push("/business"));
    await userEvent.setup().press(await screen.findByTestId("business-see-dates"));
    expect(router.getPathname()).toBe("/business/dates");
    await userEvent.setup().press(screen.getByTestId("sidebar-row-settings"));
    expect(appStack(router)).toEqual(["(tabs)", "settings/index"]);
    expect(backButton()).toBeNull();
  });

  it.each([
    ["Home, with a business", "/", ACME, "sidebar-group-budget", ["space", "add"]],
    ["Home, with none set up", "/", NO_BUSINESS, "sidebar-group-budget", ["add"]],
    ["the business's pages", "/business", ACME, "sidebar-row-costs", ["space", "add"]],
    // Nothing can be added there until there is a business.
    ["the business's page, with none set up", "/business", NO_BUSINESS, "sidebar-group-budget", []],
  ])(
    "draws nothing that would move until the business is read: %s",
    async (_name, path, answer, row, over) => {
      const business = held({ ...answer });
      data.profile.enabledPages = ["budget", "business"];
      await openApp(path, { status: "signedIn" }, data, undefined, {
        "GET /business": business.route,
        "GET /features": () => ({ features: [...FEATURE_KEYS] }),
      });
      await waitFor(() =>
        expect(current.queryClient.getQueryState(queryKeys.business())?.fetchStatus).toBe(
          "fetching",
        ),
      );
      await act(async () => {
        await jest.advanceTimersByTimeAsync(50);
      });
      expect(menuParts()).toEqual([]);
      await act(async () => business.release());
      await screen.findByTestId(row);
      // The switch, Add and Home come with the rows.
      expect(menuParts()).toEqual([
        ...over.map((part) => `sidebar-${part}`),
        "sidebar-row-home",
        "sidebar-row-settings",
      ]);
    },
  );

  it("draws Home only with Add over it, once the pages are known", async () => {
    const features = held({ features: [...FEATURE_KEYS] });
    await openApp("/", { status: "signedIn" }, data, undefined, {
      "GET /features": features.route,
    });
    await screen.findByTestId("sidebar");
    await waitFor(() =>
      expect(current.queryClient.getQueryState(queryKeys.userProfile())?.status).toBe("success"),
    );
    expect(screen.queryByTestId("sidebar-row-home")).toBeNull();
    expect(screen.queryByTestId("sidebar-add")).toBeNull();
    await act(async () => features.release());
    await screen.findByTestId("sidebar-row-home");
    expect(screen.getByTestId("sidebar-add")).toBeOnTheScreen();
  });

  it("draws the pages once a first read of the business fails, and keeps them during the next", async () => {
    data.profile.enabledPages = ["budget", "business"];
    const second = held({ ...ACME });
    let reads = 0;
    await openApp("/", { status: "signedIn" }, data, undefined, {
      "GET /business": () => {
        reads += 1;
        if (reads === 1) {
          throw new Error("no answer");
        }
        return second.route();
      },
      "GET /features": () => ({ features: [...FEATURE_KEYS] }),
    });
    await screen.findByTestId("sidebar-group-budget");
    await act(async () => {
      void current.queryClient.invalidateQueries({ queryKey: queryKeys.business() });
    });
    await waitFor(() => expect(reads).toBe(2));
    // The read's own update reaches the screen a tick after it is sent.
    await act(async () => {
      await jest.advanceTimersByTimeAsync(50);
    });
    expect(screen.getByTestId("sidebar-group-budget")).toBeOnTheScreen();
    await act(async () => second.release());
    expect(await screen.findByTestId("space-switch")).toBeOnTheScreen();
  });

  it("still waits for the business when another read redraws the menu as the profile comes", async () => {
    data.profile.enabledPages = ["budget", "business"];
    const profile = held({ ...data.profile });
    const imports = held([]);
    const business = held({ ...ACME });
    await openApp("/", { status: "signedIn" }, data, undefined, {
      "GET /user-profile": profile.route,
      "GET /imports": imports.route,
      "GET /business": business.route,
      "GET /features": () => ({ features: [...FEATURE_KEYS] }),
    });
    await act(async () => {
      await jest.advanceTimersByTimeAsync(50);
    });
    await act(async () => {
      imports.release();
      profile.release();
      await jest.advanceTimersByTimeAsync(50);
    });
    expect(current.queryClient.getQueryState(queryKeys.business())?.fetchStatus).toBe("fetching");
    expect(menuParts()).toEqual([]);
    await act(async () => business.release());
    expect(await screen.findByTestId("space-switch")).toBeOnTheScreen();
  });

  it("waits a second at most for a business that does not answer, then adds the switch", async () => {
    data.profile.enabledPages = ["budget", "business"];
    const business = held({ ...ACME });
    await openApp("/", { status: "signedIn" }, data, undefined, {
      "GET /business": business.route,
      "GET /features": () => ({ features: [...FEATURE_KEYS] }),
    });
    await waitFor(() =>
      expect(current.queryClient.getQueryState(queryKeys.business())?.fetchStatus).toBe("fetching"),
    );
    await act(async () => {
      await jest.advanceTimersByTimeAsync(900);
    });
    expect(menuParts()).toEqual([]);
    await act(async () => {
      await jest.advanceTimersByTimeAsync(200);
    });
    expect(menuParts()).toEqual(["sidebar-add", "sidebar-row-home", "sidebar-row-settings"]);
    expect(screen.getByTestId("sidebar-group-budget")).toBeOnTheScreen();
    await act(async () => business.release());
    expect(await screen.findByTestId("space-switch")).toBeOnTheScreen();
  });

  it("waits a second at most for a profile that does not answer, then draws Home and Settings", async () => {
    const profile = held({ ...data.profile });
    await openApp("/", { status: "signedIn" }, data, undefined, {
      "GET /user-profile": profile.route,
      "GET /features": () => ({ features: [...FEATURE_KEYS] }),
    });
    await act(async () => {
      await jest.advanceTimersByTimeAsync(900);
    });
    expect(menuParts()).toEqual([]);
    await act(async () => {
      await jest.advanceTimersByTimeAsync(200);
    });
    expect(screen.getByTestId("sidebar-row-home")).toBeOnTheScreen();
    expect(screen.getByTestId("sidebar-row-settings")).toBeOnTheScreen();
    // Which pages are on is not known, so none is guessed, and Add waits with them.
    expect(screen.queryByTestId("sidebar-add")).toBeNull();
    expect(screen.queryByTestId("sidebar-group-budget")).toBeNull();
    await act(async () => profile.release());
    expect(await screen.findByTestId("sidebar-group-budget")).toBeOnTheScreen();
  });

  it("gives the business its own second when the profile took most of one", async () => {
    data.profile.enabledPages = ["budget", "business"];
    const profile = held({ ...data.profile });
    const business = held({ ...ACME });
    await openApp("/", { status: "signedIn" }, data, undefined, {
      "GET /user-profile": profile.route,
      "GET /business": business.route,
      "GET /features": () => ({ features: [...FEATURE_KEYS] }),
    });
    await act(async () => {
      await jest.advanceTimersByTimeAsync(800);
    });
    await act(async () => profile.release());
    await waitFor(() =>
      expect(current.queryClient.getQueryState(queryKeys.business())?.fetchStatus).toBe("fetching"),
    );
    await act(async () => {
      await jest.advanceTimersByTimeAsync(800);
    });
    expect(menuParts()).toEqual([]);
    await act(async () => {
      await jest.advanceTimersByTimeAsync(300);
    });
    expect(menuParts()).toEqual(["sidebar-add", "sidebar-row-home", "sidebar-row-settings"]);
  });

  it.each([
    ["the open areas are", "GET /features", queryKeys.features()],
    ["the profile is", "GET /user-profile", queryKeys.userProfile()],
  ])("keeps its page rows back online while %s read again", async (_name, route, queryKey) => {
    data.profile.enabledPages = ["budget"];
    const first = route === "GET /features" ? { features: [...FEATURE_KEYS] } : data.profile;
    const second = held(first);
    let reads = 0;
    const { app } = await openApp("/", { status: "signedIn" }, data, undefined, {
      "GET /features": () => ({ features: [...FEATURE_KEYS] }),
      [route]: () => {
        reads += 1;
        return reads === 1 ? first : second.route();
      },
    });
    await screen.findByTestId("sidebar-group-budget");
    await act(async () => app.set({ status: "restoredOffline" }));
    current.queryClient.removeQueries({ queryKey });
    await act(async () => app.set({ status: "signedIn" }));
    await waitFor(() => expect(reads).toBe(2));
    await act(async () => {
      await jest.advanceTimersByTimeAsync(50);
    });
    // A plain row, not a group, while the pages that need an open area are not known to have one.
    expect(screen.getByTestId(/^sidebar-(group|row)-budget$/)).toBeOnTheScreen();
  });

  it("draws the pages after the first failed try at the business, not after its retries", async () => {
    data.profile.enabledPages = ["budget", "business"];
    let reads = 0;
    await openApp("/", { status: "signedIn" }, data, retriesBusiness, {
      "GET /business": () => {
        reads += 1;
        throw new Error("no answer");
      },
      "GET /features": () => ({ features: [...FEATURE_KEYS] }),
    });
    expect(await screen.findByTestId("sidebar-group-budget")).toBeOnTheScreen();
    expect(reads).toBe(1);
    expect(current.queryClient.getQueryState(queryKeys.business())?.fetchStatus).toBe("fetching");
  });

  it("keeps the rows it has drawn while Business, just switched on, is read", async () => {
    const business = held({ ...ACME });
    data.profile.enabledPages = ["budget"];
    await openApp("/", { status: "signedIn" }, data, undefined, {
      "GET /business": business.route,
      "GET /features": () => ({ features: [...FEATURE_KEYS] }),
    });
    await screen.findByTestId("sidebar-group-budget");
    const before = menuParts();
    data.profile.enabledPages = ["budget", "business"];
    await act(async () => {
      await current.queryClient.invalidateQueries({ queryKey: queryKeys.userProfile() });
    });
    await waitFor(() =>
      expect(current.queryClient.getQueryState(queryKeys.business())?.fetchStatus).toBe("fetching"),
    );
    await act(async () => {
      await jest.advanceTimersByTimeAsync(50);
    });
    expect(menuParts()).toEqual(before);
    expect(screen.getByTestId("sidebar-group-budget")).toBeOnTheScreen();
    await act(async () => business.release());
    expect(await screen.findByTestId("space-switch")).toBeOnTheScreen();
  });

  it("from a page pushed over the tabs, Settings replaces it, with Back to the tabs", async () => {
    const { router } = await openApp("/");
    await screen.findByTestId("home");
    await act(async () => appRouter.push("/accounts/history"));
    await userEvent.setup().press(screen.getByTestId("sidebar-row-settings"));
    expect(router.getPathname()).toBe("/settings");
    expect(appStack(router)).toEqual(["(tabs)", "settings/index"]);
    expect(screen.getByTestId("sidebar-row-settings")).toBeSelected();
    await userEvent.setup().press(screen.getByTestId("sidebar-row-profile"));
    expect(router.getPathname()).toBe("/profile");
    expect(appStack(router)).toEqual(["(tabs)", "profile"]);
  });

  it("Add opens the page's menu: on Accounts its Add account first, then the quick actions", async () => {
    const { router } = await openApp("/accounts");
    await screen.findByTestId("accounts-hero");
    await userEvent.setup().press(screen.getByTestId("sidebar-add"));
    expect(menuIds()).toEqual([
      "quick-actions-page-add-account",
      "quick-actions-item-addExpense",
      "quick-actions-item-checkIn",
    ]);
    await userEvent.setup().press(screen.getByTestId("quick-actions-page-add-account"));
    expect(router.getPathname()).toBe("/accounts/new");
  });

  it("Add follows the page in view: a stacked page's own action, none on Settings", async () => {
    const h = household();
    h.profile = { ...h.profile, enabledPages: ["accounts", "budget", "savings"] };
    await openApp("/", { status: "signedIn" }, h);
    await screen.findByTestId("home");
    // Connect AI is stacked with its own host and no action of its own.
    await act(() => appRouter.push("/page/connectAi"));
    await userEvent.setup().press(await screen.findByTestId("sidebar-add"));
    expect(screen.queryByTestId("quick-actions-on-page")).toBeNull();
    await userEvent.setup().press(screen.getByTestId("quick-actions-close"));
    // Settings has no plus on a phone, so no Add here.
    await userEvent.setup().press(screen.getByTestId("sidebar-row-settings"));
    await waitFor(() => expect(screen.queryByTestId("sidebar-add")).toBeNull());
  });

  it("restored offline: no Add, as every action writes", async () => {
    await openApp("/", { status: "restoredOffline" });
    expect(screen.getByTestId("sidebar")).toBeOnTheScreen();
    expect(screen.queryByTestId("sidebar-add")).toBeNull();
  });

  it("steps aside for the check-in, and comes back after it", async () => {
    await openApp("/");
    await screen.findByTestId("home");
    await act(async () => appRouter.push("/check-in"));
    expect(screen.getByRole("header", { name: "Monthly check-in" })).toBeOnTheScreen();
    expect(screen.queryByTestId("sidebar")).toBeNull();
    await act(async () => appRouter.back());
    expect(screen.getByTestId("sidebar")).toBeOnTheScreen();
  });

  it("narrower than 600 the tab bar comes back, and an open page off the bar stays mounted where it is", async () => {
    const { router } = await openApp("/pension");
    const page = await screen.findByTestId("pension");
    expect(screen.queryByTestId("tab-bar")).toBeNull();
    await act(async () => windowOf(599, 820));
    await waitFor(() => expect(screen.getByTestId("tab-bar")).toBeOnTheScreen());
    expect(screen.queryByTestId("sidebar")).toBeNull();
    // Not sent to Home and pushed again: the same page, on its tab, with no tab selected.
    expect(router.getPathname()).toBe("/pension");
    expect(appStack(router)).toEqual(["(tabs)"]);
    expect(screen.getByTestId("pension")).toBe(page);
    expect(tab("Home").props.accessibilityState).toMatchObject({ selected: false });
    // And back: wide again, still the same page, its row current.
    await act(async () => windowOf(1180, 820));
    await waitFor(() => expect(screen.getByTestId("sidebar")).toBeOnTheScreen());
    expect(router.getPathname()).toBe("/pension");
    expect(appStack(router)).toEqual(["(tabs)"]);
    expect(screen.getByTestId("pension")).toBe(page);
    expect(screen.getByTestId("sidebar-row-pension")).toBeSelected();
  });

  it("shows no row of an area's pages, as the sidebar lists them", async () => {
    await openApp("/savings");
    await screen.findByTestId("savings");
    expect(screen.queryByTestId("area-tabs")).toBeNull();
    await act(async () => windowOf(599, 820));
    expect(await screen.findByTestId("area-tabs")).toBeOnTheScreen();
  });

  it("collapsed, the row of an area's pages is the way to its other pages", async () => {
    const { router } = await openApp("/savings");
    await screen.findByTestId("savings");
    const user = userEvent.setup();
    await user.press(screen.getByRole("button", { name: "Collapse menu" }));
    await user.press(await areaLink("pension"));
    expect(router.getPathname()).toBe("/pension");
    expect(screen.getByTestId("sidebar-area-savingsAndPension")).toBeSelected();
    await user.press(screen.getByRole("button", { name: "Expand menu" }));
    expect(screen.queryByTestId("area-tabs")).toBeNull();
  });

  it("collapsed, Tools and guides has a row too, and its pages take each other's place", async () => {
    const { router } = await openApp("/");
    await screen.findByTestId("home");
    const user = userEvent.setup();
    await user.press(screen.getByRole("button", { name: "Collapse menu" }));
    await user.press(screen.getByTestId("sidebar-area-toolsAndGuides"));
    expect(router.getPathname()).toBe("/page/tools");
    expect(await areaLink("tools")).toBeSelected();
    await user.press(await areaLink("learn"));
    expect(router.getPathname()).toBe("/page/learn");
    expect(appStack(router)).toEqual(["(tabs)", "page/[key]"]);
    expect(await areaLink("learn")).toBeSelected();
  });

  it("on a phone, Tools and guides has no row", async () => {
    await openApp("/page/tools");
    await screen.findByTestId("calculators");
    await act(async () => windowOf(390, 844));
    expect(screen.queryByTestId("area-tabs")).toBeNull();
  });

  it.each(["profile", "settings"])(
    "shows no Profile and Settings tabs on /%s, as the sidebar has a row for each",
    async (page) => {
      await openApp(`/${page}`);
      await screen.findByTestId("sidebar");
      expect(screen.queryByTestId("area-tabs")).toBeNull();
      await act(async () => windowOf(599, 820));
      expect(await areaLink(page)).toBeSelected();
    },
  );

  it("once narrowed, arriving fresh at a page off the phone's bar still opens it stacked", async () => {
    const { router } = await openApp("/");
    await screen.findByTestId("home");
    await act(async () => windowOf(599, 820));
    await waitFor(() => expect(screen.getByTestId("tab-bar")).toBeOnTheScreen());
    // Debt: no page of its area is a default tab. Pension opens in the tabs, under Savings.
    await act(async () => appRouter.navigate("/debt"));
    await waitFor(() => expect(router.getPathname()).toBe("/page/debt"));
    expect(appStack(router)).toEqual(["(tabs)", "page/[key]"]);
  });

  it("a page kept on narrowing is let go once left: arriving there again opens it stacked", async () => {
    const { router } = await openApp("/debt");
    await screen.findByTestId("debt");
    await act(async () => windowOf(599, 820));
    await waitFor(() => expect(screen.getByTestId("tab-bar")).toBeOnTheScreen());
    await userEvent.setup().press(tab("Home"));
    expect(router.getPathname()).toBe("/");
    await act(async () => appRouter.navigate("/debt"));
    await waitFor(() => expect(router.getPathname()).toBe("/page/debt"));
    expect(appStack(router)).toEqual(["(tabs)", "page/[key]"]);
  });

  it("on a page under a row, that row opens its own page; on its own page it does nothing", async () => {
    const { router } = await openApp("/");
    await screen.findByTestId("home");
    await act(async () => appRouter.push("/accounts/history"));
    expect(screen.getByTestId("sidebar-row-accounts")).toBeSelected();
    await userEvent.setup().press(screen.getByTestId("sidebar-row-accounts"));
    expect(router.getPathname()).toBe("/accounts");
    expect(appStack(router)).toEqual(["(tabs)"]);
    await userEvent.setup().press(screen.getByTestId("sidebar-row-accounts"));
    expect(router.getPathname()).toBe("/accounts");
    expect(appStack(router)).toEqual(["(tabs)"]);
    // Settings, from one of its pages.
    await act(async () => appRouter.push("/settings/security"));
    await userEvent.setup().press(screen.getByTestId("sidebar-row-settings"));
    expect(router.getPathname()).toBe("/settings");
    expect(appStack(router)).toEqual(["(tabs)", "settings/index"]);
  });

  it("a pension pot opened from Pension keeps Pension current, and its row goes back to Pension", async () => {
    const { router } = await openApp("/pension");
    await screen.findByTestId("pension");
    await userEvent
      .setup()
      .press(await screen.findByRole("link", { name: /^Workplace pension, / }));
    expect(router.getPathname()).toBe(`/accounts/${data.idOf("Workplace pension")}/edit`);
    expect(screen.getByTestId("sidebar-row-pension")).toBeSelected();
    expect(screen.getByTestId("sidebar-row-accounts")).not.toBeSelected();
    await userEvent.setup().press(screen.getByTestId("sidebar-row-pension"));
    expect(router.getPathname()).toBe("/pension");
    expect(appStack(router)).toEqual(["(tabs)"]);
  });

  it("an account opened from Savings, then its edit form, both keep Savings current", async () => {
    const { router } = await openApp("/savings");
    await screen.findByTestId("savings");
    // As Savings' goal link opens it: the account's page, told Savings opened it.
    await act(async () => {
      appRouter.push({
        pathname: "/accounts/[id]",
        params: { id: data.idOf("Easy access savings"), opener: "savings" },
      });
    });
    expect(screen.getByTestId("sidebar-row-savings")).toBeSelected();
    await userEvent.setup().press(await screen.findByRole("button", { name: /^Edit/ }));
    expect(router.getPathname()).toBe(`/accounts/${data.idOf("Easy access savings")}/edit`);
    expect(screen.getByTestId("sidebar-row-savings")).toBeSelected();
  });

  it("a swipe on an account's row opens its page ready to update, or its edit form", async () => {
    const { router } = await openApp("/accounts");
    const id = data.idOf("Easy access savings");
    await screen.findByTestId(`account-row-${id}`);
    const swipe = async () => {
      const finger = fingerOn(`account-row-${id}-swipe-track`);
      await finger.pull(-250, 0);
      await finger.letGo();
    };
    await swipe();
    await userEvent.setup().press(screen.getByTestId(`account-row-${id}-swipe-edit`));
    expect(router.getPathname()).toBe(`/accounts/${id}/edit`);
    await act(async () => appRouter.back());
    await swipe();
    await userEvent.setup().press(screen.getByTestId(`account-row-${id}-swipe-update`));
    expect(router.getPathname()).toBe(`/accounts/${id}`);
    expect(await screen.findByTestId("quick-balance-form")).toBeOnTheScreen();
  });

  it("net worth history opened from Home keeps Home current", async () => {
    const { router } = await openApp("/");
    await screen.findByTestId("home");
    await userEvent.setup().press(screen.getByTestId("home-view-history"));
    expect(router.getPathname()).toBe("/accounts/history");
    expect(screen.getByTestId("sidebar-row-home")).toBeSelected();
    expect(screen.getByTestId("sidebar-row-accounts")).not.toBeSelected();
  });

  it("an account's edit form opened from Debt keeps Debt current, marked by its opener", async () => {
    data = ownerHousehold();
    const { router } = await openApp("/page/debt");
    await screen.findByTestId("debt");
    await userEvent.setup().press(await screen.findByRole("link", { name: /^Car loan/ }));
    expect(router.getPathname()).toBe(`/accounts/${data.idOf("Car loan")}/edit`);
    expect(router.getSearchParams()).toMatchObject({ opener: "debt" });
    expect(screen.getByTestId("sidebar-row-debt")).toBeSelected();
    expect(screen.getByTestId("sidebar-row-accounts")).not.toBeSelected();
  });

  it("Edit on Mortgage opens its own form there, with Mortgage still current", async () => {
    data = ownerHousehold();
    const { router } = await openApp("/page/mortgage");
    await screen.findByTestId("mortgage");
    await userEvent.setup().press(await screen.findByRole("button", { name: /^Edit/ }));
    expect(screen.getByRole("header", { name: "Edit your mortgage details" })).toBeOnTheScreen();
    expect(router.getPathname()).toBe("/mortgage");
    expect(screen.getByTestId("sidebar-row-mortgage")).toBeSelected();
    expect(screen.getByTestId("sidebar-row-accounts")).not.toBeSelected();
  });

  it("the add form from history opened from Home keeps Home current", async () => {
    const empty = household([]);
    const { router } = await openApp("/", { status: "signedIn" }, empty);
    await screen.findByTestId("home");
    // As Home's trend link opens it: history, told Home opened it.
    await act(async () => {
      appRouter.push({ pathname: "/accounts/history", params: { opener: "home" } });
    });
    expect(screen.getByTestId("sidebar-row-home")).toBeSelected();
    await userEvent.setup().press(await screen.findByTestId("history-add-account"));
    expect(router.getPathname()).toBe("/accounts/new");
    expect(router.getSearchParams()).toMatchObject({ opener: "home" });
    expect(screen.getByTestId("sidebar-row-home")).toBeSelected();
    expect(screen.getByTestId("sidebar-row-accounts")).not.toBeSelected();
  });

  it("history opened from the Accounts list, and its add form, stay under Accounts", async () => {
    const { router } = await openApp("/accounts");
    await userEvent
      .setup()
      .press(await screen.findByRole("link", { name: "See how it has changed" }));
    expect(router.getPathname()).toBe("/accounts/history");
    expect(router.getSearchParams()).not.toHaveProperty("opener");
    expect(screen.getByTestId("sidebar-row-accounts")).toBeSelected();
    expect(screen.getByTestId("sidebar-row-home")).not.toBeSelected();
  });

  it("More is not shown beside the sidebar: a link to it opens Home", async () => {
    const { router } = await openApp("/more");
    await waitFor(() => expect(router.getPathname()).toBe("/"));
    expect(await screen.findByTestId("home")).toBeOnTheScreen();
    expect(screen.getByTestId("sidebar-row-home")).toBeSelected();
  });

  it("More open as the window widens gives way to Home beside the sidebar", async () => {
    windowOf(599, 820);
    const { router } = await openApp("/more");
    expect(await screen.findByTestId("more-group-everyday")).toBeOnTheScreen();
    await act(async () => windowOf(1180, 820));
    await waitFor(() => expect(router.getPathname()).toBe("/"));
    expect(screen.getByTestId("sidebar")).toBeOnTheScreen();
    expect(screen.getByTestId("sidebar-row-home")).toBeSelected();
    // Narrow again, the bar's More still opens More.
    await act(async () => windowOf(599, 820));
    await waitFor(() => expect(screen.getByTestId("tab-bar")).toBeOnTheScreen());
    await userEvent.setup().press(tab("More"));
    expect(router.getPathname()).toBe("/more");
    expect(await screen.findByTestId("more-group-everyday")).toBeOnTheScreen();
  });

  it("a sidebar row's own page has no Back beside the sidebar; a page under it, or a narrow window, does", async () => {
    const { router } = await openApp("/settings");
    expect(await screen.findByTestId("settings-list-detail")).toBeOnTheScreen();
    expect(backButton()).toBeNull();
    // Without the sidebar the page was opened from More, so Back returns there.
    await act(async () => windowOf(390, 844));
    expect(router.getPathname()).toBe("/settings");
    expect(backButton()).toBeOnTheScreen();
    await screen.unmount();
    windowOf(1180, 820);
    await openApp("/settings/security");
    expect(await screen.findByTestId("settings-security")).toBeOnTheScreen();
    expect(backButton()).toBeOnTheScreen();
  });

  describe("Settings as list and detail (tablet plan, piece 3)", () => {
    it("the list sits beside Preferences; a row picks its page in place and the path stays /settings", async () => {
      const { router } = await openApp("/settings");
      expect(await screen.findByTestId("settings-list-detail")).toBeOnTheScreen();
      expect(
        await settingsPane("preferences").findByText("What counts in your net worth"),
      ).toBeOnTheScreen();
      expect(screen.getByRole("button", { name: "Preferences" })).toBeSelected();
      await userEvent.setup().press(screen.getByRole("button", { name: "This phone" }));
      expect(router.getPathname()).toBe("/settings");
      expect(appStack(router)).toEqual(["(tabs)", "settings/index"]);
      expect(await settingsPane("phone").findByTestId("settings-phone")).toBeOnTheScreen();
      expect(screen.getByRole("button", { name: "This phone" })).toBeSelected();
      expect(screen.getByTestId("sidebar-row-settings")).toBeSelected();
    });

    it("in portrait, a page opened from the list has Back to it", async () => {
      windowOf(820, 1180);
      const { router } = await openApp("/settings");
      expect(backButton()).toBeNull();
      await userEvent.setup().press(await screen.findByRole("link", { name: "This phone" }));
      expect(router.getPathname()).toBe("/settings/phone");
      await userEvent.setup().press(screen.getByRole("button", { name: "Back" }));
      expect(router.getPathname()).toBe("/settings");
    });

    it("flump://settings/security still opens its own page", async () => {
      const { router } = await openApp("/settings/security");
      expect(await screen.findByTestId("settings-security")).toBeOnTheScreen();
      expect(router.getPathname()).toBe("/settings/security");
      expect(screen.queryByTestId("settings-list-detail")).toBeNull();
    });

    it("a page opened from a pane goes on top; Back returns to the list with that pane", async () => {
      const { router } = await openApp(
        "/settings",
        { status: "signedIn" },
        data,
        undefined,
        {},
        { accountData: PANE_ACCOUNT_DATA },
      );
      await screen.findByTestId("settings-list-detail");
      await userEvent.setup().press(screen.getByRole("button", { name: "Data" }));
      await userEvent.setup().press(await settingsPane("data").findByTestId("delete-account-open"));
      expect(router.getPathname()).toBe("/settings/delete-account");
      await act(async () => appRouter.back());
      expect(router.getPathname()).toBe("/settings");
      expect(settingsPane("data").getByTestId("data-settings")).toBeOnTheScreen();
    });

    it("turned to portrait with a page picked, that page opens on its own, with Back to the list", async () => {
      const { router } = await openApp("/settings");
      await screen.findByTestId("settings-list-detail");
      await userEvent.setup().press(screen.getByRole("button", { name: "This phone" }));
      await act(async () => windowOf(820, 1180));
      await waitFor(() => expect(router.getPathname()).toBe("/settings/phone"));
      expect(appStack(router)).toEqual(["(tabs)", "settings/index", "settings/phone"]);
      await act(async () => appRouter.back());
      expect(router.getPathname()).toBe("/settings");
      expect(screen.queryByTestId("settings-list-detail")).toBeNull();
      expect(screen.getByRole("link", { name: "This phone" })).toBeOnTheScreen();
    });

    it("turned to portrait under a page pushed from a pane, that page stays on top", async () => {
      const { router } = await openApp(
        "/settings",
        { status: "signedIn" },
        data,
        undefined,
        {},
        { accountData: PANE_ACCOUNT_DATA },
      );
      await screen.findByTestId("settings-list-detail");
      await userEvent.setup().press(screen.getByRole("button", { name: "Data" }));
      await userEvent.setup().press(await settingsPane("data").findByTestId("delete-account-open"));
      await act(async () => windowOf(820, 1180));
      expect(router.getPathname()).toBe("/settings/delete-account");
      expect(appStack(router)).toEqual(["(tabs)", "settings/index", "settings/delete-account"]);
    });
  });
});

const openPlans = (path: string, over: Record<string, FakeRoute> = {}) =>
  openApp(path, { status: "signedIn" }, renterHousehold(), undefined, {
    "GET /plans": () => ({ plans: [savedPlan()] }),
    ...over,
  });

describe("Plan a change", () => {
  let alert: jest.SpyInstance;
  beforeEach(() => {
    alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
  });
  afterEach(() => alert.mockRestore());

  it.each(["/plan-a-change", `/plan-a-change/${PLAN_ID}`])(
    "flump:/%s says it is coming soon while closed, and reads no plan",
    async (path) => {
      const { api } = await openPlans(path, { "GET /features": () => ({ features: ["budget"] }) });
      expect(
        await screen.findByRole("header", { name: "Plan a change is coming soon" }),
      ).toBeOnTheScreen();
      expect(api.calls.filter((call) => call.path === "/plans")).toEqual([]);
    },
  );

  it("opens from its card on Budget", async () => {
    const { router } = await openPlans("/budget");
    await fireEvent.press(await screen.findByTestId("budget-plan-a-change"));
    await waitFor(() => expect(router.getPathname()).toBe("/plan-a-change"));
  });

  it("opens a plan from the list, and Back leaves it without asking while nothing changed", async () => {
    const { router } = await openPlans("/plan-a-change");
    await fireEvent.press(await screen.findByTestId(`plan-${PLAN_ID}-open`));
    expect(await screen.findByTestId("plan-comparison")).toBeOnTheScreen();
    expect(router.getPathname()).toBe(`/plan-a-change/${PLAN_ID}`);
    await act(async () => appRouter.back());
    await waitFor(() => expect(router.getPathname()).toBe("/plan-a-change"));
    expect(alert).not.toHaveBeenCalled();
  });

  it("keeps a typed change when Flump is reached again and the open areas are still being read", async () => {
    const { app } = await openPlans("/plan-a-change/new?try=extraMoney");
    await fireEvent.changeText(await screen.findByTestId("plan-change-form-amount"), "250");
    await act(async () => app.set({ status: "restoredOffline" }));
    current.queryClient.removeQueries({ queryKey: queryKeys.features() });
    await act(async () => app.set({ status: "signedIn" }));
    expect(screen.getByTestId("plan-change-form-amount").props.value).toBe("250");
  });

  it("asks before it leaves unsaved changes, stays on Keep editing and leaves on Discard", async () => {
    const { router } = await openPlans("/plan-a-change");
    await fireEvent.press(await screen.findByTestId("plans-new"));
    await fireEvent.press(await screen.findByTestId("plan-add"));
    await fireEvent.press(await screen.findByTestId("plan-starter-bigCost"));
    await fireEvent.changeText(await screen.findByTestId("plan-change-form-name"), "Boiler");
    await act(async () => appRouter.back());
    expect(alert).toHaveBeenCalledTimes(1);
    expect(alert).toHaveBeenLastCalledWith(
      DISCARD.title,
      DISCARD.message,
      expect.anything(),
      expect.anything(),
    );
    await answerAlert(alert, DISCARD.cancel);
    expect(router.getPathname()).toBe("/plan-a-change/new");
    expect(screen.getByTestId("plan-change-form-name").props.value).toBe("Boiler");
    await act(async () => appRouter.back());
    await answerAlert(alert, DISCARD.confirm);
    await waitFor(() => expect(router.getPathname()).toBe("/plan-a-change"));
  });
});

const openSearch = (path: string, features: Array<string>, everyone: Array<string> = []) =>
  openApp(path, { status: "signedIn" }, data, undefined, {
    "GET /features": () => ({ features }),
    "GET /features/public": () => ({ features: everyone }),
  });

const typeSearch = async (words: string) =>
  fireEvent.changeText(await screen.findByTestId("search-field"), words);

describe("search", () => {
  beforeEach(() => jest.useRealTimers());

  const OPEN = ["accountsList", "budget", "pay", "helpCentre"];

  it("is not offered on More while the help centre is off, and its address says so", async () => {
    const { router } = await openSearch("/more", ["budget"]);
    expect(await screen.findByTestId("more-row-budget")).toBeOnTheScreen();
    expect(screen.queryByTestId("more-search")).toBeNull();
    await act(async () => appRouter.push("/search"));
    expect(router.getPathname()).toBe("/search");
    expect(await screen.findByRole("header", { name: /is coming soon$/ })).toBeOnTheScreen();
    expect(screen.queryByTestId("search-field")).toBeNull();
  });

  it("finds a page and an answer from everyday words, and opens each", async () => {
    const { router, api } = await openSearch("/more", OPEN);
    await fireEvent.press(await screen.findByTestId("more-search"));
    await typeSearch("direct debit");
    await fireEvent.press(await screen.findByTestId("search-help-add-a-bill"));
    await waitFor(() => expect(router.getPathname()).toBe("/help/add-a-bill"));
    expect(screen.getByLabelText("1. Open Budget and select Edit budget.")).toBeOnTheScreen();
    expect(screen.queryByTestId("help-answer-website")).toBeNull();
    await act(async () => appRouter.back());
    expect(await screen.findByTestId("search-field")).toHaveProp("value", "direct debit");
    await typeSearch("bills");
    await fireEvent.press(await screen.findByTestId("search-place-budget"));
    await waitFor(() => expect(router.getPathname()).toBe("/budget"));
    expect(JSON.stringify(api.calls)).not.toMatch(/direct|debit|bills/);
  });

  it("opens the page an answer is about, and links to the site once it is open to everyone", async () => {
    const { router } = await openSearch("/help/add-a-bill", OPEN, ["helpCentre", "budget"]);
    expect(await screen.findByTestId("help-answer-website")).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId("help-answer-open"));
    await waitFor(() => expect(router.getPathname()).toBe("/budget"));
  });

  it("lists the last pages the person was on", async () => {
    await openSearch("/budget", OPEN);
    await act(async () => appRouter.push("/more"));
    await fireEvent.press(await screen.findByTestId("more-search"));
    expect(await screen.findByTestId("search-recent-budget")).toBeOnTheScreen();
  });

  it("offers the topics and a message to us when nothing matches", async () => {
    const { router } = await openSearch("/search", OPEN);
    await typeSearch("qqqq");
    expect(await screen.findByRole("header", { name: "Nothing matches “qqqq”" })).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId("search-topic-budget"));
    expect(await screen.findByTestId("help-topic-article-add-a-bill")).toBeOnTheScreen();
    await act(async () => appRouter.back());
    await fireEvent.press(await screen.findByTestId("search-tell-us"));
    await waitFor(() => expect(router.getPathname()).toBe("/feedback"));
    expect(
      await screen.findByDisplayValue("I searched for “qqqq” and found nothing."),
    ).toBeOnTheScreen();
  });

  it("links to the site only for an article it shows to everyone", async () => {
    const forMe = [...OPEN, "selfAssessment"];
    await openSearch("/help/add-self-assessment-records", forMe, ["helpCentre"]);
    expect(await screen.findByTestId("help-answer-open")).toBeOnTheScreen();
    await waitFor(() =>
      expect(current.queryClient.getQueryState(queryKeys.publicFeatures())?.status).toBe("success"),
    );
    expect(screen.queryByTestId("help-answer-website")).toBeNull();
  });

  it("links to the site only once everything an article needs is open to everyone", async () => {
    const forMe = [...OPEN, "appColours", "plus"];
    await openSearch("/help/change-the-colour", forMe, ["helpCentre", "appColours"]);
    expect(await screen.findByTestId("help-answer-open")).toBeOnTheScreen();
    await waitFor(() =>
      expect(current.queryClient.getQueryState(queryKeys.publicFeatures())?.status).toBe("success"),
    );
    expect(screen.queryByTestId("help-answer-website")).toBeNull();
  });

  it("forgets the last pages when the person signs out", async () => {
    const { app } = await openSearch("/budget", OPEN);
    await screen.findByTestId("budget");
    expect(recentPages()).toContain("/budget");
    await act(async () => app.set({ status: "signedOut", notice: null }));
    await waitFor(() => expect(recentPages()).toEqual([]));
  });

  it("says an answer it does not know is not found", async () => {
    await openSearch("/help/no-such-answer", OPEN);
    expect(await screen.findByTestId("page-not-found")).toBeOnTheScreen();
  });
});
