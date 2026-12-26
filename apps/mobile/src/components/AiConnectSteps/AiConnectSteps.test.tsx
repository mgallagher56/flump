import { fireEvent, render, screen } from "@testing-library/react-native";
import type { ComponentProps } from "react";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { AiConnectSteps } from "./AiConnectSteps";
import { aiConnectStepsStates as states } from "./AiConnectSteps.states";

const show = (props: ComponentProps<typeof AiConnectSteps>) =>
  render(
    <ThemeProvider scheme="light">
      <AiConnectSteps {...props} />
    </ThemeProvider>,
  );

describe("AiConnectSteps", () => {
  it("copies the address that is in its step", async () => {
    const onCopy = jest.fn();
    await show({ ...states.claude, onCopy });
    expect(screen.getByText("https://api.flump.io/mcp")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Copy the address" }));
    expect(onCopy).toHaveBeenCalledWith("https://api.flump.io/mcp", "Address copied");
  });

  it("does not call a terminal command an address", async () => {
    const onCopy = jest.fn();
    await show({ ...states.codex, onCopy });
    const commands = states.codex.steps.flatMap(({ copy }) =>
      copy && !copy.startsWith("https://") ? [copy] : [],
    );
    const [command] = commands;
    expect(command).toMatch(/^codex /);
    const buttons = screen.getAllByRole("button", { name: "Copy" });
    expect(buttons).toHaveLength(commands.length);
    const [first] = buttons;
    await fireEvent.press(first ?? screen.getByTestId("missing"));
    expect(onCopy).toHaveBeenCalledWith(command, "Copied");
  });

  it("numbers every step", async () => {
    await show(states.claude);
    for (const number of ["1", "2", "3", "4"]) {
      expect(screen.getByText(number)).toBeOnTheScreen();
    }
  });

  it.each(Object.entries(states))("%s holds at 200%% text", async (_name, props) => {
    await expectHoldsAtDoubleText(<AiConnectSteps {...props} onCopy={jest.fn()} />);
  });
});
