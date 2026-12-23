import { SECTION_SWITCH_COPY, TOUR_AREA_COPY, TOUR_COPY, tourAreaCopy } from "@flump/copy/intro";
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
  it("is the welcome, each open area in order, then the switches while any is open", () => {
    expect(tourScreens(["pay", "debt"], ["tax"]).map((s) => s.kind)).toEqual([
      "welcome",
      "area",
      "area",
      "switches",
    ]);
    expect(tourScreens(["pay"], []).map((s) => s.kind)).toEqual(["welcome", "area"]);
  });
});

describe("IntroTour", () => {
  it("opens on the welcome, counting every screen, with Skip and no Back", async () => {
    await draw(introTourStates.welcome);
    expect(heading()).toBe(TOUR_COPY.welcome.heading);
    expect(counter()).toBe("Step 1 of 7");
    expect(screen.getByText(TOUR_COPY.areaCount(5))).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: TOUR_COPY.skip })).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: TOUR_COPY.back })).toBeNull();
    expect(screen.getByRole("button", { name: TOUR_COPY.welcome.start })).toBeOnTheScreen();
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

  it("walks each area with its picture and points, Back returning, and moves focus to each heading", async () => {
    const focus = jest.spyOn(AccessibilityInfo, "setAccessibilityFocus").mockImplementation();
    const events = jest.spyOn(AccessibilityInfo, "sendAccessibilityEvent").mockImplementation();
    const user = await draw(introTourStates.welcome);
    await user.press(screen.getByRole("button", { name: TOUR_COPY.welcome.start }));
    expect(heading()).toBe(TOUR_AREA_COPY.pay.heading);
    expect(counter()).toBe("Step 2 of 7");
    expect(screen.getByText(TOUR_AREA_COPY.pay.tip)).toBeOnTheScreen();
    expect(screen.getByText(TOUR_AREA_COPY.pay.points[1])).toBeOnTheScreen();
    expect(focus.mock.calls.length + events.mock.calls.length).toBe(1);
    await user.press(screen.getByRole("button", { name: TOUR_COPY.next }));
    expect(heading()).toBe(TOUR_AREA_COPY.budget.heading);
    await user.press(screen.getByRole("button", { name: TOUR_COPY.back }));
    expect(heading()).toBe(TOUR_AREA_COPY.pay.heading);
  });

  it("skips closed areas and counts only the screens shown", async () => {
    const user = await draw(introTourStates.someClosed);
    expect(counter()).toBe("Step 1 of 5");
    expect(screen.getByText(TOUR_COPY.areaCount(3))).toBeOnTheScreen();
    await user.press(screen.getByRole("button", { name: TOUR_COPY.welcome.start }));
    await user.press(screen.getByRole("button", { name: TOUR_COPY.next }));
    expect(heading()).toBe(TOUR_AREA_COPY.savings.heading);
  });

  it("Skip the intro calls Skip on every screen but the last", async () => {
    const onSkip = jest.fn();
    const user = await draw({ ...introTourStates.pay, onSkip });
    await user.press(screen.getByRole("button", { name: TOUR_COPY.skip }));
    expect(onSkip).toHaveBeenCalledTimes(1);
    await draw({ ...introTourStates.switches, onSkip });
    expect(screen.queryByRole("button", { name: TOUR_COPY.skip })).toBeNull();
  });

  it("starts with every switch off and saves each offered switch as chosen", async () => {
    const onStart = jest.fn();
    const user = await draw({ ...introTourStates.switches, onStart });
    expect(heading()).toBe(TOUR_COPY.switches.heading);
    for (const node of screen.getAllByRole("switch")) {
      expect(node.props.accessibilityState.checked).toBe(false);
    }
    await user.press(screen.getByRole("switch", { name: SECTION_SWITCH_COPY.landlord.label }));
    await user.press(screen.getByRole("switch", { name: SECTION_SWITCH_COPY.tax.label }));
    await user.press(screen.getByRole("switch", { name: SECTION_SWITCH_COPY.tax.label }));
    await user.press(screen.getByRole("button", { name: TOUR_COPY.switches.start }));
    expect(onStart).toHaveBeenCalledWith({
      tax: false,
      mortgage: false,
      landlord: true,
      invoicing: false,
    });
  });

  it("with every switch area closed, Start setting up ends the last area screen", async () => {
    const onStart = jest.fn();
    const user = await draw({ ...introTourStates.noSwitches, onStart });
    expect(counter()).toBe("Step 3 of 3");
    expect(screen.queryByRole("switch")).toBeNull();
    await user.press(screen.getByRole("button", { name: TOUR_COPY.switches.start }));
    expect(onStart).toHaveBeenCalledWith({});
  });

  it("while saving, waits on Start and holds Back and the switches; a failure says so", async () => {
    const onStart = jest.fn();
    const user = await draw({ ...introTourStates.saving, onStart });
    const start = screen.getByRole("button", { name: TOUR_COPY.switches.start });
    expect(start.props.accessibilityState).toMatchObject({ busy: true });
    await user.press(start);
    expect(onStart).not.toHaveBeenCalled();
    expect(
      screen.getByRole("button", { name: TOUR_COPY.back }).props.accessibilityState,
    ).toMatchObject({ disabled: true });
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
          <IntroTour {...introTourStates.welcome} />
        </CountryContext.Provider>
      </ThemeProvider>,
    );
    const u = userEvent.setup();
    await u.press(screen.getByRole("button", { name: TOUR_COPY.welcome.start }));
    for (const area of introTourStates.welcome.areas) {
      expect(heading()).toBe(tourAreaCopy(area, false).heading);
      expect(screen.queryByText(/National Insurance|\bISA|\bUK\b/)).toBeNull();
      await u.press(screen.getByRole("button", { name: TOUR_COPY.next }));
    }
  });
});
