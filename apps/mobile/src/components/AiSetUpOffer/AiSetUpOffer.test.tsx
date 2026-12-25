import { fireEvent, render, screen } from "@testing-library/react-native";
import type { ComponentProps } from "react";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { AiSetUpOffer } from "./AiSetUpOffer";
import { aiSetUpOfferStates as states } from "./AiSetUpOffer.states";

const show = (props: ComponentProps<typeof AiSetUpOffer>) =>
  render(
    <ThemeProvider scheme="light">
      <AiSetUpOffer {...props} />
    </ThemeProvider>,
  );

describe("AiSetUpOffer", () => {
  it("opens, or is put away", async () => {
    const [onOpen, onNotNow] = [jest.fn(), jest.fn()];
    await show({ ...states.offered, onOpen, onNotNow });
    await fireEvent.press(screen.getByTestId("ai-set-up-offer-open"));
    await fireEvent.press(screen.getByTestId("ai-set-up-offer-not-now"));
    expect([onOpen.mock.calls.length, onNotNow.mock.calls.length]).toEqual([1, 1]);
    expect(screen.queryByText(/£/)).toBeNull();
  });

  it("says so when putting it away was not saved", async () => {
    await show(states.failed);
    expect(screen.getByTestId("ai-set-up-offer-error")).toBeOnTheScreen();
  });
});
