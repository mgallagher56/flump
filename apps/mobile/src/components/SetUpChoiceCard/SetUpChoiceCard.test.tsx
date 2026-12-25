import { fireEvent, render, screen } from "@testing-library/react-native";
import type { ComponentProps } from "react";
import { AccessibilityInfo, Dimensions } from "react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { SetUpChoiceCard } from "./SetUpChoiceCard";
import { setUpChoiceCardStates as states } from "./SetUpChoiceCard.states";

const show = (props: ComponentProps<typeof SetUpChoiceCard>) =>
  render(
    <ThemeProvider scheme="light">
      <SetUpChoiceCard {...props} />
    </ThemeProvider>,
  );

const orbs = () => screen.queryByTestId("set-up-choice-orbs", { includeHiddenElements: true });

describe("SetUpChoiceCard", () => {
  beforeEach(() => {
    jest.spyOn(AccessibilityInfo, "isDarkerSystemColorsEnabled").mockResolvedValue(false);
    jest
      .spyOn(Dimensions, "get")
      .mockReturnValue({ width: 390, height: 844, scale: 3, fontScale: 1 });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("is one button that says the whole choice, with no price", async () => {
    const onPress = jest.fn();
    await show({ ...states.file, onPress });
    const card = screen.getByRole("button", { name: /^Bring my figures with an AI app\. Needs/ });
    expect(card.props.accessibilityLabel).not.toContain("£");
    await fireEvent.press(card);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("draws its picture to the room it has", async () => {
    await show(states.questions);
    const stage = await screen.findByTestId("set-up-choice-stage");
    expect(orbs()).toBeNull();
    await fireEvent(stage, "layout", {
      nativeEvent: { layout: { x: 0, y: 0, width: 340, height: 180 } },
    });
    expect(orbs()).not.toBeNull();
  });

  it("holds at 200% text", async () => {
    await expectHoldsAtDoubleText(<SetUpChoiceCard {...states.file} />);
  });
});
