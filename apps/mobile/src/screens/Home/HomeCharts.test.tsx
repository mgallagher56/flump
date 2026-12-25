import { newHomeChart } from "@flump/api-contract";
import { HOME_CHART_EMPTY, HOME_CHARTS } from "@flump/copy/homeCharts";
import { HOME_CHARTS_PLUS_NOTE } from "@flump/copy/plan";
import { act, fireEvent, render, screen, within } from "@testing-library/react-native";
import { AccessibilityInfo } from "react-native";
import { fail, fakeApi, testQueryClient, withApi } from "../../data/fakeApi";
import type { FakeRoute } from "../../data/fakeApi";
import { queryKeys } from "../../data/queryKeys";
import { focusScreenReader } from "../../device/focusScreenReader";
import { household, NOW, routes } from "../../features/check-in/checkInTestData";
import { ShellContext } from "../../navigation/shell";
import type { Shell } from "../../navigation/shell";
import { savedFrom } from "../../testing/bodies";
import { callProp } from "../../testing/hostTree";
import { HideAmountsChoiceContext } from "../../theme/hideAmounts";
import { Home } from "./Home";

jest.mock("../../device/focusScreenReader", () => ({ focusScreenReader: jest.fn() }));

const FEATURES = ["homeCharts", "plus", "budget", "accountsList", "workLog"];
const SAVED = household(
  [
    { name: "Current account", type: "Current", balance: 2100, sep: 1800, oct: 1900, nov: 2100 },
    { name: "Easy access savings", type: "Saving", balance: 5000, sep: 4000, oct: 4500, nov: 5000 },
  ],
  { latestCompletedMonth: "2026-11", latestStartedMonth: "2026-11" },
  [
    { name: "Pay", category: "income", amount: 2085, isIncome: true },
    { name: "Rent", category: "housing", amount: 950 },
  ],
);

interface Choices {
  enabledPages?: ReadonlyArray<string>;
  homeCharts?: ReadonlyArray<unknown> | null;
  homeDefaultCharts?: ReadonlyArray<string> | null;
}

/** Home's saved rows, a profile that keeps what is saved to it, and Flump Plus or not. */
function saved(choices: Choices = {}, plus = true, overrides: Record<string, FakeRoute> = {}) {
  let profile: object = { ...SAVED.profile, ...choices };
  return fakeApi(
    routes(SAVED, {
      "GET /user-profile": () => profile,
      "PATCH /user-profile": (body) => {
        profile = savedFrom(profile, body);
        return profile;
      },
      "GET /features": () => ({ features: FEATURES }),
      "GET /me/entitlements": () => ({
        plus,
        until: null,
        source: null,
        shared: false,
      }),
      ...overrides,
    }),
  );
}

const settle = () => act(async () => jest.advanceTimersByTimeAsync(0));
const onOpenPlan = jest.fn();

const shell = (offline: boolean): Shell => ({
  offline,
  signOut: jest.fn(),
  retry: jest.fn(),
  marketingOrigin: "https://m.test.invalid",
  webAppOrigin: null,
});

/** Draws Home, and gives a way to lose the connection with the figures still held. */
async function home(api: ReturnType<typeof fakeApi>, hidden = false) {
  const queryClient = testQueryClient();
  const draw = (offline: boolean) =>
    withApi(
      <ShellContext.Provider value={shell(offline)}>
        <HideAmountsChoiceContext.Provider value={{ on: hidden, setOn: jest.fn() }}>
          <Home
            onSignOut={jest.fn()}
            onOpenCheckIn={jest.fn()}
            onOpenImports={jest.fn()}
            onOpenHistory={jest.fn()}
            onOpenAccounts={jest.fn()}
            onOpenConnectAi={jest.fn()}
            onOpenPlan={onOpenPlan}
            onAddAccount={jest.fn()}
            onAddEstimate={jest.fn()}
            onAddBudget={jest.fn()}
            onOpenCard={jest.fn()}
            onOpenSetupStep={jest.fn()}
            onFinishSetup={jest.fn()}
            marketingOrigin="https://m.test.invalid"
            now={NOW}
          />
        </HideAmountsChoiceContext.Provider>
      </ShellContext.Provider>,
      api.client,
      queryClient,
    ).ui;
  await render(draw(false));
  await screen.findByTestId("home-hero");
  await settle();
  await settle();
  return { queryClient, goOffline: () => screen.rerender(draw(true)) };
}

const shown = () =>
  screen.queryAllByTestId(/^home-chart-[\w-]+-options$/).map(({ props }) => String(props.testID));
const press = async (testID: string) => {
  await fireEvent.press(screen.getByTestId(testID));
  await settle();
};
const options = (id: string) => press(`home-chart-${id}-options`);
const lastSaved = (api: ReturnType<typeof fakeApi>) =>
  api.calls.filter(({ method }) => method === "PATCH").at(-1)?.body;
/** Long enough for a read that keeps failing to give up. */
const giveUp = () => act(async () => jest.advanceTimersByTimeAsync(60_000));

describe("the charts on Home", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(AccessibilityInfo, "announceForAccessibility").mockImplementation(() => undefined);
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
    onOpenPlan.mockClear();
  });

  it("with the area off: no chart, and nothing is read for one", async () => {
    const api = saved({}, true, { "GET /features": () => ({ features: ["budget", "plus"] }) });
    await home(api);
    expect(screen.queryByTestId("home-charts")).toBeNull();
    const read = api.calls.map(({ path }) => path);
    expect(read).not.toContain("/account-goals");
    expect(read).not.toContain("/me/entitlements");
  });

  it("everyone starts with the defaults that have something to draw", async () => {
    await home(saved({}, false));
    expect(shown()).toEqual(["home-chart-pie-options", "home-chart-blocks-options"]);
  });

  it("without Flump Plus: a default moves and comes off, saved as the free list", async () => {
    const api = saved({}, false);
    await home(api);
    await options("pie");
    expect(screen.getByTestId("home-chart-up")).toBeDisabled();
    await press("home-chart-down");
    expect(shown()).toEqual(["home-chart-blocks-options", "home-chart-pie-options"]);
    expect(lastSaved(api)).toEqual({ homeDefaultCharts: ["blocks", "pie", "datesAhead"] });
    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenLastCalledWith(
      HOME_CHARTS.moved("Pie", 2, 2),
    );
    await press("home-chart-take-off");
    expect(shown()).toEqual(["home-chart-blocks-options"]);
    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenLastCalledWith(
      HOME_CHARTS.taken("Pie", 1),
    );
  });

  it("without Flump Plus: changing a chart leads to the note about it and the plan", async () => {
    await home(saved({}, false));
    await options("pie");
    await press("home-chart-change");
    expect(screen.getByText(HOME_CHARTS_PLUS_NOTE)).toBeOnTheScreen();
    await press("add-chart-plus-link");
    expect(onOpenPlan).toHaveBeenCalledTimes(1);
  });

  it("with Flump Plus: a new chart is edited, then joins the person's own list", async () => {
    const api = saved();
    await home(api);
    await press("home-charts-add");
    await press("add-chart-line");
    expect(within(screen.getByTestId("home-charts-sheet")).getByText("Line")).toBeOnTheScreen();
    await press("chart-editor-months-6");
    await press("chart-editor-save");
    expect(lastSaved(api)).toMatchObject({
      homeCharts: [{ type: "pie" }, { type: "blocks" }, { type: "line", months: 6 }],
    });
    expect(shown()).toHaveLength(3);
  });

  it("reads the retirement plan and invoices only for areas that are open, and offers only those", async () => {
    const shut = saved();
    await home(shut);
    await press("home-charts-add");
    expect(screen.queryByTestId("add-chart-invoiceMonths")).toBeNull();
    expect(screen.queryByTestId("add-chart-pensionPath")).toBeNull();
    const read = shut.calls.map(({ path }) => path);
    expect(read).not.toContain("/retirement-plan");
    expect(read.some((path) => path.startsWith("/invoices"))).toBe(false);
    await screen.unmount();

    await home(
      saved({ enabledPages: ["pension"] }, true, {
        "GET /features": () => ({ features: [...FEATURES, "retirement"] }),
        "GET /retirement-plan": () => fail("server", 500, "internal"),
      }),
    );
    await giveUp();
    await press("home-charts-add");
    expect(screen.getByTestId("add-chart-pensionPath")).toHaveAccessibleName(
      `Pension path. ${HOME_CHART_EMPTY.notRead}`,
    );
  });

  it("a kind this app does not know goes back with the rest of the list, for the backend to check", async () => {
    const later = { id: "x", type: "radar", spokes: 5 };
    const api = saved({
      homeCharts: [later, newHomeChart("blocks", "a"), newHomeChart("pie", "b")],
    });
    await home(api);
    await options("b");
    await press("home-chart-take-off");
    expect(lastSaved(api)).toEqual({ homeCharts: [later, newHomeChart("blocks", "a")] });
  });

  it("a save that fails keeps the editor open with the choices, and says so", async () => {
    const api = saved({}, true, {
      "PATCH /user-profile": () => fail("server", 500, "internal"),
    });
    await home(api);
    await options("blocks");
    await press("home-chart-change");
    await press("chart-editor-view-table");
    jest.mocked(AccessibilityInfo.announceForAccessibility).mockClear();
    await press("chart-editor-save");
    expect(screen.getByTestId("home-charts-sheet-error")).toHaveTextContent(HOME_CHARTS.saveFailed);
    expect(screen.getByTestId("chart-editor-view-table")).toBeChecked();
    await press("chart-editor-cancel");
    expect(screen.queryByTestId("home-charts-error")).toBeNull();
    expect(screen.queryByTestId("home-chart-blocks-table")).toBeNull();
    await options("pie");
    expect(screen.queryByTestId("home-charts-sheet-error")).toBeNull();
    expect(
      jest
        .mocked(AccessibilityInfo.announceForAccessibility)
        .mock.calls.filter(([said]) => said === HOME_CHARTS.saveFailed),
    ).toHaveLength(1);
  });

  it("with every chart taken off, brings the defaults back", async () => {
    await home(saved({ homeCharts: [] }));
    expect(screen.getByText(HOME_CHARTS.noneShown)).toBeOnTheScreen();
    await press("home-charts-bring-back");
    expect(shown()).toHaveLength(2);
  });

  it("when Flump Plus has ended, the defaults show and the person's own list is kept", async () => {
    const api = saved({ homeCharts: [newHomeChart("line", "a")] }, false);
    await home(api);
    expect(shown()).toEqual(["home-chart-pie-options", "home-chart-blocks-options"]);
    await options("pie");
    await press("home-chart-take-off");
    expect(lastSaved(api)).toEqual({ homeDefaultCharts: ["blocks", "datesAhead"] });
  });

  it("with the plan not read, the person's own list shows and nothing can be changed", async () => {
    await home(
      saved({ homeCharts: [newHomeChart("blocks", "a")] }, true, {
        "GET /me/entitlements": () => fail("server", 500, "internal"),
      }),
    );
    await giveUp();
    expect(screen.getByTestId("home-chart-a")).toBeOnTheScreen();
    expect(shown()).toEqual([]);
    expect(screen.queryByTestId("home-charts-add")).toBeNull();
  });

  it("once offline, the charts stay and nothing can be changed", async () => {
    const { goOffline } = await home(saved());
    await goOffline();
    await settle();
    expect(screen.getByTestId("home-chart-pie-title")).toBeOnTheScreen();
    expect(shown()).toEqual([]);
    expect(screen.queryByTestId("home-charts-add")).toBeNull();
  });

  it("a read that fails leaves the charts it is not for", async () => {
    await home(
      saved({ homeCharts: [newHomeChart("goalMarks", "a"), newHomeChart("blocks", "b")] }, true, {
        "GET /account-goals": () => fail("server", 500, "internal"),
      }),
    );
    await giveUp();
    expect(screen.getByTestId("home-chart-a-empty")).toBeOnTheScreen();
    expect(screen.getByTestId("home-chart-b-title")).toBeOnTheScreen();
  });

  it("with amounts hidden, no chart is drawn or says an amount", async () => {
    await home(saved(), true);
    expect(screen.getAllByText(HOME_CHARTS.amountsHidden)).toHaveLength(2);
    expect(screen.queryAllByText(/£\d/, { includeHiddenElements: true })).toHaveLength(0);
    expect(screen.queryAllByLabelText(/£\d/, { includeHiddenElements: true })).toHaveLength(0);
  });

  it("a take off that fails says so on the page, as its sheet has closed", async () => {
    await home(saved({}, true, { "PATCH /user-profile": () => fail("server", 500, "internal") }));
    await options("pie");
    await press("home-chart-take-off");
    expect(screen.getByTestId("home-charts-error")).toHaveTextContent(HOME_CHARTS.saveFailed);
    expect(shown()).toHaveLength(2);
  });

  it("an open editor stays, with its choices, while a read that failed is tried again", async () => {
    const api = saved({}, true, { "GET /account-goals": () => fail("server", 500, "internal") });
    const { queryClient } = await home(api);
    await giveUp();
    await options("blocks");
    await press("home-chart-change");
    await press("chart-editor-view-table");
    await act(async () => {
      void queryClient.refetchQueries({ queryKey: queryKeys.accountGoals() });
      await jest.advanceTimersByTimeAsync(0);
    });
    expect(screen.getByTestId("chart-editor-view-table")).toBeChecked();
  });

  it("the options stay up through a move when the pay history cannot be read", async () => {
    let version = 0;
    let profile: object = { ...SAVED.profile, updatedAt: "2026-11-20T09:00:00.000Z" };
    const api = saved({}, true, {
      "GET /user-profile": () => profile,
      "PATCH /user-profile": (body) => {
        version += 1;
        profile = savedFrom(profile, body, { updatedAt: `2026-11-20T09:0${version}:00.000Z` });
        return profile;
      },
      "GET /user-profile/pay-history": () => fail("server", 500, "internal"),
    });
    await home(api);
    await giveUp();
    await options("pie");
    await press("home-chart-down");
    expect(screen.getByTestId("home-chart-up")).toBeEnabled();
  });

  it("options open on a chart taken off elsewhere close, and move no other chart", async () => {
    let homeCharts = [newHomeChart("blocks", "a"), newHomeChart("pie", "b")];
    const api = saved({}, true, { "GET /user-profile": () => ({ ...SAVED.profile, homeCharts }) });
    const { queryClient } = await home(api);
    await options("a");
    expect(screen.getByTestId("home-chart-down")).toBeOnTheScreen();
    homeCharts = homeCharts.slice(1);
    await act(async () => {
      await queryClient.refetchQueries({ queryKey: queryKeys.userProfile() });
    });
    await settle();
    expect(screen.queryByTestId("home-chart-down")).toBeNull();
    expect(shown()).toEqual(["home-chart-b-options"]);
  });

  it("a save that ends after the person has moved on leaves what they opened next", async () => {
    const answer = Promise.withResolvers<object>();
    await home(saved({}, true, { "PATCH /user-profile": () => answer.promise }));
    await options("blocks");
    await press("home-chart-change");
    await press("chart-editor-save");
    expect(screen.getByTestId("chart-editor-cancel")).toBeDisabled();
    await act(() => callProp(screen.getByTestId("home-charts-sheet"), "onRequestClose"));
    await options("pie");
    answer.resolve(SAVED.profile);
    await settle();
    expect(screen.getByTestId("home-chart-take-off")).toBeOnTheScreen();
  });

  it("moves a screen reader to the section's heading once a chart is taken off", async () => {
    await home(saved());
    await options("pie");
    jest.mocked(focusScreenReader).mockClear();
    const sheet = screen.getByTestId("home-charts-sheet");
    await press("home-chart-take-off");
    await act(() => callProp(sheet, "onDismiss"));
    expect(focusScreenReader).toHaveBeenCalledTimes(1);
  });
});
