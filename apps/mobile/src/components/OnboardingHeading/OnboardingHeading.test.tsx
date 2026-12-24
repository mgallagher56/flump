import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { Dimensions, Keyboard } from "react-native";
import { textStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { OnboardingHeading } from "./OnboardingHeading";
import { onboardingHeadingStates as states } from "./OnboardingHeading.states";
import { headingOrbs } from "./OnboardingHeading.styles";

const STEPS = ["income", "housing", "savings", "review"] as const;

const show = () =>
  render(
    <ThemeProvider scheme="light">
      <OnboardingHeading {...states.income} />
    </ThemeProvider>,
  );
const laidOut = (height: number, width = 358) =>
  fireEvent(screen.getByTestId("onboarding-heading"), "layout", {
    nativeEvent: { layout: { x: 0, y: 0, width, height } },
  });

const held = () => textStyle(screen.getByTestId("onboarding-heading").props.style);
const AT = { screenX: 0, screenY: 900, width: 597, height: 336 };
const OPENED = { duration: 0, easing: "keyboard", endCoordinates: AT } as const;

describe("OnboardingHeading", () => {
  afterEach(() => jest.restoreAllMocks());

  it("names the step as a heading, with its line", async () => {
    await show();
    expect(screen.getByRole("header", { name: "Income" })).toBeOnTheScreen();
    expect(screen.getByText(states.income.description)).toBeOnTheScreen();
  });

  it.each(STEPS)("%s: large orbs stay over the words and on the page", (step) => {
    const room = { width: 565, height: 408 };
    for (const { size, x, y } of headingOrbs(step, room, 110)) {
      expect(y - size / 2).toBeGreaterThanOrEqual(0);
      expect(y + size / 2).toBeLessThanOrEqual(room.height - 110);
      expect(x - size / 2).toBeGreaterThanOrEqual(0);
      expect(x + size / 2).toBeLessThanOrEqual(room.width);
    }
  });

  it.each(STEPS)("%s: small orbs stay in the room beside the words", (step) => {
    for (const { size, x } of headingOrbs(step, { width: 358, height: 150 }, 130)) {
      expect(x - size / 2).toBeGreaterThanOrEqual(358 - 112);
    }
  });

  it("a middling room, as over the review, has its orbs over the words too", () => {
    const orbs = headingOrbs("review", { width: 565, height: 250 }, 70);
    expect(Math.min(...orbs.map(({ x }) => x))).toBeLessThan(565 / 2);
    expect(Math.max(...orbs.map(({ size, y }) => y + size / 2))).toBeLessThanOrEqual(180);
  });

  it.each([
    [160 + 80, "flex-end"],
    [160 + 79, undefined],
    [80, undefined],
  ])("with %i points for words 80 high, the words sit at %s", async (height, place) => {
    await show();
    await fireEvent(screen.getByTestId("onboarding-heading-words"), "layout", {
      nativeEvent: { layout: { x: 0, y: 0, width: 358, height: 80 } },
    });
    await laidOut(height);
    expect(held().justifyContent).toBe(place);
  });

  it("holds its height while the keyboard is open", async () => {
    jest
      .spyOn(Dimensions, "get")
      .mockReturnValue({ width: 597, height: 1330, scale: 2, fontScale: 1 });
    const listening = jest.spyOn(Keyboard, "addListener");
    await show();
    await laidOut(400);
    expect(held()).not.toHaveProperty("minHeight");
    await act(async () => {
      for (const [name, listener] of listening.mock.calls) {
        if (name.endsWith("Show")) {
          listener(OPENED);
        }
      }
    });
    expect(held()).toHaveProperty("minHeight", 400);
  });

  it.each(Object.entries(states))("%s holds at 200%% text", async (_name, props) => {
    await expectHoldsAtDoubleText(<OnboardingHeading {...props} />);
  });
});
