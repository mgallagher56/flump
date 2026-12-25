import { fireEvent, render, screen } from "@testing-library/react-native";
import type { ComponentProps } from "react";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { AiDataTiles } from "./AiDataTiles";
import { aiDataTilesStates as states } from "./AiDataTiles.states";

const show = (props: ComponentProps<typeof AiDataTiles>) =>
  render(
    <ThemeProvider scheme="light">
      <AiDataTiles {...props} />
    </ThemeProvider>,
  );

describe("AiDataTiles", () => {
  it("ticks and unticks one part and leaves the others", async () => {
    const onChange = jest.fn();
    await show({ ...states.somePicked, onChange });
    expect(screen.getAllByRole("checkbox")).toHaveLength(8);
    await fireEvent.press(screen.getByTestId("ai-data-budget"));
    expect(onChange).toHaveBeenLastCalledWith(["accounts", "debt"]);
    await fireEvent.press(screen.getByTestId("ai-data-profile"));
    expect(onChange).toHaveBeenLastCalledWith(["accounts", "budget", "debt", "profile"]);
  });

  it("offers only what is open", async () => {
    await show({ ...states.nothingPicked, offered: ["accounts", "profile"] });
    expect(screen.getAllByRole("checkbox")).toHaveLength(2);
    expect(screen.queryByRole("checkbox", { checked: true })).toBeNull();
  });
});
