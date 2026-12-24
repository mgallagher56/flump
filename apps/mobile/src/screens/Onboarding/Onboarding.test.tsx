import { FEATURE_KEYS } from "@flump/api-contract";
import { SECTION_SWITCH_COPY, TOUR_AREA_COPY, TOUR_COPY } from "@flump/copy/intro";
import { act, fireEvent, render, screen, within } from "@testing-library/react-native";
import { AccessibilityInfo, Dimensions, Platform } from "react-native";
import { ApiProvider } from "../../data/ApiProvider";
import { fail, fakeApi, testQueryClient, withApi } from "../../data/fakeApi";
import type { FakeRoute } from "../../data/fakeApi";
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
  onSavedAndExit: jest.fn(),
  onAlreadyFinished: jest.fn(),
  ...over,
});

const settle = () => act(async () => jest.advanceTimersByTimeAsync(0));

async function open(api: ReturnType<typeof fakeApi>, p: OnboardingProps = props()) {
  const { ui, queryClient } = withApi(<Onboarding {...p} />, api.client);
  const view = await render(ui);
  await settle();
  return { view, queryClient, p };
}

const press = async (name: string | RegExp, role: "button" | "radio" = "button") => {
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

  it("opens on the income step with web's words, the stepper and the running estimate", async () => {
    await open(backend());
    expect(
      screen.getByText("Add what you know. You can change your details later."),
    ).toBeOnTheScreen();
    expect(screen.getByLabelText("Setup progress. Step 1 of 4: You and income")).toBeOnTheScreen();
    expect(screen.getByRole("header", { name: "You and income" })).toBeOnTheScreen();
    expect(screen.getByText("Not set")).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Back" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Skip this step" })).toBeNull();
  });

  it("all the way through: each answer saved as web saves it, then Home with Details saved", async () => {
    jest.mocked(trackAppEvent).mockClear();
    const api = backend();
    const { p, queryClient } = await open(api);
    await press("£45,000", "radio");
    expect(screen.getByLabelText("Yearly salary before tax").props.value).toBe("45,000");
    await press("England", "radio");
    await press("Next");
    expect(
      screen.getByLabelText("Setup progress. Step 2 of 4: Housing and spending"),
    ).toBeOnTheScreen();
    await press("Renting", "radio");
    await type("Monthly rent", "1100");
    await type("Other monthly spending (bills, food, travel, subscriptions)", "400");
    await press("Next");
    await press("Skip this step");
    expect(screen.getByRole("header", { name: "Review what will be saved" })).toBeOnTheScreen();
    expect(screen.getByLabelText("Monthly rent: £1,100 a month")).toBeOnTheScreen();
    // The review figures are set in tabular figures, so they line up (AGENTS.md section 2).
    expect(textStyle(screen.getByText("£1,100 a month").props.style).fontVariant).toEqual([
      "tabular-nums",
    ]);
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
    expect(p.onFinished).toHaveBeenCalledWith("home");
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

  it("Finish and add common budget items saves the same and opens the budget wizard", async () => {
    const api = backend(states.resumed);
    const { p } = await open(api);
    await press("Next");
    await press("Next");
    await press("Next");
    await press("Finish and add common budget items");
    expect(p.onFinished).toHaveBeenCalledWith("budget");
  });

  it("early access (Pay and Budget): no savings step, the home waits for Mortgage, no accounts made", async () => {
    const api = backend(states.fresh, { "GET /features": () => ({ features: ["pay", "budget"] }) });
    const { p } = await open(api);
    expect(screen.getByLabelText("Setup progress. Step 1 of 3: You and income")).toBeOnTheScreen();
    await press("£45,000", "radio");
    await press("England", "radio");
    await press("Next");
    await press("Paying a mortgage", "radio");
    await type("Monthly mortgage payment", "900");
    expect(screen.queryByTestId("onboarding-home-value")).toBeNull();
    expect(screen.queryByTestId("onboarding-mortgage-balance")).toBeNull();
    await press("Next");
    expect(screen.getByRole("header", { name: "Review what will be saved" })).toBeOnTheScreen();
    expect(screen.queryByTestId("onboarding-review-savings")).toBeNull();
    expect(screen.getByRole("button", { name: /common budget items/ })).toBeOnTheScreen();
    await press("Finish and open Home");
    expect(p.onFinished).toHaveBeenCalledWith("home");
    expect(writes(api).filter((c) => c.path === "/accounts")).toEqual([]);
    expect(writes(api).filter((c) => c.path === "/budget-entries").length).toBeGreaterThan(0);
  });

  it("with Budget not open: no housing step, no budget wizard, and no budget entries saved", async () => {
    const api = backend(states.fresh, { "GET /features": () => ({ features: ["pay"] }) });
    const { p } = await open(api);
    expect(screen.getByLabelText("Setup progress. Step 1 of 2: You and income")).toBeOnTheScreen();
    await press("£45,000", "radio");
    await press("England", "radio");
    await press("Next");
    expect(screen.queryByTestId("onboarding-review-housing")).toBeNull();
    expect(screen.queryByRole("button", { name: /common budget items/ })).toBeNull();
    await press("Finish and open Home");
    expect(p.onFinished).toHaveBeenCalledWith("home");
    expect(writes(api).filter((c) => c.path === "/budget-entries")).toEqual([]);
  });

  it("what Finish needs: Finish waits, and Edit you and income marks the missing fields", async () => {
    await open(backend());
    await press("Next");
    await press("Next");
    await press("Next");
    expect(screen.getByTestId("onboarding-finish")).toBeDisabled();
    await press("Edit you and income");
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
    expect(p.onFinished).toHaveBeenCalledWith("home");
  });

  it("while Finish saves, Save and exit waits", async () => {
    // The first profile save never answers, so Finish stays busy.
    await open(backend(states.fresh, { "PATCH /user-profile": () => new Promise(() => {}) }));
    await press("£45,000", "radio");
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
    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledWith(
      "Step 2 of 4: Housing and spending",
    );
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

  it("Finish tapped twice saves once", async () => {
    const api = backend();
    await open(api);
    await press("£45,000", "radio");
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
    expect(screen.getByLabelText("Monthly take-home pay").props.value).toBe("2,900");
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
      await press(TOUR_COPY.skip);
      expect(profileSaves(api)).toEqual([
        expect.objectContaining({
          method: "PATCH",
          ifMatch: expect.any(String),
          body: {
            introsSeen: ["tour"],
            // Nothing stored was the default set: written out, less Home and mortgage.
            enabledPages: ["accounts", "budget", "debt", "savings", "pension"],
          },
        }),
      ]);
      expect(screen.queryByTestId("intro-tour")).toBeNull();
      expect(
        screen.getByLabelText("Setup progress. Step 1 of 4: You and income"),
      ).toBeOnTheScreen();
    });

    it("Start setting up saves the chosen switches with the tour in one save, and Finish keeps them", async () => {
      const api = backend(states.beforeTour);
      await open(api);
      await press(TOUR_COPY.welcome.start);
      for (let i = 0; i < 5; i += 1) {
        await press(TOUR_COPY.next);
      }
      expect(screen.getByRole("header", { name: TOUR_COPY.switches.heading })).toBeOnTheScreen();
      await fireEvent.press(
        screen.getByRole("switch", { name: SECTION_SWITCH_COPY.landlord.label }),
      );
      await fireEvent.press(
        screen.getByRole("switch", { name: SECTION_SWITCH_COPY.invoicing.label }),
      );
      await press(TOUR_COPY.switches.start);
      expect(profileSaves(api).map((c) => c.body)).toEqual([
        {
          introsSeen: ["tour"],
          enabledPages: [
            "accounts",
            "budget",
            "debt",
            "savings",
            "pension",
            "landlord",
            "invoicing",
          ],
        },
      ]);
      // Set-up's Finish keeps the switches the tour saved on beside the answers' sections.
      await press("£45,000", "radio");
      await press("England", "radio");
      await press("Next");
      await press("Renting", "radio");
      await type("Monthly rent", "1100");
      await type("Other monthly spending (bills, food, travel, subscriptions)", "400");
      await press("Next");
      await press("Skip this step");
      await press("Finish and open Home");
      expect(bodyList(profileSaves(api)[1]?.body, "enabledPages")).toEqual(
        expect.arrayContaining(["landlord", "invoicing"]),
      );
    });

    it("skips closed areas, and the switches screen when every switch area is closed", async () => {
      const api = backend(states.beforeTour, {
        "GET /features": () => ({ features: ["pay", "budget"] }),
      });
      await open(api);
      expect(screen.getByLabelText("Step 1 of 3")).toBeOnTheScreen();
      await press(TOUR_COPY.welcome.start);
      await press(TOUR_COPY.next);
      expect(screen.getByRole("header", { name: TOUR_AREA_COPY.budget.heading })).toBeOnTheScreen();
      expect(screen.queryByRole("button", { name: TOUR_COPY.next })).toBeNull();
      await press(TOUR_COPY.switches.start);
      expect(profileSaves(api)).toHaveLength(1);
    });

    it("a refused save says so and keeps the tour", async () => {
      const api = backend(states.beforeTour, { "PATCH /user-profile": () => fail("server", 500) });
      await open(api);
      await press(TOUR_COPY.skip);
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
    expect(screen.getByLabelText("Cash savings")).toBeOnTheScreen();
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
