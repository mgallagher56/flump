import { FEATURE_KEYS } from "@flump/api-contract";
import type { FeatureKey } from "@flump/api-contract";
import { CATEGORIES, CHILD_COSTS } from "@flump/copy/budget";
import { EXAMPLE_AI_APP, EXAMPLE_NOTICE, EXAMPLE_PICK, EXAMPLE_WORDS } from "@flump/copy/example";
import { EXAMPLE_LEAVE } from "@flump/copy/menuWords";
import { fireEvent, userEvent, within } from "@testing-library/react-native";
import { router, Stack } from "expo-router";
import type { Href } from "expo-router";
import { act, renderRouter, screen, waitFor } from "expo-router/testing-library";
import { Alert, BackHandler } from "react-native";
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
import SignedInLayout, { unstable_settings } from "../../app/(app)/_layout";
import AccountDetailRoute from "../../app/(app)/accounts/[id]";
import NetWorthHistoryRoute from "../../app/(app)/accounts/history";
import CalculatorRoute from "../../app/(app)/calculators/[slug]";
import CheckInRoute from "../../app/(app)/check-in";
import LearnGuideRoute from "../../app/(app)/learn/[slug]";
import MorePageRoute from "../../app/(app)/page/[key]";
import SearchRoute from "../../app/(app)/search";
import SettingsRoute from "../../app/(app)/settings/index";
import { SessionProvider } from "../auth/SessionProvider";
import type { ApiClient } from "../data/apiClient";
import { ApiProvider } from "../data/ApiProvider";
import { fakeApi, testQueryClient } from "../data/fakeApi";
import { fakeApp } from "../testing/fakeAppSession";
import type { FakeApp } from "../testing/fakeAppSession";
import { ThemeProvider } from "../theme/ThemeProvider/ThemeProvider";

/**
 * Looking around with an example (owner, 24 December 2026), through the real route files. The app's
 * own API client here knows one address, the public list of open areas: anything else it is asked for
 * fails the test, so an example can never read or change a real account.
 */
let current: { app: FakeApp; client: ApiClient; queryClient: ReturnType<typeof testQueryClient> };

function Root() {
  return (
    <ThemeProvider scheme="light">
      <SessionProvider app={current.app.app}>
        <ApiProvider client={current.client} queryClient={current.queryClient}>
          <Stack screenOptions={{ headerShown: false }} />
        </ApiProvider>
      </SessionProvider>
    </ThemeProvider>
  );
}

const ALL_OPEN = FEATURE_KEYS;

/** Everything an example was asked for that it had no answer to, and every change it was sent. */
const mockAsked: Array<string> = [];
/** How many reads an example has not answered yet. */
const mockWaiting = { count: 0 };
jest.mock("@flump/example/exampleFetch", () => {
  const real = jest.requireActual<typeof import("@flump/example/exampleFetch")>(
    "@flump/example/exampleFetch",
  );
  return {
    ...real,
    createExampleFetch: (...args: Parameters<typeof real.createExampleFetch>) => {
      const answer = real.createExampleFetch(...args);
      return async (...request: Parameters<typeof answer>) => {
        mockWaiting.count += 1;
        const response = await answer(...request);
        mockWaiting.count -= 1;
        if (!response.ok) {
          mockAsked.push(`${request[1]?.method ?? "GET"} ${String(request[0])} ${response.status}`);
        }
        return response;
      };
    },
  };
});

beforeEach(() => {
  mockAsked.length = 0;
  mockWaiting.count = 0;
});

afterEach(() => jest.restoreAllMocks());

async function openSignedOut(features: ReadonlyArray<FeatureKey> = ALL_OPEN) {
  const app = fakeApp({ status: "signedOut", notice: null });
  const api = fakeApi({ "GET /features/public": () => ({ features }) });
  current = { app, client: api.client, queryClient: testQueryClient() };
  await renderRouter(
    {
      _layout: Root,
      "(app)/_layout": { default: SignedInLayout, unstable_settings },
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
      "(app)/calculators/[slug]": CalculatorRoute,
      "(app)/check-in": CheckInRoute,
      "(app)/learn/[slug]": LearnGuideRoute,
      "(app)/page/[key]": MorePageRoute,
      "(app)/settings/index": SettingsRoute,
      "(app)/search": SearchRoute,
      "(app)/+not-found": NotFoundRoute,
    },
    { initialUrl: "/" },
  );
  return { app, api, user: userEvent.setup() };
}

async function lookAround(id: "renting" | "mortgage", features?: ReadonlyArray<FeatureKey>) {
  const opened = await openSignedOut(features);
  await opened.user.press(await screen.findByTestId("sign-in-example"));
  expect(screen.getByText(EXAMPLE_PICK.title)).toBeOnTheScreen();
  await opened.user.press(screen.getByTestId(`example-pick-${id}`));
  await screen.findByTestId("example-bar");
  await waitFor(() => expect(screen.getByTestId("tab-bar-dock")).toBeOnTheScreen());
  // The switch waits for the tab bar's height, which only a device measures.
  const bar = screen.getByTestId("tab-bar-dock").parent;
  if (!bar) {
    throw new Error("No tab bar");
  }
  await fireEvent(bar, "layout", {
    nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 72 } },
  });
  await screen.findByTestId("example-switch");
  return opened;
}

/** Every read the page made has come back. */
const settled = () => waitFor(() => expect(mockWaiting.count).toBe(0));

const go = (href: Href) =>
  act(async () => {
    router.push(href);
  });

/** Android's own Back, as the phone presses it: the newest listener first, until one deals with it. */
function watchAndroidBack() {
  const listening: Array<Parameters<typeof BackHandler.addEventListener>[1]> = [];
  jest.spyOn(BackHandler, "addEventListener").mockImplementation((_event, pressed) => {
    listening.push(pressed);
    return { remove: () => void listening.splice(listening.indexOf(pressed), 1) };
  });
  return async () => {
    let handled = false;
    await act(async () => {
      handled = listening
        .toReversed()
        .some((pressed) => pressed({ type: "hardwareBackPress", timeStamp: 0 }) === true);
    });
    return handled;
  };
}

/** The status bar text colour each drawn screen gives the phone, which asks the top one. */
const statusBarStyles = () =>
  screen.container
    .queryAll((node) => node.props.statusBarStyle !== undefined)
    .map((node) => String(node.props.statusBarStyle));

describe("looking around with an example", () => {
  it("keeps the clock and signal icons light on the dark bar, on every page in the light theme", async () => {
    await openSignedOut();
    await screen.findByTestId("sign-in-example");
    expect(statusBarStyles()).not.toContain("light");
    await userEvent.setup().press(screen.getByTestId("sign-in-example"));
    await userEvent.setup().press(screen.getByTestId("example-pick-renting"));
    await screen.findByTestId("example-bar");
    await go("/accounts/history");
    await go("/check-in");
    // The tabs and the two pages over them.
    expect(statusBarStyles()).toEqual(["light", "light", "light"]);
  });

  it("goes back from its Home to the examples, then to sign-in, on Android's Back", async () => {
    const back = watchAndroidBack();
    const { user } = await lookAround("renting");
    await user.press(screen.getByTestId("example-switch-renting"));
    expect(await back()).toBe(true);
    expect(screen.queryByTestId("example-details")).toBeNull();
    // With a page to go back to, the press is the navigator's.
    await go("/accounts/history");
    expect(await back()).toBe(true);
    expect(screen).toHavePathname("/");
    expect(screen.getByTestId("example-bar")).toBeOnTheScreen();
    expect(await back()).toBe(true);
    expect(screen.queryByTestId("example-bar")).toBeNull();
    expect(screen.getByText(EXAMPLE_PICK.title)).toBeOnTheScreen();
    expect(await back()).toBe(true);
    expect(await screen.findByTestId("sign-in-example")).toBeOnTheScreen();
  });

  it("opens the app filled in, under the bar that says so", async () => {
    const { api } = await lookAround("renting");
    expect(screen.getByTestId("example-bar")).toBeOnTheScreen();
    // The renting example's net worth: £2,000 savings + £5,000 pension - £1,000 card = £6,000.
    expect(await screen.findByText("£6,000")).toBeOnTheScreen();
    expect(screen.queryByTestId("quick-actions-button")).toBeNull();
    expect(api.calls.every(({ path }) => path === "/features/public")).toBe(true);
  });

  it.each(["renting", "mortgage"] as const)(
    "has an answer for everything the pages of %s read",
    async (id) => {
      await lookAround(id);
      for (const page of [
        "/accounts",
        "/budget",
        "/pay",
        "/savings",
        "/pension",
        "/retirement",
        "/debt",
        "/mortgage",
        "/more",
      ] as const) {
        await act(async () => router.navigate(page));
        await waitFor(() => expect(screen).toHavePathname(expect.stringMatching(`${page}$`)));
        await settled();
      }
      for (const href of [
        "/accounts/history",
        "/page/connectAi",
        "/page/tools",
        "/page/mortgage-estimates",
      ] as const) {
        await go(href);
        await settled();
        expect(screen.queryByTestId("page-not-found")).toBeNull();
      }
      expect(mockAsked).toEqual([]);
    },
    30_000,
  );

  it("changes example on the page the person is on", async () => {
    const { user } = await lookAround("renting");
    await act(async () => router.navigate("/debt"));
    await user.press(screen.getByTestId("example-switch-mortgage"));
    await waitFor(() =>
      expect(screen.getByTestId("example-switch-mortgage")).toHaveProp(
        "accessibilityState",
        expect.objectContaining({ selected: true }),
      ),
    );
    expect(screen).toHavePathname("/page/debt");
  });

  it("says that a form's changes are not saved, in place of the form", async () => {
    const { user } = await lookAround("renting");
    await go("/check-in");
    const notice = await screen.findByTestId("example-notice");
    expect(within(notice).getByText(EXAMPLE_NOTICE.title)).toBeOnTheScreen();
    await user.press(within(notice).getByText(EXAMPLE_NOTICE.keepLooking));
    await waitFor(() => expect(screen).toHavePathname("/"));
  });

  it("shows no Profile and Settings tabs, as both only ask for an account", async () => {
    await lookAround("renting");
    await go("/settings");
    expect(screen).toHavePathname("/settings");
    expect(screen.queryByTestId("area-tabs")).toBeNull();
  });

  it("opens the notice at once in place of a sheet that would save", async () => {
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    const { user } = await lookAround("renting");
    await go("/page/connectAi");
    // The summary to copy is made on the server, from an account this person does not have.
    expect(screen.queryByTestId("offline-context-pack-card")).toBeNull();
    await user.press(await screen.findByTestId("ai-access-choose"));
    expect(alert).toHaveBeenCalledTimes(1);
    expect(alert.mock.calls[0]?.slice(0, 2)).toEqual([
      EXAMPLE_NOTICE.title,
      EXAMPLE_NOTICE.message,
    ]);
    expect(screen.queryByTestId("ai-access-choose-page")).toBeNull();
    expect(mockAsked).toEqual([]);
  });

  it.each([
    // 2,000 at 4% with 150 a month: 2,080 + 1,833 = 3,913 after 12 months, over 4,000 after 13.
    ["renting", /^Estimated time to reach it: 13 months/],
    // 5,000 at 3.5% with 150 a month: 5,175 + 1,829 = 7,004 after 12 months, over the 7,000 goal.
    ["mortgage", /^Estimated time to reach it: 12 months/],
  ] as const)("shows %s as somebody who has finished setting up", async (id, goal) => {
    await lookAround(id);
    await act(async () => router.navigate("/budget"));
    await settled();
    // Pay, housing, savings and debts are all in the budget, so it asks for none of them.
    expect(screen.queryByText(/not in this budget/)).toBeNull();
    await act(async () => router.navigate("/savings"));
    expect(await screen.findByText(goal)).toBeOnTheScreen();
    await act(async () => router.navigate("/retirement"));
    expect(await screen.findByText("Estimated yearly income from age 68")).toBeOnTheScreen();
    expect(screen.queryByTestId("retirement-plan-form")).toBeNull();
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    await fireEvent.press(screen.getByTestId("retirement-what-if-zone-toggle"));
    await fireEvent.press(screen.getByTestId("retirement-update-details"));
    expect(alert).toHaveBeenCalledTimes(1);
  });

  it("stops a save made in the page before it is sent, with no error left behind", async () => {
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    const { user } = await lookAround("mortgage");
    await act(async () => router.navigate("/budget"));
    await settled();
    await user.press(screen.getByRole("button", { name: CATEGORIES.editBudget }));
    await user.press(screen.getByTestId("budget-editor-child-costs-toggle"));
    await user.press(screen.getByRole("button", { name: CHILD_COSTS.add("School meals") }));
    expect(alert).toHaveBeenCalledTimes(1);
    expect(mockAsked).toEqual([]);
    expect(screen.queryByTestId("budget-editor-child-costs-error")).toBeNull();
  });

  it("has a saved payment on the mortgage, so its balances have a schedule", async () => {
    await lookAround("mortgage");
    await act(async () => router.navigate("/mortgage"));
    await settled();
    // The page draws this only when it has a payment to work a schedule out from.
    expect(
      screen.getByTestId("mortgage-history-schedule-difference", { includeHiddenElements: true }),
    ).toBeOnTheScreen();
  });

  it("opens the notice in place of a form drawn in the page", async () => {
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    const { user } = await lookAround("renting");
    await act(async () => router.navigate("/pension"));
    await user.press(await screen.findByTestId("pension-details-edit"));
    expect(alert).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("pension-details-facts")).toBeOnTheScreen();
  });

  it("closes the example's figures once another page covers them, so Back works there", async () => {
    const { user } = await lookAround("renting");
    await user.press(screen.getByTestId("example-switch-renting"));
    expect(screen.getByTestId("example-details")).toBeOnTheScreen();
    await go("/accounts/history");
    expect(screen.queryByTestId("example-details", { includeHiddenElements: true })).toBeNull();
  });

  it("opens the notice for a switch that saves by itself, and leaves it as it was", async () => {
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    const { user } = await lookAround("renting");
    await go("/page/connectAi");
    const access = await screen.findByTestId("ai-access-all");
    const before: unknown = access.props.accessibilityState;
    await user.press(access);
    await waitFor(() => expect(alert).toHaveBeenCalledTimes(1));
    expect(mockAsked).toEqual([]);
    expect(screen.getByTestId("ai-access-all").props.accessibilityState).toEqual(before);
    // The notice has said why, so the page does not add that it could not save.
    expect(screen.queryByTestId("ai-data-access-error")).toBeNull();
  });

  it("leaves from More, and Create account leaves and opens sign-up", async () => {
    const { user, app } = await lookAround("mortgage");
    await act(async () => router.navigate("/more"));
    await user.press(await screen.findByText(EXAMPLE_LEAVE));
    expect(await screen.findByTestId("sign-in-example")).toBeOnTheScreen();
    expect(app.session.signOut).not.toHaveBeenCalled();
    await user.press(screen.getByTestId("sign-in-example"));
    await user.press(screen.getByTestId("example-pick-renting"));
    await user.press(await screen.findByTestId("example-create-account"));
    await waitFor(() => expect(app.session.signIn).toHaveBeenCalledTimes(1));
    expect(screen.queryByTestId("example-bar")).toBeNull();
  });

  it("tags Connect AI as Flump Plus only once Plus is open", async () => {
    const { user } = await lookAround("renting");
    await act(async () => router.navigate("/more"));
    await screen.findByText(EXAMPLE_LEAVE);
    expect(await screen.findByTestId("more-row-connectAi-plus")).toBeOnTheScreen();
    await user.press(screen.getByTestId("more-row-connectAi"));
    expect(await screen.findByTestId("connect-ai-plus")).toBeOnTheScreen();
    expect(await screen.findByText(EXAMPLE_AI_APP)).toBeOnTheScreen();
  });

  it("does not tag Connect AI while Plus is closed", async () => {
    await lookAround(
      "renting",
      ALL_OPEN.filter((key) => key !== "plus"),
    );
    await act(async () => router.navigate("/more"));
    await screen.findByText(EXAMPLE_LEAVE);
    expect(screen.queryByTestId("more-row-connectAi-plus")).toBeNull();
  });

  it.each([
    ["the switch for it is off", ALL_OPEN.filter((key) => key !== "exampleView")],
    ["the areas an example shows are closed", ["exampleView"] as const],
  ])("offers nothing while %s", async (_why, features) => {
    const { api } = await openSignedOut(features);
    await waitFor(() => expect(api.calls).toHaveLength(1));
    await screen.findByRole("button", { name: "Create account" });
    expect(screen.queryByTestId("sign-in-example")).toBeNull();
  });

  it("names each example in full on the pick page", async () => {
    const { user } = await openSignedOut();
    await user.press(await screen.findByTestId("sign-in-example"));
    for (const { description } of Object.values(EXAMPLE_WORDS)) {
      expect(screen.getByText(description)).toBeOnTheScreen();
    }
  });
});
