import { SETUP_PICK_KEYS } from "@flump/api-contract";
import { TOUR_AREA_COPY, TOUR_COPY, tourAreaCopy } from "@flump/copy/intro";
import { SETUP_PICK_LABELS, SETUP_QUESTION } from "@flump/copy/onboarding";
import { radii } from "@flump/tokens/native";
import { render, screen, userEvent } from "@testing-library/react-native";
import { AccessibilityInfo } from "react-native";
import { CountryContext } from "../../country/ukRules";
import { stringProp } from "../../testing/hostTree";
import { viewStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { IntroTour, tourScreens } from "./IntroTour";
import { introTourStates } from "./IntroTour.states";

type Props = Parameters<typeof IntroTour>[0];

async function draw(props: Props) {
  await render(
    <ThemeProvider scheme="light">
      <IntroTour {...props} />
    </ThemeProvider>,
  );
  return userEvent.setup();
}

const heading = () => stringProp(screen.getByRole("header"), "children");
const counter = () => stringProp(screen.getByTestId("intro-tour-counter"), "accessibilityLabel");

afterEach(() => jest.restoreAllMocks());

describe("tourScreens", () => {
  it("is the welcome, the question while it has answers, then the areas", () => {
    expect(tourScreens(["debt"], ["budget", "debt"]).map((s) => s.kind)).toEqual([
      "welcome",
      "question",
      "area",
      "area",
    ]);
    expect(tourScreens([], ["budget"]).map((s) => s.kind)).toEqual(["welcome", "area"]);
  });
});

const button = (name: string) => screen.getByRole("button", { name });
const pick = (key: keyof typeof SETUP_PICK_LABELS) =>
  screen.getByRole("checkbox", { name: SETUP_PICK_LABELS[key] });

describe("IntroTour", () => {
  it("opens on the welcome, counting every screen, with Skip and no Back", async () => {
    await draw(introTourStates.welcome);
    expect(heading()).toBe(TOUR_COPY.welcome.heading);
    expect(counter()).toBe("Step 1 of 3");
    expect(button(SETUP_QUESTION.skip)).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: TOUR_COPY.back })).toBeNull();
  });

  it.each([
    [1.4, radii.full],
    [1.5, radii.xl],
  ])("at %s times text the welcome's chips have corners of %s", async (scale, radius) => {
    await render(
      <ThemeProvider scheme="light" textScale={scale}>
        <IntroTour {...introTourStates.welcome} />
      </ThemeProvider>,
    );
    for (const chip of screen.getAllByTestId("intro-tour-chip")) {
      expect(viewStyle(chip.props.style).borderRadius).toBe(radius);
    }
  });

  it("asks what to help with, nothing ticked, and says which pages everyone has", async () => {
    const user = await draw(introTourStates.welcome);
    await user.press(button(TOUR_COPY.welcome.begin));
    expect(heading()).toBe(SETUP_QUESTION.heading);
    const boxes = screen.getAllByRole("checkbox");
    expect(boxes).toHaveLength(SETUP_PICK_KEYS.length);
    for (const box of boxes) {
      expect(box.props.accessibilityState.checked).toBe(false);
    }
    expect(
      screen.getByText("You always have the Income, Budget, Savings and Accounts pages too."),
    ).toBeOnTheScreen();
  });

  it("shows Budget, then the areas picked, and saves the picks at the end", async () => {
    const focus = jest.spyOn(AccessibilityInfo, "setAccessibilityFocus").mockImplementation();
    const events = jest.spyOn(AccessibilityInfo, "sendAccessibilityEvent").mockImplementation();
    const onFinish = jest.fn();
    const user = await draw({ ...introTourStates.question, onFinish });
    await user.press(pick("pension"));
    await user.press(pick("debt"));
    await user.press(pick("mortgage"));
    await user.press(pick("mortgage"));
    expect(counter()).toBe("Step 2 of 5");
    focus.mockClear();
    events.mockClear();
    await user.press(button(TOUR_COPY.next));
    expect(heading()).toBe(TOUR_AREA_COPY.budget.heading);
    expect(screen.getByText(TOUR_AREA_COPY.budget.tip)).toBeOnTheScreen();
    expect(focus.mock.calls.length + events.mock.calls.length).toBe(1);
    await user.press(button(TOUR_COPY.next));
    expect(heading()).toBe(TOUR_AREA_COPY.debt.heading);
    await user.press(button(TOUR_COPY.back));
    expect(heading()).toBe(TOUR_AREA_COPY.budget.heading);
    await user.press(button(TOUR_COPY.next));
    await user.press(button(TOUR_COPY.next));
    expect(heading()).toBe(TOUR_AREA_COPY.savings.heading);
    expect(screen.queryByRole("button", { name: SETUP_QUESTION.skip })).toBeNull();
    await user.press(button(TOUR_COPY.start));
    expect(onFinish).toHaveBeenCalledWith(["pension", "debt"], []);
  });

  it("Skip saves whatever is picked by then", async () => {
    const onFinish = jest.fn();
    const user = await draw({ ...introTourStates.picked, onFinish });
    await user.press(button(SETUP_QUESTION.skip));
    expect(onFinish).toHaveBeenCalledWith(["debt", "pension"], ["debt", "pension"]);
  });

  it("offers the way straight in only while Group expenses is the one pick", async () => {
    const onGoStraightTo = jest.fn();
    const user = await draw({ ...introTourStates.question, onGoStraightTo });
    expect(screen.queryByTestId("setup-straight-in")).toBeNull();
    await user.press(pick("splitCosts"));
    await user.press(button("Go straight to Group expenses"));
    expect(onGoStraightTo).toHaveBeenCalledWith("splitCosts", ["splitCosts"], []);
    expect(button(SETUP_QUESTION.figuresFirst)).toBeOnTheScreen();
    await user.press(pick("debt"));
    expect(screen.queryByTestId("setup-straight-in")).toBeNull();
    expect(button(TOUR_COPY.next)).toBeOnTheScreen();
  });

  it("with nothing to pick, goes from the welcome to Budget", async () => {
    const onFinish = jest.fn();
    const user = await draw({ ...introTourStates.noQuestion, initialScreen: 0, onFinish });
    expect(counter()).toBe("Step 1 of 2");
    await user.press(button(TOUR_COPY.welcome.begin));
    expect(heading()).toBe(TOUR_AREA_COPY.budget.heading);
    await user.press(button(TOUR_COPY.start));
    expect(onFinish).toHaveBeenCalledWith([], []);
  });

  it("while saving, waits on Start and holds Back; a failure says so", async () => {
    const onFinish = jest.fn();
    const user = await draw({ ...introTourStates.saving, onFinish });
    const start = button(TOUR_COPY.start);
    expect(start.props.accessibilityState).toMatchObject({ busy: true });
    await user.press(start);
    expect(onFinish).not.toHaveBeenCalled();
    expect(button(TOUR_COPY.back).props.accessibilityState).toMatchObject({ disabled: true });
    await draw(introTourStates.failed);
    expect(screen.getByTestId("intro-tour-error")).toHaveTextContent(
      "We could not save that change. Nothing has changed. Try again.",
    );
  });

  it.each(Object.entries(introTourStates))("%s holds at 200%% text", async (_name, props) => {
    await expectHoldsAtDoubleText(<IntroTour {...props} />);
  });
});

describe("IntroTour outside the UK", () => {
  it("words each area without UK tax or ISAs", async () => {
    await render(
      <ThemeProvider scheme="light">
        <CountryContext.Provider value="IE">
          <IntroTour {...introTourStates.budget} />
        </CountryContext.Provider>
      </ThemeProvider>,
    );
    const u = userEvent.setup();
    for (const area of ["budget", "debt", "savings"] as const) {
      expect(heading()).toBe(tourAreaCopy(area, false).heading);
      expect(screen.queryByText(/National Insurance|\bISA|\bUK\b/)).toBeNull();
      const next = screen.queryByRole("button", { name: TOUR_COPY.next });
      if (next) {
        await u.press(next);
      }
    }
  });
});
