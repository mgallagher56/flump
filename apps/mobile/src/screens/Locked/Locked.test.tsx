import { APP_LOCK, APP_PIN, LOCKED } from "@flump/copy/appLock";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { AccessibilityInfo } from "react-native";
import { SIGN_OUT } from "../../copy/auth";
import { focusScreenReader } from "../../device/focusScreenReader";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { Locked } from "./Locked";
import type { LockedProps } from "./Locked";

jest.mock("../../device/focusScreenReader", () => ({ focusScreenReader: jest.fn() }));

const FACE_ID = APP_LOCK.openWithBiometrics("faceId");

const props = (over: Partial<LockedProps> = {}): LockedProps => ({
  phase: "locked",
  details: { triesLeft: 5, biometricKind: "faceId", biometricsOn: true, prompt: "closed" },
  onPin: jest.fn(async () => ({ result: "right" }) as const),
  onBiometrics: jest.fn(),
  onReplacePin: jest.fn(),
  onSignOut: jest.fn(),
  ...over,
});

async function show(over: Partial<LockedProps> = {}) {
  const shown = props(over);
  await render(
    <ThemeProvider scheme="light">
      <Locked {...shown} />
    </ThemeProvider>,
  );
  return shown;
}

const type = (pin: string) =>
  act(async () => {
    await fireEvent.changeText(screen.getByTestId("locked-pin"), pin);
  });
const button = (name: string) => screen.queryByRole("button", { name });

describe("Locked", () => {
  it("takes the PIN, Face ID, a forgotten PIN and Sign out, and shows no figures", async () => {
    const shown = await show();
    expect(screen.getByRole("header")).toHaveTextContent(LOCKED.heading);
    expect(screen.queryByText(/£|\d/)).toBeNull();
    await type("259137");
    expect(shown.onPin).toHaveBeenCalledWith("259137");
    for (const [name, pressed] of [
      [FACE_ID, shown.onBiometrics],
      [LOCKED.forgotten, shown.onReplacePin],
      [SIGN_OUT, shown.onSignOut],
    ] as const) {
      await fireEvent.press(screen.getByRole("button", { name }));
      expect(pressed).toHaveBeenCalledTimes(1);
    }
  });

  it.each([
    [{ result: "wrong", triesLeft: 2 }, APP_PIN.wrong(2)],
    [{ result: "unavailable" }, APP_PIN.unavailable],
  ] as const)("after %j says so and empties the field", async (answer, words) => {
    const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibility");
    announce.mockClear();
    await show({ onPin: async () => answer });
    await type("259137");
    expect(screen.getByText(words)).toBeOnTheScreen();
    expect(announce.mock.calls).toEqual([[words]]);
    expect(screen.getByTestId("locked-pin")).toHaveProp("value", "");
  });

  it("with no tries left: no PIN field, but Face ID and signing in again", async () => {
    await show({
      details: { triesLeft: 0, biometricKind: "faceId", biometricsOn: true, prompt: "closed" },
    });
    expect(screen.getByRole("header")).toHaveTextContent(LOCKED.heading);
    expect(screen.getByText(LOCKED.noTriesWith("faceId"))).toBeOnTheScreen();
    expect(screen.queryByTestId("locked-pin")).toBeNull();
    expect(button(FACE_ID)).toBeOnTheScreen();
    expect(button(LOCKED.signInAgain)).toBeOnTheScreen();
  });

  it("with no tries left and no Face ID, only signing in again opens it", async () => {
    await show({
      details: { triesLeft: 0, biometricKind: null, biometricsOn: false, prompt: "none" },
    });
    expect(screen.getByRole("header")).toHaveTextContent(LOCKED.noTriesHeading);
    expect(screen.getByText(LOCKED.noTries)).toBeOnTheScreen();
  });

  it("the last wrong PIN moves a screen reader to the heading, which says why", async () => {
    await show({ onPin: async () => ({ result: "tooMany" }) });
    await type("259137");
    await waitFor(() =>
      expect(focusScreenReader).toHaveBeenCalledWith(
        expect.objectContaining({ props: expect.objectContaining({ children: LOCKED.heading }) }),
      ),
    );
  });

  it.each([
    ["off", { biometricKind: "faceId", biometricsOn: false }],
    ["gone from the phone", { biometricKind: null, biometricsOn: true }],
  ] as const)("Face ID %s: only the PIN", async (_, over) => {
    await show({ details: { triesLeft: 5, prompt: "none", ...over } });
    expect(button(FACE_ID)).toBeNull();
    expect(screen.getByTestId("locked-pin")).toBeOnTheScreen();
  });

  it("while the phone's prompt is up, Face ID cannot be asked for twice", async () => {
    const { onBiometrics } = await show({
      details: { triesLeft: 5, biometricKind: "faceId", biometricsOn: true, prompt: "open" },
    });
    await fireEvent.press(screen.getByRole("button", { name: FACE_ID }));
    expect(onBiometrics).not.toHaveBeenCalled();
  });

  it("with no PIN on this phone: says why, and signing in again is the way on", async () => {
    const { onReplacePin } = await show({ phase: "signInNeeded" });
    expect(screen.getByText(LOCKED.noPin)).toBeOnTheScreen();
    expect(screen.queryByTestId("locked-pin")).toBeNull();
    expect(button(FACE_ID)).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: LOCKED.signInAgain }));
    expect(onReplacePin).toHaveBeenCalledTimes(1);
    expect(button(SIGN_OUT)).toBeOnTheScreen();
  });

  it("says why signing in again did not work", async () => {
    await show({ replaceProblem: "That was a different account." });
    expect(screen.getByRole("alert")).toHaveTextContent(/That was a different account\./);
  });

  it("never calls itself encryption or account protection", () => {
    for (const said of Object.values(LOCKED)) {
      const words = typeof said === "string" ? said : said("faceId");
      expect(words).not.toMatch(/encrypt|protect|secure|account/i);
    }
  });

  it.each(["locked", "signInNeeded"] as const)("%s holds at 200%% text", async (phase) => {
    await expectHoldsAtDoubleText(<Locked {...props({ phase })} />);
  });
});
