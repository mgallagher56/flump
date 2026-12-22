import { SAVE } from "@flump/copy/settings";
import { render, screen, userEvent } from "@testing-library/react-native";
import { useState } from "react";
import { AccessibilityInfo } from "react-native";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { BreathingRoomTarget } from "./BreathingRoomTarget";
import type { BreathingRoomTargetProps } from "./BreathingRoomTarget";
import { breathingRoomTargetStates } from "./BreathingRoomTarget.states";

const draw = (props: BreathingRoomTargetProps) =>
  render(
    <ThemeProvider>
      <BreathingRoomTarget {...props} />
    </ThemeProvider>,
  );
const press = (name: string) => userEvent.setup().press(screen.getByRole("button", { name }));
const field = () => screen.getByTestId("breathing-room-target-months");

/** As the Budget screen is: what was saved comes back in as `months`. No figure. */
function SavedTargetPage() {
  const [months, setMonths] = useState<number | null>(6);
  return (
    <ThemeProvider>
      <BreathingRoomTarget
        months={months}
        basis={null}
        onSave={(next) => {
          setMonths(next);
          return Promise.resolve("saved");
        }}
      />
    </ThemeProvider>
  );
}

describe("BreathingRoomTarget", () => {
  it("shows the amount, the money to draw on and the difference", async () => {
    await draw(breathingRoomTargetStates.set);
    // 6 x £1,615 = £9,690, £1,490 over £8,200.
    expect(screen.getByText("£8,200 of £9,690")).toBeOnTheScreen();
    expect(screen.getByText("6 months at £1,615 a month of essentials.")).toBeOnTheScreen();
    expect(
      screen.getByText("That is £1,490 more than the money you have to draw on now."),
    ).toBeOnTheScreen();
    expect(screen.getByTestId("breathing-room-target-bar").props.accessibilityValue).toMatchObject({
      now: 84,
      text: "£8,200 of £9,690",
    });
  });

  it("opens an empty field, saves what is typed and says so", async () => {
    const onSave = jest.fn(() => Promise.resolve("saved" as const));
    await draw({ ...breathingRoomTargetStates.none, onSave });
    await press("Set a target");
    expect(field().props.value).toBe("");
    await userEvent.setup().type(field(), "4");
    expect(onSave).not.toHaveBeenCalled();
    await press("Save target");
    expect(onSave).toHaveBeenCalledWith(4);
    expect(screen.getByText("Target saved.")).toBeOnTheScreen();
  });

  it("asks for a whole number from 1 to 120 and saves nothing for 0 or 121", async () => {
    const onSave = jest.fn(() => Promise.resolve("saved" as const));
    await draw({ ...breathingRoomTargetStates.none, onSave });
    await press("Set a target");
    for (const typed of ["0", "121"]) {
      await userEvent.setup().clear(field());
      await userEvent.setup().type(field(), typed);
      await press("Save target");
      expect(screen.getByText("Enter a whole number from 1 to 120.")).toBeOnTheScreen();
    }
    expect(onSave).not.toHaveBeenCalled();
  });

  it("removes the target with null, and says when the change is kept to send later", async () => {
    const onSave = jest.fn(() => Promise.resolve("kept" as const));
    await draw({ ...breathingRoomTargetStates.set, onSave });
    await press("Remove target");
    expect(onSave).toHaveBeenCalledWith(null);
    expect(screen.getByTestId("breathing-room-target-toast")).toBeOnTheScreen();
    expect(screen.queryByText("Target removed.")).toBeNull();
  });

  it("opening and cancelling the form send a screen reader to the heading, not away", async () => {
    const byHandle = jest
      .spyOn(AccessibilityInfo, "setAccessibilityFocus")
      .mockImplementation(() => {});
    const byEvent = jest
      .spyOn(AccessibilityInfo, "sendAccessibilityEvent")
      .mockImplementation(() => {});
    const moves = () =>
      byHandle.mock.calls.length + byEvent.mock.calls.filter(([, name]) => name === "focus").length;
    await draw(breathingRoomTargetStates.set);
    byHandle.mockClear();
    byEvent.mockClear();
    await press("Change target");
    expect(moves()).toBe(1);
    await press("Cancel");
    expect(moves()).toBe(2);
    byHandle.mockRestore();
    byEvent.mockRestore();
  });

  it("a failed save keeps the form with what was typed", async () => {
    await draw({ ...breathingRoomTargetStates.none, onSave: () => Promise.resolve("failed") });
    await press("Set a target");
    await userEvent.setup().type(field(), "4");
    await press("Save target");
    expect(screen.getByTestId("breathing-room-target-error")).toBeOnTheScreen();
    expect(field().props.value).toBe("4");
  });

  it("says a target changed elsewhere, and marks a change still waiting on the phone", async () => {
    await draw({ ...breathingRoomTargetStates.notSent, onSave: () => Promise.resolve("conflict") });
    expect(screen.getByText("Not sent yet")).toBeOnTheScreen();
    await press("Remove target");
    expect(screen.getByText(SAVE.conflict)).toBeOnTheScreen();
  });

  it("says a target is removed when that leaves nothing to show", async () => {
    await render(<SavedTargetPage />);
    await press("Remove target");
    expect(screen.getByText("Target removed.")).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Set a target" })).toBeNull();
  });

  it("offline with nothing kept, shows the target and says a change needs a connection", async () => {
    await draw(breathingRoomTargetStates.offline);
    expect(screen.getByText("£8,200 of £9,690")).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Change target" })).toBeDisabled();
    expect(screen.getByText("Changes need a connection.")).toBeOnTheScreen();
  });

  it("with no figure offers nothing new, and keeps a saved target with no amount", async () => {
    const view = await draw({ ...breathingRoomTargetStates.none, basis: null });
    expect(screen.queryByTestId("breathing-room-target")).toBeNull();
    await view.unmount();
    await draw(breathingRoomTargetStates.noFigure);
    expect(
      screen.getByText("The amount shows once your budget has essential spending."),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId("breathing-room-target-bar")).toBeNull();
  });
});
