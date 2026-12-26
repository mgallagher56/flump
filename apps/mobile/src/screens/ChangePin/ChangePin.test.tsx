import { APP_LOCK, APP_PIN, LOCKED } from "@flump/copy/appLock";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import type { PinCheck } from "../../auth/appPin";
import { focusScreenReader } from "../../device/focusScreenReader";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { ChangePin } from "./ChangePin";
import type { ChangePinProps } from "./ChangePin";

const { TextInput } = jest.requireActual<typeof import("react-native")>("react-native");

jest.mock("../../device/focusScreenReader", () => ({ focusScreenReader: jest.fn() }));

beforeEach(() => jest.mocked(focusScreenReader).mockClear());

const props = (over: Partial<ChangePinProps> = {}) => ({
  triesLeft: 5,
  onCheck: jest.fn(async (): Promise<PinCheck> => ({ result: "right" })),
  onChange: jest.fn(async () => true),
  offer: null,
  onUseBiometrics: jest.fn(async () => true),
  onReplacePin: jest.fn(),
  onDone: jest.fn(),
  ...over,
});

async function show(over: Partial<ChangePinProps> = {}) {
  const shown = props(over);
  await render(
    <ThemeProvider scheme="light">
      <ChangePin {...shown} />
    </ThemeProvider>,
  );
  return shown;
}

const lastTry = (triesLeft: number) => (
  <ThemeProvider scheme="light">
    <ChangePin {...props({ triesLeft, onCheck: async () => ({ result: "tooMany" }) })} />
  </ThemeProvider>
);

const type = (testID: string, pin: string) =>
  act(async () => {
    await fireEvent.changeText(screen.getByTestId(testID), pin);
  });

describe("ChangePin", () => {
  it("takes the current PIN, then the new one twice, and says it has changed", async () => {
    const { onChange, onDone } = await show();
    expect(screen.queryByTestId("new-pin")).toBeNull();
    await type("current-pin", "259137");
    await type("new-pin", "804462");
    await type("new-pin", "804462");
    expect(onChange).toHaveBeenCalledWith("259137", "804462");
    expect(screen.getByText(APP_PIN.changed)).toBeOnTheScreen();
    await waitFor(() =>
      expect(focusScreenReader).toHaveBeenCalledWith(
        expect.objectContaining({
          props: expect.objectContaining({ testID: "change-pin-done" }),
        }),
      ),
    );
    await fireEvent.press(screen.getByRole("button", { name: APP_PIN.back }));
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it("keeps the same field from the current PIN to the new one, so Android's keyboard stays", async () => {
    await show();
    const blur = jest.spyOn(TextInput.prototype, "blur");
    const focus = jest.spyOn(TextInput.prototype, "focus");
    focus.mockClear();
    const field = screen.getByTestId("current-pin");
    await type("current-pin", "259137");
    expect(screen.getByTestId("new-pin")).toBe(field);
    expect(blur).not.toHaveBeenCalled();
    expect(focus).not.toHaveBeenCalled();
  });

  it("offers a face or fingerprint the phone has with the new PIN; a no can be tried again", async () => {
    const onUseBiometrics = jest.fn(async () => true).mockResolvedValueOnce(false);
    const { onDone } = await show({ offer: "faceId", onUseBiometrics });
    const use = { name: APP_LOCK.openWithBiometrics("faceId") };
    await type("current-pin", "259137");
    expect(screen.queryByRole("button", use)).toBeNull();
    await type("new-pin", "804462");
    await type("new-pin", "804462");
    await fireEvent.press(screen.getByRole("button", use));
    expect(await screen.findByText(APP_LOCK.biometricsFailed)).toBeOnTheScreen();
    expect(onDone).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole("button", use));
    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
  });

  it("a wrong current PIN says how many tries are left and goes no further", async () => {
    await show({ onCheck: async () => ({ result: "wrong", triesLeft: 3 }) });
    await type("current-pin", "259137");
    expect(screen.getByText(APP_PIN.wrong(3))).toBeOnTheScreen();
    expect(screen.getByTestId("current-pin")).toHaveProp(
      "accessibilityLabel",
      APP_PIN.spoken(APP_PIN.current),
    );
    expect(screen.queryByTestId("new-pin")).toBeNull();
  });

  it("the last wrong PIN moves a screen reader to why the field has gone", async () => {
    const { rerender } = await render(<></>);
    await rerender(lastTry(1));
    await type("current-pin", "259137");
    await rerender(lastTry(0));
    await waitFor(() =>
      expect(focusScreenReader).toHaveBeenCalledWith(
        expect.objectContaining({
          props: expect.objectContaining({ accessibilityRole: "alert" }),
        }),
      ),
    );
  });

  it("with none left, only signing in again goes on", async () => {
    const { onReplacePin } = await show({ triesLeft: 0 });
    expect(screen.getByText(APP_PIN.noTries)).toBeOnTheScreen();
    expect(screen.queryByTestId("current-pin")).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: LOCKED.signInAgain }));
    expect(onReplacePin).toHaveBeenCalledTimes(1);
  });

  it("why signing in again did not work goes once the current PIN is right", async () => {
    await show({ replaceProblem: "A different account signed in." });
    expect(screen.getByText("A different account signed in.")).toBeOnTheScreen();
    await type("current-pin", "259137");
    expect(screen.queryByText("A different account signed in.")).toBeNull();
  });

  it("a new PIN that could not be saved changes nothing and is chosen again", async () => {
    await show({ onChange: async () => false });
    await type("current-pin", "259137");
    await type("new-pin", "804462");
    await type("new-pin", "804462");
    expect(screen.getByText(APP_PIN.notSaved)).toBeOnTheScreen();
    expect(screen.queryByText(APP_PIN.changed)).toBeNull();
  });

  it("holds at 200% text", async () => {
    await expectHoldsAtDoubleText(<ChangePin {...props()} />);
  });
});
