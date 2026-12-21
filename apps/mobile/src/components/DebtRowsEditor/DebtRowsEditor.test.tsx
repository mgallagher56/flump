import type { DebtMethodsRow } from "@flump/finance-engine/calculators";
import { render, screen, userEvent } from "@testing-library/react-native";
import { useState } from "react";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { DebtRowsEditor } from "./DebtRowsEditor";
import { debtRowsEditorStates } from "./DebtRowsEditor.states";

/** The editor holding its rows, as the screen does; `seen` gets every list it reports. */
function Holder({
  start,
  seen,
}: {
  start: ReadonlyArray<DebtMethodsRow>;
  seen: (rows: Array<DebtMethodsRow>) => void;
}) {
  const [rows, setRows] = useState<ReadonlyArray<DebtMethodsRow>>(start);
  return (
    <DebtRowsEditor
      rows={rows}
      onRowsChange={(next) => {
        seen(next);
        setRows(next);
      }}
    />
  );
}

type Seen = jest.Mock<undefined, [Array<DebtMethodsRow>]>;
const seenRows = (): Seen => jest.fn<undefined, [Array<DebtMethodsRow>]>();

const draw = (start: ReadonlyArray<DebtMethodsRow>, seen: Seen = seenRows()) =>
  render(
    <ThemeProvider scheme="light">
      <Holder start={start} seen={seen} />
    </ThemeProvider>,
  );

const last = (seen: Seen): Array<DebtMethodsRow> => seen.mock.calls.at(-1)?.[0] ?? [];

describe("DebtRowsEditor", () => {
  it("shows each debt's legend and balance; the rate and minimum start closed", async () => {
    await draw(debtRowsEditorStates.examples.rows);
    expect(screen.getByText("Debt 1: credit card")).toBeOnTheScreen();
    expect(screen.getByText("Debt 2: personal loan")).toBeOnTheScreen();
    expect(screen.getByLabelText("Debt 1: credit card, Balance")).toHaveDisplayValue("4,500");
    expect(screen.queryByTestId("debt-rows-d1-rate")).toBeNull();
  });

  it("Edit opens a debt's rate and minimum, says it is open, and changes are reported", async () => {
    const seen = seenRows();
    await draw(debtRowsEditorStates.examples.rows, seen);
    const user = userEvent.setup();
    const edit = screen.getByRole("button", { name: "Edit debt 1 rate and minimum payment" });
    expect(edit.props.accessibilityState).toMatchObject({ expanded: false });
    await user.press(edit);
    expect(edit.props.accessibilityState).toMatchObject({ expanded: true });
    expect(screen.getByTestId("debt-rows-d1-minimum")).toHaveDisplayValue("115");
    await user.clear(screen.getByTestId("debt-rows-d1-rate"));
    await user.type(screen.getByTestId("debt-rows-d1-rate"), "150");
    // The engine's debtRowRate holds a rate at 100%.
    expect(last(seen)[0]?.apr).toBe(100);
    await user.clear(screen.getByTestId("debt-rows-d1-minimum"));
    expect(last(seen)[0]?.minimum).toBeNull();
  });

  it("Add a debt adds an empty debt with its fields open; Remove takes one away", async () => {
    const seen = seenRows();
    await draw(debtRowsEditorStates.examples.rows, seen);
    const user = userEvent.setup();
    await user.press(screen.getByRole("button", { name: "Add a debt" }));
    expect(last(seen)).toHaveLength(3);
    expect(last(seen)[2]).toMatchObject({ id: "d3", balance: null, apr: null, minimum: null });
    expect(screen.getByText("Debt 3")).toBeOnTheScreen();
    expect(screen.getByTestId("debt-rows-d3-rate")).toHaveDisplayValue("");
    await user.press(screen.getByRole("button", { name: "Remove debt 1" }));
    expect(last(seen).map((row) => row.id)).toEqual(["d2", "d3"]);
    // The loan is now the first debt.
    expect(screen.getByText("Debt 1: personal loan")).toBeOnTheScreen();
  });

  it("a rate it cannot read is not sent: the debt keeps its last rate and the field says why", async () => {
    const seen = seenRows();
    await draw(debtRowsEditorStates.examples.rows, seen);
    const u = userEvent.setup();
    await u.press(screen.getByTestId("debt-rows-d1-edit"));
    await u.type(screen.getByTestId("debt-rows-d1-rate"), "5");
    // "24.95" takes two decimals where one is allowed: nothing is sent, so the rate stays 24.9.
    expect(screen.getByTestId("debt-rows-d1-rate")).toHaveDisplayValue("24.95");
    expect(seen).not.toHaveBeenCalled();
    expect(
      screen.getByText("Enter a percentage with up to 1 decimal place, such as 24.9."),
    ).toBeOnTheScreen();
    // Closing the debt's fields drops the words with them; the rate shows 24.9 again on opening.
    await u.press(screen.getByTestId("debt-rows-d1-edit"));
    expect(screen.queryByText(/^Enter a percentage/)).toBeNull();
    await u.press(screen.getByTestId("debt-rows-d1-edit"));
    expect(screen.getByTestId("debt-rows-d1-rate")).toHaveDisplayValue("24.9");
  });

  it("a balance it cannot read says what to type; fixing it sends the new balance", async () => {
    const seen = seenRows();
    await draw(debtRowsEditorStates.examples.rows, seen);
    const u = userEvent.setup();
    const balance = screen.getByTestId("debt-rows-d2-balance");
    await u.clear(balance);
    await u.type(balance, "1.234");
    expect(screen.getByText("Enter an amount in pounds, such as 250 or 250.50.")).toBeOnTheScreen();
    expect(last(seen)[1]?.balance).toBe(1.23);
    await u.type(balance, "{Backspace}");
    expect(screen.queryByText(/^Enter an amount/)).toBeNull();
    expect(last(seen)[1]?.balance).toBe(1.23);
  });

  it("one debt has no Remove; six have no Add a debt", async () => {
    await draw(debtRowsEditorStates.one.rows);
    expect(screen.queryByRole("button", { name: /^Remove/ })).toBeNull();
    expect(screen.getByRole("button", { name: "Add a debt" })).toBeOnTheScreen();
    await draw(debtRowsEditorStates.six.rows);
    expect(screen.queryByRole("button", { name: "Add a debt" })).toBeNull();
    expect(screen.getAllByRole("button", { name: /^Remove/ })).toHaveLength(6);
  });

  it("five debts can take a sixth, and then no more", async () => {
    const seen = seenRows();
    await draw(debtRowsEditorStates.six.rows.slice(0, 5), seen);
    await userEvent.setup().press(screen.getByRole("button", { name: "Add a debt" }));
    expect(last(seen)).toHaveLength(6);
    expect(screen.queryByRole("button", { name: "Add a debt" })).toBeNull();
  });

  it.each(Object.entries(debtRowsEditorStates))("%s holds at 200%% text", async (_name, props) => {
    await expectHoldsAtDoubleText(<DebtRowsEditor {...props} />);
  });
});
