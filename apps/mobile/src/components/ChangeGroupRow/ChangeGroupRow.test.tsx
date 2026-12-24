import { render, screen, userEvent } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { ChangeGroupRow } from "./ChangeGroupRow";
import type { ChangeGroupRowProps } from "./ChangeGroupRow";
import { changeGroupRowStates } from "./ChangeGroupRow.states";

const draw = (props: ChangeGroupRowProps) =>
  render(
    <ThemeProvider scheme="light">
      <ChangeGroupRow {...props} />
    </ThemeProvider>,
  );

describe("ChangeGroupRow", () => {
  it("sums the rows up: how many, the largest, their dates and the total", async () => {
    await draw(changeGroupRowStates.allTicked);
    const box = screen.getByRole("checkbox", { name: "Work log entries" });
    expect(box.props.accessibilityState).toMatchObject({ checked: true });
    expect(box.props.accessibilityHint).toBe("4 entries\nLargest: Logo revisions, £200.00");
    expect(screen.getByText("5 October 2026 to 30 November 2026")).toBeOnTheScreen();
    // 120 + 200 + 40 + 160.
    expect(screen.getByTestId("change-group-w1-total")).toHaveTextContent("£520.00 in total");
    expect(screen.getByText("Add")).toBeOnTheScreen();
  });

  it("is mixed while only some rows are ticked, says how many, and a press ticks the rest", async () => {
    const user = userEvent.setup();
    const onToggleAll = jest.fn();
    await draw({ ...changeGroupRowStates.someTicked, onToggleAll });
    const box = screen.getByRole("checkbox");
    expect(box.props.accessibilityState).toMatchObject({ checked: "mixed" });
    expect(screen.getByText("2 of 4")).toBeOnTheScreen();
    await user.press(box);
    expect(onToggleAll).toHaveBeenCalledWith(true);
  });

  it("a press unticks them all when all are ticked, and none ticked reads as skipped", async () => {
    const user = userEvent.setup();
    const onToggleAll = jest.fn();
    await draw({ ...changeGroupRowStates.allTicked, onToggleAll });
    await user.press(screen.getByRole("checkbox"));
    expect(onToggleAll).toHaveBeenCalledWith(false);
    await screen.unmount();
    await draw(changeGroupRowStates.noneTicked);
    expect(screen.getByText("Skipped")).toBeOnTheScreen();
  });

  it("shows and hides its rows with one button that names them", async () => {
    const user = userEvent.setup();
    const onToggleOpen = jest.fn();
    await draw({ ...changeGroupRowStates.allTicked, onToggleOpen });
    const show = screen.getByRole("button", { name: "Show all 4 in Work log entries" });
    expect(show.props.accessibilityState).toMatchObject({ expanded: false });
    await user.press(show);
    expect(onToggleOpen).toHaveBeenCalledTimes(1);
    await screen.unmount();
    await draw(changeGroupRowStates.someTicked);
    expect(
      screen.getByRole("button", { name: "Hide all 4 in Work log entries" }),
    ).toBeOnTheScreen();
  });

  it("offers no way to hide rows that must stay in view", async () => {
    await draw(changeGroupRowStates.heldOpen);
    expect(screen.queryByRole("button")).toBeNull();
  });

  it.each(Object.entries(changeGroupRowStates))("%s holds at 200%% text", async (_name, props) => {
    await expectHoldsAtDoubleText(<ChangeGroupRow {...props} />);
  });
});
