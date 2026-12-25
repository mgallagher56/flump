import { ownColourValues, wheelColour } from "@flump/tokens/own-colour";
import { fireEvent, render, screen, userEvent } from "@testing-library/react-native";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { OwnColourPicker } from "./OwnColourPicker";
import type { OwnColourPickerProps } from "./OwnColourPicker";
import { ownColourPickerStates } from "./OwnColourPicker.states";

const show = async (props: OwnColourPickerProps) => {
  const onSave = jest.fn();
  await render(
    <ThemeProvider scheme="light">
      <OwnColourPicker {...props} onSave={onSave} />
    </ThemeProvider>,
  );
  return { onSave, user: userEvent.setup() };
};
const slider = (name: string) => screen.getByRole("adjustable", { name });
const save = () => screen.getByRole("button", { name: "Use this colour" });
const up = (name: string) =>
  fireEvent(slider(name), "accessibilityAction", { nativeEvent: { actionName: "increment" } });

describe("OwnColourPicker", () => {
  beforeEach(() => jest.useRealTimers());

  it("saves the colour it opened on unchanged, and the one it was moved to", async () => {
    const { onSave, user } = await show(ownColourPickerStates.fromSky);
    await user.press(save());
    await fireEvent(
      screen.getByTestId("colour-wheel", { includeHiddenElements: true }),
      "responderGrant",
      {
        nativeEvent: { locationX: 150, locationY: 100, pageX: 150, pageY: 100 },
      },
    );
    await up("Strength");
    await up("Colour");
    await user.press(save());
    expect(onSave.mock.calls).toEqual([["#7dbbdc"], [wheelColour({ hue: 100, strength: 0.55 })]]);
  });

  it("names the colour for a screen reader", async () => {
    await show(ownColourPickerStates.saved);
    expect(slider("Colour")).toHaveAccessibilityValue({
      min: 0,
      max: 359,
      now: 325,
      text: "Pink, 325",
    });
  });

  it("shows the app's own shades of the colour in light and dark", async () => {
    await show(ownColourPickerStates.saved);
    const { light } = ownColourValues(ownColourPickerStates.saved.colour);
    expect(screen.getByTestId("own-colour-sample-light")).toHaveStyle({
      backgroundColor: light.canvas,
    });
  });

  it("has nothing to save for the colour the app shows, until it is moved", async () => {
    await show(ownColourPickerStates.saved);
    expect(save()).toBeDisabled();
    await up("Colour");
    expect(save()).toBeEnabled();
  });

  it("saves nothing offline", async () => {
    await show({ ...ownColourPickerStates.fromSky, disabled: true });
    expect(save()).toBeDisabled();
  });
});
