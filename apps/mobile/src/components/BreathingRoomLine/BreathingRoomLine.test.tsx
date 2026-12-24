import { render, screen, userEvent } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { BreathingRoomLine } from "./BreathingRoomLine";
import type { BreathingRoomLineProps } from "./BreathingRoomLine";
import { breathingRoomLineStates } from "./BreathingRoomLine.states";

const draw = (props: BreathingRoomLineProps) =>
  render(
    <ThemeProvider scheme="light">
      <BreathingRoomLine {...props} />
    </ThemeProvider>,
  );

describe("BreathingRoomLine", () => {
  it("says the figure in Budget's words and opens where it is worked out", async () => {
    const onOpen = jest.fn();
    await draw({ ...breathingRoomLineStates.known, onOpen });
    // By hand: 33 months is 2 years and 9 months.
    expect(screen.getByText("Breathing room: about 2 years 9 months.")).toBeOnTheScreen();
    await userEvent
      .setup()
      .press(screen.getByRole("link", { name: "See how long your money lasts" }));
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it("shows nothing while the figure is unknown", async () => {
    await draw(breathingRoomLineStates.unknown);
    expect(screen.queryByText(/Breathing room/)).toBeNull();
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("holds at 200% text", async () => {
    await expectHoldsAtDoubleText(<BreathingRoomLine {...breathingRoomLineStates.known} />);
  });
});
