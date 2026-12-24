import { render, screen } from "@testing-library/react-native";
import { viewStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { MortgageEquityBar } from "./MortgageEquityBar";
import type { MortgageEquityBarProps } from "./MortgageEquityBar";
import { mortgageEquityBarStates } from "./MortgageEquityBar.states";

const draw = (props: MortgageEquityBarProps) =>
  render(
    <ThemeProvider scheme="light">
      <MortgageEquityBar {...props} />
    </ThemeProvider>,
  );
const part = (name: string) =>
  screen.queryByTestId(`mortgage-equity-bar-part-${name}`, { includeHiddenElements: true });

describe("MortgageEquityBar", () => {
  it("splits the home into what is owed and the equity, each read with its amount", async () => {
    await draw(mortgageEquityBarStates.owner);
    expect(screen.getByText("Your home and your mortgage")).toBeOnTheScreen();
    expect(screen.getByText("Home value £310,000, as you last saved it")).toBeOnTheScreen();
    expect(screen.getByLabelText("Owed on the mortgage, £186,000")).toBeOnTheScreen();
    expect(screen.getByLabelText("Your equity, £124,000")).toBeOnTheScreen();
    // 186,000 of 310,000 is 60%.
    expect(viewStyle(part("owed")?.props.style).flexGrow).toBe(0.6);
    expect(viewStyle(part("equity")?.props.style).flexGrow).toBeCloseTo(0.4, 5);
  });

  it("says whose share a joint home's amounts are", async () => {
    await draw(mortgageEquityBarStates.joint);
    expect(
      screen.getByText("Your share of the home value, £155,000, as you last saved it"),
    ).toBeOnTheScreen();
    expect(screen.getByLabelText("Your equity, £62,000")).toBeOnTheScreen();
    expect(screen.getByText(/^At your 50% share\. The balance on the rest/)).toBeOnTheScreen();
  });

  it("draws no equity part where there is none, and calls a buy to let a property", async () => {
    await draw(mortgageEquityBarStates.noEquity);
    expect(screen.getByText("Your property and your mortgage")).toBeOnTheScreen();
    expect(part("equity")).toBeNull();
    expect(screen.getByLabelText("Your equity, £0")).toBeOnTheScreen();
  });

  it.each(Object.entries(mortgageEquityBarStates))(
    "%s holds at 200%% text",
    async (_name, props) => {
      await expectHoldsAtDoubleText(<MortgageEquityBar {...props} />);
    },
  );
});
