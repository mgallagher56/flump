import { render, screen, userEvent } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { StillArriving } from "./StillArriving";
import type { StillArrivingProps } from "./StillArriving";
import { stillArrivingStates } from "./StillArriving.states";

const draw = (props: StillArrivingProps) =>
  render(
    <ThemeProvider scheme="light">
      <StillArriving {...props} />
    </ThemeProvider>,
  );

describe("StillArriving", () => {
  it("says why it cannot be saved yet, and looks again", async () => {
    const user = userEvent.setup();
    const onCheck = jest.fn();
    await draw({ ...stillArrivingStates.waiting, onCheck });
    expect(
      screen.getByText(
        "Still arriving. Your assistant is still sending this, so it cannot be saved yet.",
      ),
    ).toBeOnTheScreen();
    await user.press(screen.getByRole("button", { name: "Check again" }));
    expect(onCheck).toHaveBeenCalledTimes(1);
  });

  it("takes no second press while it looks", async () => {
    await draw(stillArrivingStates.checking);
    expect(screen.getByRole("button", { name: "Checking…" })).toBeDisabled();
  });

  it.each(Object.entries(stillArrivingStates))("%s holds at 200%% text", async (_name, props) => {
    await expectHoldsAtDoubleText(<StillArriving {...props} />);
  });
});
