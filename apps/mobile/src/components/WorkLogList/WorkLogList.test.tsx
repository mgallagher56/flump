import { light } from "@flump/tokens/native";
import { render, screen, userEvent, within } from "@testing-library/react-native";
import { OFFLINE_EDITS } from "../../copy/offline";
import { viewStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { WorkLogList } from "./WorkLogList";
import type { WorkLogListProps } from "./WorkLogList";
import { workLogListStates } from "./WorkLogList.states";

async function renderList(props: WorkLogListProps) {
  await render(
    <ThemeProvider scheme="light">
      <WorkLogList {...props} />
    </ThemeProvider>,
  );
}

describe("WorkLogList", () => {
  beforeEach(() => jest.useRealTimers());

  it("shows formatted dates, Not set for missing clients, billed lock and no red token", async () => {
    await renderList(workLogListStates.mixedRows);

    const unbilledRow = screen.getByTestId(
      "work-log-list-row-22222222-2222-4222-8222-222222222201",
    );
    expect(within(unbilledRow).getByText("Date: 18 Nov 2026")).toBeOnTheScreen();
    expect(within(unbilledRow).getByText("Client: Britannia Media Ltd")).toBeOnTheScreen();
    expect(within(unbilledRow).getByText("10.00 hrs · £62.50")).toBeOnTheScreen();
    expect(within(unbilledRow).getByText("£625")).toBeOnTheScreen();
    expect(within(unbilledRow).getByText("Unbilled")).toBeOnTheScreen();
    expect(
      screen.getByTestId("work-log-list-edit-22222222-2222-4222-8222-222222222201"),
    ).toBeOnTheScreen();
    expect(
      screen.getByTestId("work-log-list-delete-22222222-2222-4222-8222-222222222201"),
    ).toBeOnTheScreen();

    const noClientRow = screen.getByTestId(
      "work-log-list-row-22222222-2222-4222-8222-222222222202",
    );
    expect(within(noClientRow).getByText("Client: Not set")).toBeOnTheScreen();

    const billedRow = screen.getByTestId("work-log-list-row-22222222-2222-4222-8222-222222222203");
    expect(within(billedRow).getByText("Billed")).toBeOnTheScreen();
    expect(within(billedRow).getByText("Locked on invoice")).toBeOnTheScreen();
    expect(
      screen.queryByTestId("work-log-list-edit-22222222-2222-4222-8222-222222222203"),
    ).toBeNull();
    expect(
      screen.queryByTestId("work-log-list-delete-22222222-2222-4222-8222-222222222203"),
    ).toBeNull();

    // No red danger token anywhere in the list tree.
    const serialized = JSON.stringify(screen.toJSON());
    expect(serialized).not.toContain(light.colors["status.danger.text"]);
    expect(serialized).not.toContain(light.colors["status.danger.bg"]);
    expect(serialized).not.toContain(light.colors["status.danger.border"]);
    expect(serialized).not.toContain(light.colors["status.danger.solid"]);
  });

  it("shows an entry's extra detail under its description and reads it with the row", async () => {
    await renderList(workLogListStates.withNotes);
    const [withNotes, without] = workLogListStates.withNotes.entries;
    expect(screen.getByTestId(`work-log-list-notes-${withNotes?.id}`)).toHaveTextContent(
      "Checked every form. Fixed two labels.",
    );
    expect(
      screen.getByTestId(`work-log-list-details-${withNotes?.id}`).props.accessibilityLabel,
    ).toContain("Checked every form.");
    expect(screen.queryByTestId(`work-log-list-notes-${without?.id}`)).toBeNull();
  });

  it("applies billed filter and search text, and shows web empty line when nothing matches", async () => {
    await renderList({
      ...workLogListStates.mixedRows,
      billedFilter: "billed",
    });
    expect(
      screen.getByTestId("work-log-list-row-22222222-2222-4222-8222-222222222203"),
    ).toBeOnTheScreen();
    expect(
      screen.queryByTestId("work-log-list-row-22222222-2222-4222-8222-222222222201"),
    ).toBeNull();

    await screen.unmount();
    await renderList({
      ...workLogListStates.mixedRows,
      searchText: "no-such-client",
    });
    expect(screen.getByText("No work log entries match these filters.")).toBeOnTheScreen();
  });

  it("shows first 8 rows and keeps the rest behind Show all N work log entries", async () => {
    await renderList(workLogListStates.moreThanEight);
    // The control starts where the rows' words do (spacing.4), not at the card's edge.
    expect(
      viewStyle(screen.getByTestId("work-log-list-more-toggle").props.style).paddingHorizontal,
    ).toBe(16);
    expect(screen.getByText("Entry 1")).toBeOnTheScreen();
    expect(screen.getByText("Entry 8")).toBeOnTheScreen();
    expect(screen.queryByText("Entry 9")).toBeNull();

    await userEvent.setup().press(screen.getByTestId("work-log-list-more-toggle"));
    expect(screen.getByText("Entry 9")).toBeOnTheScreen();
    expect(screen.getByText("Entry 10")).toBeOnTheScreen();
  });

  it("the edit and delete icons, named by the entry, hand that entry to onEdit and onDelete", async () => {
    const onEdit = jest.fn();
    const onDelete = jest.fn();
    await renderList({ ...workLogListStates.mixedRows, onEdit, onDelete });
    const id = "22222222-2222-4222-8222-222222222202";
    const edit = screen.getByRole("button", { name: "Edit Backend contract wiring" });
    expect(edit).toBe(screen.getByTestId(`work-log-list-edit-${id}`));
    await userEvent.press(edit);
    expect(onEdit).toHaveBeenCalledTimes(1);
    expect(onEdit.mock.calls[0]?.[0]).toMatchObject({ id });
    expect(onDelete).not.toHaveBeenCalled();
    await userEvent.press(screen.getByRole("button", { name: "Delete Backend contract wiring" }));
    expect(onDelete).toHaveBeenCalledTimes(1);
    expect(onDelete.mock.calls[0]?.[0]).toMatchObject({ id });
  });

  it("hides Edit and Delete buttons offline", async () => {
    await renderList(workLogListStates.offline);
    expect(screen.getByText("Frontend accessibility pass")).toBeOnTheScreen();
    expect(
      screen.queryByTestId("work-log-list-edit-22222222-2222-4222-8222-222222222201"),
    ).toBeNull();
    expect(
      screen.queryByTestId("work-log-list-delete-22222222-2222-4222-8222-222222222201"),
    ).toBeNull();
  });

  it("gives each unbilled row an accessible checkbox, none on a billed row, and stops ticking when full", async () => {
    const onToggleSelect = jest.fn();
    await renderList({ ...workLogListStates.selecting, onToggleSelect });

    const ticked = screen.getByRole("checkbox", {
      name: "Select Frontend accessibility pass for draft invoice",
    });
    expect(ticked).toBeChecked();
    const unticked = screen.getByRole("checkbox", {
      name: "Select Backend contract wiring for draft invoice",
    });
    expect(unticked).not.toBeChecked();
    expect(
      screen.queryByTestId("work-log-list-select-22222222-2222-4222-8222-222222222203"),
    ).toBeNull();

    await userEvent.setup().press(unticked);
    expect(onToggleSelect).toHaveBeenCalledWith(
      expect.objectContaining({ id: "22222222-2222-4222-8222-222222222202" }),
    );

    await screen.unmount();
    const onFullToggle = jest.fn();
    await renderList({ ...workLogListStates.selectionFull, onToggleSelect: onFullToggle });
    const blocked = screen.getByRole("checkbox", {
      name: "Select Backend contract wiring for draft invoice",
    });
    expect(blocked).toBeDisabled();
    await userEvent.setup().press(blocked);
    expect(onFullToggle).not.toHaveBeenCalled();
    // A ticked row can still be cleared at the limit.
    expect(
      screen.getByRole("checkbox", {
        name: "Select Frontend accessibility pass for draft invoice",
      }),
    ).toBeEnabled();
  });

  it("hides the checkbox offline", async () => {
    await renderList({ ...workLogListStates.selecting, offline: true });
    expect(screen.queryByRole("checkbox")).toBeNull();
  });

  it("a row not sent yet says so in sight and in its spoken label, with Edit but no Delete or checkbox", async () => {
    await renderList(workLogListStates.notSent);
    const localId = "local-22222222-2222-4222-8222-222222222299";
    const changedId = "22222222-2222-4222-8222-222222222202";
    for (const id of [localId, changedId]) {
      expect(screen.getByTestId(`work-log-list-not-sent-${id}`)).toHaveTextContent(
        OFFLINE_EDITS.notSent,
      );
      expect(screen.getByTestId(`work-log-list-edit-${id}`)).toBeOnTheScreen();
      expect(screen.queryByTestId(`work-log-list-delete-${id}`)).toBeNull();
      expect(screen.queryByTestId(`work-log-list-select-${id}`)).toBeNull();
    }
    // 10 hours at £62.50 an hour: 10 x 62.5 = £625; "·" is heard as a comma.
    expect(screen.getByTestId(`work-log-list-details-${localId}`)).toHaveProp(
      "accessibilityLabel",
      "Frontend accessibility pass, Unbilled, Date: 18 Nov 2026, Client: Britannia Media Ltd, 10.00 hrs, £62.50, £625, Not sent yet",
    );
    // A row with nothing waiting keeps its Delete and checkbox, and its label has no note.
    const sentId = "22222222-2222-4222-8222-222222222203";
    expect(screen.queryByTestId(`work-log-list-not-sent-${sentId}`)).toBeNull();
    expect(screen.getByTestId(`work-log-list-details-${sentId}`)).toHaveProp(
      "accessibilityLabel",
      "Locked billed entry, Billed, Date: 5 Nov 2026, Client: Albion Retail, 5.00 hrs, £80, £400, Locked on invoice",
    );
  });

  it("a row with nothing waiting keeps Delete and its checkbox beside a row not sent yet", async () => {
    await renderList({
      ...workLogListStates.notSent,
      notSent: new Set(["local-22222222-2222-4222-8222-222222222299"]),
    });
    const id = "22222222-2222-4222-8222-222222222202";
    expect(screen.getByTestId(`work-log-list-delete-${id}`)).toBeOnTheScreen();
    expect(screen.getByTestId(`work-log-list-select-${id}`)).toBeOnTheScreen();
    expect(screen.getByTestId(`work-log-list-details-${id}`)).toHaveProp(
      "accessibilityLabel",
      "Backend contract wiring, Unbilled, Date: 19 Nov 2026, Client: Not set, 2.50 hrs, £80, £200",
    );
  });

  it("offline on a phone that keeps changes: Edit on each row, no Delete when it is left out", async () => {
    await renderList(workLogListStates.offlineKeepsEdits);
    for (const id of [
      "22222222-2222-4222-8222-222222222201",
      "22222222-2222-4222-8222-222222222202",
    ]) {
      expect(screen.getByTestId(`work-log-list-edit-${id}`)).toBeOnTheScreen();
      expect(screen.queryByTestId(`work-log-list-delete-${id}`)).toBeNull();
    }
    expect(
      screen.getByTestId("work-log-list-not-sent-22222222-2222-4222-8222-222222222202"),
    ).toBeOnTheScreen();
    expect(
      screen.queryByTestId("work-log-list-not-sent-22222222-2222-4222-8222-222222222201"),
    ).toBeNull();
  });

  it.each(Object.entries(workLogListStates))("%s holds at 200%% text", async (_name, props) => {
    await expectHoldsAtDoubleText(<WorkLogList {...props} />);
  });
});
