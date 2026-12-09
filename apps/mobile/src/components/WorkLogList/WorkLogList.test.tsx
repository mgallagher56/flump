import { light } from "@flump/tokens/native";
import { render, screen, userEvent, within } from "@testing-library/react-native";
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
    expect(
      screen.getByText(
        "No work log entries match this view. Add a billable entry above to get started.",
      ),
    ).toBeOnTheScreen();
  });

  it("shows first 8 rows and keeps the rest behind Show all N work log entries", async () => {
    await renderList(workLogListStates.moreThanEight);
    expect(screen.getByText("Entry 1")).toBeOnTheScreen();
    expect(screen.getByText("Entry 8")).toBeOnTheScreen();
    expect(screen.queryByText("Entry 9")).toBeNull();

    await userEvent.setup().press(screen.getByTestId("work-log-list-more-toggle"));
    expect(screen.getByText("Entry 9")).toBeOnTheScreen();
    expect(screen.getByText("Entry 10")).toBeOnTheScreen();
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

  it.each(Object.entries(workLogListStates))("%s holds at 200%% text", async (_name, props) => {
    await expectHoldsAtDoubleText(<WorkLogList {...props} />);
  });
});
