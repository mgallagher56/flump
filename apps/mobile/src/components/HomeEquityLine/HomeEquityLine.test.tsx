import { render, screen } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { HomeEquityLine } from "./HomeEquityLine";
import type { HomeEquityLineProps } from "./HomeEquityLine";
import { homeEquityLineStates } from "./HomeEquityLine.states";

async function line(props: HomeEquityLineProps) {
  await render(
    <ThemeProvider scheme="light">
      <HomeEquityLine {...props} />
    </ThemeProvider>,
  );
}

describe("HomeEquityLine", () => {
  it("Your equity is the home value less the mortgage, from the engine", async () => {
    await line(homeEquityLineStates.withMortgage);
    expect(screen.getByText("Your equity")).toBeOnTheScreen();
    expect(screen.getByTestId("home-equity-line-value")).toHaveTextContent("£100,000");
  });

  it("owned outright: the whole value", async () => {
    await line(homeEquityLineStates.ownedOutright);
    expect(screen.getByTestId("home-equity-line-value")).toHaveTextContent("£250,000");
  });

  it("owing more than it is worth: a minus sign, no warning words", async () => {
    await line(homeEquityLineStates.owesMore);
    expect(screen.getByTestId("home-equity-line-value")).toHaveTextContent(/-£15,000|−£15,000/);
  });

  it("owned in part: your share of each, and the line that says so", async () => {
    await line(homeEquityLineStates.joint);
    // 50% of 300,000 less 50% of 200,000 = 50,000.
    expect(screen.getByTestId("home-equity-line-value")).toHaveTextContent("£50,000");
    expect(screen.getByText("At your 50% share")).toBeOnTheScreen();
  });

  it.each([[null], [0]])("nothing until a home value above 0 (%p)", async (homeValue) => {
    await line({ homeValue, mortgageBalance: 1000 });
    expect(screen.queryByTestId("home-equity-line")).toBeNull();
  });

  it.each(Object.entries(homeEquityLineStates))("%s holds at 200%% text", async (_n, props) => {
    await expectHoldsAtDoubleText(<HomeEquityLine {...props} />);
  });
});
