import { act, render, screen, userEvent, within } from "@testing-library/react-native";
import { stringProp } from "../../testing/hostTree";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { BudgetEditor } from "./BudgetEditor";
import type { BudgetEditorProps } from "./BudgetEditor";
import { budgetEditorStates } from "./BudgetEditor.states";

const HIDDEN = { includeHiddenElements: true } as const;

const draw = (props: BudgetEditorProps) =>
  render(
    <ThemeProvider scheme="light">
      <BudgetEditor {...props} />
    </ThemeProvider>,
  );

describe("BudgetEditor", () => {
  it("lists Money in first, then each category, with web's add buttons", async () => {
    await draw(budgetEditorStates.renter);
    expect(screen.getAllByRole("header").map((h) => stringProp(h, "children"))).toEqual([
      "Edit your budget",
      "Money in",
      "Housing",
      "Bills",
      "Savings",
      "Pets",
    ]);
    expect(screen.getByRole("button", { name: "Add income" })).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Add to housing" })).toBeOnTheScreen();
    expect(screen.getByText("No entries added")).toBeOnTheScreen();
  });

  it("an own entry is one control that opens it; Add opens its category", async () => {
    const onEdit = jest.fn();
    const onAdd = jest.fn();
    await draw({ ...budgetEditorStates.renter, onEdit, onAdd });
    const user = userEvent.setup();
    await user.press(screen.getByRole("button", { name: "Rent, £950 a month" }));
    expect(onEdit).toHaveBeenCalledWith("rent");
    await user.press(screen.getByRole("button", { name: "Add to savings" }));
    expect(onAdd).toHaveBeenCalledWith("savings");
  });

  it("a joint entry opens its form too, and says whose it is", async () => {
    const onEdit = jest.fn();
    await draw({ ...budgetEditorStates.renter, onEdit });
    expect(screen.getByText("Joint, 50%")).toBeOnTheScreen();
    await userEvent.setup().press(screen.getByTestId("budget-editor-row-shared"));
    expect(onEdit).toHaveBeenCalledWith("shared");
  });

  it("a linked line that is not set reads Not set, never £0", async () => {
    await draw(budgetEditorStates.linkedNotSet);
    expect(screen.getByRole("button", { name: "Take-home pay, Not set" })).toBeOnTheScreen();
    expect(screen.queryByText("£0")).toBeNull();
  });

  it("an entry's offer is its own button, named with the entry", async () => {
    const onUse = jest.fn(async () => undefined);
    const onEdit = jest.fn();
    await draw({
      ...budgetEditorStates.renter,
      onEdit,
      sections: budgetEditorStates.renter.sections.map((section) => ({
        ...section,
        rows: section.rows.map((row) =>
          "offer" in row ? { ...row, offer: { ...row.offer, onUse } } : row,
        ),
      })),
    });
    await userEvent
      .setup()
      .press(screen.getByRole("button", { name: "Link Monthly saving to Easy access savings" }));
    expect(onUse).toHaveBeenCalledTimes(1);
    expect(onEdit).not.toHaveBeenCalled();
  });

  it("Add category opens the form, and only an empty category of their own can be removed", async () => {
    const onAddCategory = jest.fn();
    const onRemove = jest.fn(async () => undefined);
    await draw({
      ...budgetEditorStates.renter,
      onAddCategory,
      sections: budgetEditorStates.renter.sections.map((section) =>
        "onRemove" in section ? { ...section, onRemove } : section,
      ),
    });
    const user = userEvent.setup();
    await user.press(screen.getByRole("button", { name: "Add category" }));
    expect(onAddCategory).toHaveBeenCalledTimes(1);
    expect(screen.getAllByRole("button", { name: /^Remove / })).toHaveLength(1);
    await user.press(screen.getByRole("button", { name: "Remove pets" }));
    expect(onRemove).toHaveBeenCalledTimes(1);
  });

  it("Finish editing calls back", async () => {
    const onFinish = jest.fn();
    await draw({ ...budgetEditorStates.renter, onFinish });
    await userEvent.setup().press(screen.getByRole("button", { name: "Finish editing" }));
    expect(onFinish).toHaveBeenCalledTimes(1);
  });

  it("Finish editing waits for a child cost on its way, so a failed one is seen", async () => {
    let finish: ((result: "failed") => void) | undefined;
    const onFinish = jest.fn();
    await draw({
      ...budgetEditorStates.renter,
      onFinish,
      childCosts: {
        ...budgetEditorStates.renter.childCosts,
        onAdd: () =>
          new Promise((resolve) => {
            finish = resolve;
          }),
      },
    });
    const user = userEvent.setup();
    await user.press(screen.getByRole("button", { name: "Costs for children" }));
    await user.press(screen.getByRole("button", { name: "Add pocket money" }));
    await user.press(screen.getByRole("button", { name: "Finish editing" }));
    expect(onFinish).not.toHaveBeenCalled();
    await act(async () => finish?.("failed"));
    expect(
      screen.getByText("We could not add that item. Nothing has changed. Try again."),
    ).toBeOnTheScreen();
    await user.press(screen.getByRole("button", { name: "Finish editing" }));
    expect(onFinish).toHaveBeenCalledTimes(1);
  });

  it("shows pence on fractional amounts and whole pounds on whole amounts", async () => {
    await draw({
      ...budgetEditorStates.renter,
      sections: [
        {
          category: "expenses",
          rows: [
            // Hand-worked: 12.34 has 34 pence -> £12.34; 12.5 has 50 pence -> £12.50.
            { id: "coffee", name: "Coffee", amount: 12.34, frequency: "monthly" },
            {
              id: "streaming",
              name: "Streaming",
              amount: 12.5,
              frequency: "monthly",
            },
            // Whole pounds stay whole: 12 -> £12; 12.999 rounds to 1300 pence -> £13.
            { id: "club", name: "Club", amount: 12, frequency: "monthly" },
            { id: "pass", name: "Pass", amount: 12.999, frequency: "monthly" },
          ],
        },
      ],
    });
    expect(screen.getByRole("button", { name: "Coffee, £12.34 a month" })).toBeOnTheScreen();
    expect(screen.getByText("£12.34")).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Streaming, £12.50 a month" })).toBeOnTheScreen();
    expect(screen.getByText("£12.50")).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Club, £12 a month" })).toBeOnTheScreen();
    expect(screen.getByText("£12")).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Pass, £13 a month" })).toBeOnTheScreen();
    expect(screen.getByText("£13")).toBeOnTheScreen();
  });

  it.each(Object.entries(budgetEditorStates))("%s holds at 200%% text", async (_n, props) => {
    await expectHoldsAtDoubleText(<BudgetEditor {...props} />);
  });

  it.each([
    [1.4, false],
    [1.5, true],
  ])("at %s times text, a row's amount under its name: %s", async (scale, under) => {
    await render(
      <ThemeProvider scheme="light" textScale={scale}>
        <BudgetEditor {...budgetEditorStates.renter} />
      </ThemeProvider>,
    );
    const words = within(screen.getByTestId("budget-editor-row-salary-words", HIDDEN));
    expect(words.queryByText("£2,085", HIDDEN) !== null).toBe(under);
    expect(screen.getAllByText("£2,085", HIDDEN)).toHaveLength(1);
  });
});
