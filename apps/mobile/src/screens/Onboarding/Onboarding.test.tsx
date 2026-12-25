import { FEATURE_KEYS } from "@flump/api-contract";
import { AI_SET_UP, SET_UP_START } from "@flump/copy/aiSetUp";
import { TOUR_AREA_COPY, TOUR_COPY } from "@flump/copy/intro";
import {
  HOUSING,
  INCOME,
  SAVINGS,
  SETUP_PICK_LABELS,
  SETUP_QUESTION,
  SETUP_REASONS,
  SETUP_SHEET,
  SETUP_TOTAL,
} from "@flump/copy/onboarding";
import { COMMITTED_BATCH, STAGED_BATCH } from "@flump/finance-engine/imports-fixtures";
import { act, fireEvent, render, screen, within } from "@testing-library/react-native";
import { AccessibilityInfo, Dimensions, Platform } from "react-native";
import { ApiProvider } from "../../data/ApiProvider";
import { fail, fakeApi, testQueryClient, withApi } from "../../data/fakeApi";
import type { FakeRoute } from "../../data/fakeApi";
import { onTheWire } from "../../data/importsTestData";
import { queryKeys } from "../../data/queryKeys";
import { trackAppEvent } from "../../data/visitCounting";
import { bodyField, bodyList, savedFrom } from "../../testing/bodies";
import { doubleTap } from "../../testing/doubleTap";
import { stringProp } from "../../testing/hostTree";
import { textStyle } from "../../testing/styles";

import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { Onboarding } from "./Onboarding";
import type { OnboardingProps } from "./Onboarding";
import { onboardingProfileStates as states } from "./Onboarding.states";

jest.mock("../../data/visitCounting", () => ({ trackAppEvent: jest.fn() }));

const OTHER_SPENDING = HOUSING.otherLabel;
const SALARY = INCOME.grossLabel;

const ID = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;

/** A backend for setup: the profile, an empty account and budget, and every write answered. */
type SavedProfile = Readonly<
  Record<string, string | number | boolean | null | ReadonlyArray<string>>
>;

function backend(profile: SavedProfile = states.fresh, over: Record<string, FakeRoute> = {}) {
  let saved = profile;
  let version = 1;
  return fakeApi({
    "GET /user-profile": () => saved,
    "PATCH /user-profile": (body) => {
      version += 1;
      saved = savedFrom(saved, body, { updatedAt: `2026-12-01T10:00:0${version}.000Z` });
      return saved;
    },
    "GET /accounts": () => [],
    "GET /budget-entries": () => [],
    "POST /accounts": () => ({ id: ID(1) }),
    "POST /budget-entries": (body) => savedFrom({ id: ID(2) }, body),
    ...over,
  });
}

const props = (over: Partial<OnboardingProps> = {}): OnboardingProps => ({
  offline: false,
  onSignOut: jest.fn(),
  marketingOrigin: "https://m.test.invalid",
  onFinished: jest.fn(),
  onGoStraightTo: jest.fn(() => true),
  onSavedAndExit: jest.fn(),
  onAlreadyFinished: jest.fn(),
  onLeave: jest.fn(),
  ...over,
});

/** Whether the total is part of the page, not held below it. */
const inPage = () => {
  expect(screen.getByTestId("onboarding-total")).toBeOnTheScreen();
  return screen.queryByTestId("onboarding-footer") === null;
};

/** Past the moment a new step ignores presses. */
const settle = () => act(async () => jest.advanceTimersByTimeAsync(400));

async function open(api: ReturnType<typeof fakeApi>, p: OnboardingProps = props()) {
  const { ui, queryClient } = withApi(<Onboarding {...p} />, api.client);
  const view = await render(ui);
  await settle();
  return { view, queryClient, p };
}

const press = async (
  name: string | RegExp,
  role: "button" | "radio" | "checkbox" | "switch" = "button",
) => {
  await fireEvent.press(screen.getByRole(role, { name }));
  await settle();
};
const type = async (label: string, text: string) => {
  await fireEvent.changeText(screen.getByLabelText(label), text);
  await settle();
};
const writes = (api: ReturnType<typeof fakeApi>) => api.calls.filter((c) => c.method !== "GET");
const profileSaves = (api: ReturnType<typeof fakeApi>) =>
  writes(api).filter((c) => c.path === "/user-profile");

beforeAll(async () => {
  // open() settles by advancing Jest's clock, so the warm-up runs on fake timers as the tests do.
  jest.useFakeTimers();
  await open(backend());
  await screen.unmount();
  jest.useRealTimers();
}, 30_000);

describe("Onboarding", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(AccessibilityInfo, "announceForAccessibility").mockImplementation(() => {});
    jest.mocked(AccessibilityInfo.announceForAccessibility).mockClear();
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("opens on the income step with web's words, the stepper and its total not set", async () => {
    await open(backend());
    expect(screen.getByText(INCOME.description)).toBeOnTheScreen();
    expect(screen.getByRole("header", { name: SETUP_SHEET.income })).toBeOnTheScreen();
    expect(screen.getByLabelText("Setup progress. Step 1 of 4: Income")).toBeOnTheScreen();
    expect(screen.getByRole("header", { name: "Income" })).toBeOnTheScreen();
    expect(screen.getByText("Not set")).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Skip this step" })).toBeNull();
  });

  it("in the UK asks a yearly salary only: no example amounts and no take-home choice", async () => {
    await open(backend());
    expect(screen.getByLabelText(SALARY)).toBeOnTheScreen();
    expect(screen.queryByLabelText(INCOME.takeHomeLabel)).toBeNull();
    expect(screen.queryByRole("radio", { name: /£|take-home/i })).toBeNull();
  });

  it("the total follows what is typed, step by step", async () => {
    await open(backend());
    await type(SALARY, "32000");
    await press("England", "radio");
    expect(within(screen.getByTestId("onboarding-total")).getByText("£2,213")).toBeOnTheScreen();
    await press("Next");
    await press("Renting", "radio");
    await type("Monthly rent", "850");
    await type(OTHER_SPENDING, "900");
    const month = within(screen.getByTestId("onboarding-total"));
    expect(month.getByText(SETUP_TOTAL.leftOver)).toBeOnTheScreen();
    expect(month.getByText("£463")).toBeOnTheScreen();
  });

  it("Back goes to the step before, and leaves set-up from the first", async () => {
    const { p } = await open(backend());
    await press("Next");
    await press("Back");
    expect(screen.getByLabelText("Setup progress. Step 1 of 4: Income")).toBeOnTheScreen();
    expect(p.onLeave).not.toHaveBeenCalled();
    await press("Back");
    expect(p.onLeave).toHaveBeenCalledTimes(1);
  });

  it("holds the total at the foot on a tall enough phone, and in the page at large text", async () => {
    const size = jest.spyOn(Dimensions, "get");
    size.mockReturnValue({ width: 390, height: 844, scale: 2, fontScale: 1 });
    await open(backend());
    expect(inPage()).toBe(false);
    await screen.unmount();
    size.mockReturnValue({ width: 390, height: 844, scale: 2, fontScale: 2 });
    await open(backend());
    expect(inPage()).toBe(true);
    await screen.unmount();
    size.mockReturnValue({ width: 640, height: 360, scale: 2, fontScale: 1 });
    await open(backend());
    expect(inPage()).toBe(true);
  });

  it("on a shorter phone the page says what the total is made of, so the total never grows", async () => {
    const size = jest.spyOn(Dimensions, "get");
    size.mockReturnValue({ width: 390, height: 844, scale: 2, fontScale: 1 });
    await open(backend());
    expect(screen.queryByTestId("onboarding-workings")).toBeNull();
    await type(SALARY, "45000");
    const made = within(screen.getByTestId("onboarding-workings"));
    expect(made.getByText("You keep")).toBeOnTheScreen();
    expect(within(screen.getByTestId("onboarding-total")).queryByText("You keep")).toBeNull();
    await screen.unmount();
    size.mockReturnValue({ width: 597, height: 1330, scale: 2, fontScale: 1 });
    await open(backend());
    await type(SALARY, "45000");
    expect(screen.queryByTestId("onboarding-workings")).toBeNull();
    expect(screen.getByText("You keep")).toBeOnTheScreen();
  });

  it("all the way through: each answer saved as web saves it, then Home with Details saved", async () => {
    jest.mocked(trackAppEvent).mockClear();
    const api = backend();
    const { p, queryClient } = await open(api);
    await type(SALARY, "45000");
    await press("England", "radio");
    await press("Next");
    expect(screen.getByLabelText("Setup progress. Step 2 of 4: Housing")).toBeOnTheScreen();
    await press("Renting", "radio");
    await type("Monthly rent", "1100");
    await type(OTHER_SPENDING, "400");
    await press("Next");
    await press("Skip this step");
    expect(screen.getByRole("header", { name: "Your Flump" })).toBeOnTheScreen();
    const housing = screen.getByText(/^Renting, £1,100 .*£400/);
    // The review figures are set in tabular figures, so they line up (AGENTS.md section 2).
    expect(textStyle(housing.props.style).fontVariant).toEqual(["tabular-nums"]);
    expect(screen.getByText("Skipped")).toBeOnTheScreen();
    expect(api.calls.filter((c) => c.method !== "GET")).toEqual([]);

    await press("Finish and open Home");
    const sent = writes(api);
    expect(sent[0]).toMatchObject({
      method: "PATCH",
      path: "/user-profile",
      body: expect.objectContaining({
        annualSalary: 45_000,
        taxRegion: "ENGLAND",
        monthlyHousingCost: 1100,
      }),
    });
    expect(sent[0]?.body).not.toHaveProperty("onboardingCompleted");
    expect(sent.filter((c) => c.method === "POST").map((c) => bodyField(c.body, "name"))).toEqual([
      "Monthly Take-Home Income",
      "Rent Payment",
      "General living and outgoings",
    ]);
    expect(sent.at(-1)).toMatchObject({ body: { onboardingCompleted: true } });
    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledWith("Details saved");
    expect(p.onFinished).toHaveBeenCalledTimes(1);
    expect(p.onAlreadyFinished).not.toHaveBeenCalled();
    expect(queryClient.getQueryData(queryKeys.userProfile())).toMatchObject({
      onboardingCompleted: true,
    });
    // Counting visits: each step reached by its fixed key, never an answer, then setup done.
    expect(jest.mocked(trackAppEvent).mock.calls).toEqual([
      [{ name: "setup-step", data: { step: "income" } }],
      [{ name: "setup-step", data: { step: "housing" } }],
      [{ name: "setup-step", data: { step: "savings" } }],
      [{ name: "setup-step", data: { step: "review" } }],
      [{ name: "setup-done" }],
    ]);
  });

  it("lists each area picked or answered with why, and keeps one switched off", async () => {
    const api = backend({ ...states.fresh, enabledPages: ["accounts", "budget", "debt"] });
    await open(api);
    await type(SALARY, "45000");
    await press("England", "radio");
    await press("Next");
    await press("Paying a mortgage", "radio");
    await press("Next");
    await press("Next");
    const list = within(screen.getByTestId("review-switch"));
    expect(list.getByText(SETUP_REASONS.picked)).toBeOnTheScreen();
    expect(list.getByText(SETUP_REASONS.mortgage)).toBeOnTheScreen();
    expect(list.getAllByRole("switch")).toHaveLength(2);
    await press("Home and mortgage", "switch");
    // Off, and still there to switch on again.
    expect(list.getAllByRole("switch")).toHaveLength(2);
    await press("Finish and open Home");
    const [first] = profileSaves(api);
    expect(bodyList(first?.body, "enabledPages")).toContain("debt");
    expect(bodyList(first?.body, "enabledPages")).not.toContain("mortgage");
    expect(bodyList(first?.body, "dashboardWidgets")).not.toContain("mortgage");
  });

  it("a pick switched off, saved part of the way, then switched on again is saved on", async () => {
    let failing = true;
    const api = backend(
      { ...states.resumed, enabledPages: ["accounts", "budget", "debt"] },
      {
        "POST /budget-entries": (body) =>
          failing ? fail("server", 500) : savedFrom({ id: ID(2) }, body),
      },
    );
    await open(api);
    await press("Next");
    await press("Next");
    await press("Next");
    await press("Cards and loans", "switch");
    await press("Finish and open Home");
    expect(bodyList(profileSaves(api)[0]?.body, "enabledPages")).not.toContain("debt");
    expect(screen.getByText(SETUP_REASONS.picked)).toBeOnTheScreen();
    failing = false;
    await press("Cards and loans", "switch");
    await press("Finish and open Home");
    expect(bodyList(profileSaves(api)[1]?.body, "enabledPages")).toContain("debt");
  });

  it("after a Finish that saved the profile alone, an area on for an answer is still not a pick", async () => {
    const api = backend(
      { ...states.resumed, housingStatus: "mortgage" },
      { "POST /budget-entries": () => fail("server", 500) },
    );
    await open(api);
    await press("Next");
    await press("Next");
    await press("Next");
    await press("Finish and open Home");
    expect(bodyList(profileSaves(api)[0]?.body, "enabledPages")).toContain("mortgage");
    expect(screen.getByText(SETUP_REASONS.mortgage)).toBeOnTheScreen();
    expect(screen.queryByText(SETUP_REASONS.picked)).toBeNull();
  });

  it("an area turned on elsewhere while set-up is open is listed and saved on", async () => {
    const profile = { ...states.resumed, enabledPages: ["accounts", "budget"] };
    const api = backend(profile);
    const { queryClient } = await open(api);
    await act(async () => {
      queryClient.setQueryData(queryKeys.userProfile(), {
        ...profile,
        enabledPages: ["accounts", "budget", "debt"],
      });
      await jest.advanceTimersByTimeAsync(0);
    });
    await press("Next");
    await press("Next");
    await press("Next");
    expect(screen.getByRole("switch", { name: "Cards and loans" })).toBeOnTheScreen();
    await press("Finish and open Home");
    expect(bodyList(profileSaves(api)[0]?.body, "enabledPages")).toContain("debt");
  });

  it("Save and exit keeps an area switched off on the last step", async () => {
    const api = backend({ ...states.fresh, enabledPages: ["accounts", "budget", "debt"] });
    await open(api);
    await press("Next");
    await press("Next");
    await press("Next");
    await press("Cards and loans", "switch");
    await press("Save and exit");
    expect(bodyList(profileSaves(api)[0]?.body, "enabledPages")).toEqual(["accounts", "budget"]);
  });

  it("asks for a pension pot and what is owed only if that area was picked", async () => {
    await open(backend());
    await press("Next");
    await press("Next");
    expect(screen.getByTestId("onboarding-percent")).toBeOnTheScreen();
    expect(screen.queryByTestId("onboarding-pot")).toBeNull();
    expect(screen.queryByTestId("onboarding-debt")).toBeNull();
    await screen.unmount();
    await open(backend({ ...states.fresh, enabledPages: ["accounts", "budget", "debt"] }));
    await press("Next");
    await press("Next");
    expect(screen.getByTestId("onboarding-debt")).toBeOnTheScreen();
    expect(screen.queryByTestId("onboarding-pot")).toBeNull();
  });

  it("early access (Pay and Budget): no savings step, the home waits for Mortgage, no accounts made", async () => {
    const api = backend(states.fresh, { "GET /features": () => ({ features: ["pay", "budget"] }) });
    const { p } = await open(api);
    expect(screen.getByLabelText("Setup progress. Step 1 of 3: Income")).toBeOnTheScreen();
    await type(SALARY, "45000");
    await press("England", "radio");
    await press("Next");
    await press("Paying a mortgage", "radio");
    await type("Monthly mortgage payment", "900");
    expect(screen.queryByTestId("onboarding-home-value")).toBeNull();
    expect(screen.queryByTestId("onboarding-mortgage-balance")).toBeNull();
    await press("Next");
    expect(screen.getByRole("header", { name: "Your Flump" })).toBeOnTheScreen();
    expect(screen.queryByTestId("onboarding-review-savings")).toBeNull();
    await press("Finish and open Home");
    expect(p.onFinished).toHaveBeenCalledTimes(1);
    expect(writes(api).filter((c) => c.path === "/accounts")).toEqual([]);
    expect(writes(api).filter((c) => c.path === "/budget-entries").length).toBeGreaterThan(0);
  });

  it("with Budget not open: no housing step and no budget entries saved", async () => {
    const api = backend(states.fresh, { "GET /features": () => ({ features: ["pay"] }) });
    const { p } = await open(api);
    expect(screen.getByLabelText("Setup progress. Step 1 of 2: Income")).toBeOnTheScreen();
    await type(SALARY, "45000");
    await press("England", "radio");
    await press("Next");
    expect(screen.queryByTestId("onboarding-review-housing")).toBeNull();
    await press("Finish and open Home");
    expect(p.onFinished).toHaveBeenCalledTimes(1);
    expect(writes(api).filter((c) => c.path === "/budget-entries")).toEqual([]);
  });

  it("what Finish needs: Finish waits, and Go to Income marks the missing fields", async () => {
    await open(backend());
    await press("Next");
    await press("Next");
    await press("Next");
    expect(screen.getByTestId("onboarding-finish")).toBeDisabled();
    await press("Go to Income");
    expect(screen.getByText("Enter your yearly salary before tax")).toBeOnTheScreen();
    expect(screen.getAllByText("Choose where you pay tax").length).toBeGreaterThan(0);
  });

  it("a row that does not save leaves setup unfinished and says what is saved; Finish again saves the rest", async () => {
    let failRent = true;
    const api = backend(states.resumed, {
      "POST /budget-entries": (body) => {
        if (failRent && bodyField(body, "name") === "Rent Payment") {
          fail("server", 500);
        }
        return savedFrom({ id: ID(2) }, body);
      },
    });
    const { p } = await open(api);
    await press("Next");
    await press("Next");
    await press("Next");
    await press("Finish and open Home");
    expect(
      screen.getByText(
        "We saved some of your details, but not all. Check your connection, then finish again to save the rest.",
      ),
    ).toBeOnTheScreen();
    expect(screen.getByTestId("onboarding-saved-note")).toBeOnTheScreen();
    expect(p.onFinished).not.toHaveBeenCalled();
    expect(api.calls.some((c) => bodyField(c.body, "onboardingCompleted") === true)).toBe(false);
    failRent = false;
    api.calls.length = 0;
    await press("Finish and open Home");
    expect(
      api.calls.filter((c) => c.method === "POST").map((c) => bodyField(c.body, "name")),
    ).toEqual(["Rent Payment"]);
    expect(p.onFinished).toHaveBeenCalledTimes(1);
  });

  it("while Finish saves, Save and exit waits", async () => {
    // The first profile save never answers, so Finish stays busy.
    await open(backend(states.fresh, { "PATCH /user-profile": () => new Promise(() => {}) }));
    await type(SALARY, "45000");
    await press("England", "radio");
    await press("Next");
    await press("Skip this step");
    await press("Skip this step");
    await fireEvent.press(screen.getByTestId("onboarding-finish"));
    await settle();
    expect(screen.getByTestId("onboarding-save-and-exit")).toBeDisabled();
  });

  it("each new step is said without moving focus, never on first open", async () => {
    await open(backend());
    expect(AccessibilityInfo.announceForAccessibility).not.toHaveBeenCalledWith(
      expect.stringMatching(/^Step /),
    );
    await press("Next");
    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledWith("Step 2 of 4: Housing");
  });

  it("what is missing to finish is a polite live region, and read out on iOS", async () => {
    jest.replaceProperty(Platform, "OS", "ios");
    await open(backend());
    await press("Next");
    await press("Skip this step");
    await press("Skip this step");
    const line = within(screen.getByTestId("onboarding-missing")).getByText(
      /to finish setting up\.$/,
    );
    expect(line.props.accessibilityLiveRegion).toBe("polite");
    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledWith(
      stringProp(line, "children"),
    );
  });

  it("Next tapped twice moves one step, and never lands on Finish", async () => {
    const api = backend(states.resumed);
    await open(api);
    await doubleTap(screen.getByTestId("onboarding-next"));
    await settle();
    expect(screen.getByLabelText("Setup progress. Step 2 of 4: Housing")).toBeOnTheScreen();
    await press("Next");
    await fireEvent.press(screen.getByTestId("onboarding-next"));
    await fireEvent.press(screen.getByTestId("onboarding-finish"));
    expect(writes(api)).toEqual([]);
    await settle();
    await press("Finish and open Home");
    expect(writes(api).length).toBeGreaterThan(0);
  });

  it("a failed Finish says why beside the button, in view however far the page is scrolled", async () => {
    await open(backend(states.resumed, { "PATCH /user-profile": () => fail("server", 500) }));
    await press("Next");
    await press("Next");
    await press("Next");
    await press("Finish and open Home");
    const total = within(screen.getByTestId("onboarding-total"));
    expect(total.getByTestId("onboarding-finish-error")).toBeOnTheScreen();
  });

  it("Finish tapped twice saves once", async () => {
    const api = backend();
    await open(api);
    await type(SALARY, "45000");
    await press("England", "radio");
    await press("Next");
    await press("Skip this step");
    await press("Skip this step");
    await doubleTap(screen.getByTestId("onboarding-finish"));
    await settle();
    const profileSaves = writes(api).filter((c) => c.path === "/user-profile");
    // The answers once, then setup finished once.
    expect(profileSaves).toHaveLength(2);
    expect(profileSaves.at(-1)).toMatchObject({ body: { onboardingCompleted: true } });
  });

  it("Save and exit saves only the answers given, once, however many taps", async () => {
    const api = backend();
    const { p } = await open(api);
    await type("Yearly salary before tax", "52000");
    const exit = screen.getByRole("button", { name: "Save and exit" });
    await doubleTap(exit);
    await settle();
    expect(writes(api)).toEqual([
      {
        method: "PATCH",
        path: "/user-profile",
        body: { annualSalary: 52_000, introsSeen: ["tour", "setup"] },
        ifMatch: expect.any(String),
      },
    ]);
    expect(p.onSavedAndExit).toHaveBeenCalledTimes(1);
  });

  it("a Save and exit that does not save says so and stays", async () => {
    const api = backend(states.fresh, { "PATCH /user-profile": () => fail("server", 500) });
    const { p } = await open(api);
    await press("Save and exit");
    expect(
      screen.getByText(
        "We could not save your details. They are still on this phone. Check your connection and try again.",
      ),
    ).toBeOnTheScreen();
    expect(p.onSavedAndExit).not.toHaveBeenCalled();
  });

  it("answers saved before come back", async () => {
    await open(backend(states.resumed));
    expect(screen.getByLabelText(SALARY).props.value).toBe("38,000");
    expect(screen.getByRole("radio", { name: "Scotland" }).props.accessibilityState).toMatchObject({
      checked: true,
    });
  });

  it("setup already finished goes home and shows no form", async () => {
    const { p } = await open(backend({ onboardingCompleted: true }));
    expect(p.onAlreadyFinished).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId("onboarding")).toBeNull();
  });

  it("opened offline says setup needs a connection and asks for nothing", async () => {
    const api = backend();
    await open(api, props({ offline: true }));
    expect(
      screen.getByText("Setting up Flump needs a connection. Try again once you are back online."),
    ).toBeOnTheScreen();
    expect(api.calls).toEqual([]);
  });

  it("a connection lost part way keeps the answers; Finish and Save and exit wait for it", async () => {
    const api = backend(states.resumed);
    const p = props();
    const { view } = await open(api, p);
    await press("Next");
    await press("Next");
    await press("Next");
    const { ui } = withApi(<Onboarding {...p} offline />, api.client);
    await view.rerender(ui);
    await settle();
    expect(screen.getByText("Changes need a connection.")).toBeOnTheScreen();
    expect(screen.getByTestId("onboarding-finish")).toBeDisabled();
    expect(screen.getByTestId("onboarding-save-and-exit")).toBeDisabled();
  });

  it("a profile that does not load says so, never an empty form", async () => {
    await open(backend(states.fresh, { "GET /user-profile": () => fail("server", 503) }));
    // The query client's own retries come first.
    await act(async () => jest.advanceTimersByTimeAsync(60_000));
    expect(screen.getByTestId("onboarding-error")).toBeOnTheScreen();
    expect(screen.queryByTestId("onboarding")).toBeNull();
  });

  describe("the tour before set-up", () => {
    it("comes first for someone who has not seen it, then never again once seen", async () => {
      await open(backend(states.beforeTour));
      expect(screen.getByTestId("intro-tour")).toBeOnTheScreen();
      expect(screen.getByRole("header", { name: TOUR_COPY.welcome.heading })).toBeOnTheScreen();
      expect(screen.queryByLabelText(/Setup progress/)).toBeNull();
      await screen.unmount();
      await open(backend(states.fresh));
      expect(screen.queryByTestId("intro-tour")).toBeNull();
    });

    it("is left out when the backend sends no introsSeen, since it could not be saved as seen", async () => {
      await open(backend(states.noIntrosField));
      expect(screen.queryByTestId("intro-tour")).toBeNull();
      expect(screen.getByLabelText(/Setup progress/)).toBeOnTheScreen();
    });

    it("Skip saves the tour as seen with every switch off in one save, then shows set-up", async () => {
      const api = backend(states.beforeTour);
      await open(api);
      await press(SETUP_QUESTION.skip);
      expect(profileSaves(api)).toEqual([
        expect.objectContaining({
          method: "PATCH",
          ifMatch: expect.any(String),
          body: {
            introsSeen: ["tour"],
            // Nothing stored was the default set: written out, less the areas nobody has picked yet.
            enabledPages: ["accounts", "budget", "savings"],
          },
        }),
      ]);
      expect(screen.queryByTestId("intro-tour")).toBeNull();
      expect(screen.getByLabelText("Setup progress. Step 1 of 4: Income")).toBeOnTheScreen();
    });

    it("saves the picks with the tour in one save, and Finish keeps them", async () => {
      const api = backend(states.beforeTour);
      await open(api);
      await press(TOUR_COPY.welcome.begin);
      await press(SETUP_PICK_LABELS.renting, "checkbox");
      await press(TOUR_COPY.next);
      expect(screen.getByRole("header", { name: TOUR_AREA_COPY.budget.heading })).toBeOnTheScreen();
      await press(TOUR_COPY.start);
      expect(profileSaves(api).map((c) => c.body)).toEqual([
        {
          introsSeen: ["tour"],
          enabledPages: ["accounts", "budget", "savings", "tax", "landlord"],
        },
      ]);
      await type(SALARY, "45000");
      await press("England", "radio");
      await press("Next");
      await press("Skip this step");
      await press("Skip this step");
      await press("Finish and open Home");
      expect(bodyList(profileSaves(api)[1]?.body, "enabledPages")).toEqual(
        expect.arrayContaining(["landlord", "tax"]),
      );
    });

    it("goes straight to Group expenses, never showing set-up on the way", async () => {
      const api = backend(states.beforeTour, {
        "GET /features": () => ({ features: [...FEATURE_KEYS] }),
      });
      const { p } = await open(api);
      await press(TOUR_COPY.welcome.begin);
      await press(SETUP_PICK_LABELS.splitCosts, "checkbox");
      await press("Go straight to Group expenses");
      expect(p.onGoStraightTo).toHaveBeenCalledWith("splitCosts");
      expect(profileSaves(api)).toHaveLength(1);
      expect(screen.queryByTestId("onboarding")).toBeNull();
      expect(p.onFinished).not.toHaveBeenCalled();
    });

    it("has no question while no area to pick is open", async () => {
      const api = backend(states.beforeTour, {
        "GET /features": () => ({ features: ["pay", "budget"] }),
      });
      await open(api);
      expect(screen.getByLabelText("Step 1 of 2")).toBeOnTheScreen();
      await press(TOUR_COPY.welcome.begin);
      expect(screen.getByRole("header", { name: TOUR_AREA_COPY.budget.heading })).toBeOnTheScreen();
      await press(TOUR_COPY.start);
      expect(profileSaves(api)).toHaveLength(1);
    });

    it("a refused save says so and keeps the tour", async () => {
      const api = backend(states.beforeTour, { "PATCH /user-profile": () => fail("server", 500) });
      await open(api);
      await press(SETUP_QUESTION.skip);
      expect(screen.getByTestId("intro-tour-error")).toHaveTextContent(
        "We could not save that change. Nothing has changed. Try again.",
      );
      expect(screen.getByTestId("intro-tour")).toBeOnTheScreen();
    });
  });

  describe.each(Object.entries(states))("%s", (_name, profile) => {
    const ui = () => {
      const queryClient = testQueryClient();
      queryClient.setQueryData(queryKeys.userProfile(), profile);
      queryClient.setQueryData(queryKeys.features(), { features: [...FEATURE_KEYS] });
      return (
        <ApiProvider client={backend(profile).client} queryClient={queryClient}>
          <Onboarding {...props()} />
        </ApiProvider>
      );
    };
    it("holds at 200% text", async () => {
      await expectHoldsAtDoubleText(ui());
    });
    it("holds at 200% text on a 320 point wide phone", async () => {
      jest
        .spyOn(Dimensions, "get")
        .mockReturnValue({ width: 320, height: 640, scale: 2, fontScale: 2 });
      await expectHoldsAtDoubleText(ui());
    });
  });
});

const plan = (plus: boolean) => () => ({ plus, until: null, source: null, shared: false });
const wait = () => act(async () => jest.advanceTimersByTimeAsync(800));
const withAi = (over: Record<string, FakeRoute> = {}, profile: SavedProfile = states.fresh) =>
  backend(profile, {
    "GET /features": () => ({ features: FEATURE_KEYS }),
    "GET /me/entitlements": plan(true),
    "GET /imports": () => [],
    ...over,
  });

describe("Onboarding with the AI way open", () => {
  const ADDRESS = "https://api.test.invalid/mcp";

  beforeEach(() => jest.useFakeTimers());
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("offers both ways, and each opens and comes back", async () => {
    await open(withAi(), props({ address: ADDRESS }));
    await wait();
    expect(screen.getByRole("header", { name: SET_UP_START.title })).toBeOnTheScreen();
    expect(screen.queryByText(/£/)).toBeNull();
    await fireEvent.press(screen.getByTestId("set-up-start-questions"));
    await wait();
    expect(screen.getByRole("header", { name: "Income" })).toBeOnTheScreen();
    await press("Back");
    await fireEvent.press(screen.getByTestId("set-up-start-file"));
    await wait();
    expect(screen.getByRole("header", { name: AI_SET_UP.app.title })).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId("ai-set-up-back"));
    await wait();
    expect(screen.getByRole("header", { name: SET_UP_START.title })).toBeOnTheScreen();
  });

  it("opens on the questions as before while the switch is off, reading nothing more", async () => {
    const features = FEATURE_KEYS.filter((key) => key !== "aiSetUp");
    const api = withAi({ "GET /features": () => ({ features }) });
    await open(api, props({ address: ADDRESS }));
    expect(screen.getByRole("header", { name: "Income" })).toBeOnTheScreen();
    const paths = api.calls.map((call) => call.path);
    expect(paths).not.toContain("/me/entitlements");
    expect(paths).not.toContain("/imports");
  });

  it("is not offered in a build that cannot sell Plus to someone without it", async () => {
    await open(withAi({ "GET /me/entitlements": plan(false) }), props({ address: ADDRESS }));
    await wait();
    expect(screen.getByRole("header", { name: "Income" })).toBeOnTheScreen();
    expect(screen.queryByText(SET_UP_START.file.title)).toBeNull();
  });

  it("opens on figures that are waiting before it asks how to start", async () => {
    const arriving = onTheWire({ ...STAGED_BATCH, stillArriving: true });
    await open(withAi({ "GET /imports": () => [arriving] }), props({ address: ADDRESS }));
    await wait();
    expect(screen.getByRole("header", { name: AI_SET_UP.arriving.title })).toBeOnTheScreen();
  });

  it("stays to ask what the file left out though saving it marked set-up finished", async () => {
    const saved = onTheWire(COMMITTED_BATCH);
    const done = { ...states.fresh, onboardingCompleted: true };
    const api = withAi({ "GET /imports": () => [saved] }, done);
    const p = props({ address: ADDRESS });
    const { ui, queryClient } = withApi(<Onboarding {...p} />, api.client);
    queryClient.setQueryData(queryKeys.aiSetUpVisit(""), {
      way: "file",
      app: "claude",
      agreed: true,
      asked: null,
    });
    await render(ui);
    await wait();
    expect(screen.getByRole("header", { name: AI_SET_UP.finish.title })).toBeOnTheScreen();
    expect(p.onAlreadyFinished).not.toHaveBeenCalled();
  });
});

describe("Onboarding outside the UK", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("asks for take-home pay with no UK tax question, and saves none", async () => {
    const api = backend({ ...states.fresh, country: "IE" });
    await open(api);
    expect(
      screen.getByText(
        "Your budget starts from your take-home pay. Leave out anything you would rather add later.",
      ),
    ).toBeOnTheScreen();
    expect(screen.getByText("Paid by an employer")).toBeOnTheScreen();
    expect(screen.queryByLabelText("Yearly salary before tax")).toBeNull();
    expect(screen.queryByText(/PAYE|Self Assessment|student loan|England/i)).toBeNull();
    await type("Monthly take-home pay", "2700");
    await press("Next");
    await press("Renting", "radio");
    await type("Monthly rent", "1100");
    await press("Next");
    expect(screen.getByLabelText(SAVINGS.cashLabel)).toBeOnTheScreen();
    expect(screen.queryByText(/ISA/)).toBeNull();
    await press("Skip this step");
    expect(screen.queryByText(/student loan/i)).toBeNull();
    await press("Finish and open Home");
    const [first] = profileSaves(api);
    expect(first?.body).toMatchObject({ monthlyTakeHome: 2700, monthlyHousingCost: 1100 });
    // Left out of the save altogether, so an answer given in the UK is never cleared.
    const sent = Object.entries(first?.body ?? {}).flatMap(([key, value]) =>
      value === undefined ? [] : [key],
    );
    for (const kept of ["taxRegion", "annualSalary", "studentLoanPlans"]) {
      expect(sent).not.toContain(kept);
    }
  });
});
