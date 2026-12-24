import { fireEvent, render, screen } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { netWorthChoicesOffered, NetWorthSwitches } from "./NetWorthSwitches";
import type { NetWorthSwitchesProps } from "./NetWorthSwitches";
import { netWorthSwitchesStates } from "./NetWorthSwitches.states";

const draw = (props: NetWorthSwitchesProps) =>
  render(
    <ThemeProvider scheme="light">
      <NetWorthSwitches {...props} />
    </ThemeProvider>,
  );

describe("NetWorthSwitches", () => {
  it("offers only what the accounts can change, and all while they are not known", async () => {
    await draw(netWorthSwitchesStates.one);
    expect(screen.getAllByRole("switch")).toHaveLength(1);
    await draw({ ...netWorthSwitchesStates.one, choices: null });
    expect(screen.getAllByRole("switch")).toHaveLength(3);
    expect(netWorthChoicesOffered(null)).toBe(true);
    expect(netWorthChoicesOffered({ property: false, studentLoan: false, pension: false })).toBe(
      false,
    );
  });

  it("saves a switch at once and shows the choice while it saves", async () => {
    const save = jest.fn(() => Promise.resolve(true));
    const { saves } = netWorthSwitchesStates.one;
    await draw({ ...netWorthSwitchesStates.one, saves: { ...saves, save } });
    await fireEvent.press(screen.getByRole("switch"));
    expect(save).toHaveBeenCalledWith("netWorth", { netWorthCountsPension: true });
    await draw({
      ...netWorthSwitchesStates.one,
      saves: { ...saves, pending: { netWorthCountsPension: true } },
    });
    expect(screen.getByRole("switch").props.accessibilityState.checked).toBe(true);
  });

  it.each(Object.entries(netWorthSwitchesStates))("%s holds at 200%% text", async (_n, props) => {
    await expectHoldsAtDoubleText(<NetWorthSwitches {...props} />);
  });
});
