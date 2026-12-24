import { render, screen } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { RecordedReturn } from "./RecordedReturn";
import type { RecordedReturnProps } from "./RecordedReturn";
import { recordedReturnStates } from "./RecordedReturn.states";

const draw = (props: RecordedReturnProps) =>
  render(
    <ThemeProvider scheme="light">
      <RecordedReturn {...props} />
    </ThemeProvider>,
  );

describe("RecordedReturn", () => {
  it("the heading given, each year, overall, and the person's own rate", async () => {
    await draw(recordedReturnStates.recorded);
    expect(
      screen.getByRole("header", { name: "Estimated return from your recorded balances" }),
    ).toBeOnTheScreen();
    // 0.0123 is 1.2%, 0.0612 is 6.1%, 0.0581 is 5.8%.
    expect(screen.getByLabelText("2025 (2 months), 1.2%")).toBeOnTheScreen();
    expect(screen.getByLabelText("2026 (11 months), 6.1%")).toBeOnTheScreen();
    expect(screen.getByLabelText("Overall, a year on average, 5.8%")).toBeOnTheScreen();
    expect(screen.getByTestId("recorded-return-assumed").props.children).toBe(
      "The estimated annual return you set for this account is 5%.",
    );
  });

  it("too few months gives the reason, no figure and no rate line", async () => {
    await draw(recordedReturnStates.notEnough);
    expect(screen.getByTestId("recorded-return-note").props.children).toBe(
      "Not enough history yet: this needs at least 3 months of balances in a row.",
    );
    expect(screen.queryByTestId("recorded-return-figures")).toBeNull();
    expect(screen.queryByTestId("recorded-return-assumed")).toBeNull();
  });

  it.each(Object.entries(recordedReturnStates))("%s holds at 200%% text", async (_n, props) => {
    await expectHoldsAtDoubleText(<RecordedReturn {...props} />);
  });
});
