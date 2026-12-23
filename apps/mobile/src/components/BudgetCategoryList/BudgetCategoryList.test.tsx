import { render, screen, userEvent, within } from "@testing-library/react-native";
import { stringProp } from "../../testing/hostTree";
import { textStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { BudgetCategoryList, categoryIcon } from "./BudgetCategoryList";
import type { BudgetCategoryListProps } from "./BudgetCategoryList";
import { budgetCategoryListStates } from "./BudgetCategoryList.states";

const HIDDEN = { includeHiddenElements: true } as const;

const draw = (props: BudgetCategoryListProps) =>
  render(
    <ThemeProvider scheme="light">
      <BudgetCategoryList {...props} />
    </ThemeProvider>,
  );

describe("BudgetCategoryList", () => {
  it("draws the ledger: web's stamp per category and the amount bold in its own column (A7)", async () => {
    // Web's categoryIcons.ts; a custom category takes the folder.
    expect(
      ["housing", "bills", "expenses", "savings", "income", "debt", "Pets"].map(categoryIcon),
    ).toEqual(["house", "zap", "credit-card", "piggy-bank", "briefcase", "landmark", "folder"]);
    await draw(budgetCategoryListStates.renter);
    const amount = screen.getByText("£950", { includeHiddenElements: true });
    expect(textStyle(amount.props.style)).toMatchObject({ fontWeight: "600", fontSize: 18 });
  });

  it("lists the rows in the engine's order, each one control naming the tenure and figure", async () => {
    await draw(budgetCategoryListStates.renter);
    expect(screen.getByRole("header", { name: "Where your money goes" })).toBeOnTheScreen();
    const rows = screen.getAllByRole("button");
    expect(rows.map((r) => stringProp(r, "accessibilityLabel"))).toEqual([
      "Housing, Renting, £950",
      "Expenses, £565",
      "Bills, £295",
    ]);
    // No edit action unless the screen offers one.
    expect(screen.queryByRole("button", { name: "Edit budget" })).toBeNull();
  });

  it("opens one category at a time, its entries read only with their figures", async () => {
    await draw(budgetCategoryListStates.renter);
    const user = userEvent.setup();
    const expenses = screen.getByRole("button", { name: "Expenses, £565" });
    expect(expenses.props.accessibilityState).toMatchObject({ expanded: false });
    expect(screen.queryByText("Groceries")).toBeNull();
    await user.press(expenses);
    expect(
      screen.getByRole("button", { name: "Expenses, £565" }).props.accessibilityState,
    ).toMatchObject({ expanded: true });
    expect(screen.getByLabelText("Groceries, £250")).toBeOnTheScreen();
    expect(screen.getByLabelText("Travel, £120")).toBeOnTheScreen();
    // Opening another closes the first.
    await user.press(screen.getByRole("button", { name: "Bills, £295" }));
    expect(screen.queryByText("Groceries")).toBeNull();
    expect(screen.getByLabelText("Council tax, £115")).toBeOnTheScreen();
    // Pressing the open one closes it.
    await user.press(screen.getByRole("button", { name: "Bills, £295" }));
    expect(screen.queryByText("Council tax")).toBeNull();
  });

  it("a single entry shows its name only: its figure would repeat the row's", async () => {
    await draw(budgetCategoryListStates.renter);
    await userEvent.setup().press(screen.getByRole("button", { name: "Housing, Renting, £950" }));
    expect(screen.getByLabelText("Rent")).toBeOnTheScreen();
  });

  it("a linked line that is not set reads Not set with its source, never £0", async () => {
    await draw(budgetCategoryListStates.notSet);
    const row = screen.getByRole("button", { name: "Savings, Not set" });
    await userEvent.setup().press(row);
    expect(
      screen.getByLabelText(
        "ISA saving, Not set, Linked to Stocks ISA, which has no monthly saving saved",
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByText("£0")).toBeNull();
  });

  it("a mortgage holder's housing row is a link that says where it goes", async () => {
    const go = jest.fn();
    await draw({ ...budgetCategoryListStates.mortgageLink, linkFor: () => go });
    const link = screen.getByRole("link", {
      name: "Housing, Mortgage, £1,250 a month, open the mortgage page on the website",
    });
    await userEvent.setup().press(link);
    expect(go).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("Rent")).toBeNull();
  });

  it("Edit budget calls back", async () => {
    const onEditBudget = jest.fn();
    await draw({ ...budgetCategoryListStates.withEdit, onEditBudget });
    await userEvent.setup().press(screen.getByRole("button", { name: "Edit budget" }));
    expect(onEditBudget).toHaveBeenCalledTimes(1);
  });

  it.each(Object.entries(budgetCategoryListStates))("%s holds at 200%% text", async (_n, props) => {
    await expectHoldsAtDoubleText(<BudgetCategoryList {...props} />);
  });

  it.each([
    [1.4, false],
    [1.5, true],
  ])("at %s times text, a row's and an entry's amount under its name: %s", async (scale, under) => {
    // Beside it, iOS's largest text left the names a few points ("Housi / ng", then one letter a line).
    await render(
      <ThemeProvider scheme="light" textScale={scale}>
        <BudgetCategoryList {...budgetCategoryListStates.renter} />
      </ThemeProvider>,
    );
    await userEvent.setup().press(screen.getByRole("button", { name: "Expenses, £565" }));
    const row = within(screen.getByTestId("budget-categories-expenses-words", HIDDEN));
    expect(row.queryByText("£565", HIDDEN) !== null).toBe(under);
    const entry = within(screen.getByTestId("budget-categories-entry-travel-words", HIDDEN));
    expect(entry.queryByText("£120", HIDDEN) !== null).toBe(under);
    // Shown once either way.
    expect(screen.getAllByText("£565", HIDDEN)).toHaveLength(1);
    expect(screen.getAllByText("£120", HIDDEN)).toHaveLength(1);
  });
});
