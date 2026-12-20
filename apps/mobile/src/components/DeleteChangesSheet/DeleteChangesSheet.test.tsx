import type { ChangeRow } from "@flump/finance-engine/imports";
import { render, screen, userEvent } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { DeleteChangesSheet } from "./DeleteChangesSheet";
import type { DeleteChangesSheetProps } from "./DeleteChangesSheet";
import { deleteChangesSheetStates } from "./DeleteChangesSheet.states";

const draw = (props: DeleteChangesSheetProps) =>
  render(
    <ThemeProvider scheme="light">
      <DeleteChangesSheet {...props} />
    </ThemeProvider>,
  );

const del = (n: number): ChangeRow => ({
  ref: `r${n}`,
  kind: "work_log",
  action: "delete",
  status: "ready",
  possibleDuplicate: false,
  title: `Entry ${n}`,
  fields: [],
});

describe("DeleteChangesSheet", () => {
  it("says it in web's words for one entry", async () => {
    await draw(deleteChangesSheetStates.one);
    expect(
      screen.getByRole("header", { name: "Delete 1 Self Assessment record?" }),
    ).toBeOnTheScreen();
    expect(screen.getByText("This deletes this entry from Flump:")).toBeOnTheScreen();
    expect(screen.getByText("Flat rent")).toBeOnTheScreen();
    expect(
      screen.getByText("You can undo the whole change for 30 days after you save it."),
    ).toBeOnTheScreen();
    expect(screen.queryByText(/balance history/)).toBeNull();
  });

  it("names the kind when every delete is of one kind, else says records", async () => {
    await draw(deleteChangesSheetStates.several);
    expect(screen.getByRole("header", { name: "Delete 3 work log entries?" })).toBeOnTheScreen();
    expect(screen.getByText("This deletes these entries from Flump:")).toBeOnTheScreen();
    await screen.unmount();
    await draw(deleteChangesSheetStates.withAccount);
    expect(screen.getByRole("header", { name: "Delete 2 records?" })).toBeOnTheScreen();
  });

  it("names an untitled entry as web does", async () => {
    await draw(deleteChangesSheetStates.several);
    expect(screen.getByText("Untitled entry")).toBeOnTheScreen();
  });

  it("warns that deleting an account deletes its history and goals, and that undo brings them back", async () => {
    await draw(deleteChangesSheetStates.withAccount);
    expect(
      screen.getByText(
        "Deleting an account also deletes its balance history and savings goals. Undo brings them back.",
      ),
    ).toBeOnTheScreen();
  });

  it("lists the first ten titles and counts the rest", async () => {
    await draw({
      ...deleteChangesSheetStates.one,
      deletes: Array.from({ length: 13 }, (_, i) => del(i + 1)),
    });
    expect(screen.getByText("Entry 10")).toBeOnTheScreen();
    expect(screen.queryByText("Entry 11")).toBeNull();
    expect(screen.getByText("and 3 more")).toBeOnTheScreen();
    expect(screen.getByRole("header", { name: "Delete 13 work log entries?" })).toBeOnTheScreen();
  });

  it("lists all ten with no count when there are exactly ten", async () => {
    await draw({
      ...deleteChangesSheetStates.one,
      deletes: Array.from({ length: 10 }, (_, i) => del(i + 1)),
    });
    expect(screen.getByText("Entry 10")).toBeOnTheScreen();
    expect(screen.queryByText(/more$/)).toBeNull();
  });

  it("confirms from Delete and save only, and cancels from Cancel", async () => {
    const user = userEvent.setup();
    const onConfirm = jest.fn();
    const onCancel = jest.fn();
    await draw({ ...deleteChangesSheetStates.one, onConfirm, onCancel });
    await user.press(screen.getByRole("button", { name: "Cancel" }));
    expect(onConfirm).not.toHaveBeenCalled();
    await user.press(screen.getByRole("button", { name: "Delete and save" }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("shows Saving… while it saves, and the error in the sheet that was confirmed", async () => {
    await draw(deleteChangesSheetStates.saving);
    expect(screen.getByRole("button", { name: "Saving…" })).toBeOnTheScreen();
    await screen.unmount();
    await draw(deleteChangesSheetStates.failed);
    expect(screen.getByTestId("delete-changes-sheet-error")).toBeOnTheScreen();
  });

  it.each(Object.entries(deleteChangesSheetStates))(
    "%s holds at 200%% text",
    async (_name, props) => {
      await expectHoldsAtDoubleText(<DeleteChangesSheet {...props} />);
    },
  );
});
