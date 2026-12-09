import { light } from "@flump/tokens/native";
import { render, screen } from "@testing-library/react-native";
import { textStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { RecordedReturns } from "./RecordedReturns";
import type { RecordedReturnsProps } from "./RecordedReturns";
import { recordedReturnsStates } from "./RecordedReturns.states";

const draw = (props: RecordedReturnsProps) =>
  render(
    <ThemeProvider scheme="light">
      <RecordedReturns {...props} />
    </ThemeProvider>,
  );

describe("RecordedReturns", () => {
  it("web's heading, the account, each year and overall to one place, then the notes", async () => {
    await draw(recordedReturnsStates.recorded);
    expect(
      screen.getByRole("header", { name: "Estimated return from your recorded balances" }),
    ).toBeOnTheScreen();
    expect(screen.getByRole("header", { name: "Stocks and shares ISA" })).toBeOnTheScreen();
    // 0.0123 is 1.2%, 0.0612 is 6.1%, 0.0581 is 5.8%; a part year names its months.
    expect(screen.getByLabelText("2025 (2 months), 1.2%")).toBeOnTheScreen();
    expect(screen.getByLabelText("2026 (11 months), 6.1%")).toBeOnTheScreen();
    expect(screen.getByLabelText("Overall, a year on average, 5.8%")).toBeOnTheScreen();
    expect(
      screen.getByText("Assumes £200 paid in each month, your monthly contribution."),
    ).toBeOnTheScreen();
    expect(screen.getByText("Investment returns can go down as well as up.")).toBeOnTheScreen();
    // The person's own rate sits outside the card.
    expect(screen.getByTestId("recorded-returns-sas-assumed").props.children).toBe(
      "The estimated annual return you set for this account is 5%.",
    );
  });

  it("a fall has a minus sign in the ordinary colour; no contribution is said", async () => {
    await draw(recordedReturnsStates.fall);
    expect(screen.getByLabelText("Overall, over 4 months, -5.0%")).toBeOnTheScreen();
    const style = textStyle(screen.getAllByText("-5.0%")[0]?.props.style);
    expect(style.color).toBe(light.colors["text.primary"]);
    expect(style.fontVariant).toEqual(["tabular-nums"]);
    expect(
      screen.getByText("Assumes nothing paid in, as no monthly contribution is set."),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId("recorded-returns-gia-assumed")).toBeNull();
  });

  it("not enough history says why, with no figure", async () => {
    await draw(recordedReturnsStates.notEnough);
    expect(
      screen.getByText(
        "Not enough history yet: this needs at least 3 months of balances in a row.",
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByText(/%$/)).toBeNull();
  });

  it("unreliable records say why, with no figure", async () => {
    await draw(recordedReturnsStates.unreliable);
    expect(screen.getByTestId("recorded-returns-sas-note").props.children).toBe(
      "Not enough reliable history. The balances recorded do not show the £500 paid in each month. Check the monthly contribution on this account.",
    );
    expect(screen.queryByText(/%$/)).toBeNull();
  });

  it("nothing without an investment account", async () => {
    await draw({ rows: [] });
    expect(screen.queryByTestId("recorded-returns")).toBeNull();
  });

  it.each(Object.entries(recordedReturnsStates))("%s holds at 200%% text", async (_n, props) => {
    await expectHoldsAtDoubleText(<RecordedReturns {...props} />);
  });
});
