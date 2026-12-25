import { light } from "@flump/tokens/native";
import { render, screen, userEvent } from "@testing-library/react-native";
import { textStyle, viewStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { PotList } from "./PotList";
import type { PotListProps } from "./PotList";
import { potListStates } from "./PotList.states";

const draw = (props: PotListProps) =>
  render(
    <ThemeProvider scheme="light">
      <PotList {...props} />
    </ThemeProvider>,
  );

describe("PotList", () => {
  it("one pot: its name and what goes in, no balance (the hero shows it)", async () => {
    await draw(potListStates.owner);
    expect(
      screen.getByRole("link", {
        name: "Workplace pension, Nothing besides what goes in from your salary",
      }),
    ).toBeOnTheScreen();
    expect(screen.queryByText("£96,000")).toBeNull();
  });

  it("two pots: each with its balance, tabular, and a past pot says so", async () => {
    await draw(potListStates.twoPots);
    expect(
      screen.getByRole("link", { name: "Workplace pot, £250 a month, £150,000" }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole("link", { name: "Old pot, Past pot with nothing going in, £40,000" }),
    ).toBeOnTheScreen();
    expect(textStyle(screen.getByText("£40,000").props.style).fontVariant).toEqual([
      "tabular-nums",
    ]);
  });

  it("a current pot with no payment of its own and no salary contributions says none is set", async () => {
    await draw({ ...potListStates.owner, paysFromSalary: false });
    expect(
      screen.getByRole("link", { name: "Workplace pension, No monthly payment set" }),
    ).toBeOnTheScreen();
  });

  it("each row has the sky tile, the pension's area colour", async () => {
    await draw(potListStates.owner);
    const tile = screen.getByTestId("pot-list-row-workplace-tile", { includeHiddenElements: true });
    // The stamp's ring and glyph in the pension ink, chart.series6 (IconTile), as an ARGB brush.
    const sky = (0xff_00_00_00 | Number.parseInt(light.colors["chart.series6"].slice(1), 16)) >>> 0;
    expect(JSON.stringify(tile)).toContain(`"payload":${sky}`);
  });

  it("a row opens that pot's edit form, named as web's Edit button", async () => {
    const onEdit = jest.fn();
    await draw({ ...potListStates.twoPots, onEdit });
    const row = screen.getByRole("link", {
      name: "Old pot, Past pot with nothing going in, £40,000",
    });
    expect(row.props.accessibilityHint).toBe("Edit Old pot");
    await userEvent.setup().press(row);
    expect(onEdit).toHaveBeenCalledWith("old");
  });

  it("offline the rows are read-only: no link", async () => {
    await draw(potListStates.offline);
    expect(screen.queryAllByRole("link")).toHaveLength(0);
    expect(
      screen.getByLabelText("Old pot, Past pot with nothing going in, £40,000"),
    ).toBeOnTheScreen();
  });

  it("past eight pots, the rest wait behind Show all pots", async () => {
    await draw(potListStates.long);
    expect(screen.getAllByRole("link")).toHaveLength(8);
    await userEvent.setup().press(screen.getByText("Show all pots"));
    expect(screen.getAllByRole("link")).toHaveLength(10);
  });

  it("a pot's row starts on the card's own padding, not that and its own", async () => {
    await draw(potListStates.owner);
    const row = screen.getByTestId("pot-list-row-workplace");
    const own = viewStyle(row.props.style).paddingHorizontal;
    expect(own).toBe(16);
    expect(viewStyle(row.parent?.props.style).marginHorizontal).toBe(-16);
  });

  it("no pots draws nothing", async () => {
    await draw({ pots: [], paysFromSalary: false });
    expect(screen.queryByTestId("pot-list")).toBeNull();
  });

  it.each(Object.entries(potListStates))("%s holds at 200%% text", async (_name, props) => {
    await expectHoldsAtDoubleText(<PotList {...props} />);
  });
});
