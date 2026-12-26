import { fireEvent, render, screen } from "@testing-library/react-native";
import { HoldScrollContext } from "../../theme/holdScroll";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { ColourWheel } from "./ColourWheel";
import { colourWheelStates } from "./ColourWheel.states";

const HIDDEN = { includeHiddenElements: true } as const;

const hold = jest.fn();

const show = async () => {
  hold.mockClear();
  const onChange = jest.fn();
  await render(
    <ThemeProvider scheme="light">
      <HoldScrollContext.Provider value={hold}>
        <ColourWheel {...colourWheelStates.orchid} size={200} onChange={onChange} />
      </HoldScrollContext.Provider>
    </ThemeProvider>,
  );
  return onChange;
};
const wheel = () => screen.getByTestId("colour-wheel", HIDDEN);
/** A finger on the wheel, whose top left is at 50, 300 on the page. */
const at = (locationX: number, locationY: number) => ({
  nativeEvent: { locationX, locationY, pageX: locationX + 50, pageY: locationY + 300 },
});

describe("ColourWheel", () => {
  it.each([
    [100, 50, { hue: 0, strength: 0.5 }],
    [150, 100, { hue: 90, strength: 0.5 }],
    [100, 200, { hue: 180, strength: 1 }],
    [25, 100, { hue: 270, strength: 0.75 }],
  ])("picks the colour under a press at %s, %s", async (x, y, point) => {
    const onChange = await show();
    await fireEvent(wheel(), "responderGrant", at(x, y));
    expect(onChange).toHaveBeenCalledWith(point);
  });

  it("follows the finger by its place on the page, and stops at the rim", async () => {
    const onChange = await show();
    await fireEvent(wheel(), "responderGrant", at(150, 100));
    // Off the wheel, a phone may give the place in another view.
    await fireEvent(wheel(), "responderMove", {
      nativeEvent: { locationX: 3, locationY: 3, pageX: 150, pageY: 700 },
    });
    expect(onChange).toHaveBeenLastCalledWith({ hue: 180, strength: 1 });
  });

  it("holds the page still from the first touch until the finger lifts", async () => {
    await show();
    await fireEvent(wheel(), "responderGrant", at(100, 100));
    await fireEvent(wheel(), "responderMove", at(100, 160));
    expect(hold.mock.calls).toEqual([[true]]);
    await fireEvent(wheel(), "responderRelease", at(100, 160));
    expect(hold.mock.calls).toEqual([[true], [false]]);
  });

  it("lets the page go when the wheel closes under the finger", async () => {
    await show();
    await fireEvent(wheel(), "responderGrant", at(100, 100));
    await screen.unmount();
    expect(hold).toHaveBeenLastCalledWith(false);
  });

  it("puts the mark where the colour is", async () => {
    await show();
    const angle = (325 * Math.PI) / 180;
    expect(screen.getByTestId("colour-wheel-mark", HIDDEN)).toHaveStyle({
      left: 100 + 70 * Math.sin(angle),
      top: 100 - 70 * Math.cos(angle),
    });
  });
});
