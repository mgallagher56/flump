import { fireEvent, render, screen } from "@testing-library/react-native";
import type { ComponentProps } from "react";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { PlusPlans } from "./PlusPlans";
import { plusPlansStates as states } from "./PlusPlans.states";

const show = (props: ComponentProps<typeof PlusPlans>) =>
  render(
    <ThemeProvider scheme="light">
      <PlusPlans {...props} />
    </ThemeProvider>,
  );

describe("PlusPlans", () => {
  it("shows no price before the person asks for the plans", async () => {
    await show(states.notAsked);
    expect(screen.getByText("This needs Flump Plus")).toBeOnTheScreen();
    expect(screen.queryByText(/£/)).toBeNull();
    expect(screen.queryByRole("radio")).toBeNull();
    expect(screen.getByTestId("plus-plans-restore")).toBeEnabled();
  });

  it("shows the store's own prices, one picked, with what the store needs beside them", async () => {
    const onPick = jest.fn();
    await show({ ...states.ready, onPick, os: "ios" });
    expect(screen.getByRole("radio", { name: /£4\.99/ })).toBeChecked();
    await fireEvent.press(screen.getByRole("radio", { name: /£44\.99/ }));
    expect(onPick).toHaveBeenCalledWith("annual");
    const apple = screen.getByTestId("plus-plans-renewal");
    expect(apple).toHaveTextContent(/App\s?Store|Apple/);
    expect(screen.getAllByRole("link").length).toBeGreaterThanOrEqual(2);
    await screen.unmount();
    await show({ ...states.ready, os: "android" });
    expect(screen.getByTestId("plus-plans-renewal")).toHaveTextContent(/Google Play|Play/);
  });

  it("says what went wrong and what is on its way", async () => {
    await show(states.purchaseFailed);
    expect(screen.getByTestId("plus-plans-problem")).toBeOnTheScreen();
    await screen.unmount();
    await show(states.pending);
    expect(screen.getByTestId("plus-plans-notice")).toBeOnTheScreen();
    expect(screen.queryByRole("radio")).toBeNull();
  });

  it("sells nothing to someone who has it", async () => {
    await show(states.hasPlus);
    expect(screen.queryByText(/£/)).toBeNull();
    expect(screen.queryByTestId("plus-plans-restore")).toBeNull();
  });
});
