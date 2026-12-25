import { fireEvent, render, screen } from "@testing-library/react-native";
import type { ComponentProps } from "react";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { AiAppList } from "./AiAppList";
import { aiAppListStates as states } from "./AiAppList.states";

const show = (props: ComponentProps<typeof AiAppList>) =>
  render(
    <ThemeProvider scheme="light">
      <AiAppList {...props} />
    </ThemeProvider>,
  );

describe("AiAppList", () => {
  it("starts with nothing picked and says which one is", async () => {
    await show(states.nothingPicked);
    expect(screen.getAllByRole("radio")).toHaveLength(4);
    expect(screen.queryByRole("radio", { checked: true })).toBeNull();
    await screen.unmount();
    await show(states.picked);
    expect(screen.getByRole("radio", { name: /^Claude/ })).toBeChecked();
  });

  it("shows Gemini, which cannot be picked", async () => {
    const onChange = jest.fn();
    await show({ ...states.nothingPicked, onChange });
    expect(screen.getByText("Not available in the UK yet")).toBeOnTheScreen();
    expect(screen.queryByRole("radio", { name: /^Gemini/ })).toBeNull();
    await fireEvent.press(screen.getByTestId("ai-app-list-gemini"));
    expect(onChange).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole("radio", { name: /^ChatGPT on the web/ }));
    expect(onChange).toHaveBeenCalledWith("chatgpt");
  });
});
