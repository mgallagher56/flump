import { fireEvent, render, screen, userEvent, within } from "@testing-library/react-native";
import { stringProp } from "../../testing/hostTree";
import { textStyle, viewStyle } from "../../testing/styles";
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

const middle = () =>
  within(screen.getByTestId("budget-ring-middle", HIDDEN))
    .getAllByText(/./, HIDDEN)
    .map((node) => [node.props.children].flat().join(""))
    .join(", ");
const press = (id: string) =>
  userEvent.setup().press(screen.getByTestId(`budget-categories-${id}`));
// At 200% text the ring stays its own size, with its words under it. Its right edge is a quarter of
// the way round, inside Housing's 47.5%.
const touch = () =>
  fireEvent.press(screen.getByTestId("budget-ring-touch", HIDDEN), {
    nativeEvent: { locationX: 193, locationY: 104 },
  });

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
      // Of 1,810: 950 is 52.5%, 295 is 16.3%, 565 is 31.2%.
      "Housing, Renting, £950, 52% of going out",
      "Bills, £295, 16% of going out",
      "Expenses, £565, 31% of going out",
    ]);
    // No edit action unless the screen offers one.
    expect(screen.queryByRole("button", { name: "Edit budget" })).toBeNull();
  });

  it("savings and a figure not set have no share of going out", async () => {
    await draw({
      goingOut: 1810,
      rows: [
        {
          category: "savings",
          total: 150,
          count: 2,
          notSet: false,
          entries: [
            { id: "easy", name: "Easy access", figure: { kind: "amount", monthly: 150 } },
            { id: "isa", name: "ISA saving", figure: { kind: "notSet" } },
          ],
        },
      ],
    });
    await userEvent.setup().press(screen.getByRole("button", { name: /^Savings/ }));
    expect(screen.getByLabelText("Easy access, £150")).toBeOnTheScreen();
    expect(screen.getByLabelText(/^ISA saving, /)).toBeOnTheScreen();
    expect(screen.queryByText(/% of|^\d+%$/)).toBeNull();
  });

  it("opens one category at a time, its entries read only with their figures", async () => {
    await draw(budgetCategoryListStates.renter);
    const user = userEvent.setup();
    const expenses = screen.getByRole("button", { name: /^Expenses, £565/ });
    expect(expenses.props.accessibilityState).toMatchObject({ expanded: false });
    expect(screen.queryByText("Groceries")).toBeNull();
    await user.press(expenses);
    expect(
      screen.getByRole("button", { name: /^Expenses, £565/ }).props.accessibilityState,
    ).toMatchObject({ expanded: true });
    expect(screen.getByLabelText("Groceries, £250, 14% of going out")).toBeOnTheScreen();
    expect(screen.getByLabelText("Travel, £120, 7% of going out")).toBeOnTheScreen();
    // Of the £1,810 going out: 250 is 13.8%, 120 is 6.6% and, below, 115 is 6.4%.
    // Opening another closes the first.
    await user.press(screen.getByRole("button", { name: /^Bills, £295/ }));
    expect(screen.queryByText("Groceries")).toBeNull();
    expect(screen.getByLabelText("Council tax, £115, 6% of going out")).toBeOnTheScreen();
    // Pressing the open one closes it.
    await user.press(screen.getByRole("button", { name: /^Bills, £295/ }));
    expect(screen.queryByText("Council tax")).toBeNull();
  });

  it("a single entry shows its name only: its figure would repeat the row's", async () => {
    await draw(budgetCategoryListStates.renter);
    await userEvent.setup().press(screen.getByRole("button", { name: /^Housing, Renting, £950/ }));
    expect(screen.getByLabelText("Rent")).toBeOnTheScreen();
  });

  it("a linked line that is not set reads Not set with its source, never £0", async () => {
    await draw(budgetCategoryListStates.notSet);
    const row = screen.getByRole("button", { name: "Savings, Not part of going out, Not set" });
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
      name: "Housing, Mortgage, £1,250 a month, 100% of going out, open the mortgage page",
    });
    await userEvent.setup().press(link);
    expect(go).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("Rent")).toBeNull();
  });

  describe("with the person's own categories", () => {
    it("groups them in Other, which opens to list them, with savings last", async () => {
      await draw(budgetCategoryListStates.ownCategories);
      // Other: 120 + 70 = 190, 9.5% of 2,000, so 10%.
      const other = screen.getByRole("button", {
        name: "Other, Car and Pets, £190, 10% of going out",
      });
      expect(middle()).toBe("Going out, £2,000, a month");
      expect(screen.queryByTestId("budget-categories-car")).toBeNull();
      await userEvent.setup().press(other);
      expect(middle()).toBe("Other, £190, 10% of going out");
      expect(screen.getByRole("button", { name: "Car, £120, 6% of going out" })).toBeOnTheScreen();
      expect(screen.getByRole("button", { name: "Pets, £70, 4% of going out" })).toBeOnTheScreen();
      expect(
        screen
          .getAllByRole("button")
          .map((b) => stringProp(b, "accessibilityLabel"))
          .at(-1),
      ).toBe("Savings, Not part of going out, £150");
      await press("group-other");
      expect(screen.queryByTestId("budget-categories-car")).toBeNull();
      expect(middle()).toBe("Going out, £2,000, a month");
    });

    it("keeps Other open while one of its categories is, and closes it for another row", async () => {
      await draw(budgetCategoryListStates.ownCategories);
      await press("group-other");
      await press("car");
      expect(screen.getByTestId("budget-categories-car-entries")).toBeOnTheScreen();
      expect(middle()).toBe("Other, £190, 10% of going out");
      await press("bills");
      expect(screen.queryByTestId("budget-categories-car")).toBeNull();
      // 295 of 2,000 is 14.75%.
      expect(middle()).toBe("Bills, £295, 15% of going out");
    });

    it("keeps an open category in view when Other forms around it", async () => {
      const { ownCategories } = budgetCategoryListStates;
      const list = (rows: BudgetCategoryListProps["rows"]) => (
        <ThemeProvider scheme="light">
          <BudgetCategoryList {...ownCategories} rows={rows} />
        </ThemeProvider>
      );
      const { rerender } = await draw({
        ...ownCategories,
        rows: ownCategories.rows.filter((row) => row.category !== "car"),
      });
      await press("pets");
      expect(middle()).toBe("Pets, £70, 4% of going out");
      await rerender(list(ownCategories.rows));
      expect(screen.getByTestId("budget-categories-pets-entries")).toBeOnTheScreen();
    });

    it("shows a touched slice's figures without opening its row, and lets it go when touched again", async () => {
      await draw(budgetCategoryListStates.ownCategories);
      await touch();
      expect(middle()).toBe("Housing, £950, 48% of going out");
      expect(screen.queryByText("Rent")).toBeNull();
      await touch();
      expect(middle()).toBe("Going out, £2,000, a month");
    });
  });

  it("leaves no gap between rows, so a chosen row's tint reaches the next row's line", async () => {
    await draw(budgetCategoryListStates.renter);
    const rows = viewStyle(screen.getByTestId("budget-categories-rows").props.style);
    expect(rows.gap ?? 0).toBe(0);
  });

  it("draws no ring for one category or an unknown total", async () => {
    await draw(budgetCategoryListStates.mortgageLink);
    expect(screen.queryByTestId("budget-ring", HIDDEN)).toBeNull();
    await draw({ ...budgetCategoryListStates.renter, goingOut: null });
    expect(screen.queryByTestId("budget-ring", HIDDEN)).toBeNull();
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
    await userEvent.setup().press(screen.getByRole("button", { name: /^Expenses, £565/ }));
    const row = within(screen.getByTestId("budget-categories-expenses-words", HIDDEN));
    expect(row.queryByText("£565", HIDDEN) !== null).toBe(under);
    const entry = within(screen.getByTestId("budget-categories-entry-travel-words", HIDDEN));
    expect(entry.queryByText("£120", HIDDEN) !== null).toBe(under);
    // Shown once either way.
    const head = within(screen.getByTestId("budget-categories-expenses", HIDDEN));
    expect(head.getAllByText("£565", HIDDEN)).toHaveLength(1);
    expect(screen.getAllByText("£120", HIDDEN)).toHaveLength(1);
  });
});
