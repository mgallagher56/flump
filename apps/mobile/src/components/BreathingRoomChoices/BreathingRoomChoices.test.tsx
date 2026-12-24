import { act, render, screen, userEvent } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { BreathingRoomChoices } from "./BreathingRoomChoices";
import type { BreathingRoomChoicesProps } from "./BreathingRoomChoices";
import { breathingRoomChoicesStates } from "./BreathingRoomChoices.states";

const draw = (props: BreathingRoomChoicesProps) =>
  render(
    <ThemeProvider scheme="light">
      <BreathingRoomChoices {...props} />
    </ThemeProvider>,
  );

const benefit = () => screen.getByRole("checkbox", { name: "Child Benefit" });

describe("BreathingRoomChoices", () => {
  it("saves an entry's Essential flag, and has no switch for one always counted", async () => {
    const onChange = jest.fn(async () => "saved" as const);
    await draw({
      ...breathingRoomChoicesStates.renter,
      spending: breathingRoomChoicesStates.renter.spending.map((row) =>
        row.onChange ? { ...row, onChange } : row,
      ),
    });
    expect(screen.queryByRole("switch", { name: "Rent" })).toBeNull();
    expect(screen.queryByRole("switch", { name: "Monthly saving" })).toBeNull();
    await userEvent.setup().press(screen.getByRole("switch", { name: "Eating out" }));
    expect(onChange).toHaveBeenCalledWith(true);
  });

  it("an account unticked joins the ones left out, and ids no longer listed go", async () => {
    const onSaveExcluded = jest.fn(async () => "saved" as const);
    await draw({
      ...breathingRoomChoicesStates.renter,
      excludedAccountIds: ["current", "closed-long-ago"],
      onSaveExcluded,
    });
    const user = userEvent.setup();
    await user.press(screen.getByRole("checkbox", { name: "Easy access savings" }));
    expect(onSaveExcluded).toHaveBeenLastCalledWith(["current", "savings"]);
    await user.press(screen.getByRole("checkbox", { name: "Current account" }));
    expect(onSaveExcluded).toHaveBeenLastCalledWith([]);
  });

  it("income ticked is kept", async () => {
    const onSaveKept = jest.fn(async () => "saved" as const);
    await draw({ ...breathingRoomChoicesStates.renter, onSaveKept });
    await userEvent.setup().press(screen.getByRole("checkbox", { name: "Child Benefit" }));
    expect(onSaveKept).toHaveBeenCalledWith(["benefit"]);
  });

  it("shows what was asked for while it saves, takes one change at a time, and says a failure", async () => {
    const onFailed = jest.fn();
    let finish: ((result: "failed") => void) | undefined;
    const onSaveKept = jest.fn(
      () =>
        new Promise<"failed">((resolve) => {
          finish = resolve;
        }),
    );
    const onSaveExcluded = jest.fn(async () => "saved" as const);
    await draw({ ...breathingRoomChoicesStates.renter, onSaveKept, onSaveExcluded, onFailed });
    const user = userEvent.setup();
    await user.press(benefit());
    expect(benefit()).toBeChecked();
    await user.press(screen.getByRole("checkbox", { name: "Current account" }));
    expect(onSaveExcluded).not.toHaveBeenCalled();
    await act(async () => finish?.("failed"));
    expect(onFailed).toHaveBeenCalledTimes(1);
    expect(benefit()).not.toBeChecked();
    expect(screen.getByTestId("breathing-room-choices-error")).toBeOnTheScreen();
  });

  it.each(Object.entries(breathingRoomChoicesStates))(
    "%s holds at 200%% text",
    async (_n, props) => {
      await expectHoldsAtDoubleText(<BreathingRoomChoices {...props} />);
    },
  );
});
