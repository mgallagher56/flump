import { render, screen } from "@testing-library/react-native";
import type { ComponentProps } from "react";
import { viewStyle } from "../../testing/styles";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { SetUpPaper } from "./SetUpPaper";
import { setUpPaperStates as states } from "./SetUpPaper.states";

const show = (props: ComponentProps<typeof SetUpPaper>) =>
  render(
    <ThemeProvider scheme="light">
      <SetUpPaper {...props} />
    </ThemeProvider>,
  );

describe("SetUpPaper", () => {
  it("draws the paper at the width it is given, hidden from a screen reader", async () => {
    await show({ ...states.figures, testID: "paper" });
    const paper = screen.getByTestId("paper", { includeHiddenElements: true });
    expect(viewStyle(paper.props.style).width).toBe(states.figures.width);
    expect(screen.queryByTestId("paper")).toBeNull();
  });
});
