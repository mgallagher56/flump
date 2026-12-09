import { fireEvent, render, screen } from "@testing-library/react-native";
import { Keyboard } from "react-native";
import { WholeNumberInput } from "../components/WholeNumberInput/WholeNumberInput";
import { ThemeProvider } from "../theme/ThemeProvider/ThemeProvider";

// The raw input is for src/components; here it is only spied on, as the field's own tests do.
const { TextInput } = jest.requireActual<typeof import("react-native")>("react-native");

/** Mounts a field that uses the hook, then taps its unit with the focus calls recorded in order. */
const tapUnit = async (keyboardOpen: boolean) => {
  const calls: Array<string> = [];
  jest.spyOn(TextInput.prototype, "isFocused").mockReturnValue(true);
  jest.spyOn(TextInput.prototype, "blur").mockImplementation(() => void calls.push("blur"));
  jest.spyOn(TextInput.prototype, "focus").mockImplementation(() => void calls.push("focus"));
  jest.spyOn(Keyboard, "isVisible").mockReturnValue(keyboardOpen);
  await render(
    <ThemeProvider scheme="light">
      <WholeNumberInput
        value={null}
        onValueChange={jest.fn()}
        accessibilityLabel="Years left"
        suffix="years"
      />
    </ThemeProvider>,
  );
  await fireEvent(screen.getByText("years", { includeHiddenElements: true }), "responderRelease");
  return calls;
};

describe("useFocusOnTap", () => {
  afterEach(() => jest.restoreAllMocks());

  it("blurs then focuses a focused field whose keyboard is closed", async () => {
    expect(await tapUnit(false)).toEqual(["blur", "focus"]);
  });

  it("only focuses while the keyboard is open", async () => {
    expect(await tapUnit(true)).toEqual(["focus"]);
  });
});
