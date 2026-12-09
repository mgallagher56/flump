import { render, screen, userEvent } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { PauseMotionButton } from "./PauseMotionButton";
import { pauseMotionButtonStates } from "./PauseMotionButton.states";

const HIDDEN = { includeHiddenElements: true } as const;

describe("PauseMotionButton", () => {
  beforeEach(() => jest.useRealTimers());

  it.each([
    [false, "pause-motion-pause", true],
    [true, "pause-motion-play", false],
  ] as const)(
    "paused %p: named Pause motion with its state, shows %s, and turns the choice to %p",
    async (paused, glyph, next) => {
      const onChange = jest.fn();
      await render(
        <ThemeProvider scheme="light">
          <PauseMotionButton paused={paused} onChange={onChange} />
        </ThemeProvider>,
      );
      const button = screen.getByRole("togglebutton", { name: "Pause motion" });
      expect(button.props.accessibilityState).toMatchObject({ checked: paused });
      expect(StyleSheet.flatten(button.props.style)).toMatchObject({ minHeight: 48, minWidth: 48 });
      expect(screen.getByTestId(glyph, HIDDEN)).toBeOnTheScreen();
      await userEvent.setup().press(button);
      expect(onChange.mock.calls).toEqual([[next]]);
    },
  );

  it("is pressed in on the mint fill while paused, and plain while the orbs move", async () => {
    await render(
      <ThemeProvider scheme="light">
        <PauseMotionButton {...pauseMotionButtonStates.paused} />
      </ThemeProvider>,
    );
    const on = StyleSheet.flatten(screen.getByRole("togglebutton").props.style);
    await render(
      <ThemeProvider scheme="light">
        <PauseMotionButton {...pauseMotionButtonStates.moving} />
      </ThemeProvider>,
    );
    const off = StyleSheet.flatten(screen.getByRole("togglebutton").props.style);
    expect(on.backgroundColor).toBeDefined();
    expect(off.backgroundColor).toBeUndefined();
  });

  it.each([
    [1.5, 36],
    [2, 48],
    [3, 48],
  ])("at %px text the glyph is %p points, as the header's other icons", async (scale, side) => {
    await render(
      <ThemeProvider scheme="light" textScale={scale}>
        <PauseMotionButton {...pauseMotionButtonStates.moving} />
      </ThemeProvider>,
    );
    expect(
      StyleSheet.flatten(screen.getByTestId("pause-motion-pause", HIDDEN).props.style),
    ).toMatchObject({ width: side, height: side });
  });
});
