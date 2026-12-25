import { FEATURE_KEYS } from "@flump/api-contract";
import {
  CHANGE_STAGED_BATCH,
  COMMITTED_BATCH,
  STAGED_BATCH,
} from "@flump/finance-engine/imports-fixtures";
import { light } from "@flump/tokens/native";
import { act, fireEvent, render, screen, userEvent, within } from "@testing-library/react-native";
import { AccessibilityInfo, AppState, Dimensions, Linking, StyleSheet } from "react-native";
import type { AppStateStatus } from "react-native";
import { Button } from "../../components/Button/Button";
import { OFFLINE_EDITS } from "../../copy/offline";
import { useAccountWrites } from "../../data/accountWrites";
import { fail, fakeApi, fakePage, testQueryClient, withApi } from "../../data/fakeApi";
import type { FakeRoute } from "../../data/fakeApi";
import { onTheWire } from "../../data/importsTestData";
import { OutboxProvider } from "../../data/OutboxProvider";
import { household, MONTH, NOW, routes } from "../../features/check-in/checkInTestData";
import type { BudgetSeed } from "../../features/check-in/checkInTestData";
import { NOTICE_WAIT_MS } from "../../features/home/useHomeNotices";
import { taxRecord } from "../../features/tax/selfAssessmentTestData";
import { FocusedScreen } from "../../navigation/screenFocus";
import { ShellContext } from "../../navigation/shell";
import { bodyField } from "../../testing/bodies";
import { asElement, stringProp } from "../../testing/hostTree";
import type { HostElement } from "../../testing/hostTree";
import { memoryOutboxDevice } from "../../testing/outboxDevice";
import { gridLines } from "../../testing/pageGrid";
import { refreshControl } from "../../testing/refresh";
import { expectScreenHoldsAtDoubleText } from "../../testing/screenTextScale";
import { textStyle, viewStyle } from "../../testing/styles";
import { HideAmountsChoiceContext } from "../../theme/hideAmounts";
import { Home } from "./Home";

/** Today 2026-11 (NOW): two accounts recorded in September, October and November. */
const RISING = [
  { name: "Current account", type: "Current", balance: 2100, sep: 1800, oct: 1900, nov: 2100 },
  {
    name: "Easy access savings",
    type: "Saving",
    balance: 50_000,
    sep: 49_000,
    oct: 49_880,
    nov: 50_000,
  },
] as const;

/** How many bubbles stand beside the hero's links. */
const linksBubbles = () =>
  screen.queryByTestId("home-links-bubble", { includeHiddenElements: true })?.children.length ?? 0;

async function home(
  api: ReturnType<typeof fakeApi>,
  now: () => Date = NOW,
  onLogWork?: () => void,
) {
  const onSignOut = jest.fn();
  const onOpenCheckIn = jest.fn();
  const onOpenImports = jest.fn();
  const onOpenHistory = jest.fn();
  const onOpenAccounts = jest.fn();
  const onOpenConnectAi = jest.fn();
  const onOpenPlan = jest.fn();
  const onAddAccount = jest.fn();
  const onAddEstimate = jest.fn();
  const onAddBudget = jest.fn();
  const onOpenCard = jest.fn();
  const onOpenSetupStep = jest.fn();
  const onFinishSetup = jest.fn();
  const onOpenAiSetUp = jest.fn();
  const { ui } = withApi(
    <Home
      onSignOut={onSignOut}
      onOpenCheckIn={onOpenCheckIn}
      onOpenImports={onOpenImports}
      onOpenHistory={onOpenHistory}
      onOpenAccounts={onOpenAccounts}
      onOpenConnectAi={onOpenConnectAi}
      onOpenPlan={onOpenPlan}
      onAddAccount={onAddAccount}
      onAddEstimate={onAddEstimate}
      onAddBudget={onAddBudget}
      onOpenCard={onOpenCard}
      onOpenSetupStep={onOpenSetupStep}
      onFinishSetup={onFinishSetup}
      onOpenAiSetUp={onOpenAiSetUp}
      onLogWork={onLogWork}
      marketingOrigin="https://m.test.invalid"
      now={now}
    />,
    api.client,
  );
  await render(ui);
  return {
    onSignOut,
    onOpenCheckIn,
    onOpenImports,
    onOpenHistory,
    onOpenAccounts,
    onOpenConnectAi,
    onOpenPlan,
    onAddAccount,
    onAddEstimate,
    onAddBudget,
    onOpenCard,
    onOpenSetupStep,
    onFinishSetup,
    onOpenAiSetUp,
  };
}

/** Lets every read answer and the screen hear of it, inside act. */
const HIDDEN = { includeHiddenElements: true } as const;
const settle = () => act(async () => jest.advanceTimersByTimeAsync(0));

const PENDING_APP = {
  id: "00000000-0000-4000-8000-000000000821",
  clientId: "https://claude.example/client.json",
  clientName: "Claude",
  status: "pending",
  allowProposals: false,
  lastUsedAt: null,
  totalToolCalls: 0,
  createdAt: "2026-11-21T09:00:00.000Z",
  approvedAt: null,
  revokedAt: null,
  updatedAt: "2026-11-21T09:00:00.000Z",
};

const withWaitingApp = (
  features: ReadonlyArray<string>,
  others: Parameters<typeof routes>[1] = {},
) =>
  fakeApi(
    routes(household(RISING), {
      "GET /features": () => ({ features }),
      "GET /mcp-connections": () => fakePage([PENDING_APP], null),
      ...others,
    }),
  );

/** Every read answers `ms` later. */
function slowed(api: ReturnType<typeof fakeApi>, ms: number) {
  const { request, requestPage } = api.client;
  const wait = () => {
    const { promise, resolve } = Promise.withResolvers<void>();
    setTimeout(resolve, ms);
    return promise;
  };
  Object.assign(api.client, {
    request: async (...args: Parameters<typeof request>) => {
      await wait();
      return request(...args);
    },
    requestPage: async (...args: Parameters<typeof requestPage>) => {
      await wait();
      return requestPage(...args);
    },
  });
}

const AREAS = ["aiSetUp", "connectAi", "imports", "plus", "accountsList"];
const plan = (plus: boolean) => () => ({ plus, until: null, source: null, shared: false });
const at = (
  over: Parameters<typeof routes>[1] = {},
  profile: Readonly<Record<string, boolean | ReadonlyArray<string>>> = {},
  features = AREAS,
) => {
  const h = household(RISING);
  const saved = { ...h.profile, onboardingCompleted: true, introsSeen: ["tour"], ...profile };
  return fakeApi(
    routes(
      { ...h, profile: saved },
      {
        "GET /features": () => ({ features }),
        "GET /me/entitlements": plan(true),
        "GET /mcp-connections": () => fakePage([], null),
        "GET /imports": () => [],
        "GET /user-profile": () => saved,
        "PATCH /user-profile": (body) => Object.assign(saved, body),
        ...over,
      },
    ),
  );
};
const shown = async (api: ReturnType<typeof fakeApi>) => {
  const acts = await home(api);
  await screen.findByTestId("home-hero");
  await settle();
  await settle();
  return { ...acts, offer: screen.queryByTestId("ai-set-up-offer") };
};

const textColour = (words: string) => textStyle(screen.getByText(words).props.style).color;

// The first render in a file loads and transforms React Native's components and the engine, which
// on a cold CI cache took more than the first test's 5 s (as CheckIn, run 45850948864). Rendered
// once here, with its own time, each test's 5 s covers only its own work.
beforeAll(async () => {
  await home(fakeApi(routes(household(RISING))));
  await screen.findByTestId("home-hero");
  screen.unmount();
}, 30_000);

describe("Home", () => {
  // On Jest's clock a press's 130 ms hold costs nothing, and a read that answers after the last
  // assertion is never delivered to Home outside act: its 0 ms notify timer is dropped with the
  // fake clock. A test that needs the reads waits for them.
  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  describe("the way to bring figures in with an AI app", () => {
    it("opens it, or saves that it was put away", async () => {
      const api = at();
      const { onOpenAiSetUp, offer } = await shown(api);
      expect(offer).toBeOnTheScreen();
      await fireEvent.press(screen.getByTestId("ai-set-up-offer-open"));
      expect(onOpenAiSetUp).toHaveBeenCalledTimes(1);
      await fireEvent.press(screen.getByTestId("ai-set-up-offer-not-now"));
      await settle();
      expect(api.calls.filter((call) => call.method === "PATCH").map((call) => call.body)).toEqual([
        { introsSeen: ["tour", "aiSetUp"] },
      ]);
      expect(screen.queryByTestId("ai-set-up-offer")).toBeNull();
    });

    it("is not offered before set-up is finished, which has its own way in", async () => {
      await home(at({}, { onboardingCompleted: false }));
      expect(await screen.findByRole("button", { name: "Finish setting up" })).toBeOnTheScreen();
      await settle();
      expect(screen.queryByTestId("ai-set-up-offer")).toBeNull();
    });

    it("stays, saying so, when putting it away does not save", async () => {
      await shown(at({ "PATCH /user-profile": () => fail("server", 500) }));
      await fireEvent.press(screen.getByTestId("ai-set-up-offer-not-now"));
      await settle();
      expect(screen.getByTestId("ai-set-up-offer-error")).toBeOnTheScreen();
    });

    it.each([
      ["the switch is off", at({}, {}, AREAS.slice(1))],
      ["it was put away before", at({}, { introsSeen: ["tour", "aiSetUp"] })],
      ["this build cannot sell Plus to them", at({ "GET /me/entitlements": plan(false) })],
      ["an import waits", at({ "GET /imports": () => [onTheWire(STAGED_BATCH)] })],
      [
        "an app is connected",
        at({
          "GET /mcp-connections": () => fakePage([{ ...PENDING_APP, status: "approved" }], null),
        }),
      ],
      ["the apps cannot be read", at({ "GET /mcp-connections": () => fail("server", 500) })],
    ])("is not offered when %s", async (_when, api) => {
      expect((await shown(api)).offer).toBeNull();
    });
  });

  it("the hero is the heading now; Sign out is in the More grid, not here (S4)", async () => {
    const { onSignOut } = await home(fakeApi(routes(household())));
    expect(await screen.findByTestId("home-hero")).toBeOnTheScreen();
    expect(screen.queryByText("You are signed in")).toBeNull();
    expect(screen.queryByRole("button", { name: "Sign out" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Device check" })).toBeNull();
    expect(onSignOut).not.toHaveBeenCalled();
  });

  it("shows net worth, the change since last month and the bars, read out as one item", async () => {
    await home(fakeApi(routes(household(RISING))));
    // 2,100 + 50,000 today; 1,900 + 49,880 in October.
    expect(await screen.findByText("£52,100")).toBeOnTheScreen();
    expect(screen.getByText("Net worth", HIDDEN)).toBeTruthy();
    expect(screen.getByText("£320 since October")).toBeOnTheScreen();
    expect(
      screen.getByLabelText("Net worth, £52,100, up £320 since October").props.accessible,
    ).toBe(true);
    // The bars rise once per visit.
    expect(screen.getByTestId("net-worth-trend-draw", HIDDEN)).toBeTruthy();
    // Three recorded months: September, October and November, the latest solid.
    expect(screen.getByTestId("net-worth-trend").props.accessibilityLabel).toBe(
      "Net worth at your last 3 monthly check-ins, oldest first. September 2026: £50,800. October 2026: £51,780. November 2026, the latest: £52,100.",
    );
    // Nothing is left out under the default choices with these accounts.
    expect(screen.queryByTestId("net-worth-basis-line")).toBeNull();
  });

  it("explains net worth with its working beside the label (W5)", async () => {
    await home(fakeApi(routes(household(RISING))));
    await screen.findByText("£52,100");
    await userEvent
      .setup({ advanceTimers: jest.advanceTimersByTime })
      .press(screen.getByRole("button", { name: "How net worth is worked out" }));
    // By hand: 2,100 + 50,000 owned, nothing owed, so 52,100 - 0 = 52,100.
    expect(screen.getByTestId("home-hero-working-body")).toHaveTextContent(
      /^How this is worked outWhat you own£52,100−What you owe£0=Net worth£52,100(?![\d.,])/,
    );
  });

  it("a fall reads like a rise and keeps the ordinary text colour; a negative figure too", async () => {
    // The fixture household: £112,746 owed more than held, the same as October.
    await home(
      fakeApi(
        routes(
          household([
            { name: "Mortgage", type: "Mortgage", balance: -185_000, oct: -184_500, sep: -185_400 },
            { name: "Current account", type: "Current", balance: 1204, oct: 1204 },
          ]),
        ),
      ),
    );
    expect(await screen.findByText("-£183,796")).toBeOnTheScreen();
    expect(screen.getByText("£500 since October")).toBeOnTheScreen();
    expect(
      screen.getByLabelText("Net worth, minus £183,796, down £500 since October"),
    ).toBeOnTheScreen();
    expect(textColour("-£183,796")).toBe(light.colors["text.primary"]);
    expect(textColour("£500 since October")).toBe(light.colors["text.primary"]);
  });

  it("the same as last month says so, with no figure", async () => {
    await home(fakeApi(routes(household())));
    expect(await screen.findByText("Same as October")).toBeOnTheScreen();
    expect(screen.getByLabelText("Net worth, minus £112,746, same as October")).toBeOnTheScreen();
  });

  it("no change line when no earlier month is recorded, and no bars below three months", async () => {
    await home(
      fakeApi(routes(household([{ name: "Current account", type: "Current", balance: 900 }]))),
    );
    expect(await screen.findByText("£900")).toBeOnTheScreen();
    expect(screen.getByLabelText("Net worth, £900")).toBeOnTheScreen();
    expect(screen.queryByTestId("home-hero-change")).toBeNull();
    expect(screen.queryByTestId("net-worth-trend")).toBeNull();
  });

  it("student loan not counted: left out of the figure, and the pencil opens the switches", async () => {
    // The fixture profile counts property and not the student loan.
    await home(
      fakeApi(
        routes(
          household([
            { name: "Current account", type: "Current", balance: 3000, oct: 2800 },
            { name: "Student loan", type: "Student Loan", balance: -38_500, oct: -38_620 },
          ]),
        ),
      ),
    );
    expect(await screen.findByText("£3,000")).toBeOnTheScreen();
    expect(screen.getByText("£200 since October")).toBeOnTheScreen();
    await userEvent.setup().press(screen.getByRole("button", { name: "Change what counts" }));
    const sheet = screen.getByTestId("home-net-worth-sheet");
    expect(
      within(sheet).getByRole("switch", { name: "Count your student loan as a debt" }).props
        .accessibilityState.checked,
    ).toBe(false);
    // Only what these accounts can change is offered.
    expect(within(sheet).getAllByRole("switch")).toHaveLength(1);
  });

  it("property not counted: the home and its mortgage are left out, figure and change alike", async () => {
    const h = household([
      { name: "Home", type: "Property", balance: 310_000, oct: 309_500 },
      { name: "Mortgage", type: "Mortgage", balance: -186_000, oct: -186_550 },
      { name: "Current account", type: "Current", balance: 3400, oct: 3360 },
    ]);
    await home(
      fakeApi(
        routes(h, {
          "GET /user-profile": () => ({ ...h.profile, netWorthCountsProperty: false }),
        }),
      ),
    );
    expect(await screen.findByText("£3,400")).toBeOnTheScreen();
    expect(screen.getByText("£40 since October")).toBeOnTheScreen();
    expect(screen.getByText("Net worth", HIDDEN)).toBeTruthy();
  });

  it("a counted home estimate is named in the label", async () => {
    await home(
      fakeApi(
        routes(
          household([
            { name: "Home (your estimate)", type: "Property", balance: 250_000 },
            { name: "Current account", type: "Current", balance: 1000 },
          ]),
        ),
      ),
    );
    expect(await screen.findByText("Net worth, including your home estimate", HIDDEN)).toBeTruthy();
    expect(screen.getByText("£251,000")).toBeOnTheScreen();
  });

  it("a home estimate that is not counted leaves the plain label", async () => {
    const h = household([
      { name: "Home (your estimate)", type: "Property", balance: 250_000 },
      { name: "Current account", type: "Current", balance: 1000 },
    ]);
    await home(
      fakeApi(
        routes(h, { "GET /user-profile": () => ({ ...h.profile, netWorthCountsProperty: false }) }),
      ),
    );
    expect(await screen.findByText("£1,000")).toBeOnTheScreen();
    expect(screen.getByText("Net worth", HIDDEN)).toBeTruthy();
    expect(screen.queryByText("Net worth, including your home estimate", HIDDEN)).toBeNull();
  });

  it("no accounts: the prompt and a way to add one in the app (S8), never £0", async () => {
    const { onAddAccount } = await home(fakeApi(routes(household([]))));
    expect(await screen.findByText("Add an account to see your net worth.")).toBeOnTheScreen();
    expect(screen.getByText("Not set")).toBeOnTheScreen();
    expect(screen.queryByText("£0")).toBeNull();
    await userEvent.setup().press(screen.getByRole("link", { name: "Add an account" }));
    expect(onAddAccount).toHaveBeenCalledTimes(1);
    expect(Linking.openURL).not.toHaveBeenCalled();
    // The check-in row keeps its S3 state.
    expect(screen.getByTestId("check-in-row")).toBeOnTheScreen();
  });

  it("early access (Accounts, history and check-in not open): no way into a closed area", async () => {
    await home(
      fakeApi(routes(household([]), { "GET /features": () => ({ features: ["pay", "budget"] }) })),
    );
    expect(
      await screen.findByText("Your net worth shows here once accounts open in Flump."),
    ).toBeOnTheScreen();
    expect(screen.queryByRole("link", { name: "Add an account" })).toBeNull();
    expect(screen.queryByTestId("check-in-row")).toBeNull();
  });

  it("with accounts but Accounts and history not open, no links under the figure", async () => {
    await home(
      fakeApi(
        routes(household(RISING), { "GET /features": () => ({ features: ["pay", "budget"] }) }),
      ),
    );
    await screen.findByTestId("home-hero");
    expect(screen.queryByTestId("home-open-accounts")).toBeNull();
    expect(screen.queryByTestId("home-view-history")).toBeNull();
  });

  it("says an import waits for review and opens the imports, in place of the check-in row", async () => {
    const { onOpenImports } = await home(
      fakeApi(
        routes(household(RISING), {
          "GET /imports": () => [STAGED_BATCH, CHANGE_STAGED_BATCH, COMMITTED_BATCH].map(onTheWire),
        }),
      ),
    );
    const row = await screen.findByTestId("imports-waiting");
    expect(
      within(row).getByRole("header", { name: /^Imports to review\. 2 imports are waiting/ }),
    ).toBeOnTheScreen();
    expect(row).toHaveTextContent(/2 imports are waiting for your review/);
    await settle();
    expect(screen.queryByTestId("check-in-row")).toBeNull();
    await userEvent
      .setup({ advanceTimers: jest.advanceTimersByTime })
      .press(within(row).getByRole("link", { name: "Review them" }));
    expect(onOpenImports).toHaveBeenCalledTimes(1);
  });

  it("says nothing about imports when none waits", async () => {
    await home(
      fakeApi(
        routes(household(RISING), { "GET /imports": () => [COMMITTED_BATCH].map(onTheWire) }),
      ),
    );
    await screen.findByTestId("home-hero");
    await settle();
    expect(screen.queryByTestId("imports-waiting")).toBeNull();
    expect(screen.getByTestId("check-in-row")).toBeOnTheScreen();
  });

  describe("while an AI app waits for approval", () => {
    it("says so and opens Connect AI", async () => {
      const { onOpenConnectAi } = await home(withWaitingApp(["connectAi"]));
      expect(await screen.findByTestId("waiting-app")).toBeOnTheScreen();
      await userEvent
        .setup({ advanceTimers: jest.advanceTimersByTime })
        .press(screen.getByRole("button", { name: "Review in Connect AI" }));
      expect(onOpenConnectAi).toHaveBeenCalledTimes(1);
    });

    it("shows only that notice while an import waits and a check-in is due too", async () => {
      const areas = ["connectAi", "imports", "checkIn"];
      await home(withWaitingApp(areas, { "GET /imports": () => [STAGED_BATCH].map(onTheWire) }));
      expect(await screen.findByTestId("waiting-app")).toBeOnTheScreen();
      await settle();
      expect(screen.queryByTestId("imports-waiting")).toBeNull();
      expect(screen.queryByTestId("check-in-row")).toBeNull();
    });

    it("reads the connected apps again on a pull", async () => {
      const api = withWaitingApp(["connectAi"]);
      await home(api);
      await screen.findByTestId("waiting-app");
      await settle();
      const reads = () => api.calls.filter((c) => c.path === "/mcp-connections").length;
      const before = reads();
      await act(async () => {
        void refreshControl()?.onRefresh();
      });
      await settle();
      expect(reads()).toBe(before + 1);
    });

    it("draws nothing until the notice is known, then all of it at once", async () => {
      const answer = Promise.withResolvers<unknown>();
      const slow = { "GET /mcp-connections": () => answer.promise };
      await home(withWaitingApp(["connectAi", "checkIn"], slow));
      await act(async () => jest.advanceTimersByTimeAsync(1000));
      expect(screen.queryByTestId("home-hero")).toBeNull();
      expect(screen.queryByTestId("check-in-row")).toBeNull();
      expect(screen.getByTestId("home-hero-loading")).toBeOnTheScreen();
      await act(async () => {
        answer.resolve(fakePage([PENDING_APP], null));
        await jest.advanceTimersByTimeAsync(0);
      });
      expect(screen.getByTestId("home-hero")).toBeOnTheScreen();
      expect(screen.getByTestId("waiting-app")).toBeOnTheScreen();
    });

    it("opens without a notice that is too slow, which waits for a pull", async () => {
      const answer = Promise.withResolvers<unknown>();
      const slow = { "GET /mcp-connections": () => answer.promise };
      await home(withWaitingApp(["connectAi", "checkIn"], slow));
      await act(async () => jest.advanceTimersByTimeAsync(NOTICE_WAIT_MS + 1000));
      expect(screen.getByTestId("home-hero")).toBeOnTheScreen();
      expect(screen.getByTestId("check-in-row")).toBeOnTheScreen();
      await act(async () => {
        answer.resolve(fakePage([PENDING_APP], null));
        await jest.advanceTimersByTimeAsync(0);
      });
      expect(screen.queryByTestId("waiting-app")).toBeNull();
      expect(screen.getByTestId("check-in-row")).toBeOnTheScreen();
      await act(async () => {
        void refreshControl()?.onRefresh();
      });
      await settle();
      expect(screen.getByTestId("waiting-app")).toBeOnTheScreen();
    });

    it.each([
      ["GET /features", { features: ["connectAi", "checkIn"] }, "waiting-app"],
      ["GET /imports", [onTheWire(STAGED_BATCH)], "imports-waiting"],
    ])(
      "a %s that fails once is waited for, so its notice is not late",
      async (route, body, notice) => {
        let failed = false;
        const once = () => {
          if (failed) {
            return body;
          }
          failed = true;
          return fail("server", 503);
        };
        const areas = notice === "waiting-app" ? ["connectAi", "checkIn"] : ["imports", "checkIn"];
        await home(withWaitingApp(areas, { [route]: once }));
        await act(async () => jest.advanceTimersByTimeAsync(900));
        expect(screen.queryByTestId("home-hero")).toBeNull();
        expect(screen.queryByTestId("check-in-row")).toBeNull();
        await act(async () => jest.advanceTimersByTimeAsync(600));
        expect(screen.getByTestId("home-hero")).toBeOnTheScreen();
        expect(screen.getByTestId(notice)).toBeOnTheScreen();
      },
    );

    it("says nothing of a waiting app or import in an area not open to the person", async () => {
      const waiting = { "GET /imports": () => [STAGED_BATCH].map(onTheWire) };
      await home(withWaitingApp(["accountsList"], waiting));
      await screen.findByTestId("home-hero");
      await settle();
      expect(screen.queryByTestId("waiting-app")).toBeNull();
      expect(screen.queryByTestId("imports-waiting")).toBeNull();
    });

    it("waits for no notice once the flags cannot be read, and shows none", async () => {
      const never = Promise.withResolvers<unknown>();
      const refused = { "GET /features": () => fail("client", 403) };
      await home(
        withWaitingApp([], {
          ...refused,
          "GET /mcp-connections": () => never.promise,
          "GET /imports": () => never.promise,
        }),
      );
      await act(async () => jest.advanceTimersByTimeAsync(100));
      expect(screen.getByTestId("home-hero")).toBeOnTheScreen();
      await screen.unmount();
      await home(
        withWaitingApp([], { ...refused, "GET /imports": () => [STAGED_BATCH].map(onTheWire) }),
      );
      await screen.findByTestId("home-hero");
      await settle();
      expect(screen.queryByTestId("waiting-app")).toBeNull();
      expect(screen.queryByTestId("imports-waiting")).toBeNull();
    });

    it("opens as soon as its figures when every read takes as long, with no wait for the notices", async () => {
      const api = withWaitingApp(["connectAi", "imports", "checkIn"], { "GET /imports": () => [] });
      slowed(api, 150);
      await home(api);
      await act(async () => jest.advanceTimersByTimeAsync(149));
      expect(screen.queryByTestId("home-hero")).toBeNull();
      await act(async () => jest.advanceTimersByTimeAsync(2));
      expect(screen.getByTestId("home-hero")).toBeOnTheScreen();
      expect(screen.getByTestId("waiting-app")).toBeOnTheScreen();
    });
  });

  it("the hero's two links share one line, in one style, wrapping when they do not fit", async () => {
    await home(fakeApi(routes(household(RISING))));
    const row = await screen.findByTestId("home-hero-links");
    expect(viewStyle(row.props.style)).toMatchObject({ flexDirection: "row", flexWrap: "wrap" });
    const links = within(row).getAllByRole("link");
    expect(links).toHaveLength(2);
    const [first, second] = links.map((link) => viewStyle(link.props.style));
    expect(first).toEqual(second);
  });

  it("a bubble sits beside the hero's links once their room is known, never over them", async () => {
    jest.spyOn(AccessibilityInfo, "isReduceTransparencyEnabled").mockResolvedValue(false);
    jest.spyOn(AccessibilityInfo, "isHighTextContrastEnabled").mockResolvedValue(false);
    jest
      .spyOn(Dimensions, "get")
      .mockReturnValue({ width: 360, height: 800, scale: 3, fontScale: 1 });
    await home(fakeApi(routes(household(RISING))));
    const row = await screen.findByTestId("home-hero-links");
    const layRowOut = (width: number) =>
      act(async () => {
        await fireEvent(row, "layout", {
          nativeEvent: { layout: { x: 0, y: 200, width, height: 44 } },
        });
      });
    expect(linksBubbles()).toBe(0);
    await layRowOut(230);
    expect(linksBubbles()).toBe(1);
    await layRowOut(300);
    expect(linksBubbles()).toBe(0);
  });

  it("with only closed accounts, the empty page still leads to the history", async () => {
    const h = household([
      { name: "Old saver", type: "Saving", balance: 0, oct: 700, nov: 0, closedOn: "2026-11-02" },
    ]);
    const { onOpenHistory } = await home(fakeApi(routes(h)));
    expect(await screen.findByTestId("home-empty")).toBeOnTheScreen();
    await userEvent.setup().press(screen.getByRole("link", { name: "See how it has changed" }));
    expect(onOpenHistory).toHaveBeenCalledTimes(1);
  });

  it("empty accounts still offer Add an account in the app, never the website (S8)", async () => {
    const { onAddAccount } = await home(fakeApi(routes(household([]))));
    await userEvent.setup().press(await screen.findByRole("link", { name: "Add an account" }));
    expect(onAddAccount).toHaveBeenCalledTimes(1);
    expect(Linking.openURL).not.toHaveBeenCalled();
  });

  it("loading: nothing for 200 ms, then blocks that stay 400 ms, then the hero", async () => {
    let answer: (value: unknown) => void = () => {};
    const h = household(RISING);
    await home(
      fakeApi(
        routes(h, {
          "GET /accounts": () =>
            new Promise((resolve) => {
              answer = resolve;
            }),
        }),
      ),
    );
    await act(async () => jest.advanceTimersByTimeAsync(199));
    expect(screen.queryByTestId("home-hero-loading")).toBeNull();
    await act(async () => jest.advanceTimersByTimeAsync(1));
    expect(screen.getByLabelText("Loading your net worth")).toBeOnTheScreen();
    // Room for the trend bars too, so the hero that arrives takes the same frame.
    expect(
      StyleSheet.flatten(
        screen.getByTestId("home-hero-loading-skeleton-slot", { includeHiddenElements: true }).props
          .style,
      ).height,
      // The plot is drawn 76 points high, web's 4.75rem.
    ).toBe(76);
    // The answer comes 50 ms later; the blocks stay until 400 ms after they showed.
    await act(async () => {
      answer(h.accounts);
      await jest.advanceTimersByTimeAsync(50);
    });
    expect(screen.getByTestId("home-hero-loading")).toBeOnTheScreen();
    expect(screen.queryByTestId("home-hero")).toBeNull();
    await act(async () => jest.advanceTimersByTimeAsync(349));
    expect(screen.getByTestId("home-hero-loading")).toBeOnTheScreen();
    await act(async () => jest.advanceTimersByTimeAsync(1));
    expect(screen.queryByTestId("home-hero-loading")).toBeNull();
    expect(screen.getByText("£52,100")).toBeOnTheScreen();
  });

  it("a quick answer never shows the blocks", async () => {
    await home(fakeApi(routes(household(RISING))));
    await settle();
    expect(screen.getByTestId("home-hero")).toBeOnTheScreen();
    await act(async () => jest.advanceTimersByTimeAsync(1000));
    expect(screen.queryByTestId("home-hero-loading")).toBeNull();
  });

  it("out of step: the out-of-step words with Try again, never the connection, never £0", async () => {
    const h = household(RISING);
    // An account with no balance: the one thing Home cannot do without.
    const { balance: _left, ...noBalance } = h.accounts[0] as (typeof h.accounts)[number];
    await home(fakeApi(routes(h, { "GET /accounts": () => [noBalance, ...h.accounts.slice(1)] })));
    expect(
      await screen.findByText(
        "This version of the app did not understand Flump's answer. Try again later, or update the app if an update is available.",
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByText(/connection/)).toBeNull();
    expect(screen.queryByText(/Add an account/)).toBeNull();
    expect(screen.queryByText("£0")).toBeNull();
    expect(screen.getByTestId("home-retry")).toBeOnTheScreen();
  });

  it("unavailable after the retries: could not load, with Try again that reads again", async () => {
    let down = true;
    const h = household(RISING);
    const api = fakeApi(
      routes(h, {
        "GET /accounts": () => (down ? fail("unavailable", 503) : h.accounts),
      }),
    );
    await home(api);
    // Two retries, about a second and two seconds apart, then the failure shows.
    await act(async () => jest.advanceTimersByTimeAsync(10_000));
    expect(screen.getByText("We could not load your accounts")).toBeOnTheScreen();
    expect(screen.getByText("Check your connection and try again.")).toBeOnTheScreen();
    expect(screen.queryByText("£0")).toBeNull();
    expect(api.calls.filter((c) => c.path === "/accounts")).toHaveLength(3);
    down = false;
    await userEvent.setup().press(screen.getByTestId("home-retry"));
    await settle();
    expect(screen.getByText("£52,100")).toBeOnTheScreen();
  });

  it("an older backend (fields missing) and a newer one (fields added) still show the hero", async () => {
    const h = household(RISING);
    const older = h.accounts.map(
      ({ accountSubtype: _a, creditLimit: _c, isCurrent: _i, ...a }) => a,
    );
    const newer = h.details.map((d) => ({ ...d, fieldFromALaterBackend: "something new" }));
    await home(
      fakeApi(
        routes(h, {
          "GET /accounts": () => older,
          "GET /account-details": () => newer,
          "GET /snapshots/check-ins": () => ({ latestCompletedMonth: "2026-10", extra: 1 }),
        }),
      ),
    );
    expect(await screen.findByText("£52,100")).toBeOnTheScreen();
    expect(screen.getByText("£320 since October")).toBeOnTheScreen();
  });

  it("shows the check-in row when the month is due, and opens the check-in", async () => {
    const { onOpenCheckIn } = await home(fakeApi(routes(household())));
    expect(await screen.findByText("Last check-in: October 2026")).toBeOnTheScreen();
    await userEvent.setup().press(screen.getByRole("button", { name: "Start monthly check-in" }));
    expect(onOpenCheckIn).toHaveBeenCalledTimes(1);
  });

  it("shows the Log work row after the check-in row only when given, and opens the add sheet", async () => {
    await home(fakeApi(routes(household())));
    await screen.findByText("Last check-in: October 2026");
    expect(screen.queryByTestId("work-log-row")).toBeNull();
    await screen.unmount();

    const onLogWork = jest.fn();
    await home(fakeApi(routes(household())), NOW, onLogWork);
    expect(
      await screen.findByText("Log hours as you go, then invoice from them."),
    ).toBeOnTheScreen();
    await userEvent.setup().press(screen.getByRole("button", { name: "Log work" }));
    expect(onLogWork).toHaveBeenCalledTimes(1);
  });

  it("no row once this month is checked in, and one request per read", async () => {
    const h = household(undefined, { latestCompletedMonth: MONTH, latestStartedMonth: MONTH });
    const api = fakeApi(routes(h));
    await home(api);
    await screen.findByTestId("home-hero");
    await settle();
    // The check-in's four reads, the budget and the rollout flags (shared with the tab bar).
    expect(api.request).toHaveBeenCalledTimes(6);
    expect(screen.queryByTestId("check-in-row")).toBeNull();
  });

  it("terms not agreed mid-session: the terms screen instead of a home without a way on", async () => {
    const api = fakeApi({
      ...routes(household()),
      "GET /accounts": () => fail("forbidden", 403, "terms_not_accepted"),
    });
    const { onSignOut } = await home(api);
    expect(
      await screen.findByRole("header", {
        name: "Please check our terms and privacy notice",
      }),
    ).toBeOnTheScreen();
    await userEvent.setup().press(screen.getByRole("button", { name: "Sign out" }));
    expect(onSignOut).toHaveBeenCalledTimes(1);
  });

  it("no profile yet: the way to set up, not a hero or a check-in row", async () => {
    await home(fakeApi({ ...routes(household()), "GET /user-profile": () => undefined }));
    expect(
      await screen.findByRole("header", { name: "Finish setting up Flump" }),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId("check-in-row")).toBeNull();
    expect(screen.queryByTestId("home-hero")).toBeNull();
    expect(screen.queryByText("Add an account to see your net worth.")).toBeNull();
  });

  it("when the reads fail, the row still offers the check-in under the failure", async () => {
    const api = fakeApi({
      ...routes(household()),
      "GET /snapshots/check-ins": () => fail("forbidden", 403),
    });
    await home(api);
    expect(await screen.findByText("Record your November balances")).toBeOnTheScreen();
    expect(screen.getByTestId("home-error")).toBeOnTheScreen();
    expect(screen.queryByText("£0")).toBeNull();
  });

  it("links Your accounts under the hero, as Accounts is not a default tab (owner, 12 Dec 2026)", async () => {
    const { onOpenAccounts } = await home(fakeApi(routes(household(RISING))));
    const link = await screen.findByRole("link", { name: "Your accounts" });
    await userEvent.setup().press(link);
    expect(onOpenAccounts).toHaveBeenCalledTimes(1);
  });

  it("the link under the bars opens net worth history; a tap on the bars reads a month instead", async () => {
    const { onOpenHistory } = await home(fakeApi(routes(household(RISING))));
    const link = await screen.findByRole("link", { name: "See how it has changed" });
    const user = userEvent.setup();
    await user.press(link);
    expect(onOpenHistory).toHaveBeenCalledTimes(1);
    expect(screen.getAllByRole("link", { name: "See how it has changed" })).toHaveLength(1);
    expect(screen.queryByRole("button", { name: "See how it has changed" })).toBeNull();
    // Marc, 10 Dec 2026: the bars' touch shows a month's figure and no longer opens history.
    const bars = screen.getByTestId("net-worth-trend-touch", { includeHiddenElements: true });
    expect(bars.props.accessible).toBe(false);
    await fireEvent(
      screen.getByTestId("net-worth-trend-drawing", { includeHiddenElements: true }),
      "layout",
      {
        nativeEvent: { layout: { width: 280, height: 76 } },
      },
    );
    // The right-hand end of the drawing is the latest bar.
    await fireEvent.press(bars, { nativeEvent: { locationX: 270 } });
    expect(onOpenHistory).toHaveBeenCalledTimes(1);
    expect(
      screen.getByTestId("net-worth-trend-readout", { includeHiddenElements: true }),
    ).toHaveTextContent(/^[A-Z][a-z]+ \d{4}: £[\d,]+$/);
  });

  it("the names a screen reader reaches on Home are unique, and the bars' touch adds none", async () => {
    await home(fakeApi(routes(household(RISING))));
    await screen.findByTestId("home-hero");
    const labels: Array<string> = [];
    const walk = (node: HostElement | string) => {
      if (typeof node === "string") {
        return;
      }
      const { props } = node;
      // A hidden subtree is never reached; a node that is not accessible itself still has children.
      if (
        props.accessibilityElementsHidden === true ||
        props["aria-hidden"] === true ||
        props.importantForAccessibility === "no-hide-descendants"
      ) {
        return;
      }
      const reached = props.accessible !== false && props.importantForAccessibility !== "no";
      const label = stringProp(node, "accessibilityLabel") ?? stringProp(node, "aria-label");
      if (reached && label?.trim()) {
        labels.push(label);
      }
      for (const child of node.children) {
        walk(child);
      }
    };
    const root = screen.toJSON();
    for (const node of Array.isArray(root) ? root : root ? [root] : []) {
      walk(node);
    }
    expect(labels.length).toBeGreaterThan(0);
    expect(labels.filter((label, i) => labels.indexOf(label) !== i)).toEqual([]);
    const barsTouch = screen.getByTestId("net-worth-trend-touch", { includeHiddenElements: true });
    expect(barsTouch.props.accessible).toBe(false);
    expect(barsTouch.props.accessibilityRole).toBeUndefined();
    // Never announced, so it has no name to give.
    expect(barsTouch.props.accessibilityLabel).toBeUndefined();
  });

  it("no bars below three months, and no history link beside nothing", async () => {
    await home(
      fakeApi(routes(household([{ name: "Current account", type: "Current", balance: 900 }]))),
    );
    expect(await screen.findByText("£900")).toBeOnTheScreen();
    expect(screen.queryByRole("link", { name: "See how it has changed" })).toBeNull();
  });

  describe("pull to refresh", () => {
    it("reads all five again and keeps the figures on screen, with no blocks", async () => {
      let answer: (value: unknown) => void = () => {};
      let slow = false;
      const h = household(RISING);
      const api = fakeApi(
        routes(h, {
          "GET /accounts": () =>
            slow
              ? new Promise((resolve) => {
                  answer = resolve;
                })
              : h.accounts,
        }),
      );
      await home(api);
      expect(await screen.findByText("£52,100")).toBeOnTheScreen();
      await settle();
      // The check-in's four reads, the budget (S5b) and the rollout flags.
      expect(api.request).toHaveBeenCalledTimes(6);
      slow = true;
      await act(async () => {
        void refreshControl()?.onRefresh();
      });
      // Pull to refresh reads the five again; the flags keep their own schedule.
      expect(api.request).toHaveBeenCalledTimes(11);
      const paths = jest
        .mocked(api.request)
        .mock.calls.slice(6)
        .map((call) => call[0]);
      expect(paths).toContain("/budget-entries");
      expect(refreshControl()?.refreshing).toBe(true);
      // Long after the skeleton's 200 ms the figures are still there, and no blocks.
      await act(async () => jest.advanceTimersByTimeAsync(1000));
      expect(screen.getByText("£52,100")).toBeOnTheScreen();
      expect(screen.queryByTestId("home-hero-loading")).toBeNull();
      await act(async () => {
        answer(h.accounts);
        await jest.advanceTimersByTimeAsync(0);
      });
      expect(refreshControl()?.refreshing).toBe(false);
      expect(screen.getByText("£52,100")).toBeOnTheScreen();
    });

    it("a failed refresh keeps the figures and shows no failure over them", async () => {
      let down = false;
      const h = household(RISING);
      const api = fakeApi(
        routes(h, { "GET /accounts": () => (down ? fail("unavailable", 503) : h.accounts) }),
      );
      await home(api);
      expect(await screen.findByText("£52,100")).toBeOnTheScreen();
      down = true;
      await act(async () => {
        void refreshControl()?.onRefresh();
      });
      // The refresh and its two retries fail.
      await act(async () => jest.advanceTimersByTimeAsync(10_000));
      expect(refreshControl()?.refreshing).toBe(false);
      expect(screen.getByText("£52,100")).toBeOnTheScreen();
      expect(screen.queryByTestId("home-error")).toBeNull();
    });
  });
});

/**
 * The renting household of apps/e2e/support/personas.ts: a current account, savings, a pension, a
 * credit card and a Plan 2 student loan (debts stored negative).
 */
const RENTER = [
  { name: "Current account", type: "Current", balance: 1300, oct: 1280 },
  { name: "Easy access savings", type: "Saving", balance: 3200, oct: 3050 },
  { name: "Workplace pension", type: "Pension", balance: 9000, oct: 8740 },
  { name: "Credit card", type: "Credit Card", balance: -1800, oct: -1835 },
  { name: "Student loan", type: "Student Loan", balance: -38_500, oct: -38_380 },
] as const;

/** personas.ts's renter budget, none of it linked. */
const SALARY: BudgetSeed = {
  name: "Salary after tax",
  category: "income",
  amount: 2085,
  isIncome: true,
};
const SPENDING: ReadonlyArray<BudgetSeed> = [
  { name: "Rent", category: "housing", amount: 950, isEssential: true },
  { name: "Council tax", category: "bills", amount: 115, isEssential: true },
  { name: "Energy", category: "bills", amount: 80, isEssential: true },
  { name: "Phone and broadband", category: "bills", amount: 40, isEssential: true },
  { name: "Groceries", category: "expenses", amount: 250, isEssential: true },
  { name: "Travel", category: "expenses", amount: 120, isEssential: true },
  { name: "Eating out", category: "expenses", amount: 90 },
  { name: "Subscriptions", category: "expenses", amount: 25 },
  { name: "Everything else", category: "expenses", amount: 80 },
  { name: "Credit card payment", category: "bills", amount: 60, isEssential: true },
  { name: "Easy access savings", category: "savings", amount: 150 },
];
const RENTER_BUDGET = [SALARY, ...SPENDING];
/** The same budget with the income line linked to take-home pay, worked out from the salary. */
const LINKED_BUDGET = [{ ...SALARY, linkKind: "take_home" } as BudgetSeed, ...SPENDING];
/** personas.ts's renter profile facts: what a linked take-home line is worked out from. */
const RENTER_FACTS = {
  employmentType: "employed",
  annualSalary: 32_000,
  taxRegion: "ENGLAND",
  studentLoanPlans: ["PLAN_2"],
  pensionPercent: 5,
  isSalarySacrifice: false,
} as const;

/** 10 May 2027, London: the 2027/28 tax year, whose rates are provisional (no Scottish rates). */
const MAY_2027 = () => new Date("2027-05-10T12:00:00Z");
/** 1 June 2028: after the latest tax year in Flump, so 2027/28 rates are used. */
const JUNE_2028 = () => new Date("2028-06-01T12:00:00Z");

/** 950 + 115 + 80 + 40 + 250 + 120 + 90 + 25 + 80 + 60, the saving left out. */
const SPENT = "Spending each month, £1,810";

/** The routes of a person who has not chosen their sections, or who chose these. */
const chosen = (
  h: ReturnType<typeof household>,
  widgets?: ReadonlyArray<string>,
  over: Parameters<typeof routes>[1] = {},
  facts: Parameters<typeof withFacts>[1] = {},
) => withFacts(h, { dashboardWidgets: widgets, ...facts }, over);
/** The section cards on screen, in order. */
const cardKeys = () =>
  screen
    .queryAllByTestId(/^home-card-[a-z]+$/)
    .map((card) => String(stringProp(card, "testID")).replace("home-card-", ""));

/** The given test ids in the order they are drawn, top to bottom. */
function testIdOrder(ids: ReadonlyArray<string>): Array<string> {
  const found: Array<string> = [];
  const walk = (node: unknown) => {
    if (!node || typeof node !== "object") {
      return;
    }
    if (Array.isArray(node)) {
      return node.forEach(walk);
    }
    const { props, children } = node as { props?: { testID?: string }; children?: unknown };
    const id = props?.testID;
    if (id && ids.includes(id) && !found.includes(id)) {
      found.push(id);
    }
    walk(children);
  };
  walk(screen.toJSON());
  return found;
}

function withFacts(
  h: ReturnType<typeof household>,
  facts: Record<string, unknown>,
  overrides: Parameters<typeof routes>[1] = {},
) {
  return routes(h, { "GET /user-profile": () => ({ ...h.profile, ...facts }), ...overrides });
}

/** Lays Home out at a width, as the tablet does on first draw or a turn. */
const layOut = (width: number) =>
  act(async () => {
    await fireEvent(screen.getByTestId("home"), "layout", {
      nativeEvent: { layout: { x: 0, y: 0, width, height: 1000 } },
    });
  });
const trend = () => screen.getByTestId("net-worth-trend");
/** The height the loading hero keeps for the trend bars. */
const loadingSlot = () =>
  viewStyle(screen.getByTestId("home-hero-loading-skeleton-slot", HIDDEN).props.style).height;
const drawing = () => viewStyle(screen.getByTestId("net-worth-trend-drawing", HIDDEN).props.style);
/** The phone's page: the bars under the figure at 76 points. */
const expectPhonePage = () => {
  // The hero's boxes in the phone's one column with its 12 point gap, the bars after the figure.
  expect(viewStyle(screen.getByTestId("home-hero-body").props.style)).toEqual({ gap: 12 });
  expect(viewStyle(screen.getByTestId("home-hero-aside").props.style)).toEqual({});
  expect(screen.getByTestId("home-hero-aside")).toContainElement(trend());
  expect(drawing()).toMatchObject({ width: "100%", height: 76 });
  expect(screen.getByTestId("check-in-row")).toBeOnTheScreen();
  expect(screen.getByTestId("work-log-row")).toBeOnTheScreen();
};

describe("Home on a tablet (tablet plan, piece 3)", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    // A 1024 point window at the normal text size (Jest's window reads 750 at 200%).
    jest.spyOn(Dimensions, "get").mockReturnValue({
      width: 1024,
      height: 768,
      scale: 2,
      fontScale: 1,
    });
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("from 840 the bars sit beside the figure, larger; at 839 the phone's page", async () => {
    await home(fakeApi(routes(household(RISING))), NOW, jest.fn());
    await screen.findByTestId("home-hero");
    await screen.findByTestId("check-in-row");
    await layOut(840);
    // The figure first, then the bars at the hero's end, read in that order.
    const [content, aside] = screen.getByTestId("home-hero-body").children.map(asElement);
    expect(content).toContainElement(screen.getByTestId("home-hero-figure"));
    expect(aside).toBe(screen.getByTestId("home-hero-aside"));
    expect(aside).toContainElement(trend());
    expect(drawing()).toMatchObject({ width: "100%", aspectRatio: 2.8 });
    await layOut(839);
    expectPhonePage();
  });

  it("a tap on the bars beside the figure names the month, under the bars in the aside", async () => {
    await home(fakeApi(routes(household(RISING))));
    await screen.findByTestId("home-hero");
    await layOut(1376);
    await fireEvent(screen.getByTestId("net-worth-trend-drawing", HIDDEN), "layout", {
      nativeEvent: { layout: { width: 313.6, height: 112 } },
    });
    // Three bars at 12, 134 and 256 units, October's share running to (134 + 256) / 2 = 195.
    // 1.12 points a unit, so 210 points is 187.5 units: October (210 units would be November).
    await fireEvent.press(screen.getByTestId("net-worth-trend-touch", HIDDEN), {
      nativeEvent: { locationX: 210 },
    });
    const readout = screen.getByTestId("net-worth-trend-readout", HIDDEN);
    expect(readout).toHaveTextContent("October 2026: £51,780");
    expect(screen.getByTestId("home-hero-aside")).toContainElement(readout);
  });

  it("loading: the bars' room is the height the loaded bars take, at 840 and from about 906", async () => {
    let answer: ((value: unknown) => void) | undefined;
    const h = household(RISING);
    await home(
      fakeApi(
        routes(h, {
          "GET /accounts": () =>
            new Promise((resolve) => {
              answer = resolve;
            }),
        }),
      ),
    );
    await layOut(840);
    await act(async () => jest.advanceTimersByTimeAsync(200));
    // 840: the aside is 40% of 718, 287.2 wide, so the bars are 287.2 / 2.8 = 102.57 high (not
    // 112), with the readout's kept line under them: 4 + 16.8.
    expect(loadingSlot()).toBe(123.37);
    // From about 906 the bars reach their 112 points: 1024's aside is 360.8 wide, held at 313.6.
    await layOut(1024);
    expect(loadingSlot()).toBe(132.8);
    await act(async () => {
      answer?.(h.accounts);
      await jest.advanceTimersByTimeAsync(400);
    });
    // The loaded bars at 1024 fill the aside in the drawing's proportion, up to the same 313.6.
    expect(viewStyle(screen.getByTestId("net-worth-trend").props.style)).toMatchObject({
      maxWidth: 313.6,
    });
    expect(screen.getByTestId("net-worth-trend-readout-kept", HIDDEN)).toBeTruthy();
  });

  it("on a 390 point phone the page is today's", async () => {
    jest.spyOn(Dimensions, "get").mockReturnValue({
      width: 390,
      height: 844,
      scale: 3,
      fontScale: 1,
    });
    await home(fakeApi(routes(household(RISING))), NOW, jest.fn());
    await screen.findByTestId("check-in-row");
    await layOut(390);
    expectPhonePage();
  });
});

describe("Home's section cards", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("the renter: a card for each section with figures, under the hero and the check-in row", async () => {
    await home(fakeApi(chosen(household(RENTER, undefined, RENTER_BUDGET))));
    expect(await screen.findByLabelText(SPENT)).toBeOnTheScreen();
    expect(screen.getByLabelText("Savings and investments, £3,200")).toBeOnTheScreen();
    expect(screen.getByLabelText("Pension pots, £9,000")).toBeOnTheScreen();
    // No APR saved, so no date is made up; no mortgage and no tax records, so no card.
    expect(screen.getByLabelText("Debt-free date (estimate), Not set")).toBeOnTheScreen();
    expect(cardKeys()).toEqual(["debt", "savings", "pension", "budget"]);
    expect(testIdOrder(["home-hero", "home-sections", "check-in-row"])).toEqual([
      "check-in-row",
      "home-hero",
      "home-sections",
    ]);
    expect(screen.queryByTestId("tax-rates-status-banner")).toBeNull();
  });

  it("a card's link and the card itself open its page in the app", async () => {
    const { onOpenCard } = await home(fakeApi(chosen(household(RENTER, undefined, RENTER_BUDGET))));
    await userEvent.setup().press(await screen.findByRole("link", { name: "Open savings" }));
    expect(onOpenCard).toHaveBeenLastCalledWith("savings", "open", "2026/27");
    await fireEvent.press(screen.getByTestId("home-card-debt-press"));
    expect(onOpenCard).toHaveBeenLastCalledWith("debt", "open", "2026/27");
    expect(Linking.openURL).not.toHaveBeenCalled();
  });

  it("shows only the chosen sections, in the saved order", async () => {
    await home(
      fakeApi(
        chosen(
          household(RENTER, undefined, RENTER_BUDGET),
          ["budget", "pension"],
          {},
          {
            dashboardWidgetOrder: ["pension", "budget"],
          },
        ),
      ),
    );
    await screen.findByTestId("home-sections");
    expect(cardKeys()).toEqual(["pension", "budget"]);
  });

  it("nothing with figures yet: one way in, and never £0", async () => {
    const { onAddAccount } = await home(fakeApi(chosen(household([]))));
    const empty = await screen.findByTestId("home-no-cards");
    expect(within(empty).getByText("Nothing to show yet")).toBeOnTheScreen();
    expect(screen.queryByText("£0")).toBeNull();
    await userEvent.setup().press(within(empty).getByRole("button", { name: "Add an account" }));
    expect(onAddAccount).toHaveBeenCalledTimes(1);
  });

  it("with accounts not open the way in is the budget", async () => {
    const { onAddBudget } = await home(
      fakeApi(
        chosen(household([]), undefined, {
          "GET /features": () => ({ features: ["pay", "budget"] }),
        }),
      ),
    );
    const empty = await screen.findByTestId("home-no-cards");
    await userEvent.setup().press(within(empty).getByRole("button", { name: "Add your budget" }));
    expect(onAddBudget).toHaveBeenCalledTimes(1);
  });

  it("every section hidden: says so, and leaves the way to choose", async () => {
    await home(fakeApi(chosen(household(RENTER, undefined, RENTER_BUDGET), [])));
    expect(
      await screen.findByText("Every section is hidden. Choose which ones to show."),
    ).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Add an account" })).toBeNull();
    expect(screen.getByRole("button", { name: "Choose what shows here" })).toBeOnTheScreen();
  });

  it("Choose what shows here: a tick hides a card and a move changes the order, both saved", async () => {
    const h = household(RENTER, undefined, RENTER_BUDGET);
    let saved = { ...h.profile, dashboardWidgets: ["budget", "savings", "pension"] };
    const patch = jest.fn((body: unknown) => {
      saved = { ...saved, ...(body as object) };
      return saved;
    });
    await home(
      fakeApi(routes(h, { "GET /user-profile": () => saved, "PATCH /user-profile": patch })),
    );
    await screen.findByTestId("home-sections");
    expect(cardKeys()).toEqual(["savings", "pension", "budget"]);
    await fireEvent.press(screen.getByTestId("home-choose-sections"));
    await fireEvent.press(screen.getByTestId("home-section-savings"));
    await settle();
    expect(patch).toHaveBeenLastCalledWith({ dashboardWidgets: ["budget", "pension"] });
    expect(cardKeys()).toEqual(["pension", "budget"]);
    await fireEvent.press(screen.getByTestId("home-section-pension-up"));
    await settle();
    const order = saved.dashboardWidgetOrder ?? [];
    expect(order.indexOf("pension")).toBeGreaterThan(-1);
    expect(order.indexOf("pension")).toBeLessThan(order.indexOf("savings"));
    await fireEvent.press(screen.getByTestId("home-sections-sheet-done"));
    expect(screen.queryByTestId("home-section-savings")).toBeNull();
  });

  it("a choice that does not save says so and changes nothing", async () => {
    await home(
      fakeApi(
        chosen(household(RENTER, undefined, RENTER_BUDGET), ["budget", "savings"], {
          "PATCH /user-profile": () => fail("unavailable", 503),
        }),
      ),
    );
    await screen.findByTestId("home-sections");
    await fireEvent.press(screen.getByTestId("home-choose-sections"));
    await fireEvent.press(screen.getByTestId("home-section-savings"));
    await act(async () => jest.advanceTimersByTimeAsync(10_000));
    expect(screen.getByTestId("home-sections-error")).toHaveTextContent(
      "We could not save that change. Your dashboard is unchanged. Try again.",
    );
    expect(cardKeys()).toEqual(["savings", "budget"]);
  });

  it("two across on a wide phone at the normal text size, one across at 390", async () => {
    const size = jest.spyOn(Dimensions, "get");
    size.mockReturnValue({ width: 597, height: 1330, scale: 2, fontScale: 1 });
    await home(fakeApi(chosen(household(RENTER, undefined, RENTER_BUDGET))));
    await screen.findByTestId("home-sections");
    await layOut(597);
    expect(gridLines("home-sections").map((line) => line.length)).toEqual([2, 2]);
    await layOut(390);
    expect(gridLines("home-sections")).toEqual([]);
  });

  it("draws a graph on a card with months or an estimate, and says what the estimate assumes", async () => {
    const seeds = [
      {
        ...RENTER[1],
        nov: 3200,
        interestRate: 0,
        monthlyContribution: 150,
      },
      { name: "Old pot", type: "Pension", balance: 9000 },
    ] as const;
    await home(fakeApi(chosen(household(seeds), ["savings", "pension"])));
    const savings = await screen.findByTestId("home-card-savings");
    // 3,200 and 12 payments of 150.
    expect(within(savings).getByTestId("home-card-savings-line")).toHaveTextContent(
      "£5,000 in Nov 2027",
    );
    expect(within(savings).getByText("Estimate")).toBeOnTheScreen();
    expect(within(savings).getByTestId("home-card-savings-graph").props.accessibilityLabel).toBe(
      "Savings and investments from £3,050 in October 2026 to £3,200 now. Estimate: £5,000 in November 2027.",
    );
    expect(screen.getByTestId("home-projection-notice")).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId("home-card-savings-working-trigger"));
    expect(screen.getByTestId("home-card-savings-working-body")).toHaveTextContent(
      /keep saving £150 a month/,
    );
    // Nothing recorded or paid in: no graph, and how to get one.
    expect(screen.queryByTestId("home-card-pension-graph")).toBeNull();
    expect(screen.getByTestId("home-card-pension-line")).toHaveTextContent(
      "Add what is paid in each month to see an estimate.",
    );
  });

  it("reads pay, debts, closed accounts and the check-in into the graphs", async () => {
    const seeds = [
      { name: "Pot", type: "Pension", balance: 10_000, sep: 9600, oct: 9800, nov: 10_000 },
      { name: "Old pot", type: "Pension", balance: 0, sep: 500, closedOn: "2026-10-31" },
      {
        name: "Card",
        type: "Credit Card",
        balance: -1200,
        interestRate: 0,
        monthlyContribution: 50,
      },
    ] as const;
    const h = household(seeds, { latestCompletedMonth: MONTH, latestStartedMonth: MONTH });
    const pay = {
      annualSalary: 30_000,
      employmentType: "employed",
      pensionPercent: 5,
      pensionEmployerPercent: 3,
    };
    await home(fakeApi(chosen(h, ["debt", "pension"], {}, pay)));
    // 8% of 30,000 is 200 a month: 10,000 and 2,400. September counts the pot closed since.
    expect((await screen.findByTestId("home-card-pension-graph")).props.accessibilityLabel).toBe(
      "Pension pots from £10,100 in September 2026 to £10,000 now. Estimate: £12,400 in November 2027.",
    );
    // 1,200 less 12 payments of 50.
    expect(screen.getByTestId("home-card-debt-line")).toHaveTextContent("£600 left in Nov 2027");
    const dot = screen.getByTestId("home-card-pension-graph-now", HIDDEN).props;
    expect(dot.fill).toEqual(dot.stroke);
  });

  it("moves the graphs on when the month turns over with Home open", async () => {
    const seeds = [{ ...RENTER[1], nov: 3200, interestRate: 0, monthlyContribution: 150 }];
    const fronted: Array<(state: AppStateStatus) => void> = [];
    jest.spyOn(AppState, "addEventListener").mockImplementation((_event, listener) => {
      fronted.push(listener);
      return { remove: () => undefined };
    });
    let now = new Date("2026-11-30T12:00:00Z");
    await home(fakeApi(chosen(household(seeds), ["savings"])), () => now);
    expect(await screen.findByTestId("home-card-savings-line")).toHaveTextContent(/Nov 2027/);
    now = new Date("2026-12-01T12:00:00Z");
    await act(async () => {
      for (const tell of fronted) {
        tell("active");
      }
    });
    expect(screen.getByTestId("home-card-savings-line")).toHaveTextContent(/Dec 2027/);
  });

  it("with amounts hidden: no graph and no estimate", async () => {
    const seeds = [{ ...RENTER[1], nov: 3200, monthlyContribution: 150 }];
    const { ui } = withApi(
      <HideAmountsChoiceContext.Provider value={{ on: true, setOn: jest.fn() }}>
        <Home
          onSignOut={jest.fn()}
          onOpenCheckIn={jest.fn()}
          onOpenHistory={jest.fn()}
          onOpenAccounts={jest.fn()}
          onOpenPlan={jest.fn()}
          onAddAccount={jest.fn()}
          onAddEstimate={jest.fn()}
          onAddBudget={jest.fn()}
          onOpenCard={jest.fn()}
          onOpenSetupStep={jest.fn()}
          onFinishSetup={jest.fn()}
          onOpenImports={jest.fn()}
          onOpenConnectAi={jest.fn()}
          marketingOrigin="https://m.test.invalid"
          now={NOW}
        />
      </HideAmountsChoiceContext.Provider>,
      fakeApi(chosen(household(seeds), ["savings"])).client,
    );
    await render(ui);
    const card = await screen.findByTestId("home-card-savings");
    expect(within(card).queryByTestId("home-card-savings-graph")).toBeNull();
    expect(within(card).queryByText("Estimate")).toBeNull();
    expect(within(card).queryByText(/£\d/)).toBeNull();
    expect(screen.queryByTestId("home-projection-notice")).toBeNull();
  });

  it("provisional rates: the notice above the hero", async () => {
    const h = household(RENTER, undefined, LINKED_BUDGET);
    await home(fakeApi(chosen(h, undefined, {}, RENTER_FACTS)), MAY_2027);
    expect(
      await screen.findByText(
        "2027/28 rates are provisional: announced but not yet confirmed. Figures may change.",
      ),
    ).toBeOnTheScreen();
    expect(testIdOrder(["tax-rates-status-banner", "home-hero"])).toEqual([
      "tax-rates-status-banner",
      "home-hero",
    ]);
  });

  it("after the latest year in Flump: the year whose rates are used", async () => {
    const h = household(RENTER, undefined, LINKED_BUDGET);
    await home(fakeApi(chosen(h, undefined, {}, RENTER_FACTS)), JUNE_2028);
    expect(
      await screen.findByText(
        "Using 2027/28 rates. The 2028/29 rates are not in Flump yet, so figures may be out of date.",
      ),
    ).toBeOnTheScreen();
  });

  it("refused: no Scottish rates for the year, so the reason and no figure on the budget card", async () => {
    const h = household(RENTER, undefined, LINKED_BUDGET);
    await home(
      fakeApi(chosen(h, undefined, {}, { ...RENTER_FACTS, taxRegion: "SCOTLAND" })),
      MAY_2027,
    );
    const card = await screen.findByTestId("home-card-budget");
    expect(within(card).getByTestId("home-card-budget-line")).toHaveTextContent(
      "Scottish Income Tax rates for 2027/28 are not published yet, so there is no estimate for this year.",
    );
    expect(within(card).getByLabelText("Spending each month, Not set")).toBeOnTheScreen();
    expect(screen.queryByText("£0")).toBeNull();
  });

  it("a failed budget read is Home's error with Try again, never an empty card", async () => {
    let down = true;
    const h = household(RENTER, undefined, RENTER_BUDGET);
    const api = fakeApi(
      chosen(h, undefined, {
        "GET /budget-entries": () => (down ? fail("unavailable", 503) : h.budgetEntries),
      }),
    );
    await home(api);
    await act(async () => jest.advanceTimersByTimeAsync(10_000));
    expect(screen.getByTestId("home-error")).toBeOnTheScreen();
    expect(screen.getByText("Check your connection and try again.")).toBeOnTheScreen();
    expect(screen.queryByTestId("home-sections")).toBeNull();
    expect(screen.queryByTestId("home-hero")).toBeNull();
    expect(screen.queryByText("£0")).toBeNull();
    // The check-in row keeps working under the failure (S5).
    expect(screen.getByTestId("check-in-row")).toBeOnTheScreen();
    down = false;
    await userEvent.setup().press(screen.getByTestId("home-retry"));
    await settle();
    expect(screen.getByLabelText(SPENT)).toBeOnTheScreen();
  });

  it.each(["amount", "frequency"] as const)(
    "a budget row with no %s is out of step, never the connection or a guess",
    async (field) => {
      const h = household(RENTER, undefined, RENTER_BUDGET);
      const [first, ...rest] = h.budgetEntries;
      const broken = { ...first, [field]: undefined };
      await home(fakeApi(chosen(h, undefined, { "GET /budget-entries": () => [broken, ...rest] })));
      expect(await screen.findByTestId("home-error")).toBeOnTheScreen();
      expect(screen.getByText(/did not understand Flump's answer/)).toBeOnTheScreen();
      expect(screen.queryByText(/connection/)).toBeNull();
      expect(screen.queryByTestId("home-sections")).toBeNull();
    },
  );

  it("terms not agreed on the budget read: the terms screen", async () => {
    await home(
      fakeApi(
        chosen(household(RENTER, undefined, RENTER_BUDGET), undefined, {
          "GET /budget-entries": () => fail("forbidden", 403, "terms_not_accepted"),
        }),
      ),
    );
    expect(
      await screen.findByRole("header", {
        name: "Please check our terms and privacy notice",
      }),
    ).toBeOnTheScreen();
  });

  it("an older backend (no link or share columns) and a newer one (fields added) still show the cards", async () => {
    const h = household(RENTER, undefined, RENTER_BUDGET);
    const older = h.budgetEntries.map(
      ({ ownership: _o, sharePercent: _s, linkKind: _l, linkAccountId: _a, ...row }) => row,
    );
    await home(fakeApi(chosen(h, undefined, { "GET /budget-entries": () => older })));
    expect(await screen.findByLabelText(SPENT)).toBeOnTheScreen();
    await act(async () => {
      await screen.unmount();
    });
    const newer = h.budgetEntries.map((row) => ({ ...row, fieldFromALaterBackend: "new" }));
    await home(fakeApi(chosen(h, undefined, { "GET /budget-entries": () => newer })));
    expect(await screen.findByLabelText(SPENT)).toBeOnTheScreen();
  });

  it("loading: the cards wait for the budget and arrive with the hero", async () => {
    let answer: (value: unknown) => void = () => {};
    const h = household(RENTER, undefined, RENTER_BUDGET);
    await home(
      fakeApi(
        chosen(h, undefined, {
          "GET /budget-entries": () =>
            new Promise((resolve) => {
              answer = resolve;
            }),
        }),
      ),
    );
    await act(async () => jest.advanceTimersByTimeAsync(200));
    expect(screen.getByLabelText("Loading your net worth")).toBeOnTheScreen();
    expect(screen.queryByTestId("home-no-cards")).toBeNull();
    await act(async () => {
      answer(h.budgetEntries);
      await jest.advanceTimersByTimeAsync(399);
    });
    // The blocks stay 400 ms from when they showed.
    expect(screen.getByTestId("home-hero-loading")).toBeOnTheScreen();
    expect(screen.queryByTestId("home-sections")).toBeNull();
    await act(async () => jest.advanceTimersByTimeAsync(1));
    expect(screen.getByTestId("home-hero")).toBeOnTheScreen();
    expect(screen.getByLabelText(SPENT)).toBeOnTheScreen();
  });

  it("a profile answer the app does not know (a newer backend) puts only the cards out of step", async () => {
    const h = household(RENTER, undefined, LINKED_BUDGET);
    const api = fakeApi(chosen(h, undefined, {}, { ...RENTER_FACTS, taxRegion: "ATLANTIS" }));
    await home(api);
    // The hero and the check-in row stay: neither reads the region.
    expect(await screen.findByTestId("home-hero")).toBeOnTheScreen();
    expect(screen.getByTestId("check-in-row")).toBeOnTheScreen();
    expect(screen.queryByTestId("home-error")).toBeNull();
    expect(screen.getByTestId("home-sections-out-of-step")).toBeOnTheScreen();
    expect(screen.getByText(/did not understand Flump's answer/)).toBeOnTheScreen();
    const profileReads = () => api.calls.filter((c) => c.path === "/user-profile").length;
    const before = profileReads();
    await userEvent.setup().press(screen.getByTestId("home-sections-retry"));
    await settle();
    expect(profileReads()).toBe(before + 1);
  });

  it("when the check-in reads and the budget both fail, one Try again reads both again", async () => {
    let down = true;
    const h = household(RENTER, undefined, RENTER_BUDGET);
    const api = fakeApi(
      chosen(h, undefined, {
        "GET /accounts": () => (down ? fail("unavailable", 503) : h.accounts),
        "GET /budget-entries": () => (down ? fail("unavailable", 503) : h.budgetEntries),
      }),
    );
    await home(api);
    await act(async () => jest.advanceTimersByTimeAsync(10_000));
    expect(screen.getByTestId("home-error")).toBeOnTheScreen();
    down = false;
    await userEvent.setup().press(screen.getByTestId("home-retry"));
    await settle();
    expect(screen.getByTestId("home-hero")).toBeOnTheScreen();
    expect(screen.getByLabelText(SPENT)).toBeOnTheScreen();
  });

  it("not set up wins over a failed budget read: the set-up screen, not an error", async () => {
    const h = household(RENTER);
    await home(
      fakeApi(
        routes(h, {
          "GET /user-profile": () => ({ ...h.profile, onboardingCompleted: false }),
          "GET /budget-entries": () => fail("unavailable", 503),
        }),
      ),
    );
    await act(async () => jest.advanceTimersByTimeAsync(10_000));
    expect(screen.getByRole("header", { name: "Finish setting up Flump" })).toBeOnTheScreen();
    expect(screen.queryByTestId("home-error")).toBeNull();
  });

  it("opens once set-up is left with Save and exit, with a way to carry on", async () => {
    const h = household(RENTER);
    const profile = {
      ...h.profile,
      onboardingCompleted: false,
      introsSeen: ["tour", "setup"],
      setupChecklistDismissed: false,
    };
    await home(
      fakeApi(
        routes(h, {
          "GET /user-profile": () => profile,
          "GET /accounts": () => [],
          "GET /budget-entries": () => [],
        }),
      ),
    );
    expect(screen.queryByRole("header", { name: "Finish setting up Flump" })).toBeNull();
    expect(await screen.findByTestId("finish-setup-row")).toBeOnTheScreen();
    await screen.unmount();
    // Once something is added, the checklist asks for the rest in the row's place.
    const withTaxOn = { ...profile, enabledPages: ["accounts", "budget", "tax"] };
    await home(fakeApi(routes(h, { "GET /user-profile": () => withTaxOn })));
    expect(await screen.findByTestId("setup-checklist")).toBeOnTheScreen();
    expect(screen.queryByTestId("finish-setup-row")).toBeNull();
  });

  it("tax records that do not load say so with Try again, and never as nothing to show", async () => {
    let down = true;
    await home(
      fakeApi(
        chosen(
          household(RENTER, undefined, RENTER_BUDGET),
          ["tax"],
          { "GET /tax-records": () => (down ? fail("server", 500) : []) },
          { enabledPages: ["tax"] },
        ),
      ),
    );
    await act(async () => jest.advanceTimersByTimeAsync(10_000));
    expect(screen.getByTestId("home-tax-error")).toHaveTextContent(
      /We could not load your Self Assessment records/,
    );
    expect(screen.queryByTestId("home-no-cards")).toBeNull();
    down = false;
    await fireEvent.press(screen.getByTestId("home-tax-retry"));
    await settle();
    expect(screen.queryByTestId("home-tax-error")).toBeNull();
    expect(screen.getByTestId("home-no-cards")).toBeOnTheScreen();
  });

  it("tax records that do not load say nothing when Self Assessment is not chosen", async () => {
    await home(
      fakeApi(
        chosen(household(RENTER, undefined, RENTER_BUDGET), ["budget"], {
          "GET /tax-records": () => fail("server", 500),
        }),
      ),
    );
    await act(async () => jest.advanceTimersByTimeAsync(10_000));
    expect(cardKeys()).toEqual(["budget"]);
    expect(screen.queryByTestId("home-tax-error")).toBeNull();
  });

  it("two quick ticks both count, and a section this version does not know is kept", async () => {
    const h = household(RENTER, undefined, RENTER_BUDGET);
    let saved = { ...h.profile, dashboardWidgets: ["budget", "savings", "pension", "travel"] };
    const patch = (body: unknown) => {
      saved = { ...saved, ...Object(body) };
      return saved;
    };
    await home(
      fakeApi(routes(h, { "GET /user-profile": () => saved, "PATCH /user-profile": patch })),
    );
    await screen.findByTestId("home-sections");
    await fireEvent.press(screen.getByTestId("home-choose-sections"));
    await fireEvent.press(screen.getByTestId("home-section-savings"));
    await fireEvent.press(screen.getByTestId("home-section-pension"));
    expect(cardKeys()).toEqual(["budget"]);
    await settle();
    expect(saved.dashboardWidgets).toEqual(["budget", "travel"]);
    expect(cardKeys()).toEqual(["budget"]);
  });

  it("explains a card's figure with its working from the card's corner", async () => {
    await home(fakeApi(chosen(household(RENTER, undefined, RENTER_BUDGET))));
    await fireEvent.press(await screen.findByTestId("home-card-budget-working-trigger"));
    expect(screen.getByTestId("home-card-budget-working-body")).toHaveTextContent(/£1,810/);
  });
});

describe("Home with saved figures offline (E12 S7 with S8)", () => {
  it("no accounts: the prompt with no way to add while offline", async () => {
    jest.useFakeTimers();
    const { ui } = withApi(
      <ShellContext.Provider value={{ offline: true } as never}>
        <Home
          onSignOut={jest.fn()}
          onOpenCheckIn={jest.fn()}
          onOpenImports={jest.fn()}
          onOpenHistory={jest.fn()}
          onOpenAccounts={jest.fn()}
          onOpenConnectAi={jest.fn()}
          onOpenPlan={jest.fn()}
          onAddAccount={jest.fn()}
          onAddEstimate={jest.fn()}
          onAddBudget={jest.fn()}
          onOpenCard={jest.fn()}
          onOpenSetupStep={jest.fn()}
          onFinishSetup={jest.fn()}
          marketingOrigin="https://m.test.invalid"
          now={NOW}
        />
      </ShellContext.Provider>,
      fakeApi(routes(household([]))).client,
    );
    await render(ui);
    expect(await screen.findByText("Add an account to see your net worth.")).toBeOnTheScreen();
    expect(screen.queryByTestId("home-add-account")).toBeNull();
    jest.useRealTimers();
  });
});

/** Home with the checklist's tax step on, the given tax records, and checklist saves kept. */
function setUpWith(
  records: ReadonlyArray<unknown>,
  over: Record<string, FakeRoute> = {},
  profile: { setupChecklistDismissed?: boolean; setupChecklistCompletedSteps?: Array<string> } = {},
) {
  const h = household();
  let saved = { ...h.profile, enabledPages: ["accounts", "budget", "tax"], ...profile };
  return fakeApi(
    routes(h, {
      "GET /user-profile": () => saved,
      "GET /tax-records": () => records,
      "PATCH /user-profile/checklist": (body) => {
        const step = bodyField(body, "step");
        saved =
          bodyField(body, "dismissed") === true
            ? { ...saved, setupChecklistDismissed: true }
            : { ...saved, setupChecklistCompletedSteps: typeof step === "string" ? [step] : [] };
        return saved;
      },
      ...over,
    }),
  );
}

/** The checklist's first "Not for me" button and its name. */
function firstSkip() {
  const skip = screen.getAllByRole("button", { name: /^Not for me, skip / })[0];
  const name = stringProp(skip, "accessibilityLabel");
  if (!skip || !name) {
    throw new Error("No Not for me button");
  }
  return { skip, name };
}

describe("Home's setup checklist (S15)", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  /** A record active every tax year since 2020, and a one-off in 2021/22 only. */
  const ACTIVE = taxRecord({
    id: "00000000-0000-4000-8000-000000000001",
    date: "2020-04-06",
    frequency: "monthly",
  });
  const PAST = taxRecord({
    id: "00000000-0000-4000-8000-000000000002",
    date: "2021-05-01",
    frequency: "one-off",
  });
  const TAX_STEP = "Add self-employed or rental income";

  it.each([
    ["a record active this tax year", [ACTIVE, PAST], "Done"],
    ["only an earlier year's record", [PAST], "Not done"],
  ])("the tax step with %s: %s, as web counts it", async (_case, records, state) => {
    await home(setUpWith(records));
    await settle();
    await userEvent
      .setup({ advanceTimers: jest.advanceTimersByTime })
      .press(await screen.findByTestId("setup-checklist-toggle"));
    expect(screen.getByLabelText(`${TAX_STEP}, ${state}`)).toBeOnTheScreen();
  });

  it("Not for me saves the step and shows it done at once", async () => {
    const api = setUpWith([]);
    await home(api);
    await settle();
    const u = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    await u.press(await screen.findByTestId("setup-checklist-toggle"));
    const { skip, name } = firstSkip();
    await u.press(skip);
    await settle();
    const patches = api.calls.filter((c) => c.path === "/user-profile/checklist");
    expect(patches).toHaveLength(1);
    expect(patches[0]?.body).toMatchObject({ completed: true });
    expect(screen.queryByRole("button", { name })).toBeNull();
  });

  it("a Not for me that does not save is undone, with web's message", async () => {
    await home(setUpWith([], { "PATCH /user-profile/checklist": () => fail("server", 500) }));
    await settle();
    const u = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    await u.press(await screen.findByTestId("setup-checklist-toggle"));
    const { skip, name } = firstSkip();
    await u.press(skip);
    await settle();
    expect(screen.getByText("We could not save that step change. Try again.")).toBeOnTheScreen();
    expect(screen.getByRole("button", { name })).toBeOnTheScreen();
  });

  it("Hide closes it and saves the closing", async () => {
    const api = setUpWith([]);
    await home(api);
    await settle();
    await userEvent
      .setup({ advanceTimers: jest.advanceTimersByTime })
      .press(await screen.findByRole("button", { name: "Hide setup checklist" }));
    await settle();
    expect(screen.queryByTestId("setup-checklist")).toBeNull();
    expect(api.calls.find((c) => c.path === "/user-profile/checklist")?.body).toEqual({
      dismissed: true,
    });
  });

  it("before set-up is finished, offers the way back to it in place of the checklist and check-in", async () => {
    const straightIn = {
      onboardingCompleted: false,
      introsSeen: ["tour"],
      enabledPages: ["accounts", "budget", "savings", "splitCosts"],
      updatedAt: "2026-11-01T10:00:00.000Z",
    };
    const { onFinishSetup } = await home(
      setUpWith([], {
        "GET /user-profile": () => straightIn,
        "GET /accounts": () => [],
        "GET /budget-entries": () => [],
        "GET /features": () => ({ features: [...FEATURE_KEYS] }),
      }),
    );
    await settle();
    expect(screen.getByTestId("home")).toBeOnTheScreen();
    expect(screen.queryByTestId("setup-checklist")).toBeNull();
    expect(screen.queryByTestId("check-in-row")).toBeNull();
    await userEvent
      .setup({ advanceTimers: jest.advanceTimersByTime })
      .press(await screen.findByRole("button", { name: "Finish setting up" }));
    expect(onFinishSetup).toHaveBeenCalledTimes(1);
  });

  it("a step's action opens its page in the app", async () => {
    const { onOpenSetupStep } = await home(setUpWith([]));
    await settle();
    jest.mocked(Linking.openURL).mockClear();
    await userEvent
      .setup({ advanceTimers: jest.advanceTimersByTime })
      .press(await screen.findByTestId("setup-checklist-next-action"));
    expect(onOpenSetupStep).toHaveBeenCalledWith(expect.stringMatching(/^(budget|accounts|tax)$/));
    expect(Linking.openURL).not.toHaveBeenCalled();
  });

  it("a tax read that fails guesses nothing: the step goes by the saved steps", async () => {
    await home(setUpWith([], { "GET /tax-records": () => fail("server", 500) }));
    // The query client's own retries come first.
    await act(async () => jest.advanceTimersByTimeAsync(60_000));
    await userEvent
      .setup({ advanceTimers: jest.advanceTimersByTime })
      .press(await screen.findByTestId("setup-checklist-toggle"));
    expect(screen.getByLabelText(`${TAX_STEP}, Not done`)).toBeOnTheScreen();
  });

  it.each([false, true])(
    "with the checklist, holds at 200%% text (320 points wide: %s)",
    async (narrow) => {
      const api = setUpWith([]);
      await expectScreenHoldsAtDoubleText(
        api,
        <Home
          onSignOut={jest.fn()}
          onOpenCheckIn={jest.fn()}
          onOpenImports={jest.fn()}
          onOpenHistory={jest.fn()}
          onOpenAccounts={jest.fn()}
          onOpenConnectAi={jest.fn()}
          onOpenPlan={jest.fn()}
          onAddAccount={jest.fn()}
          onAddEstimate={jest.fn()}
          onAddBudget={jest.fn()}
          onOpenCard={jest.fn()}
          onOpenSetupStep={jest.fn()}
          onFinishSetup={jest.fn()}
          marketingOrigin="https://m.test.invalid"
          now={NOW}
        />,
        { narrow, readyTestID: "setup-checklist" },
      );
      expect(screen.getByTestId("setup-checklist")).toBeOnTheScreen();
    },
  );
});

/** Whether Home is in front, as the navigator would say (`FocusedScreen`). */
const mockFocus = { value: true };
jest.mock("expo-router", () => ({
  ...jest.requireActual<typeof import("expo-router")>("expo-router"),
  useIsFocused: () => mockFocus.value,
}));

/** The form's save over Home: "Add an estimate" links the mortgage to its new property. */
function LinkSave({ id, property }: { id: string; property: string }) {
  const writes = useAccountWrites();
  return (
    <Button
      label="Link from the form"
      onPress={() => void writes.update(id, { linkedAccountId: property }, undefined)}
    />
  );
}

/** The household of the kept-notice tests: a mortgage and the flat it is linked to. */
function mortgageHome() {
  const h = household([
    ...RISING,
    {
      name: "Home loan",
      type: "Mortgage",
      balance: -200_000,
      sep: -201_000,
      oct: -200_500,
      nov: -200_000,
    },
    {
      name: "Flat",
      type: "Property",
      balance: 310_000,
      sep: 310_000,
      oct: 310_000,
      nov: 310_000,
    },
  ]);
  return { h, mortgage: h.idOf("Home loan"), flat: h.idOf("Flat") };
}

/**
 * Home over an outbox whose link save finds Flump out of reach (so the change is kept), with the
 * terms and set-up screens switchable and a button that saves as the edit form does.
 */
async function keptHome(start: { terms?: boolean; notSetUp?: boolean } = {}) {
  const { h, mortgage, flat } = mortgageHome();
  const gate = {
    terms: start.terms === true,
    notSetUp: start.notSetUp === true,
  };
  const api = fakeApi(
    routes(h, {
      [`PATCH /accounts/${mortgage}`]: () => fail("unavailable"),
      "GET /accounts": () =>
        gate.terms ? fail("forbidden", 403, "terms_not_accepted") : h.accounts,
      "GET /user-profile": () => ({
        ...h.profile,
        onboardingCompleted: !gate.notSetUp,
      }),
    }),
  );
  const phone = memoryOutboxDevice();
  const queryClient = testQueryClient();
  const tree = (page: boolean) =>
    withApi(
      <OutboxProvider
        device={phone.device}
        api={api.client}
        queryClient={queryClient}
        offline={false}
      >
        {page ? (
          <FocusedScreen>
            <Home
              onSignOut={jest.fn()}
              onOpenCheckIn={jest.fn()}
              onOpenImports={jest.fn()}
              onOpenHistory={jest.fn()}
              onOpenAccounts={jest.fn()}
              onOpenConnectAi={jest.fn()}
              onOpenPlan={jest.fn()}
              onAddAccount={jest.fn()}
              onAddEstimate={jest.fn()}
              onAddBudget={jest.fn()}
              onOpenCard={jest.fn()}
              onOpenSetupStep={jest.fn()}
              onFinishSetup={jest.fn()}
              marketingOrigin="https://m.test.invalid"
              now={NOW}
            />
          </FocusedScreen>
        ) : null}
        <LinkSave id={mortgage} property={flat} />
      </OutboxProvider>,
      api.client,
      queryClient,
    ).ui;
  const view = await render(tree(true));
  await settle();
  return {
    phone,
    mortgage,
    flat,
    gate,
    /** Renders Home again, a new element so focus is read again. */
    show: async (page = true) => {
      await view.rerender(tree(page));
      await settle();
    },
    /** Reads everything again, after a gate changed. */
    reread: async () => {
      await act(async () => queryClient.invalidateQueries());
      await act(async () => jest.advanceTimersByTimeAsync(10_000));
    },
    save: async () => {
      await fireEvent.press(screen.getByRole("button", { name: "Link from the form" }));
      await settle();
    },
  };
}

describe("Home after an account change kept on this phone (review 16 December 2026)", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockFocus.value = true;
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("says the change was kept once the form goes back to Home, and not on a later visit", async () => {
    const k = await keptHome();
    expect(screen.getByTestId("home")).toBeOnTheScreen();
    // The edit form covers Home while it saves through the account update path (`router.back`
    // then returns to the tab): nothing is said under it.
    mockFocus.value = false;
    await k.show();
    await k.save();
    expect(k.phone.saved()).toMatchObject([
      {
        kind: "account.update",
        target: k.mortgage,
        body: { linkedAccountId: k.flat },
      },
    ]);
    expect(screen.queryByTestId("home-kept")).toBeNull();
    // Back on Home: said there, once.
    mockFocus.value = true;
    await k.show();
    expect(screen.getByTestId("home-kept")).toHaveTextContent(OFFLINE_EDITS.kept);
    await k.show(false);
    await k.show();
    expect(k.phone.saved()).toHaveLength(1);
    expect(screen.queryByTestId("home-kept")).toBeNull();
  });

  it("does not take the notice while another page covers Home", async () => {
    const k = await keptHome();
    mockFocus.value = false;
    await k.show();
    await k.save();
    await k.show();
    expect(screen.queryByTestId("home-kept")).toBeNull();
    // Still there to be taken: not consumed under the cover.
    mockFocus.value = true;
    await k.show();
    expect(screen.getByTestId("home-kept")).toBeOnTheScreen();
  });

  it("keeps the notice through the terms and set-up screens for the Home that shows it", async () => {
    const k = await keptHome({ terms: true });
    expect(
      screen.getByRole("header", {
        name: "Please check our terms and privacy notice",
      }),
    ).toBeOnTheScreen();
    await k.save();
    k.gate.terms = false;
    k.gate.notSetUp = true;
    await k.reread();
    expect(screen.getByRole("header", { name: "Finish setting up Flump" })).toBeOnTheScreen();
    expect(screen.queryByTestId("home-kept")).toBeNull();
    k.gate.notSetUp = false;
    await k.reread();
    expect(screen.getByTestId("home")).toBeOnTheScreen();
    expect(screen.getByTestId("home-kept")).toHaveTextContent(OFFLINE_EDITS.kept);
  });

  it("announces again for a second kept save", async () => {
    const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibility");
    const k = await keptHome();
    announce.mockClear();
    await k.save();
    await k.save();
    const said = announce.mock.calls.filter(([text]) => text === OFFLINE_EDITS.kept);
    expect(said).toHaveLength(2);
  });
});
