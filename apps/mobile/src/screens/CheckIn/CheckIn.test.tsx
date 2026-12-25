import { etagFor, UpsertSnapshotRequest } from "@flump/api-contract";
import { CONFLICT_MESSAGE } from "@flump/copy/conflict";
import {
  buildCheckInSteps,
  calculateCheckInBalance,
  checkInPayload,
} from "@flump/finance-engine/check-in";
import { formatCurrency } from "@flump/format";
import { act, fireEvent, render, screen, userEvent } from "@testing-library/react-native";
import { AccessibilityInfo, Linking } from "react-native";
import { ChangesToCheck } from "../../components/ChangesToCheck/ChangesToCheck";
import { CHECK_IN } from "../../copy/checkIn";
import { OFFLINE_EDITS } from "../../copy/offline";
import { fail, fakeApi, testQueryClient, withApi } from "../../data/fakeApi";
import type { QueuedEdit } from "../../data/outbox";
import { OutboxProvider } from "../../data/OutboxProvider";
import { queryKeys } from "../../data/queryKeys";
import { trackAppEvent } from "../../data/visitCounting";
import { household, MONTH, NOW, routes, SEEDS } from "../../features/check-in/checkInTestData";
import { useChangesToCheck } from "../../features/offline/useChangesToCheck";
import {
  animateOnJsDriver,
  phoneReducesMotion,
  styleNow,
  transformNow,
} from "../../testing/motion";
import { memoryOutboxDevice } from "../../testing/outboxDevice";
import { onPlatform } from "../../testing/platformOs";
import { viewStyle } from "../../testing/styles";
import { MotionProvider } from "../../theme/MotionProvider/MotionProvider";
import { CheckIn } from "./CheckIn";

jest.mock("../../data/visitCounting", () => ({ trackAppEvent: jest.fn() }));

/** The counting events the check-in sent, by name. */
const counted = () => jest.mocked(trackAppEvent).mock.calls.map(([event]) => event.name);

/** The website's setup page (a placeholder address). */

const PUT = `PUT /snapshots/${MONTH}`;

async function open(api: ReturnType<typeof fakeApi>, props: { offline?: boolean } = {}) {
  const onClose = jest.fn();
  const onAddAccount = jest.fn();
  const { ui } = withApi(
    <CheckIn
      marketingOrigin="https://m.test.invalid"
      onAddAccount={onAddAccount}
      onClose={onClose}
      now={NOW}
      {...props}
    />,
    api.client,
  );
  await render(ui);
  await screen.findByTestId("check-in-cards");
  return { onClose, onAddAccount };
}

const householdCalls = (api: ReturnType<typeof fakeApi>) =>
  api.calls.map((c) => `${c.method} ${c.path}`).filter((c) => c.includes("household"));

const puts = (api: ReturnType<typeof fakeApi>) =>
  api.calls.filter((c) => c.method === "PUT").map((c) => c.body as Record<string, unknown>);

// Every test runs on Jest's clock. A user press holds for React Native's 130 ms minimum, the query
// cache tells the screen about an answer on a 0 ms timer and the loading rule waits 200 ms: on real
// timers a long walk-through spent seconds of wall-clock time on these and timed out on a busy CI
// runner. On fake timers they run at once and in order, and nothing is left running afterwards.
beforeEach(() => {
  jest.useFakeTimers();
  jest.mocked(trackAppEvent).mockClear();
});
afterEach(() => jest.useRealTimers());

// The first render in a file loads and transforms React Native's components, which on a cold CI
// cache beside the route tests took more than the first test's 5 s (run 45850948864). Rendered once
// here, with its own time, each test's 5 s covers only its own work.
beforeAll(async () => {
  await open(fakeApi(routes(household())));
  screen.unmount();
}, 30_000);

const travel = () => transformNow("check-in-arrival", "translateX");
const line = () => transformNow("check-in-line-fill", "scaleX");
const pressById = (testID: string) => act(async () => fireEvent.press(screen.getByTestId(testID)));
const letItMove = () => act(async () => jest.advanceTimersByTime(400));

const pulledBack = (id: string) => viewStyle(screen.getByTestId(id).props.style).marginLeft;

describe("CheckIn motion", () => {
  let timing: ReturnType<typeof animateOnJsDriver>;
  beforeEach(() => {
    // Jest's own answer is "allowed" too, so only the timing is put back.
    phoneReducesMotion(false);
    timing = animateOnJsDriver();
  });
  afterEach(() => timing.mockRestore());

  it("brings the next card in from the right, the last from the left, and fills the line", async () => {
    // The app's motion provider, which knows the phone's setting before any card arrives.
    const { ui } = withApi(
      <CheckIn
        marketingOrigin="https://m.test.invalid"
        onAddAccount={jest.fn()}
        onClose={jest.fn()}
        now={NOW}
      />,
      fakeApi(routes(household())).client,
    );
    await render(<MotionProvider>{ui}</MotionProvider>);
    await screen.findByTestId("check-in-cards");
    // The card it opens on is simply there; the line is at 1 of 6.
    expect(styleNow("check-in-arrival").opacity).toBe(1);
    expect(line()).toBeCloseTo(1 / 6);

    await pressById("check-in-no-change");
    await screen.findByText("Account 2 of 6");
    await letItMove();
    expect(travel()).toBe(0);
    expect(line()).toBeCloseTo(2 / 6);

    await pressById("check-in-back");
    expect(travel()).toBeLessThan(0);
    await letItMove();
    expect(travel()).toBeCloseTo(0);
    expect(line()).toBeCloseTo(1 / 6);

    await pressById("check-in-next");
    expect(travel()).toBeGreaterThan(0);
    await letItMove();
  });
});

describe("CheckIn walk-through", () => {
  it("shows one card per account in web's order and ends with a complete save", async () => {
    const h = household();
    const api = fakeApi(routes(h));
    await open(api);
    const user = userEvent.setup();

    // CHECK_IN_TYPE_ORDER: Current, Saving, Credit Card, Investment, Pension, Mortgage.
    expect(screen.getByText("Account 1 of 6")).toBeOnTheScreen();
    expect(screen.getByText("Current account")).toBeOnTheScreen();

    // Update sends the typed figure.
    await user.type(screen.getByTestId("check-in-input"), "1250.40");
    await user.press(screen.getByTestId("check-in-update"));
    expect(await screen.findByText("Account 2 of 6")).toBeOnTheScreen();
    expect(screen.getByText("Easy access savings")).toBeOnTheScreen();

    // No change sends the saved balance.
    await user.press(screen.getByTestId("check-in-no-change"));
    expect(await screen.findByText("Account 3 of 6")).toBeOnTheScreen();

    // Keep the rest: credit card, ISA, pension (the mortgage has a calculated figure).
    await user.press(screen.getByRole("button", { name: "Keep the other 3 balances as they are" }));
    expect(await screen.findByText("Mortgage")).toBeOnTheScreen();
    expect(screen.getByText("Account 6 of 6")).toBeOnTheScreen();
    expect(
      screen.getByText("3 balances kept as they are. You can still change any of them."),
    ).toBeOnTheScreen();

    await user.press(screen.getByTestId("check-in-keep"));
    expect(await screen.findByText("November is checked in.")).toBeOnTheScreen();

    const bodies = puts(api);
    expect(bodies).toHaveLength(4);
    for (const body of bodies) {
      expect(UpsertSnapshotRequest.safeParse(body).success).toBe(true);
      expect(body.checkIn).toBe(true);
    }
    expect(bodies[0]).toEqual({
      values: [{ accountId: h.idOf("Current account"), value: 1250.4, source: "manual" }],
      checkIn: true,
    });
    expect(bodies[1]).toEqual({
      values: [{ accountId: h.idOf("Easy access savings"), value: 8200, source: "confirmed" }],
      checkIn: true,
    });
    // The credit card goes as the amount owed (positive): the backend signs debts by type.
    expect(bodies[2]).toEqual({
      values: [
        { accountId: h.idOf("Credit card"), value: 650, source: "confirmed" },
        { accountId: h.idOf("Stocks and shares ISA"), value: 15_500, source: "confirmed" },
        { accountId: h.idOf("Workplace pension"), value: 48_000, source: "confirmed" },
      ],
      checkIn: true,
    });
    // Only the last save marks the month done.
    expect(bodies.slice(0, 3).some((b) => "complete" in b)).toBe(false);
    expect(bodies[3]?.complete).toBe(true);
    expect(bodies[3]?.values).toEqual([
      { accountId: h.idOf("Mortgage"), value: expect.any(Number), source: "calculated" },
    ]);
    // Counting visits: the last card's save finishes the check-in, counted once.
    expect(counted()).toEqual(["check-in-done"]);
  });

  it("shows web's check-in picture under the first card only, hidden from screen readers", async () => {
    await open(fakeApi(routes(household())));
    const hidden = { includeHiddenElements: true } as const;
    const scene = screen.getByTestId("check-in-scene", hidden);
    expect(scene.props.accessibilityElementsHidden).toBe(true);
    await userEvent.setup().press(screen.getByTestId("check-in-no-change"));
    await screen.findByText("Account 2 of 6");
    expect(screen.queryByTestId("check-in-scene", hidden)).toBeNull();
  });

  it("each body is the engine's payload builder output, not a hand-built one", async () => {
    const h = household();
    const api = fakeApi(routes(h));
    await open(api);
    await userEvent.setup().press(screen.getByTestId("check-in-no-change"));
    await screen.findByText("Account 2 of 6");
    const step = { accountId: h.idOf("Current account") };
    // The engine's own builder for "No change" on the first account, with nothing answered before.
    const expected = checkInPayload(
      buildCheckInSteps(h.accounts, h.details, MONTH),
      [{ accountId: step.accountId, value: 1204, source: "confirmed" }],
      new Set(),
      { withSource: true },
    );
    expect(puts(api)[0]).toEqual(expected);
  });

  it("shows the engine's calculated figure with the badge, and an override sends the typed figure", async () => {
    const h = household();
    const api = fakeApi(routes(h));
    await open(api);
    const user = userEvent.setup();
    await user.press(screen.getByRole("button", { name: "Keep the other 5 balances as they are" }));
    await screen.findByTestId("check-in-calculated");
    expect(screen.getByText("Calculated")).toBeOnTheScreen();
    // Observed from the engine for the same inputs: the app does no arithmetic.
    const calc = calculateCheckInBalance({
      type: "Mortgage",
      interestRate: 4.5,
      monthlyPayment: 1100,
      base: { value: -185_000, month: "2026-10" },
      month: MONTH,
      savedBalance: -185_000,
    });
    expect(screen.getByTestId("check-in-calculated-figure")).toHaveTextContent(
      formatCurrency(Math.round(calc?.value ?? Number.NaN)),
    );
    expect(
      screen.getByText(
        "From your interest rate of 4.5% and monthly payment of £1,100 since October 2026.",
      ),
    ).toBeOnTheScreen();

    await user.type(screen.getByTestId("check-in-input"), "184000");
    await user.press(screen.getByTestId("check-in-update"));
    await screen.findByText("November is checked in.");
    expect(puts(api).at(-1)?.values).toEqual([
      { accountId: h.idOf("Mortgage"), value: 184_000, source: "manual" },
    ]);
  });

  it("offers no calculated figure when the saved balance differs from the latest recorded month", async () => {
    const seeds = SEEDS.map((s) => (s.name === "Mortgage" ? { ...s, balance: -184_500 } : s));
    const api = fakeApi(routes(household(seeds)));
    await open(api);
    await userEvent.setup().press(screen.getByRole("button", { name: /Keep all 6 balances/ }));
    expect(await screen.findByText("November is checked in.")).toBeOnTheScreen();
    expect(puts(api)[0]?.values).toContainEqual({
      accountId: expect.any(String),
      value: 184_500,
      source: "confirmed",
    });
  });

  it("never sends a blank field, and never as 0", async () => {
    const api = fakeApi(routes(household()));
    await open(api);
    const user = userEvent.setup();
    const update = screen.getByTestId("check-in-update");
    expect(update).toBeDisabled();
    await user.type(screen.getByTestId("check-in-input"), "12");
    expect(screen.getByTestId("check-in-update")).toBeEnabled();
    await user.clear(screen.getByTestId("check-in-input"));
    expect(screen.getByTestId("check-in-update")).toBeDisabled();
    await user.press(screen.getByTestId("check-in-update"));
    expect(puts(api)).toHaveLength(0);
  });

  it("a failed save keeps the typed figure and offers to try again", async () => {
    let down = true;
    const h = household();
    const base = routes(h);
    const api = fakeApi({
      ...base,
      [PUT]: (body) => (down ? fail("unavailable") : base[PUT]?.(body)),
    });
    await open(api);
    const user = userEvent.setup();
    await user.type(screen.getByTestId("check-in-input"), "1300");
    await user.press(screen.getByTestId("check-in-update"));
    expect(
      await screen.findByText("We could not save this balance. Nothing has changed. Try again."),
    ).toBeOnTheScreen();
    expect(screen.getByText("Account 1 of 6")).toBeOnTheScreen();
    expect(screen.getByTestId("check-in-input").props.value).toBe("1,300");

    down = false;
    await user.press(screen.getByTestId("check-in-retry-save"));
    expect(await screen.findByText("Account 2 of 6")).toBeOnTheScreen();
    expect(puts(api)).toHaveLength(2);
    expect(puts(api)[1]?.values).toEqual([
      { accountId: h.idOf("Current account"), value: 1300, source: "manual" },
    ]);
  });

  it("a double tap sends one request", async () => {
    let release: () => void = () => {};
    const h = household();
    const base = routes(h);
    const api = fakeApi({
      ...base,
      [PUT]: (body) =>
        new Promise((resolve) => {
          release = () => resolve(base[PUT]?.(body));
        }),
    });
    await open(api);
    // Both taps land before the screen re-renders, so before the button shows it is saving. They
    // arrive as two clicks on the button's native view (how a screen reader's double tap presses
    // it) inside one act. Two fireEvent.press calls would each open an act of their own, and
    // without awaiting the first those acts overlap; awaiting it re-renders the button as disabled.
    const click = screen.getByTestId("check-in-no-change").props.onClick as (e: object) => void;
    const tap = { nativeEvent: {}, target: 1, currentTarget: 1, stopPropagation: () => {} };
    await act(async () => {
      click(tap);
      click(tap);
    });
    await act(async () => release());
    await screen.findByText("Account 2 of 6");
    expect(puts(api)).toHaveLength(1);
  });

  it("each card is one spoken group, and the new position is announced", async () => {
    const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibility");
    announce.mockClear();
    const api = fakeApi(routes(household()));
    await open(api);
    expect(
      screen.getByLabelText("Current account, £1,204, recorded in October 2026, account 1 of 6"),
    ).toBeOnTheScreen();
    expect(announce).not.toHaveBeenCalled();
    await userEvent.setup().press(screen.getByTestId("check-in-no-change"));
    await screen.findByText("Account 2 of 6");
    expect(announce).toHaveBeenCalledWith("Account 2 of 6");
    // Moving between cards never shows a skeleton.
    expect(screen.queryByTestId("check-in-skeleton")).toBeNull();
    announce.mockRestore();
  });

  it("iOS: the keyboard's key closes the keyboard and sends nothing; Update sends", async () => {
    await onPlatform("ios", async () => {
      const api = fakeApi(routes(household()));
      await open(api);
      const user = userEvent.setup();
      await user.type(screen.getByTestId("check-in-input"), "1250.40");
      // React Native sends the native submit only to the input itself, so with no handler on it
      // the key closes the keyboard and nothing else.
      expect(screen.getByTestId("check-in-input").props.submitBehavior).toBe("blurAndSubmit");
      expect(screen.getByTestId("check-in-input").props.onSubmitEditing).toBeUndefined();
      expect(puts(api)).toHaveLength(0);
      expect(screen.getByText("Account 1 of 6")).toBeOnTheScreen();
      await user.press(screen.getByTestId("check-in-update"));
      expect(await screen.findByText("Account 2 of 6")).toBeOnTheScreen();
      expect(puts(api)).toHaveLength(1);
    });
  });

  it("Android: the keyboard's key sends the figure, as before", async () => {
    await onPlatform("android", async () => {
      const api = fakeApi(routes(household()));
      await open(api);
      const user = userEvent.setup();
      await user.type(screen.getByTestId("check-in-input"), "1250.40");
      await fireEvent(screen.getByTestId("check-in-input"), "submitEditing");
      expect(await screen.findByText("Account 2 of 6")).toBeOnTheScreen();
      expect(puts(api)).toHaveLength(1);
    });
  });

  it("offline: the cards show, saving is off and says why", async () => {
    const api = fakeApi(routes(household()));
    await open(api, { offline: true });
    expect(
      screen.getByText(
        "Saving needs a connection. Your answers will save once you are back online.",
      ),
    ).toBeOnTheScreen();
    expect(screen.getByTestId("check-in-no-change")).toBeDisabled();
    expect(screen.getByTestId("check-in-keep-rest")).toBeDisabled();
  });

  it("says nothing about streaks, targets or missed months", async () => {
    const api = fakeApi(routes(household()));
    await open(api);
    const text = JSON.stringify(screen.toJSON());
    expect(text).not.toMatch(/streak|target|missed|overdue|behind/i);
  });
});

const recorded = (names: ReadonlyArray<string>) =>
  SEEDS.map((seed) =>
    names.includes(seed.name) ? { ...seed, nov: Math.abs(seed.balance) } : seed,
  );

describe("CheckIn resumed or finished", () => {
  it("a part-done month resumes at the first card with nothing recorded", async () => {
    const h = household(recorded(["Current account"]), {
      latestCompletedMonth: "2026-10",
      latestStartedMonth: MONTH,
    });
    await open(fakeApi(routes(h)));
    expect(screen.getByText("Account 2 of 6")).toBeOnTheScreen();
    expect(screen.getByText("Easy access savings")).toBeOnTheScreen();
  });

  it("a finished month opens on the summary", async () => {
    const h = household(recorded(SEEDS.map((x) => x.name)), {
      latestCompletedMonth: MONTH,
      latestStartedMonth: MONTH,
    });
    const api = fakeApi(routes(h));
    const { ui } = withApi(
      <CheckIn
        marketingOrigin="https://m.test.invalid"
        onAddAccount={jest.fn()}
        onClose={jest.fn()}
        now={NOW}
      />,
      api.client,
    );
    await render(ui);
    expect(await screen.findByText("November is checked in.")).toBeOnTheScreen();
    expect(puts(api)).toHaveLength(0);
  });

  it("every account recorded but not finished: Finish saves complete with no balance", async () => {
    const h = household(recorded(SEEDS.map((x) => x.name)), {
      latestCompletedMonth: "2026-10",
      latestStartedMonth: MONTH,
    });
    const api = fakeApi(routes(h));
    await open(api);
    expect(counted()).toEqual([]);
    await userEvent.setup().press(screen.getByRole("button", { name: "Finish check-in" }));
    expect(await screen.findByText("November is checked in.")).toBeOnTheScreen();
    expect(puts(api)).toEqual([{ values: [], complete: true }]);
    // Counting visits: Finish is the other way to finish, counted once too.
    expect(counted()).toEqual(["check-in-done"]);
  });

  it("Change a balance goes back to the cards and offers no second Finish", async () => {
    const h = household(recorded(SEEDS.map((x) => x.name)), {
      latestCompletedMonth: MONTH,
      latestStartedMonth: MONTH,
    });
    const { ui } = withApi(
      <CheckIn
        marketingOrigin="https://m.test.invalid"
        onAddAccount={jest.fn()}
        onClose={jest.fn()}
        now={NOW}
      />,
      fakeApi(routes(h)).client,
    );
    await render(ui);
    await userEvent.setup().press(await screen.findByRole("button", { name: "Change a balance" }));
    expect(screen.getByText("Account 1 of 6")).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Finish check-in" })).toBeNull();
  });
});

describe("CheckIn loading, failure and empty", () => {
  it("a failed load shows the error with Try again, never 'no accounts'", async () => {
    let down = true;
    const h = household();
    const base = routes(h);
    const api = fakeApi({
      ...base,
      // A 4xx is not retried, so the error shows at once.
      "GET /accounts": () => (down ? fail("forbidden", 403) : h.accounts),
    });
    const { ui } = withApi(
      <CheckIn
        marketingOrigin="https://m.test.invalid"
        onAddAccount={jest.fn()}
        onClose={jest.fn()}
        now={NOW}
      />,
      api.client,
    );
    await render(ui);
    expect(await screen.findByText("We could not load your accounts")).toBeOnTheScreen();
    expect(screen.queryByText("Add an account first, then its balance appears here.")).toBeNull();
    down = false;
    await userEvent.setup().press(screen.getByTestId("check-in-retry"));
    expect(await screen.findByText("Account 1 of 6")).toBeOnTheScreen();
  });

  it("an answer this version cannot read says so, never 'check your connection'", async () => {
    const h = household();
    const api = fakeApi({
      ...routes(h),
      "GET /accounts": () => fail("bad-response", 200),
    });
    const { ui } = withApi(
      <CheckIn
        marketingOrigin="https://m.test.invalid"
        onAddAccount={jest.fn()}
        onClose={jest.fn()}
        now={NOW}
      />,
      api.client,
    );
    await render(ui);
    expect(await screen.findByText("We could not load your accounts")).toBeOnTheScreen();
    expect(screen.getByText(/did not understand Flump's answer/)).toBeOnTheScreen();
    expect(screen.queryByText(/connection/)).toBeNull();
  });

  it("a failed load leads with what to do, not 'Nothing has changed' (a 4xx is not retried)", async () => {
    const api = fakeApi({ ...routes(household()), "GET /accounts": () => fail("forbidden", 403) });
    const { ui } = withApi(
      <CheckIn
        marketingOrigin="https://m.test.invalid"
        onAddAccount={jest.fn()}
        onClose={jest.fn()}
        now={NOW}
      />,
      api.client,
    );
    await render(ui);
    expect(await screen.findByText("Check your connection and try again.")).toBeOnTheScreen();
    expect(screen.queryByText(/Nothing has changed/)).toBeNull();
  });

  it.each([
    ["no profile yet (an empty answer)", () => undefined],
    ["setup not finished", () => ({ ...household().profile, onboardingCompleted: false })],
  ])("%s: offers setting up in the app, never 'could not load'", async (_name, profile) => {
    jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    const api = fakeApi({ ...routes(household()), "GET /user-profile": profile });
    const { ui } = withApi(
      <CheckIn
        marketingOrigin="https://m.test.invalid"
        onAddAccount={jest.fn()}
        onClose={jest.fn()}
        now={NOW}
      />,
      api.client,
    );
    await render(ui);
    expect(
      await screen.findByRole("header", { name: "Finish setting up Flump" }),
    ).toBeOnTheScreen();
    expect(screen.queryByText(/could not load|did not understand/)).toBeNull();
    expect(screen.getByRole("button", { name: "Finish setting up" })).toBeOnTheScreen();
  });

  it("no profile yet but another read failed: the load error, never 'not set up'", async () => {
    const api = fakeApi({
      ...routes(household()),
      "GET /user-profile": () => undefined,
      "GET /snapshots/check-ins": () => fail("forbidden", 403),
    });
    const { ui } = withApi(
      <CheckIn
        marketingOrigin="https://m.test.invalid"
        onAddAccount={jest.fn()}
        onClose={jest.fn()}
        now={NOW}
      />,
      api.client,
    );
    await render(ui);
    expect(await screen.findByText("We could not load your accounts")).toBeOnTheScreen();
    expect(screen.queryByText("Finish setting up Flump")).toBeNull();
  });

  it("reads only the profile fields it uses: one added or dropped elsewhere still opens the cards", async () => {
    const { checkInDay, netWorthCountsProperty, onboardingCompleted } = household().profile;
    const api = fakeApi({
      ...routes(household()),
      "GET /user-profile": () => ({
        checkInDay,
        netWorthCountsProperty,
        onboardingCompleted,
        fieldFromALaterBackend: "something new",
      }),
    });
    await open(api);
    expect(screen.getByText("Account 1 of 6")).toBeOnTheScreen();
  });

  it("terms not agreed mid-session: the terms screen, then the cards once agreed", async () => {
    let agreed = false;
    const page = { version: "0.7", updated: "1 December 2026", effectiveFrom: "2026-12-01" };
    const h = household();
    const api = fakeApi({
      ...routes(h),
      "GET /accounts": () => (agreed ? h.accounts : fail("forbidden", 403, "terms_not_accepted")),
      "GET /user-profile/terms-acceptance": () => ({
        required: true,
        agreed: false,
        firstTime: true,
        terms: { ...page, path: "/terms", changed: false },
        privacyNotice: { ...page, path: "/privacy", changed: false },
      }),
      "POST /user-profile/terms-acceptance": () => {
        agreed = true;
        return { termsVersion: "0.7", privacyNoticeVersion: "0.7", recorded: true };
      },
    });
    const { ui } = withApi(
      <CheckIn
        marketingOrigin="https://m.test.invalid"
        onAddAccount={jest.fn()}
        onClose={jest.fn()}
        now={NOW}
      />,
      api.client,
    );
    await render(ui);
    expect(
      await screen.findByRole("header", {
        name: "Please read and agree to our terms",
      }),
    ).toBeOnTheScreen();
    expect(screen.queryByText("We could not load your accounts")).toBeNull();
    await userEvent.setup().press(screen.getByRole("button", { name: "Agree and continue" }));
    expect(await screen.findByText("Account 1 of 6")).toBeOnTheScreen();
  });

  it("an empty list shows one sentence and one button to add an account in the app", async () => {
    const open = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    const onAddAccount = jest.fn();
    const h = household([], { latestCompletedMonth: null, latestStartedMonth: null });
    const api = fakeApi(routes(h));
    const { ui } = withApi(
      <CheckIn
        marketingOrigin="https://m.test.invalid"
        onAddAccount={onAddAccount}
        onClose={jest.fn()}
        now={NOW}
      />,
      api.client,
    );
    await render(ui);
    expect(
      await screen.findByText("Add an account first, then its balance appears here."),
    ).toBeOnTheScreen();
    await userEvent.setup().press(screen.getByRole("link", { name: "Add an account" }));
    expect(onAddAccount).toHaveBeenCalledTimes(1);
    expect(open).not.toHaveBeenCalled();
    open.mockRestore();
  });
});

describe("CheckIn loading timing", () => {
  it("shows nothing for 200 ms, then a skeleton", async () => {
    const api = fakeApi({
      ...routes(household()),
      "GET /accounts": () => new Promise(() => {}),
    });
    const { ui } = withApi(
      <CheckIn
        marketingOrigin="https://m.test.invalid"
        onAddAccount={jest.fn()}
        onClose={jest.fn()}
        now={NOW}
      />,
      api.client,
    );
    await render(ui);
    await act(async () => jest.advanceTimersByTime(199));
    expect(screen.queryByTestId("check-in-skeleton")).toBeNull();
    await act(async () => jest.advanceTimersByTime(1));
    expect(screen.getByTestId("check-in-skeleton")).toBeOnTheScreen();
  });
});

/** The check-in with this phone's waiting edits (`OutboxProvider`), offline or online. */
async function openKeeping(
  api: ReturnType<typeof fakeApi>,
  {
    offline,
    saved = [],
    opensOn = "check-in-cards",
    now = NOW,
  }: {
    offline: boolean;
    saved?: ReadonlyArray<QueuedEdit>;
    opensOn?: string;
    /** The screen's clock: 20 November 2026 unless a test fixes another. */
    now?: () => Date;
  },
) {
  const phone = memoryOutboxDevice(saved);
  const queryClient = testQueryClient();
  const { ui } = withApi(
    <OutboxProvider
      device={phone.device}
      api={offline ? null : api.client}
      queryClient={queryClient}
      offline={offline}
    >
      {/* The box above every page (`OfflineReading`), as the app shows it beside the check-in. */}
      <ChangesBox />
      <CheckIn
        marketingOrigin="https://m.test.invalid"
        onAddAccount={jest.fn()}
        onClose={jest.fn()}
        now={now}
        offline={offline}
      />
    </OutboxProvider>,
    api.client,
    queryClient,
  );
  await render(ui);
  await screen.findByTestId(opensOn);
  return { ...phone, queryClient };
}

const noop = () => undefined;

function ChangesBox() {
  return <ChangesToCheck items={useChangesToCheck()} />;
}

describe("CheckIn after a balance update kept on this phone in December (device re-check, 16 December 2026)", () => {
  // 3 December 2026 in London; both accounts' newest month is November.
  const DECEMBER = new Date("2026-12-03T12:00:00Z");
  const seeds = [
    { name: "Current account", type: "Current" as const, balance: 1204, oct: 1100, nov: 1204 },
    { name: "Easy access savings", type: "Saving" as const, balance: 8200, oct: 8200, nov: 8200 },
  ];

  beforeEach(() => {
    // The outbox reads the phone's clock: fixed here, never the real one.
    jest.setSystemTime(DECEMBER);
  });

  it("the account's figure is December's, as Flump records a quick update: its card is done", async () => {
    const h = household(seeds);
    const id = h.idOf("Current account");
    const kept: QueuedEdit = {
      id: "kept-balance",
      kind: "account.update",
      queuedAt: DECEMBER.getTime(),
      target: id,
      body: { balance: 1500 },
      base: { balance: 1204 },
      version: NOW().toISOString(),
    };
    await openKeeping(fakeApi(routes(h)), { offline: true, saved: [kept], now: () => DECEMBER });
    // The check-in opens on the first card with nothing for December: the savings, not the
    // current account the quick update already gave December's figure.
    expect(await screen.findByText("Easy access savings")).toBeOnTheScreen();
    expect(screen.getByText("Account 2 of 2")).toBeOnTheScreen();
    await userEvent.setup().press(screen.getByTestId("check-in-back"));
    expect(screen.getByText("Current balance: £1,500")).toBeOnTheScreen();
    expect(screen.getByTestId("check-in-done-status")).toBeOnTheScreen();
    // "Recorded in" names December, the month of the balance shown.
    expect(screen.getByText("Recorded in December 2026")).toBeOnTheScreen();
  });
});

describe("CheckIn kept on this phone (11 December 2026)", () => {
  it("offline: each answer is kept here, nothing is sent, and the card says it is not sent yet", async () => {
    const h = household();
    const api = fakeApi(routes(h));
    const phone = await openKeeping(api, { offline: true });
    const user = userEvent.setup();
    expect(screen.getByTestId("check-in-later")).toHaveTextContent(
      "You are offline. Your answers are saved on this phone and sent when you reconnect.",
    );
    // Nothing is saved here yet: no word that it was.
    expect(screen.queryByTestId("check-in-saved-here")).toBeNull();
    expect(
      screen.queryByText(
        "Saving needs a connection. Your answers will save once you are back online.",
      ),
    ).toBeNull();
    await user.type(screen.getByTestId("check-in-input"), "1250.40");
    await user.press(screen.getByTestId("check-in-update"));
    expect(await screen.findByText("Account 2 of 6")).toBeOnTheScreen();
    await user.press(screen.getByTestId("check-in-no-change"));
    expect(await screen.findByText("Account 3 of 6")).toBeOnTheScreen();
    expect(puts(api)).toEqual([]);
    // Both saves of November are one kept change, each figure as Flump stores it.
    const kept = phone.saved();
    expect(kept).toHaveLength(1);
    expect(kept[0]).toMatchObject({
      kind: "checkIn.save",
      target: `check-in-${MONTH}`,
      body: {
        [h.idOf("Current account")]: 1250.4,
        [h.idOf("Easy access savings")]: 8200,
        checkIn: true,
      },
      base: { [h.idOf("Current account")]: null, [h.idOf("Easy access savings")]: null },
      // Nothing was read for November: read again before it goes.
      version: null,
    });
    // Said once, as the other forms say it after a save offline.
    expect(screen.getByTestId("check-in-saved-here")).toHaveTextContent(
      "Saved on this phone. It is sent once Flump can be reached.",
    );
    await user.press(screen.getByTestId("check-in-back"));
    expect(screen.getByTestId("check-in-not-sent")).toHaveTextContent(OFFLINE_EDITS.notSent);
    // Heard with the answer it belongs to, in one label.
    expect(screen.getByTestId("check-in-done-group")).toHaveProp(
      "accessibilityLabel",
      "No change, Not sent yet",
    );
  });

  it("a second change to an answer not sent yet: 'Not sent yet' waits while it saves", async () => {
    const h = household();
    const api = fakeApi(routes(h));
    const phone = await openKeeping(api, { offline: true });
    const user = userEvent.setup();
    await user.type(screen.getByTestId("check-in-input"), "1250.40");
    await user.press(screen.getByTestId("check-in-update"));
    expect(await screen.findByText("Account 2 of 6")).toBeOnTheScreen();
    await user.press(screen.getByTestId("check-in-back"));
    expect(screen.getByTestId("check-in-not-sent")).toBeOnTheScreen();
    // Held: the next write of the phone's file waits.
    let releaseAgain: () => void = noop;
    const again = new Promise<void>((resolve) => {
      releaseAgain = resolve;
    });
    const write = phone.device.store.write;
    phone.device.store.write = async (...args) => {
      await again;
      return write(...args);
    };
    await user.press(screen.getByTestId("check-in-change"));
    await user.clear(screen.getByTestId("check-in-input"));
    await user.type(screen.getByTestId("check-in-input"), "1300");
    await user.press(screen.getByTestId("check-in-update"));
    expect(screen.getByTestId("check-in-done-status")).toHaveTextContent(CHECK_IN.saving);
    expect(screen.queryByTestId("check-in-not-sent")).toBeNull();
    expect(screen.getByTestId("check-in-done-group")).toHaveProp(
      "accessibilityLabel",
      CHECK_IN.saving,
    );
    releaseAgain();
    expect(await screen.findByText("Account 2 of 6")).toBeOnTheScreen();
    expect(phone.saved()[0]?.body[h.idOf("Current account")]).toBe(1300);
  });

  it("Finish offline: the summary says the answers are on this phone and not sent yet", async () => {
    const h = household(recorded(SEEDS.map((x) => x.name)), {
      latestCompletedMonth: "2026-10",
      latestStartedMonth: MONTH,
    });
    const api = fakeApi(routes(h));
    const phone = await openKeeping(api, { offline: true });
    await userEvent.setup().press(screen.getByRole("button", { name: "Finish check-in" }));
    expect(await screen.findByText("November is checked in.")).toBeOnTheScreen();
    expect(screen.getByTestId("check-in-done-waiting")).toHaveTextContent(
      "Your answers are saved on this phone. They are sent once Flump can be reached.",
    );
    expect(puts(api)).toEqual([]);
    expect(phone.saved()).toEqual([
      expect.objectContaining({
        kind: "checkIn.save",
        target: `check-in-${MONTH}`,
        body: { complete: true },
      }),
    ]);
  });

  it("a check-in clash shows in Changes to check, each account by its name and as the check-in asks", async () => {
    const h = household();
    const api = fakeApi(routes(h));
    const card = h.idOf("Credit card");
    await openKeeping(api, {
      offline: true,
      saved: [
        {
          id: "w1",
          kind: "checkIn.save",
          queuedAt: 0,
          target: `check-in-${MONTH}`,
          body: { [card]: -700, checkIn: true },
          base: { [card]: -650 },
          version: null,
          check: { reason: "clash", theirs: { [card]: -680 }, version: null },
        },
      ],
    });
    // An answer left from before is not one just saved: no word that it was.
    expect(screen.queryByTestId("check-in-saved-here")).toBeNull();
    const user = userEvent.setup();
    await user.press(screen.getByTestId("changes-to-check-open"));
    expect(
      screen.getByText(
        "Another device also saved a change to your November 2026 check-in. Choose which to keep.",
      ),
    ).toBeOnTheScreen();
    expect(
      screen.getByLabelText(
        "Credit card. On this phone: £700.00. Saved on another device: £680.00.",
      ),
    ).toBeOnTheScreen();
  });

  it("online, behind a change to the month still waiting: kept in turn, never sent past it", async () => {
    const h = household();
    const api = fakeApi(routes(h));
    const isa = h.idOf("Stocks and shares ISA");
    const phone = await openKeeping(api, {
      offline: false,
      saved: [
        {
          id: "w1",
          kind: "checkIn.save",
          queuedAt: 0,
          target: `check-in-${MONTH}`,
          body: { [isa]: 16_000, checkIn: true },
          base: { [isa]: null },
          version: null,
          check: { reason: "clash", theirs: { [isa]: 15_900 }, version: null },
        },
      ],
    });
    const user = userEvent.setup();
    await user.type(screen.getByTestId("check-in-input"), "1250.40");
    await user.press(screen.getByTestId("check-in-update"));
    expect(await screen.findByText("Account 2 of 6")).toBeOnTheScreen();
    expect(puts(api)).toEqual([]);
    expect(phone.saved().map((edit) => edit.body)).toEqual([
      { [isa]: 16_000, checkIn: true },
      {
        [h.idOf("Current account")]: 1250.4,
        [`source:${h.idOf("Current account")}`]: "manual",
        checkIn: true,
      },
    ]);
  });

  it("online with nothing waiting: sent at once, as before, and nothing is kept", async () => {
    const h = household();
    const api = fakeApi(routes(h));
    const phone = await openKeeping(api, { offline: false });
    const user = userEvent.setup();
    await user.type(screen.getByTestId("check-in-input"), "1250.40");
    await user.press(screen.getByTestId("check-in-update"));
    expect(await screen.findByText("Account 2 of 6")).toBeOnTheScreen();
    expect(puts(api)).toHaveLength(1);
    expect(phone.saved()).toEqual([]);
    expect(screen.queryByTestId("check-in-not-sent")).toBeNull();
    // The answer is in the month's figures, so a change kept later replaces it, not the old read.
    const rows = phone.queryClient.getQueryData<
      Array<{ accountId: string; month: number; value: number }>
    >(queryKeys.accountDetails());
    expect(
      rows?.find((r) => r.accountId === h.idOf("Current account") && r.month === 11)?.value,
    ).toBe(1250.4);
  });

  it("online when Flump cannot be reached (device check, 16 December 2026): the answer is kept and the toast says so", async () => {
    const h = household();
    const api = fakeApi({ ...routes(h), [PUT]: () => fail("unavailable") });
    const phone = await openKeeping(api, { offline: false });
    const user = userEvent.setup();
    await user.type(screen.getByTestId("check-in-input"), "1250.40");
    await user.press(screen.getByTestId("check-in-update"));
    expect(await screen.findByText("Account 2 of 6")).toBeOnTheScreen();
    expect(phone.saved()).toHaveLength(1);
    // The network is up, so the shell is online: the words follow the save, kept on this phone.
    expect(screen.getByTestId("check-in-saved-here")).toHaveTextContent(OFFLINE_EDITS.kept);
    expect(screen.queryByTestId("check-in-later")).toBeNull();
  });

  it("online when Flump cannot be reached: Finish is kept, and the summary says the answers wait here", async () => {
    // Every account already has November's figure, but the month is not finished: Finish shows.
    const h = household(SEEDS.map((s) => ({ ...s, nov: s.balance })));
    const api = fakeApi({ ...routes(h), [PUT]: () => fail("unavailable") });
    const phone = await openKeeping(api, { offline: false });
    const user = userEvent.setup();
    await user.press(await screen.findByTestId("check-in-finish"));
    expect(await screen.findByTestId("check-in-done-waiting")).toHaveTextContent(
      OFFLINE_EDITS.checkInWaiting,
    );
    expect(phone.saved()).toHaveLength(1);
  });
});

const AT_FIRST = "2026-11-20T09:00:00.000Z";
const ELSEWHERE = "2026-11-20T10:00:00.000Z";
const HERE = "2026-11-20T11:00:00.000Z";

function versioned(seeds = SEEDS, checkIns?: Parameters<typeof household>[1]) {
  const h = household(seeds, checkIns);
  const month = new Map<string, { value: number; updatedAt: string }>();
  for (const row of h.details.filter((d) => d.month === 11)) {
    month.set(row.accountId, { value: row.value, updatedAt: AT_FIRST });
  }
  const earlier = h.details.filter((d) => d.month !== 11);
  const sample = earlier[0];
  const hold: { until?: Promise<unknown>; down?: boolean } = {};
  const base = routes(h);
  const api = fakeApi({
    ...base,
    "GET /accounts": () =>
      h.accounts.map((a) => ({ ...a, balance: month.get(a.id)?.value ?? a.balance })),
    "GET /account-details": () => [
      ...earlier,
      ...[...month].map(([accountId, row]) => ({ ...sample, ...row, accountId, month: 11 })),
    ],
    [PUT]: async (body) => {
      const { ifMatch, ifNoneMatch } = api.calls.at(-1) ?? {};
      await hold.until;
      if (hold.down) {
        fail("unavailable");
      }
      const { values } = UpsertSnapshotRequest.parse(body);
      const stale = values.some(({ accountId, value }) => {
        const row = month.get(accountId);
        return row && row.value !== value && !ifMatch?.includes(row.updatedAt);
      });
      if (stale && (ifMatch || ifNoneMatch)) {
        fail("client", 412);
      }
      for (const { accountId, value } of values) {
        month.set(accountId, { value, updatedAt: HERE });
      }
      return base[PUT]?.(body);
    },
  });
  const current = h.idOf("Current account");
  return {
    api,
    h,
    current,
    hold,
    saved: (id = current) => month.get(id)?.value,
    changeElsewhere: (value: number, id = current) =>
      month.set(id, { value, updatedAt: ELSEWHERE }),
    conditions: () =>
      api.calls
        .filter((c) => c.method === "PUT")
        .map(({ ifMatch, ifNoneMatch }) => ifMatch ?? ifNoneMatch),
  };
}

async function typeAndUpdate(figure: string) {
  const user = userEvent.setup();
  await user.type(screen.getByTestId("check-in-input"), figure);
  await user.press(screen.getByTestId("check-in-update"));
}

describe("CheckIn when another device saved the same month (24 December 2026)", () => {
  it("never replaces a figure recorded there: shows it, and saves only once it was seen", async () => {
    const server = versioned();
    const phone = await openKeeping(server.api, { offline: false });
    server.changeElsewhere(1500);
    await typeAndUpdate("1300");

    expect(await screen.findByTestId("check-in-step-changed")).toHaveTextContent(CONFLICT_MESSAGE);
    expect(screen.getByTestId("check-in-done-status")).toHaveTextContent(/£1,500/);
    expect(screen.getByText("Account 1 of 6")).toBeOnTheScreen();
    expect(server.saved()).toBe(1500);
    expect(phone.saved()).toEqual([]);
    expect(server.conditions()).toEqual(["*"]);

    const user = userEvent.setup();
    await user.press(screen.getByTestId("check-in-change"));
    expect(screen.getByTestId("check-in-input").props.value).toBe("1,300");
    await user.press(screen.getByTestId("check-in-update"));
    expect(await screen.findByText("Account 2 of 6")).toBeOnTheScreen();
    expect(server.saved()).toBe(1300);
    expect(server.conditions()[1]).toBe(etagFor(ELSEWHERE));
    expect(screen.queryByTestId("check-in-step-changed")).toBeNull();
  });

  it("a newer figure read behind the open cards is shown before anything is sent", async () => {
    const server = versioned();
    const { queryClient } = await openKeeping(server.api, { offline: false });
    server.changeElsewhere(1500);
    await act(() => queryClient.invalidateQueries({ queryKey: queryKeys.accountDetails() }));
    await typeAndUpdate("1300");

    expect(await screen.findByTestId("check-in-step-changed")).toBeOnTheScreen();
    expect(screen.getByTestId("check-in-done-status")).toHaveTextContent(/£1,500/);
    expect(puts(server.api)).toEqual([]);
    expect(server.saved()).toBe(1500);
  });

  it("an answer changed again here saves, and is not taken for another device's", async () => {
    const server = versioned();
    const phone = await openKeeping(server.api, { offline: false });
    await typeAndUpdate("1300");
    await screen.findByText("Account 2 of 6");
    const user = userEvent.setup();
    await user.press(screen.getByTestId("check-in-back"));
    await user.press(screen.getByTestId("check-in-change"));
    await typeAndUpdate("1400");

    expect(await screen.findByText("Account 2 of 6")).toBeOnTheScreen();
    expect(server.saved()).toBe(1400);
    expect(server.conditions()).toEqual(["*", etagFor(HERE)]);
    expect(phone.saved()).toEqual([]);
    expect(screen.queryByTestId("check-in-saved-here")).toBeNull();
  });

  it("an answer changed there since: that figure replaces the answer on the card", async () => {
    const server = versioned();
    const { queryClient } = await openKeeping(server.api, { offline: false });
    await typeAndUpdate("1300");
    await screen.findByText("Account 2 of 6");
    server.changeElsewhere(1500);
    await act(() => queryClient.invalidateQueries({ queryKey: queryKeys.accountDetails() }));
    const user = userEvent.setup();
    await user.press(screen.getByTestId("check-in-back"));
    await user.press(screen.getByTestId("check-in-change"));
    await typeAndUpdate("1400");

    expect(await screen.findByTestId("check-in-step-changed")).toBeOnTheScreen();
    expect(screen.getByTestId("check-in-done-status")).toHaveTextContent(/£1,500/);
    expect(server.saved()).toBe(1500);
  });

  it("the last figure recorded there does not finish the check-in by itself", async () => {
    const server = versioned(
      SEEDS.map((s) => (s.name === "Current account" ? s : { ...s, nov: s.balance })),
    );
    await openKeeping(server.api, { offline: false });
    server.changeElsewhere(1500);
    await typeAndUpdate("1300");

    expect(await screen.findByTestId("check-in-step-changed")).toBeOnTheScreen();
    expect(screen.queryByTestId("check-in-done")).toBeNull();
    expect(counted()).not.toContain("check-in-done");
    await userEvent.setup().press(screen.getByTestId("check-in-finish"));
    expect(puts(server.api).at(-1)).toEqual({ values: [], complete: true });
  });

  it("No change to the rest replaces none of them when one was recorded there", async () => {
    const server = versioned();
    await openKeeping(server.api, { offline: false });
    server.changeElsewhere(1500);
    const user = userEvent.setup();
    await user.press(screen.getByTestId("check-in-keep-rest"));
    expect(await screen.findByTestId("check-in-step-changed")).toBeOnTheScreen();
    expect(server.saved()).toBe(1500);

    await user.press(screen.getByTestId("check-in-keep-rest"));
    expect(server.saved()).toBe(1500);
    expect(server.saved(server.h.idOf("Easy access savings"))).toBe(8200);
  });

  it("when the newer figure cannot be read, it says the save failed and keeps what was typed", async () => {
    const server = versioned();
    await openKeeping(server.api, { offline: false });
    server.changeElsewhere(1500);
    const request = jest.mocked(server.api.client.request);
    const answer = request.getMockImplementation();
    request.mockImplementation(async (path, options) =>
      path === "/account-details" ? fail("unavailable") : answer?.(path, options),
    );
    await typeAndUpdate("1300");
    await act(async () => jest.advanceTimersByTimeAsync(60_000));

    expect(await screen.findByTestId("check-in-step-error")).toBeOnTheScreen();
    expect(screen.queryByTestId("check-in-step-changed")).toBeNull();
    expect(screen.getByTestId("check-in-input").props.value).toBe("1,300");
    expect(server.saved()).toBe(1500);
  });

  it("after a clash, No change keeps the newer figure, not the balance the card opened with", async () => {
    const server = versioned();
    await openKeeping(server.api, { offline: false });
    server.changeElsewhere(1500);
    await typeAndUpdate("1300");
    await screen.findByTestId("check-in-step-changed");
    const user = userEvent.setup();
    await user.press(screen.getByTestId("check-in-change"));
    await user.press(screen.getByTestId("check-in-no-change"));
    expect(await screen.findByText("Account 2 of 6")).toBeOnTheScreen();
    expect(server.saved()).toBe(1500);
  });

  it("a second card left open shows the newer figure too when another card's save finds it", async () => {
    const server = versioned(SEEDS.map((s) => ({ ...s, nov: s.balance })));
    await openKeeping(server.api, { offline: false });
    const user = userEvent.setup();
    const savings = server.h.idOf("Easy access savings");
    // Whichever button is first in the row starts on the card's edge: 24 and its 1.5 edge back.
    expect(pulledBack("check-in-next")).toBe(-25.5);
    await user.press(screen.getByTestId("check-in-next"));
    await user.press(screen.getByTestId("check-in-change"));
    expect(pulledBack("check-in-back")).toBe(-25.5);
    await user.type(screen.getByTestId("check-in-input"), "9000");
    await user.press(screen.getByTestId("check-in-back"));
    server.changeElsewhere(1500);
    server.changeElsewhere(8800, savings);
    await user.press(screen.getByTestId("check-in-change"));
    await typeAndUpdate("1300");
    await screen.findByTestId("check-in-step-changed");

    await user.press(screen.getByTestId("check-in-next"));
    expect(screen.getByText("Account 2 of 6")).toBeOnTheScreen();
    expect(screen.getByTestId("check-in-step-changed")).toBeOnTheScreen();
    expect(screen.getByTestId("check-in-done-status")).toHaveTextContent(/£8,800/);
    expect(server.saved(savings)).toBe(8800);
  });

  it("the last two answers sent together: a clash on the first leaves Finish to be pressed", async () => {
    const open = new Set(["Current account", "Easy access savings"]);
    const server = versioned(SEEDS.map((s) => (open.has(s.name) ? s : { ...s, nov: s.balance })));
    await openKeeping(server.api, { offline: false });
    const gate = Promise.withResolvers<unknown>();
    server.hold.until = gate.promise;
    server.changeElsewhere(1500);
    await typeAndUpdate("1300");
    await pressById("check-in-next");
    await typeAndUpdate("9000");
    await act(async () => gate.resolve(null));

    expect(await screen.findByTestId("check-in-finish")).toBeOnTheScreen();
    expect(server.saved()).toBe(1500);
    expect(server.saved(server.h.idOf("Easy access savings"))).toBe(9000);
    expect(puts(server.api).some((body) => body.complete === true)).toBe(false);
    expect(counted()).not.toContain("check-in-done");
  });

  it("No change to the rest says so only on the account that was changed", async () => {
    const server = versioned();
    await openKeeping(server.api, { offline: false });
    const savings = server.h.idOf("Easy access savings");
    server.changeElsewhere(8800, savings);
    const user = userEvent.setup();
    await user.press(screen.getByTestId("check-in-keep-rest"));
    expect(await screen.findByText("Account 2 of 6")).toBeOnTheScreen();
    expect(screen.getByTestId("check-in-step-changed")).toBeOnTheScreen();
    await user.press(screen.getByTestId("check-in-back"));
    expect(screen.queryByTestId("check-in-step-changed")).toBeNull();
  });

  it("a debt recorded there is shown as owed, and never replaced", async () => {
    const seeds = SEEDS.filter((s) => s.name === "Credit card");
    const server = versioned(seeds);
    const card = server.h.idOf("Credit card");
    await openKeeping(server.api, { offline: false });
    server.changeElsewhere(-700, card);
    await typeAndUpdate("600");
    expect(await screen.findByTestId("check-in-step-changed")).toBeOnTheScreen();
    expect(screen.getByTestId("check-in-done-status")).toHaveTextContent(/£700/);
    expect(server.saved(card)).toBe(-700);
  });

  it("behind this phone's own balance update still waiting: kept in turn, never called a clash", async () => {
    const server = versioned();
    const phone = await openKeeping(server.api, {
      offline: false,
      saved: [
        {
          id: "b1",
          kind: "account.update",
          queuedAt: 0,
          target: server.current,
          body: { balance: 1250 },
          base: { balance: 1204 },
          version: null,
          check: { reason: "clash", theirs: { balance: 1240 }, version: null },
        },
      ],
    });
    const user = userEvent.setup();
    if (screen.queryByTestId("check-in-change")) {
      await user.press(screen.getByTestId("check-in-change"));
    }
    await typeAndUpdate("1300");
    await act(async () => jest.advanceTimersByTimeAsync(1000));
    expect(screen.queryByTestId("check-in-step-changed")).toBeNull();
    expect(screen.queryByTestId("check-in-step-error")).toBeNull();
    expect(phone.saved().map((edit) => edit.id)).toContain("b1");
  });

  it("an answer changed there, corrected here before that was read: shown, not kept as waiting", async () => {
    const server = versioned();
    const phone = await openKeeping(server.api, { offline: false });
    await typeAndUpdate("1300");
    await screen.findByText("Account 2 of 6");
    server.changeElsewhere(1500);
    const user = userEvent.setup();
    await user.press(screen.getByTestId("check-in-back"));
    await user.press(screen.getByTestId("check-in-change"));
    await typeAndUpdate("1400");
    expect(await screen.findByTestId("check-in-step-changed")).toBeOnTheScreen();
    expect(screen.getByTestId("check-in-done-status")).toHaveTextContent(/£1,500/);
    expect(server.saved()).toBe(1500);
    expect(phone.saved()).toEqual([]);
  });

  it("the same figure saved there again is no clash: the answer goes through", async () => {
    const server = versioned(SEEDS.map((s) => ({ ...s, nov: s.balance })));
    await openKeeping(server.api, { offline: false });
    server.changeElsewhere(1204);
    await userEvent.setup().press(screen.getByTestId("check-in-change"));
    await typeAndUpdate("1300");
    await screen.findByTestId("check-in-finish").catch(() => null);
    expect(server.saved()).toBe(1300);
    expect(screen.queryByTestId("check-in-step-changed")).toBeNull();
    expect(screen.queryByTestId("check-in-step-error")).toBeNull();
  });

  it("a finished month reopened: accepting the newer figure still has a way to finish", async () => {
    const seeds = SEEDS.map((s) => ({ ...s, nov: s.balance }));
    const server = versioned(seeds, { latestCompletedMonth: MONTH, latestStartedMonth: MONTH });
    await openKeeping(server.api, { offline: false, opensOn: "check-in-done" });
    const user = userEvent.setup();
    await user.press(screen.getByText(CHECK_IN.changeBalance));
    await user.press(screen.getByTestId("check-in-change"));
    server.changeElsewhere(1500);
    await typeAndUpdate("1300");
    await screen.findByTestId("check-in-step-changed");
    await user.press(screen.getByTestId("check-in-finish"));
    expect(await screen.findByTestId("check-in-done")).toBeOnTheScreen();
    await user.press(screen.getByText(CHECK_IN.changeBalance));
    await user.press(screen.getByTestId("check-in-change"));
    await user.clear(screen.getByTestId("check-in-input"));
    await typeAndUpdate("1600");
    expect(await screen.findByTestId("check-in-done")).toBeOnTheScreen();
    expect(server.saved()).toBe(1600);
  });

  it("a save that times out while a newer figure is read behind it asks, and never replaces that figure", async () => {
    const server = versioned();
    const phone = await openKeeping(server.api, { offline: false });
    const gate = Promise.withResolvers<unknown>();
    Object.assign(server.hold, { until: gate.promise, down: true });
    await typeAndUpdate("1300");
    server.changeElsewhere(1500);
    await act(() => phone.queryClient.invalidateQueries({ queryKey: queryKeys.accountDetails() }));
    await act(async () => gate.resolve(null));
    server.hold.down = false;
    await act(async () => jest.advanceTimersByTimeAsync(120_000));

    expect(server.saved()).toBe(1500);
    expect(phone.saved()[0]?.base).toEqual({ [server.current]: null });
  });

  it("an answer corrected when Flump cannot be reached is kept on this phone", async () => {
    const server = versioned();
    const phone = await openKeeping(server.api, { offline: false });
    await typeAndUpdate("1300");
    await screen.findByText("Account 2 of 6");
    const request = jest.mocked(server.api.client.request);
    request.mockImplementation(async () => fail("unavailable"));
    const user = userEvent.setup();
    await user.press(screen.getByTestId("check-in-back"));
    await user.press(screen.getByTestId("check-in-change"));
    await typeAndUpdate("1400");
    await act(async () => jest.advanceTimersByTimeAsync(60_000));
    expect(phone.saved()[0]?.body).toMatchObject({ [server.current]: 1400 });
    expect(screen.queryByTestId("check-in-step-error")).toBeNull();
  });
});

describe("the shared check-in (E34 C5)", () => {
  const REF = "11111111-1111-4111-8111-111111111111";
  const OTHER = "22222222-2222-4222-8222-222222222222";
  const CHECK = "GET /household/check-in";
  const MATCH = "POST /household/account-matches";
  const seeds = [
    { name: "Bills", type: "Current", balance: 1204, oct: 1204, ownership: "joint" },
    { name: "Easy access savings", type: "Saving", balance: 8200, oct: 8200 },
  ] as const;
  const shared = [
    { ref: REF, name: "Joint current", type: "Current", balance: 1350.25 },
    { ref: OTHER, name: "Our mortgage", type: "Mortgage", balance: 212_000 },
  ];
  it("offers a matched account's balance; using it only fills the field, and Update saves it", async () => {
    const h = household(seeds);
    const matches = [{ accountId: h.idOf("Bills"), ref: REF }];
    const api = fakeApi(
      routes(h, { [CHECK]: () => ({ month: MONTH, accounts: shared, matches }) }),
    );
    await open(api);
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    await user.press(await screen.findByText("Use £1,350.25 from your household"));
    expect(puts(api)).toEqual([]);
    await user.press(screen.getByTestId("check-in-update"));
    expect(puts(api)[0]).toMatchObject({
      values: [{ accountId: h.idOf("Bills"), value: 1350.25, source: "manual" }],
    });
  });

  it("the person matches the account themselves, from shared accounts of the same kind", async () => {
    const h = household(seeds);
    let matches: Array<{ accountId: string; ref: string }> = [];
    const api = fakeApi(
      routes(h, {
        [CHECK]: () => ({ month: MONTH, accounts: shared, matches }),
        [MATCH]: (body) => {
          matches = [{ accountId: h.idOf("Bills"), ref: REF }];
          return body;
        },
      }),
    );
    await open(api);
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    await user.press(await screen.findByText("Match a shared account"));
    await user.press(screen.getByTestId("check-in-match"));
    expect(screen.queryByTestId(`check-in-match-option-${OTHER}`)).toBeNull();
    await user.press(screen.getByTestId(`check-in-match-option-${REF}`));
    expect(await screen.findByText("Use £1,350.25 from your household")).toBeOnTheScreen();
    expect(api.calls.find((c) => c.method === "POST")?.body).toEqual({
      accountId: h.idOf("Bills"),
      ref: REF,
    });
  });

  it.each([
    ["nothing is shared any more", () => ({ month: MONTH, accounts: [], matches: [] })],
    ["it cannot be read again", () => fail("not-found", 404)],
  ])("says a match was not confirmed when %s", async (_, after) => {
    let sharing = true;
    const api = fakeApi(
      routes(household(seeds), {
        [CHECK]: () => (sharing ? { month: MONTH, accounts: shared, matches: [] } : after()),
        [MATCH]: () => {
          sharing = false;
          return fail("not-found", 404);
        },
      }),
    );
    await open(api);
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    await user.press(await screen.findByText("Match a shared account"));
    await user.press(screen.getByTestId("check-in-match"));
    await user.press(screen.getByTestId(`check-in-match-option-${REF}`));
    expect(await screen.findByText(/^We could not confirm the match\./)).toBeOnTheScreen();
    expect(screen.queryByTestId("check-in-household")).toBeNull();
  });

  it.each([
    ["with no joint account", undefined, false],
    ["offline", seeds, true],
  ])("asks the household nothing %s", async (_, accounts, offline) => {
    const api = fakeApi(routes(household(accounts)));
    await open(api, { offline });
    expect(householdCalls(api)).toEqual([]);
  });

  it("is the check-in for one person when the read fails", async () => {
    const failing = fakeApi(routes(household(seeds), { [CHECK]: () => fail("not-found", 404) }));
    await open(failing);
    await act(async () => jest.advanceTimersByTimeAsync(1000));
    expect(householdCalls(failing)).toEqual([CHECK]);
    expect(screen.queryByTestId("check-in-household")).toBeNull();
    expect(screen.getByTestId("check-in-input")).toBeOnTheScreen();
  });
});
