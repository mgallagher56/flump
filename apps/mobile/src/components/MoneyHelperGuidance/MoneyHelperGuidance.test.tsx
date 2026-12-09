import { render, screen, userEvent } from "@testing-library/react-native";
import { Linking } from "react-native";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { MoneyHelperGuidance } from "./MoneyHelperGuidance";
import { moneyHelperGuidanceStates } from "./MoneyHelperGuidance.states";

describe("MoneyHelperGuidance", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("says web's line and opens MoneyHelper's pension guidance as a link", async () => {
    const openURL = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    await render(
      <ThemeProvider scheme="light">
        <MoneyHelperGuidance {...moneyHelperGuidanceStates.default} />
      </ThemeProvider>,
    );
    expect(
      screen.getByText(
        "MoneyHelper offers free, impartial guidance on pensions, backed by the government.",
      ),
    ).toBeOnTheScreen();
    await userEvent
      .setup()
      .press(screen.getByRole("link", { name: "Pension guidance from MoneyHelper" }));
    expect(openURL).toHaveBeenCalledWith(
      "https://www.moneyhelper.org.uk/en/pensions-and-retirement",
    );
  });
});
