import { render, screen } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { Text } from "../Text/Text";
import { SetupSheet, SheetRows } from "./SetupSheet";
import { setupSheetStates as states } from "./SetupSheet.states";

describe("SetupSheet", () => {
  it("names itself in a heading over its rows, leaving out a row that is not asked", async () => {
    await render(
      <ThemeProvider scheme="light">
        <SetupSheet {...states.income}>
          <SheetRows>
            <Text>Salary</Text>
            {null}
            <Text>Age</Text>
          </SheetRows>
        </SetupSheet>
      </ThemeProvider>,
    );
    expect(screen.getByRole("header", { name: states.income.title })).toBeOnTheScreen();
    expect(screen.getByText("Salary")).toBeOnTheScreen();
    expect(screen.getByText("Age")).toBeOnTheScreen();
  });

  it.each(Object.entries(states))("%s holds at 200%% text", async (_n, props) => {
    await expectHoldsAtDoubleText(<SetupSheet {...props} />);
  });
});
