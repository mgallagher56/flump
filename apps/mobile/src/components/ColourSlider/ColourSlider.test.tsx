import { fireEvent, render, screen } from "@testing-library/react-native";
import { HoldScrollContext } from "../../theme/holdScroll";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { ColourSlider } from "./ColourSlider";
import { colourSliderStates } from "./ColourSlider.states";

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
  await fireEvent(slider, "layout", { nativeEvent: { layout: { width: 300 } } });
  return { hold, onChange, slider };
};
const at = (locationX: number, locationY = 20) => ({
  nativeEvent: { locationX, locationY, pageX: locationX, pageY: locationY },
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

  it("can be found by a finger exploring with TalkBack, and its parts take no touches", async () => {
    const { slider } = await show();
    // Android drops the finger's hover for a view whose touches stop at its box.
    expect(slider.props.pointerEvents ?? "auto").toBe("auto");
    expect(slider.children).toHaveLength(2);
    for (const part of slider.children) {
      expect(part).toHaveProperty("props.pointerEvents", "none");
    }
  });
});
