import { render, screen } from "@testing-library/react-native";
import type { ComponentProps } from "react";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { ArrivingPicture } from "./ArrivingPicture";
import { arrivingPictureStates as states } from "./ArrivingPicture.states";

const show = (props: ComponentProps<typeof ArrivingPicture>) =>
  render(
    <ThemeProvider scheme="light">
      <ArrivingPicture {...props} />
    </ThemeProvider>,
  );

describe("ArrivingPicture", () => {
  it("says what is still to come while it is arriving, never a zero", async () => {
    await show(states.arriving);
    expect(screen.getByText("84")).toBeOnTheScreen();
    expect(screen.getByText("Budget lines")).toBeOnTheScreen();
    expect(screen.getByText("Still to come")).toBeOnTheScreen();
    expect(screen.queryByText("0")).toBeNull();
  });

  it("leaves out what the file did not have once it is all in", async () => {
    await show({ ...states.allIn, counts: { ...states.allIn.counts, budgetLines: 0 } });
    expect(screen.getByText("1,120")).toBeOnTheScreen();
    expect(screen.queryByText("Budget lines")).toBeNull();
    expect(screen.queryByText("Still to come")).toBeNull();
  });
});
