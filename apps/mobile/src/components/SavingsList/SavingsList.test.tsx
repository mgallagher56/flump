import { light } from "@flump/tokens/native";
import { render, screen, userEvent } from "@testing-library/react-native";
import { textStyle, viewStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { SavingsList } from "./SavingsList";
import type { SavingsListProps } from "./SavingsList";
import { savingsListStates } from "./SavingsList.states";

const draw = (props: SavingsListProps) =>
  render(
    <ThemeProvider scheme="light">
      <SavingsList {...props} />
    </ThemeProvider>,
  );

/** A hex colour as react-native-svg's ARGB brush integer. */
const argb = (hex: string) => (0xff_00_00_00 | Number.parseInt(hex.slice(1), 16)) >>> 0;

describe("SavingsList", () => {
  it("web's heading and sentence, then one row an account read as name and balance", async () => {
    await draw(savingsListStates.owner);
    expect(screen.getByRole("header", { name: "Your accounts" })).toBeOnTheScreen();
    expect(screen.getByText("Select an account to see or change its details.")).toBeOnTheScreen();
    // One kind only: no kind line, as web's.
    expect(screen.getByRole("link", { name: "Easy access savings, £7,600" })).toBeOnTheScreen();
    expect(screen.getByRole("link", { name: "Cash ISA, £10,000" })).toBeOnTheScreen();
  });

  it("a list that mixes kinds says each row's kind", async () => {
    await draw(savingsListStates.mixed);
    expect(
      screen.getByRole("link", { name: "Easy access savings, Savings, £8,200" }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole("link", { name: "Stocks and shares ISA, Investment, £15,500" }),
    ).toBeOnTheScreen();
  });

  it("the balance is tabular in the ordinary text colour; the tile is sage", async () => {
    await draw(savingsListStates.owner);
    const style = textStyle(screen.getByText("£7,600").props.style);
    expect(style.color).toBe(light.colors["text.primary"]);
    expect(style.fontVariant).toEqual(["tabular-nums"]);
    expect(
      screen.getByTestId("savings-list-header-tile", { includeHiddenElements: true }),
    ).toBeTruthy();
    // The stamp's ring and glyph in the savings ink, chart.series2 (IconTile's sage).
    expect(JSON.stringify(screen.toJSON())).toContain(
      `"payload":${argb(light.colors["chart.series2"])}`,
    );
  });

  it("pressing a row opens that account's edit form", async () => {
    const onEdit = jest.fn();
    await draw({ ...savingsListStates.owner, onEdit });
    await userEvent.setup().press(screen.getByRole("link", { name: /^Cash ISA/ }));
    expect(onEdit).toHaveBeenCalledWith("isa");
    expect(screen.getByRole("link", { name: /^Cash ISA/ }).props.accessibilityHint).toBe(
      "Edit Cash ISA",
    );
  });

  it("eight rows show; the rest sit behind Show all", async () => {
    await draw(savingsListStates.long);
    // The control starts where the rows' words do (spacing.4), not at the card's edge.
    expect(
      viewStyle(screen.getByTestId("savings-list-more-toggle").props.style).paddingHorizontal,
    ).toBe(16);
    expect(screen.getAllByRole("link")).toHaveLength(8);
    expect(screen.queryByLabelText(/^Saver 9,/)).toBeNull();
    await userEvent.setup().press(screen.getByText("Show all"));
    expect(screen.getAllByRole("link")).toHaveLength(10);
    expect(screen.getByText("Show fewer")).toBeOnTheScreen();
  });

  it("offline the rows are read-only", async () => {
    await draw(savingsListStates.offline);
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.getByLabelText("Easy access savings, £7,600")).toBeOnTheScreen();
  });

  it.each(Object.entries(savingsListStates))("%s holds at 200%% text", async (_name, props) => {
    await expectHoldsAtDoubleText(<SavingsList {...props} />);
  });
});
