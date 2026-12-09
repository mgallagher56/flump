import { render, screen, userEvent } from "@testing-library/react-native";
import { stringProp } from "../../testing/hostTree";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { Settings } from "./Settings";

describe("Settings", () => {
  beforeEach(() => jest.useRealTimers());

  it("lists Profile, Preferences, This phone, Connect AI, Security and Data, in order, each opening its page", async () => {
    const onOpen = jest.fn();
    await render(
      <ThemeProvider scheme="light">
        <Settings onOpen={onOpen} />
      </ThemeProvider>,
    );
    const rows = screen.getAllByRole("link");
    expect(rows.map((r) => stringProp(r, "testID"))).toEqual([
      "settings-row-profile",
      "settings-row-preferences",
      "settings-row-phone",
      "settings-row-connect-ai",
      "settings-row-security",
      "settings-row-data",
    ]);
    expect(screen.getByRole("link", { name: "Profile" })).toBeOnTheScreen();
    expect(screen.getByRole("link", { name: "Preferences" })).toBeOnTheScreen();
    expect(screen.getByRole("link", { name: "This phone" })).toBeOnTheScreen();
    expect(screen.getByRole("link", { name: "Connect AI" })).toBeOnTheScreen();
    const user = userEvent.setup();
    for (const row of rows) {
      await user.press(row);
    }
    expect(onOpen.mock.calls).toEqual([
      ["profile"],
      ["preferences"],
      ["phone"],
      ["connectAi"],
      ["security"],
      ["data"],
    ]);
  });
});
