import { render, screen, userEvent } from "@testing-library/react-native";
import { AtPageWidth, styleOf } from "../../testing/pageLayout";
import { expectStampLeavesRoom } from "../../testing/stampAtLargeText";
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

/** The home owner's details on a page this wide, or on a phone (null). */
const at = (width: number | null) => (
  <AtPageWidth width={width}>
    <MortgageDetails {...mortgageDetailsStates.owner} />
  </AtPageWidth>
);

describe("MortgageDetails", () => {
  it("its stamp stops growing at large text, so the heading has the room", async () => {
    await expectStampLeavesRoom(
      <MortgageDetails {...mortgageDetailsStates.owner} />,
      "mortgage-details-tile",
    );
  });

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

  it("two across on a wide page, as web's details list from sm; one under another elsewhere, one tree", async () => {
    const { rerender } = await render(at(null));
    // A phone: the facts 8 apart, the card's own gap, each the full width.
    expect(styleOf("mortgage-details-facts")).toEqual({ gap: 8 });
    expect(styleOf("mortgage-details-equity").width).toBeUndefined();
    const equity = screen.getByTestId("mortgage-details-equity");
    await rerender(at(1024));
    // Web's `gap: 16px 24px`: 16 down; 24 across as 12 either side of each cell, the grid 12 past
    // each edge, so a cell is half of (width + 24) less 24, half of (width - 24).
    expect(styleOf("mortgage-details-facts")).toMatchObject({
      flexDirection: "row",
      flexWrap: "wrap",
      rowGap: 16,
      marginHorizontal: -12,
    });
    expect(styleOf("mortgage-details-equity")).toMatchObject({
      width: "50%",
      paddingHorizontal: 12,
    });
    expect(styleOf("mortgage-details-years-left").width).toBe("50%");
    // Restyled, not drawn afresh.
    expect(screen.getByTestId("mortgage-details-equity")).toBe(equity);
    await rerender(at(null));
    expect(styleOf("mortgage-details-facts").flexDirection).toBeUndefined();
  });

  it.each(Object.entries(mortgageDetailsStates))("%s holds at 200%% text", async (_n, props) => {
    await expectHoldsAtDoubleText(<MortgageDetails {...props} />);
  });
});
