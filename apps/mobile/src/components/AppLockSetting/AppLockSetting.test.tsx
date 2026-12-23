import { APP_LOCK } from "@flump/copy/accountData";
import { render, screen } from "@testing-library/react-native";
import { Platform } from "react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { AppLockSetting } from "./AppLockSetting";

const show = () =>
  render(
    <ThemeProvider scheme="light">
      <AppLockSetting />
    </ThemeProvider>,
  );

describe("AppLockSetting", () => {
  it("says it is always on, with no switch, and claims no more than a screen gate", async () => {
    await show();
    expect(screen.getByRole("header", { name: APP_LOCK.label })).toBeOnTheScreen();
    expect(screen.getByText(APP_LOCK.body)).toHaveTextContent(/^Always on\./);
    expect(screen.queryByRole("switch")).toBeNull();
    expect(APP_LOCK.body).not.toMatch(/encrypt|protect|secure|account/i);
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
    await expectHoldsAtDoubleText(<AppLockSetting />);
  });
});
