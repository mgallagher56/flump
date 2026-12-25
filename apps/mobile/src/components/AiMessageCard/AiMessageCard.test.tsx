import { AI_SET_UP_MESSAGE } from "@flump/copy/aiSetUp";
import { fireEvent, render, screen } from "@testing-library/react-native";
import type { ComponentProps } from "react";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { AiMessageCard } from "./AiMessageCard";
import { aiMessageCardStates as states } from "./AiMessageCard.states";

const show = (props: ComponentProps<typeof AiMessageCard>) =>
  render(
    <ThemeProvider scheme="light">
      <AiMessageCard {...props} />
    </ThemeProvider>,
  );

describe("AiMessageCard", () => {
  it("opens to the whole message and closes again", async () => {
    await show(states.start);
    const last = AI_SET_UP_MESSAGE.rest.at(-1) ?? "";
    expect(screen.getByText(AI_SET_UP_MESSAGE.start)).toBeOnTheScreen();
    expect(screen.queryByText(last)).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Read the whole message" }));
    expect(screen.getByText(last)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Show less", expanded: true }));
    expect(screen.queryByText(last)).toBeNull();
  });
});
