import { render, screen } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { CountStrip } from "./CountStrip";
import type { CountStripProps } from "./CountStrip";
import { countStripStates } from "./CountStrip.states";

const draw = (props: CountStripProps) =>
  render(
    <ThemeProvider scheme="light">
      <CountStrip {...props} />
    </ThemeProvider>,
  );

describe("CountStrip", () => {
  it("shows each label over its figure, read as one item", async () => {
    await draw(countStripStates.review);
    expect(screen.getByLabelText("New balances: 10")).toBeOnTheScreen();
    expect(screen.getByLabelText("Replaced: 1")).toBeOnTheScreen();
    expect(screen.getByLabelText("Unchanged: 2")).toBeOnTheScreen();
    expect(screen.getByLabelText("Skipped: 3")).toBeOnTheScreen();
  });

  it("groups thousands as en-GB does and shows a zero as 0", async () => {
    await draw(countStripStates.saved);
    expect(screen.getByLabelText("Saved: 1,200")).toBeOnTheScreen();
    expect(screen.getByLabelText("Skipped: 0")).toBeOnTheScreen();
  });

  it.each(Object.entries(countStripStates))("%s holds at 200%% text", async (_name, props) => {
    await expectHoldsAtDoubleText(<CountStrip {...props} />);
  });
});
