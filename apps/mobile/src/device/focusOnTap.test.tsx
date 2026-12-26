import { fireEvent, render, screen } from "@testing-library/react-native";
import { AppState, Keyboard } from "react-native";
import type { KeyboardEvent } from "react-native";
import { CurrencyInput } from "../components/CurrencyInput/CurrencyInput";
import { PercentInput } from "../components/PercentInput/PercentInput";
import { PinField } from "../components/PinField/PinField";
import { TextField } from "../components/TextField/TextField";
import { WholeNumberInput } from "../components/WholeNumberInput/WholeNumberInput";
import { onPlatform } from "../testing/platformOs";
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

const LineOfText = ({
  accessibilityLabel,
  testID,
}: {
  accessibilityLabel: string;
  testID?: string;
}) => (
  <TextField
    value="Rowe"
    onChangeText={jest.fn()}
    accessibilityLabel={accessibilityLabel}
    testID={testID}
  />
);

/** What Android sends as its keyboard closes. */
const CLOSED: KeyboardEvent = {
  duration: 0,
  easing: "keyboard",
  endCoordinates: { height: 0, screenX: 0, screenY: 800, width: 400 },
};

/** Closes the keyboard over each number field, after `before`, and counts the blurs. */
const closeKeyboard = async (
  Field: typeof CurrencyInput | typeof PercentInput | typeof WholeNumberInput | typeof LineOfText,
  before: ReadonlyArray<"focus" | "blur">,
) => {
  const listeners = new Set<(e: KeyboardEvent) => void>();
  jest.spyOn(Keyboard, "addListener").mockImplementation((name, fn) => {
    if (name === "keyboardDidHide") {
      listeners.add(fn);
    }
    return { remove: () => void listeners.delete(fn) };
  });
  const blur = jest.spyOn(TextInput.prototype, "blur").mockImplementation(() => {});
  blur.mockClear();
  await render(
    <ThemeProvider scheme="light">
      <Field value={99} onValueChange={jest.fn()} accessibilityLabel="Figure" testID="field" />
    </ThemeProvider>,
  );
  for (const event of before) {
    await fireEvent(screen.getByTestId("field"), event);
  }
  for (const listener of listeners) {
    listener(CLOSED);
  }
  return blur.mock.calls.length;
};

describe("useBlurWhenKeyboardCloses", () => {
  afterEach(() => jest.restoreAllMocks());

  it.each([
    ["an amount", CurrencyInput],
    ["a percentage", PercentInput],
    ["a whole number", WholeNumberInput],
    ["a line of text", LineOfText],
  ] as const)("Android: closing the keyboard ends the typing in %s", async (_name, Field) => {
    await onPlatform("android", async () => {
      expect(await closeKeyboard(Field, ["focus"])).toBe(1);
    });
  });

  it("leaves a field alone that is not being typed in", async () => {
    await onPlatform("android", async () => {
      expect(await closeKeyboard(WholeNumberInput, [])).toBe(0);
      expect(await closeKeyboard(WholeNumberInput, ["focus", "blur"])).toBe(0);
    });
  });

  it("does nothing on iOS, where the focus leaves with the keyboard", async () => {
    expect(await closeKeyboard(WholeNumberInput, ["focus"])).toBe(0);
  });
});

jest.mock("react-native/Libraries/ReactNative/RendererProxy", () => ({
  ...jest.requireActual<object>("react-native/Libraries/ReactNative/RendererProxy"),
  dispatchCommand: (_input: unknown, command: string) => mockCommands.push(`native ${command}`),
}));
const mockCommands: Array<string> = [];

const pinField = (focus: boolean) => (
  <ThemeProvider scheme="light">
    <PinField accessibilityLabel="PIN" onComplete={jest.fn()} focus={focus} testID="pin" />
  </ThemeProvider>
);

const recordKeyboardCalls = () => {
  mockCommands.length = 0;
  jest.spyOn(TextInput.prototype, "blur").mockImplementation(() => void mockCommands.push("blur"));
  jest
    .spyOn(TextInput.prototype, "focus")
    .mockImplementation(() => void mockCommands.push("focus"));
  return mockCommands;
};

const bringWindowToFront = async (keyboardOpen: boolean, focus = true) => {
  const calls = recordKeyboardCalls();
  const listeners = new Set<() => void>();
  jest.spyOn(AppState, "addEventListener").mockImplementation((name, fn) => {
    const listener = () => fn("active");
    if (name === "focus") {
      listeners.add(listener);
    }
    return { remove: () => void listeners.delete(listener) };
  });
  jest.spyOn(Keyboard, "isVisible").mockReturnValue(keyboardOpen);
  await render(pinField(focus));
  for (const listener of listeners) {
    listener();
  }
  return calls;
};

describe("useKeyboardWhen", () => {
  afterEach(() => jest.restoreAllMocks());

  it("a field wanted at once is focused as it attaches, as a call made earlier opens no keyboard on Android", async () => {
    const calls = recordKeyboardCalls();
    await render(pinField(true));
    expect(screen.getByTestId("pin")).toHaveProp("autoFocus", true);
    expect(calls).toEqual([]);
  });

  it("a field on screen already is focused when it becomes wanted", async () => {
    const calls = recordKeyboardCalls();
    const { rerender } = await render(pinField(false));
    expect(screen.getByTestId("pin")).toHaveProp("autoFocus", false);
    expect(calls).toEqual([]);
    await rerender(pinField(true));
    expect(calls).toEqual(["focus"]);
  });

  it("Android: asks for the keyboard again once the app's window is in front, and never blurs, which would hide the one Android is opening", async () => {
    await onPlatform("android", async () => {
      expect(await bringWindowToFront(false)).toEqual(["native focus"]);
    });
  });

  it("leaves an open keyboard alone, and a field under the phone's own prompt", async () => {
    await onPlatform("android", async () => {
      expect(await bringWindowToFront(true)).toEqual([]);
      expect(await bringWindowToFront(false, false)).toEqual([]);
    });
  });

  it("asks nothing more on iOS", async () => {
    expect(await bringWindowToFront(false)).toEqual([]);
  });
});
