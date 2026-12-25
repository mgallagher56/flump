import { render, screen } from "@testing-library/react-native";
import type { ComponentProps } from "react";
import { Dimensions } from "react-native";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { PlusCompare } from "./PlusCompare";
import { plusCompareStates as states } from "./PlusCompare.states";

const show = (props: ComponentProps<typeof PlusCompare>) =>
  render(
    <ThemeProvider scheme="light">
      <PlusCompare {...props} />
    </ThemeProvider>,
  );

describe("PlusCompare", () => {
  it("reads each line as what the free plan and Plus have", async () => {
    await show(states.onFree);
    expect(
      screen.getByLabelText("Saved plans. Flump: 1. Flump Plus: Up to 100."),
    ).toBeOnTheScreen();
    expect(
      screen.getByLabelText("Connect AI. Flump: Not included. Flump Plus: Included."),
    ).toBeOnTheScreen();
    expect(screen.queryByText(/£/)).toBeNull();
  });

  it("leaves out what is closed to this person", async () => {
    await show(states.someOff);
    expect(screen.queryByLabelText(/^Saved plans/)).toBeNull();
    expect(screen.queryByText("If you work for yourself")).toBeNull();
  });

  it("puts the plans under what they are about at large text", async () => {
    jest
      .spyOn(Dimensions, "get")
      .mockReturnValue({ width: 320, height: 640, scale: 2, fontScale: 2 });
    await show(states.onFree);
    expect(screen.getByText("Flump Plus: Up to 100")).toBeOnTheScreen();
    jest.restoreAllMocks();
  });
});
