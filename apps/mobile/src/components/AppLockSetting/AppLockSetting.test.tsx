import { APP_LOCK } from "@flump/copy/appLock";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { Platform } from "react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { AppLockSetting } from "./AppLockSetting";
import type { AppLockSettingProps } from "./AppLockSetting";

const props = (over: Partial<AppLockSettingProps> = {}): AppLockSettingProps => ({
  details: { biometricKind: "faceId", biometricHardware: "faceId", biometricsOn: true },
  onChangePin: jest.fn(),
  ...over,
});

async function show(over: Partial<AppLockSettingProps> = {}) {
  const shown = props(over);
  await render(
    <ThemeProvider scheme="light">
      <AppLockSetting {...shown} />
    </ThemeProvider>,
  );
  return shown;
}

describe("AppLockSetting", () => {
  it("says it is always on, and claims no more than a screen gate", async () => {
    const { onChangePin } = await show();
    expect(screen.getByRole("header", { name: APP_LOCK.label })).toBeOnTheScreen();
    expect(screen.getByText(APP_LOCK.bodyWith("faceId"))).toHaveTextContent(/^Always on\./);
    expect(APP_LOCK.body + APP_LOCK.bodyWith("faceId")).not.toMatch(
      /encrypt|protect|secure|account/i,
    );
    await fireEvent.press(screen.getByRole("link", { name: APP_LOCK.changePin }));
    expect(onChangePin).toHaveBeenCalledTimes(1);
  });

  it("with Face ID set up and not used: no switch, and says how to use it", async () => {
    await show({
      details: { biometricKind: "faceId", biometricHardware: "faceId", biometricsOn: false },
    });
    expect(screen.queryByRole("switch")).toBeNull();
    expect(screen.getByText(APP_LOCK.body)).toBeOnTheScreen();
    expect(screen.getByText(APP_LOCK.biometricsNotUsed("faceId"))).toBeOnTheScreen();
  });

  it.each([
    [true, "To use Face ID here, turn it on in the settings of this phone."],
    [false, "To use Face ID here, turn it on in the settings of this phone, then change your PIN."],
  ])(
    "with Face ID off on the phone, and chosen in Flump: %s, says what brings it back",
    async (biometricsOn, line) => {
      await show({ details: { biometricKind: null, biometricHardware: "faceId", biometricsOn } });
      expect(screen.queryByRole("switch")).toBeNull();
      expect(screen.getByText(line)).toBeOnTheScreen();
      expect(screen.getByText(APP_LOCK.body)).toBeOnTheScreen();
    },
  );

  it("on a phone with neither, says nothing of a face or fingerprint", async () => {
    await show({ details: { biometricKind: null, biometricHardware: null, biometricsOn: false } });
    expect(screen.queryByText(/face|finger|touch/i)).toBeNull();
  });

  it.each([
    ["android", true],
    ["ios", false],
  ] as const)("on %s, says screenshots are off: %s", async (os, shown) => {
    jest.replaceProperty(Platform, "OS", os);
    await show();
    expect(screen.queryByText(APP_LOCK.screenshotsOff) !== null).toBe(shown);
    jest.restoreAllMocks();
  });

  it("holds at 200% text", async () => {
    await expectHoldsAtDoubleText(<AppLockSetting {...props()} />);
  });
});
