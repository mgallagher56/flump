import { light, spacing } from "@flump/tokens/native";
import { render, screen, userEvent } from "@testing-library/react-native";
import { inkedPaths } from "../../testing/hostTree";
import { textStyle, viewStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { IconTile } from "../IconTile/IconTile";
import { DebtList } from "./DebtList";
import type { DebtListProps } from "./DebtList";
import { debtListStates } from "./DebtList.states";
import { linkInset } from "./DebtList.styles";

const draw = (props: DebtListProps) =>
  render(
    <ThemeProvider scheme="light">
      <DebtList {...props} />
    </ThemeProvider>,
  );

describe("DebtList", () => {
  it("web's heading, then one row a debt read as name, type and amount owed", async () => {
    await draw(debtListStates.owner);
    expect(screen.getByRole("header", { name: "Your debts" })).toBeOnTheScreen();
    expect(screen.getByRole("link", { name: "Car loan, Loan, £8,400" })).toBeOnTheScreen();
    expect(
      screen.getByRole("link", { name: "Credit card, Credit card, £1,200" }),
    ).toBeOnTheScreen();
  });

  it("an amount owed is positive, tabular and in the ordinary text colour, never red", async () => {
    await draw(debtListStates.owner);
    const style = textStyle(screen.getByText("£8,400").props.style);
    expect(style.color).toBe(light.colors["text.primary"]);
    expect(style.fontVariant).toEqual(["tabular-nums"]);
    expect(JSON.stringify(screen.toJSON())).not.toContain(light.colors["status.danger.text"]);
  });

  it.each([
    ["row-car", "hand-coins"],
    ["row-card", "credit-card"],
    ["overdrawn-current", "wallet"],
  ] as const)("%s leads with its account's icon, as web's: %s", async (row, icon) => {
    const { unmount } = await render(
      <ThemeProvider scheme="light">
        <IconTile name={icon} tone="apricot" />
      </ThemeProvider>,
    );
    const shapes = inkedPaths().map((path) => JSON.stringify(path.props.d));
    await unmount();
    expect(shapes.length).toBeGreaterThan(0);
    await draw({ ...debtListStates.owner, overdrawn: debtListStates.overdrawn.overdrawn });
    const tile = JSON.stringify(
      screen.getByTestId(`debt-list-${row}-tile`, { includeHiddenElements: true }),
    );
    for (const shape of shapes) {
      expect(tile).toContain(shape);
    }
  });

  it("the heading's tile is apricot, the debt colour", async () => {
    await draw(debtListStates.owner);
    const tile = screen.getByTestId("debt-list-header-tile", { includeHiddenElements: true });
    expect(tile).toBeTruthy();
    // The stamp's ring and glyph in the debt ink, chart.series3 (IconTile), as native's ARGB brush.
    const apricot =
      (0xff_00_00_00 | Number.parseInt(light.colors["chart.series3"].slice(1), 16)) >>> 0;
    expect(JSON.stringify(screen.toJSON())).toContain(`"payload":${apricot}`);
  });

  it("pressing a row opens that debt's edit form", async () => {
    const onEdit = jest.fn();
    await draw({ ...debtListStates.owner, onEdit });
    await userEvent.setup().press(screen.getByRole("link", { name: /^Credit card/ }));
    expect(onEdit).toHaveBeenCalledWith("card");
    expect(screen.getByRole("link", { name: /^Car loan/ }).props.accessibilityHint).toBe(
      "Edit Car loan",
    );
  });

  it("an overdrawn current account's row comes after the debts and opens its account, not the form", async () => {
    const onEdit = jest.fn();
    const onOpenAccount = jest.fn();
    await draw({ ...debtListStates.overdrawn, onEdit, onOpenAccount });
    const row = screen.getByRole("link", {
      name: "Everyday, Current account below zero, Overdraft limit £500, £240",
    });
    expect(row.props.accessibilityHint).toBe("View Everyday");
    await userEvent.setup().press(row);
    expect(onOpenAccount).toHaveBeenCalledWith("current");
    expect(onEdit).not.toHaveBeenCalled();
  });

  it("a row's link names the month set, or offers one, and opens the month, not the form", async () => {
    const onEdit = jest.fn();
    const onOpenPayoffMonth = jest.fn();
    await draw({ ...debtListStates.payoffMonths, onEdit, onOpenPayoffMonth });
    expect(screen.getByText("Paid off by June 2027")).toBeOnTheScreen();
    expect(screen.getByRole("link", { name: "Car loan: Paid off by June 2027" })).toBeOnTheScreen();
    await userEvent
      .setup()
      .press(screen.getByRole("link", { name: "Set a month to finish by for Credit card" }));
    expect(onOpenPayoffMonth.mock.calls).toEqual([["card"]]);
    expect(onEdit).not.toHaveBeenCalled();
  });

  it("a row stays the same control when its link arrives, so a press on it is not lost", async () => {
    await draw({ ...debtListStates.owner, onOpenPayoffMonth: jest.fn() });
    const row = screen.getByTestId("debt-list-row-car");
    await screen.rerender(
      <ThemeProvider scheme="light">
        <DebtList {...debtListStates.payoffMonths} />
      </ThemeProvider>,
    );
    expect(screen.getByText("Paid off by June 2027")).toBeOnTheScreen();
    expect(screen.getByTestId("debt-list-row-car")).toBe(row);
  });

  it.each([
    // 16 to the card's edge + a 40 tile + 12 between them.
    [1, 68],
    // The tile grows with the text: 16 + 40 x 1.2 + 12.
    [1.2, 76],
    // From 150% the row keeps its tile at 40.
    [1.5, 68],
  ])("at text scale %s the link starts %s points in, under the row's words", (scale, inset) => {
    expect(linkInset(spacing, scale)).toBe(inset);
  });

  it("eight rows show; the rest sit behind Show all 10 debts", async () => {
    await draw(debtListStates.long);
    // The control starts where the rows' words do (spacing.4), not at the card's edge.
    expect(
      viewStyle(screen.getByTestId("debt-list-more-toggle").props.style).paddingHorizontal,
    ).toBe(16);
    expect(screen.getAllByRole("link")).toHaveLength(8);
    expect(screen.queryByLabelText(/^Card 9,/)).toBeNull();
    await userEvent.setup().press(screen.getByText("Show all 10 debts"));
    expect(screen.getAllByRole("link")).toHaveLength(10);
    expect(screen.getByText("Hide the rest")).toBeOnTheScreen();
  });

  it("overdrawn rows count inside the cap of eight; the rest sit behind Show all 10 debts", async () => {
    const debts = Array.from({ length: 6 }, (_, i) => ({
      id: `d${i}`,
      name: `Card ${i}`,
      type: "Credit Card",
      detail: "Credit card",
      balance: 100,
    }));
    const overdrawn = Array.from({ length: 4 }, (_, i) => ({
      id: `c${i}`,
      name: `Current ${i}`,
      type: "Current",
      detail: "Current account below zero",
      balance: 20,
    }));
    await draw({ debts, overdrawn, onEdit: jest.fn(), onOpenAccount: jest.fn() });
    expect(screen.getAllByRole("link")).toHaveLength(8);
    expect(screen.queryByLabelText(/^Current 2,/)).toBeNull();
    await userEvent.setup().press(screen.getByText("Show all 10 debts"));
    expect(screen.getAllByRole("link")).toHaveLength(10);
  });

  it("offline the rows are read-only", async () => {
    await draw(debtListStates.offline);
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.getByLabelText("Car loan, Loan, £8,400")).toBeOnTheScreen();
  });

  it.each(Object.entries(debtListStates))("%s holds at 200%% text", async (_name, props) => {
    await expectHoldsAtDoubleText(<DebtList {...props} />);
  });
});
