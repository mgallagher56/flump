import { render, screen, userEvent } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { MortgageDetails } from "./MortgageDetails";
import type { MortgageDetailsProps } from "./MortgageDetails";
import { mortgageDetailsStates } from "./MortgageDetails.states";

const draw = (props: MortgageDetailsProps) =>
  render(
    <ThemeProvider scheme="light">
      <MortgageDetails {...props} />
    </ThemeProvider>,
  );

describe("MortgageDetails", () => {
  it("web's heading, the Saved line and each fact read as one item", async () => {
    await draw(mortgageDetailsStates.owner);
    expect(screen.getByRole("header", { name: "Your details" })).toBeOnTheScreen();
    expect(screen.getByText("The saved details behind your mortgage figures.")).toBeOnTheScreen();
    expect(screen.getByText("Saved. Last updated November 2026")).toBeOnTheScreen();
    expect(screen.getByLabelText("Type, Residential")).toBeOnTheScreen();
    expect(screen.getByLabelText("Mortgage account, Residential mortgage")).toBeOnTheScreen();
    expect(screen.getByLabelText("Repayment type, Repayment")).toBeOnTheScreen();
    // 218 months is 18 years 2 months.
    expect(screen.getByLabelText("Years left, 18 years 2 months")).toBeOnTheScreen();
  });

  it("your equity is the home less the mortgage, by the engine", async () => {
    await draw(mortgageDetailsStates.owner);
    // 310,000 - 186,000 = 124,000, held solely, so no share line.
    expect(screen.getByLabelText("Your equity, £124,000")).toBeOnTheScreen();
  });

  it("held jointly: equity at the person's share, with the share said", async () => {
    await draw(mortgageDetailsStates.joint);
    // Half of 310,000 less half of 186,000 = 155,000 - 93,000 = 62,000.
    expect(screen.getByLabelText("Your equity, £62,000, At your 50% share")).toBeOnTheScreen();
  });

  it("buy to let: no years left and no equity row; the type says so", async () => {
    await draw(mortgageDetailsStates.btl);
    expect(screen.getByLabelText("Type, Buy to let")).toBeOnTheScreen();
    expect(screen.getByLabelText("Repayment type, Interest-only")).toBeOnTheScreen();
    expect(screen.queryByTestId("mortgage-details-years-left")).toBeNull();
    expect(screen.queryByTestId("mortgage-details-equity")).toBeNull();
  });

  it("Edit calls back; offline there is none, and no account reads None linked", async () => {
    const onEdit = jest.fn();
    await draw({ ...mortgageDetailsStates.owner, onEdit });
    await userEvent.setup().press(screen.getByRole("button", { name: "Edit" }));
    expect(onEdit).toHaveBeenCalledTimes(1);
    await draw(mortgageDetailsStates.offline);
    expect(screen.queryByRole("button", { name: "Edit" })).toBeNull();
    expect(screen.getByLabelText("Mortgage account, None linked")).toBeOnTheScreen();
  });

  it.each(Object.entries(mortgageDetailsStates))("%s holds at 200%% text", async (_n, props) => {
    await expectHoldsAtDoubleText(<MortgageDetails {...props} />);
  });
});
