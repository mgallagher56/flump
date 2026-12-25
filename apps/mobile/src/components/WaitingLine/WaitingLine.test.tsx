import { render, screen } from "@testing-library/react-native";
import type { ComponentProps } from "react";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { WaitingLine } from "./WaitingLine";
import { waitingLineStates as states } from "./WaitingLine.states";

const show = (props: ComponentProps<typeof WaitingLine>) =>
  render(
    <ThemeProvider scheme="light">
      <WaitingLine {...props} />
    </ThemeProvider>,
  );

describe("WaitingLine", () => {
  it("says what it waits for", async () => {
    await show(states.signIn);
    expect(screen.getByText("Waiting for Claude to sign in")).toBeOnTheScreen();
  });
});
