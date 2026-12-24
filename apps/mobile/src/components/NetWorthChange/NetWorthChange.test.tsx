import { render, screen } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { NetWorthChange } from "./NetWorthChange";
import type { NetWorthChangeProps } from "./NetWorthChange";
import { netWorthChangeStates } from "./NetWorthChange.states";

const draw = (props: NetWorthChangeProps) =>
  render(
    <ThemeProvider scheme="light">
      <NetWorthChange {...props} />
    </ThemeProvider>,
  );

describe("NetWorthChange", () => {
  it("shows net worth now and after saving", async () => {
    await draw(netWorthChangeStates.up);
    expect(screen.getByTestId("net-worth-change")).toHaveTextContent(
      "Net worth now£3,800After saving£9,530",
    );
  });

  it("says it is busy while the figures are worked out again", async () => {
    await draw(netWorthChangeStates.updating);
    expect(screen.getByTestId("net-worth-change").props.accessibilityState).toEqual({ busy: true });
  });

  it.each(Object.entries(netWorthChangeStates))("%s holds at 200%% text", async (_name, props) => {
    await expectHoldsAtDoubleText(<NetWorthChange {...props} />);
  });
});
