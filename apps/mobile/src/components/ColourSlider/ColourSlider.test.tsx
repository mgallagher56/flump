import { fireEvent, render, screen } from "@testing-library/react-native";
import { HoldScrollContext } from "../../theme/holdScroll";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { ColourSlider } from "./ColourSlider";
import { colourSliderStates } from "./ColourSlider.states";
import { THUMB } from "./ColourSlider.styles";

const show = async (value = 70) => {
  const onChange = jest.fn();
  const hold = jest.fn();
  await render(
    <ThemeProvider scheme="light">
      <HoldScrollContext.Provider value={hold}>
        <ColourSlider {...colourSliderStates.strength} value={value} onChange={onChange} />
      </HoldScrollContext.Provider>
    </ThemeProvider>,
  );
  const slider = screen.getByRole("adjustable", { name: "Strength" });
  await fireEvent(slider, "layout", { nativeEvent: { layout: { width: 300 + THUMB } } });
  return { hold, onChange, slider };
};
/** A finger along the slider, from where the thumb's middle sits at 0. */
const at = (along: number, y = 20) => ({
  nativeEvent: { locationX: along + THUMB / 2, locationY: y, pageX: along, pageY: y },
});

describe("ColourSlider", () => {
  it("follows a sideways drag, stops at each end, and holds the page still", async () => {
    const { hold, onChange, slider } = await show();
    await fireEvent(slider, "responderGrant", at(150));
    expect(onChange).not.toHaveBeenCalled();
    await fireEvent(slider, "responderMove", at(180));
    await fireEvent(slider, "responderMove", at(900));
    await fireEvent(slider, "responderMove", at(-40));
    await fireEvent(slider, "responderRelease", at(-40));
    expect(onChange.mock.calls).toEqual([[60], [100], [0]]);
    expect(hold.mock.calls).toEqual([[true], [false]]);
  });

  it("takes the value under a tap once the finger lifts", async () => {
    const { onChange, slider } = await show();
    await fireEvent(slider, "responderGrant", at(150));
    await fireEvent(slider, "responderRelease", at(150));
    expect(onChange.mock.calls).toEqual([[50]]);
  });

  it("leaves a scroll that starts on it to the page", async () => {
    const { hold, onChange, slider } = await show();
    await fireEvent(slider, "responderGrant", at(150));
    await fireEvent(slider, "responderMove", at(152, 60));
    await fireEvent(slider, "responderTerminate", at(152, 60));
    expect(onChange).not.toHaveBeenCalled();
    expect(hold).not.toHaveBeenCalled();
  });

  it("moves a step for a screen reader's swipe, and says the value", async () => {
    const { onChange, slider } = await show(98);
    expect(slider).toHaveAccessibilityValue({ min: 0, max: 100, now: 98, text: "70%" });
    const swipe = (actionName: string) =>
      fireEvent(slider, "accessibilityAction", { nativeEvent: { actionName } });
    await swipe("increment");
    await swipe("decrement");
    expect(onChange.mock.calls).toEqual([[100], [93]]);
  });

  it("is an empty box over its drawing, so TalkBack finds it under a finger", async () => {
    const { slider } = await show();
    expect(slider).toBeEmptyElement();
    expect(slider.props.pointerEvents ?? "auto").toBe("auto");
    const [drawing, over] = slider.parent?.children ?? [];
    expect(drawing).toHaveProperty("props.pointerEvents", "none");
    expect(over).toBe(slider);
  });
});
