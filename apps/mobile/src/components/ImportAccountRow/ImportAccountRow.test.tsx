import { render, screen, userEvent } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { ImportAccountRow } from "./ImportAccountRow";
import type { ImportAccountRowProps } from "./ImportAccountRow";
import { importAccountRowStates } from "./ImportAccountRow.states";

const draw = (props: ImportAccountRowProps) =>
  render(
    <ThemeProvider scheme="light">
      <ImportAccountRow {...props} />
    </ThemeProvider>,
  );

describe("ImportAccountRow", () => {
  it("says what the account is, the months and figures it brings and what happens to it", async () => {
    await draw(importAccountRowStates.newAccount);
    const box = screen.getByRole("checkbox", { name: "Stocks ISA" });
    expect(box.props.accessibilityState).toMatchObject({ checked: true });
    expect(box.props.accessibilityHint).toBe("Listed as an investment in the file");
    expect(screen.getByText("August 2026 to October 2026")).toBeOnTheScreen();
    expect(screen.getByText("£11,800 to £12,020")).toBeOnTheScreen();
    expect(screen.getByText("New account")).toBeOnTheScreen();
    expect(screen.getByText("3 new.")).toBeOnTheScreen();
    expect(screen.queryByTestId("import-map-isa")).toBeNull();
  });

  it("asks where it goes at once when the person has an account of the same type", async () => {
    const user = userEvent.setup();
    const onMatch = jest.fn();
    await draw({ ...importAccountRowStates.sameTypeExists, onMatch });
    await user.press(screen.getByTestId("import-map-isa"));
    await user.press(screen.getByTestId("import-map-isa-option-a2"));
    expect(onMatch).toHaveBeenCalledWith("a2");
  });

  it("a matched account can go back to a new one, and takes no new name", async () => {
    const user = userEvent.setup();
    const onMatch = jest.fn();
    await draw({ ...importAccountRowStates.matched, onMatch });
    expect(screen.getByText("Your account")).toBeOnTheScreen();
    expect(screen.queryByTestId("import-edit-isa")).toBeNull();
    await user.press(screen.getByTestId("import-map-isa"));
    await user.press(screen.getByTestId("import-map-isa-option-__new__"));
    expect(onMatch).toHaveBeenCalledWith(null);
  });

  it("a new account can be renamed", async () => {
    const user = userEvent.setup();
    const onChoices = jest.fn();
    await draw({ ...importAccountRowStates.newAccount, onChoices });
    await user.press(screen.getByRole("button", { name: "Rename or match Stocks ISA" }));
    await user.type(screen.getByTestId("import-name-isa"), "!");
    expect(onChoices).toHaveBeenLastCalledWith(
      expect.objectContaining({ names: { isa: "Stocks ISA!" } }),
    );
    expect(screen.getByRole("button", { name: "Done Stocks ISA" })).toBeOnTheScreen();
  });

  it("leaves the whole account out when unticked, and is mixed with some months out", async () => {
    const user = userEvent.setup();
    const onChoices = jest.fn();
    await draw({ ...importAccountRowStates.newAccount, onChoices });
    await user.press(screen.getByRole("checkbox"));
    expect(onChoices).toHaveBeenLastCalledWith(
      expect.objectContaining({ leftAccounts: new Set(["isa"]) }),
    );
    await screen.unmount();
    await draw(importAccountRowStates.someMonths);
    expect(screen.getByRole("checkbox").props.accessibilityState).toMatchObject({
      checked: "mixed",
    });
    expect(screen.getByText("2 new, 1 skipped.")).toBeOnTheScreen();
    await screen.unmount();
    await draw(importAccountRowStates.leftOut);
    expect(screen.getByText("Skipped")).toBeOnTheScreen();
    expect(screen.queryByTestId("import-edit-isa")).toBeNull();
  });

  it("an account with no balances says so and what else it brings", async () => {
    await draw(importAccountRowStates.noBalances);
    expect(screen.getByText("No balances")).toBeOnTheScreen();
    expect(screen.getByRole("checkbox").props.accessibilityHint).toBe(
      "Listed as an investment in the file\nAlso saved: interest rate 4.5%, monthly contribution £200",
    );
    expect(screen.queryByTestId("import-show-isa")).toBeNull();
  });

  it("an account whose balances are all saved already has nothing to tick", async () => {
    await draw(importAccountRowStates.nothingToSave);
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(screen.getByText("1 unchanged.")).toBeOnTheScreen();
  });

  it("shows its months with one button that names the account", async () => {
    const user = userEvent.setup();
    const onToggleOpen = jest.fn();
    await draw({ ...importAccountRowStates.newAccount, onToggleOpen });
    await user.press(screen.getByRole("button", { name: "Show all 3 in Stocks ISA" }));
    expect(onToggleOpen).toHaveBeenCalledTimes(1);
  });

  it.each(Object.entries(importAccountRowStates))(
    "%s holds at 200%% text",
    async (_name, props) => {
      await expectHoldsAtDoubleText(<ImportAccountRow {...props} />);
    },
  );
});
