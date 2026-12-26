import { APP_LOCK } from "@flump/copy/appLock";
import { SECURITY } from "@flump/copy/settings";
import { render, screen, userEvent } from "@testing-library/react-native";
import { Linking } from "react-native";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { SettingsSecurity } from "./SettingsSecurity";
import type { SettingsSecurityProps } from "./SettingsSecurity";

const LINK = { url: "https://app.test.invalid/app/profile#settings-security", exact: true };

const show = (over: Partial<SettingsSecurityProps> = {}) =>
  render(
    <ThemeProvider scheme="light">
      <SettingsSecurity
        offline={false}
        changePassword={LINK}
        appLock={{
          details: { biometricKind: "faceId", biometricHardware: "faceId", biometricsOn: true },
          onChangePin: () => {},
        }}
        {...over}
      />
    </ThemeProvider>,
  );

describe("SettingsSecurity", () => {
  beforeEach(() => {
    jest.useRealTimers();
    jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    jest.mocked(Linking.openURL).mockClear();
  });
  afterEach(() => jest.restoreAllMocks());

  it("holds the app lock, and Change password, which opens the website", async () => {
    await show();
    expect(screen.getByRole("header", { name: APP_LOCK.label })).toBeOnTheScreen();
    // Nothing to type into: the app never takes a password.
    expect(JSON.stringify(screen.toJSON())).not.toContain("TextInput");
    await userEvent.setup().press(screen.getByRole("link", { name: "Change password" }));
    expect(Linking.openURL).toHaveBeenCalledWith(LINK.url);
  });

  it("without the web app's address, the button says where it really goes", async () => {
    await show({ changePassword: { url: "https://m.test.invalid", exact: false } });
    expect(screen.getByRole("link", { name: /^Open the Flump website\. ./ })).toBeOnTheScreen();
    // The line says where a password is changed whatever the link can say.
    expect(screen.getByText(SECURITY.changePasswordLine)).toBeOnTheScreen();
  });

  it("offline: the password button waits with one line saying why, and Change PIN still works", async () => {
    await show({ offline: true });
    expect(screen.getByText("Changing your password needs a connection.")).toBeOnTheScreen();
    const button = screen.getByRole("link", { name: "Change password" });
    expect(button).toBeDisabled();
    await userEvent.setup().press(button);
    expect(Linking.openURL).not.toHaveBeenCalled();
    expect(screen.getByRole("link", { name: APP_LOCK.changePin })).toBeEnabled();
  });

  it("in a build with no lock, holds the password alone", async () => {
    await show({ appLock: null });
    expect(screen.queryByTestId("settings-app-lock")).toBeNull();
    expect(screen.getByRole("link", { name: "Change password" })).toBeOnTheScreen();
  });
});
