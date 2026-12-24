import { render, screen, userEvent } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { HideAmountsContext } from "../../theme/hideAmounts";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { MoneyInOut } from "./MoneyInOut";
import type { MoneyInOutProps } from "./MoneyInOut";
import { moneyInOutStates } from "./MoneyInOut.states";

const draw = (props: MoneyInOutProps, hidden = false) =>
  render(
    <ThemeProvider scheme="light">
      <HideAmountsContext.Provider value={{ hidden }}>
        <MoneyInOut {...props} />
      </HideAmountsContext.Provider>
    </ThemeProvider>,
  );

describe("MoneyInOut", () => {
  it("adds the year up by group, and opens a group largest first", async () => {
    await draw(moneyInOutStates.household);
    // In 2,400 x 12; housing 950 x 12; bills 790 x 12 + 600 + 180 + 480; expenses 310 x 12.
    expect(screen.getByLabelText("Money in, £28,800")).toBeOnTheScreen();
    expect(screen.getByLabelText("Housing, £11,400, 44% of going out")).toBeOnTheScreen();
    expect(screen.getByLabelText("Going out, £25,860")).toBeOnTheScreen();
    expect(screen.getByLabelText("Left over, £1,140")).toBeOnTheScreen();
    await userEvent.setup().press(screen.getByLabelText("Bills, £10,740, 42% of going out"));
    expect(
      screen
        .getAllByText(/^(Bills|Car insurance|Christmas|MOT and service)$/)
        .map((t) => t.props.children),
    ).toEqual(["Bills", "Bills", "Car insurance", "Christmas", "MOT and service"]);
  });

  it("names a year that goes out by more than comes in", async () => {
    await draw(moneyInOutStates.moreOutThanIn);
    // 2,150 x 12 - 25,860 - 1,800 = -1,860
    expect(screen.getByLabelText("Short over the year, £1,860")).toBeOnTheScreen();
    expect(
      screen.getByLabelText("£25,800 comes in and £27,660 goes out or is saved."),
    ).toBeOnTheScreen();
  });

  it("says which entry leaves the year without a total", async () => {
    await draw(moneyInOutStates.entryNotSet);
    expect(screen.getByText(/^Rent is not set in your budget/)).toBeOnTheScreen();
    expect(screen.queryByTestId("money-in-out-in")).toBeNull();
  });

  it("gives no amount, share or shortfall away where amounts are hidden", async () => {
    await draw(moneyInOutStates.moreOutThanIn, true);
    expect(screen.getByLabelText("Left over, Hidden")).toBeOnTheScreen();
    expect(screen.queryByTestId("money-in-out-bar")).toBeNull();
    expect(screen.queryByText(/£\d|%|Short/)).toBeNull();
  });

  it.each(Object.entries(moneyInOutStates))("%s holds at 200%% text", async (_name, props) => {
    await expectHoldsAtDoubleText(<MoneyInOut {...props} />);
  });
});
