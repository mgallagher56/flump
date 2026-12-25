import { render, screen } from "@testing-library/react-native";
import type { ComponentProps } from "react";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { PlusPicture } from "./PlusPicture";
import { plusPictureStates as states } from "./PlusPicture.states";

const show = (props: ComponentProps<typeof PlusPicture>) =>
  render(
    <ThemeProvider scheme="light">
      <PlusPicture {...props} />
    </ThemeProvider>,
  );

describe("PlusPicture", () => {
  it.each(Object.entries(states))("%s is hidden from a screen reader", async (_name, props) => {
    await show(props);
    const id = `plus-picture-${props.picture}`;
    expect(screen.queryByTestId(id)).toBeNull();
    expect(screen.getByTestId(id, { includeHiddenElements: true })).toBeOnTheScreen();
  });

  it("draws the free plan's three invoices beside three more", async () => {
    await show(states.invoices);
    const hidden = { includeHiddenElements: true };
    expect(screen.getByText("3 a month on the free plan", hidden)).toBeOnTheScreen();
    expect(screen.getAllByText(/^£\d+$/, hidden)).toHaveLength(6);
  });

  it.each(Object.entries(states))("%s holds at 200% text", async (_name, props) => {
    await expectHoldsAtDoubleText(<PlusPicture {...props} />);
  });
});
