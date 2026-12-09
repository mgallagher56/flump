import { render, screen, userEvent } from "@testing-library/react-native";
import { router } from "expo-router";
import { Linking } from "react-native";
import { ShellContext } from "../../navigation/shell";
import type { Shell } from "../../navigation/shell";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { NotSetUp } from "./NotSetUp";

jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));

const shell = (offline: boolean): Shell => ({
  offline,
  signOut: jest.fn(),
  retry: jest.fn(),
  marketingOrigin: "https://m.test.invalid",
  webAppOrigin: null,
});

const ui = (offline: boolean) => (
  <ShellContext.Provider value={shell(offline)}>
    <NotSetUp />
  </ShellContext.Provider>
);

describe("NotSetUp", () => {
  beforeEach(() => {
    jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
  });
  afterEach(() => jest.clearAllMocks());

  it("opens the app's own setup, never the website", async () => {
    await render(<ThemeProvider scheme="light">{ui(false)}</ThemeProvider>);
    expect(screen.getByRole("header", { name: "Finish setting up Flump" })).toBeOnTheScreen();
    expect(screen.queryByText(/could not|Nothing has changed/)).toBeNull();
    await userEvent.setup().press(screen.getByRole("button", { name: "Finish setting up" }));
    expect(router.push).toHaveBeenCalledWith("/onboarding");
    expect(Linking.openURL).not.toHaveBeenCalled();
  });

  it("offline, the button waits and says setup needs a connection", async () => {
    await render(<ThemeProvider scheme="light">{ui(true)}</ThemeProvider>);
    expect(screen.getByRole("button", { name: "Finish setting up" })).toBeDisabled();
    expect(
      screen.getByText("Setting up Flump needs a connection. Try again once you are back online."),
    ).toBeOnTheScreen();
  });

  it.each([false, true])("offline %s holds at 200%% text", async (offline) => {
    await expectHoldsAtDoubleText(ui(offline));
  });
});
