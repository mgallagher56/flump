import { render, screen, within } from "@testing-library/react-native";
import { viewStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { PayBar } from "./PayBar";
import { payBarStates } from "./PayBar.states";

const room = (amount: string) =>
  viewStyle(screen.getByText(amount, { includeHiddenElements: true }).parent?.props.style).minWidth;

const drawn = (part: string) =>
  screen.queryByTestId(`pay-bar-track-${part}`, { includeHiddenElements: true });

describe("PayBar", () => {
  it("draws each part as wide as its share, and reads each with its amount", async () => {
    await render(
      <ThemeProvider scheme="light">
        <PayBar {...payBarStates.threeParts} />
      </ThemeProvider>,
    );
    expect(screen.getByText("Where your pay goes")).toBeOnTheScreen();
    expect(screen.getByText("£3,500 a month before tax")).toBeOnTheScreen();
    expect(screen.getByLabelText("Take-home pay, £2,625, 75%")).toBeOnTheScreen();
    expect(screen.getByLabelText("Pension, £350, 10%")).toBeOnTheScreen();
    expect(viewStyle(drawn("takeHome")?.props.style).flexGrow).toBe(0.75);
    expect(viewStyle(drawn("incomeTax")?.props.style).flexGrow).toBeCloseTo(0.15, 10);
    expect(drawn("studentLoan")).toBeNull();
  });

  it("gives every amount the same room, so the shares line up", async () => {
    await render(
      <ThemeProvider scheme="light" textScale={1.4}>
        <PayBar {...payBarStates.threeParts} />
      </ThemeProvider>,
    );
    // The widest is "£2,625": six characters at 0.65 of the 16 point text, at 1.4 times.
    expect(room("£2,625")).toBeCloseTo(6 * 0.65 * 16 * 1.4, 5);
    expect(room("£350")).toBe(room("£2,625"));
  });

  it("a part's button follows its name, so every figure ends on one edge", async () => {
    await render(
      <ThemeProvider scheme="light">
        <PayBar {...payBarStates.threeParts} />
      </ThemeProvider>,
    );
    const words = screen.getByTestId("pay-bar-pension-working-row");
    expect(within(words).queryByText("£350", { includeHiddenElements: true })).toBeNull();
    expect(screen.getByText("£350", { includeHiddenElements: true })).toBeTruthy();
    // Read once, with the name.
    expect(screen.queryByText("£350")).toBeNull();
  });

  it("lets each amount take its own width at 200% text, clear of the button beside it", async () => {
    await render(
      <ThemeProvider scheme="light" textScale={2}>
        <PayBar {...payBarStates.threeParts} />
      </ThemeProvider>,
    );
    expect(room("£2,625")).toBeUndefined();
    // Under the name, past the 12 point swatch and the 12 point gap.
    const share = screen.getByText("75%", { includeHiddenElements: true });
    expect(viewStyle(share.parent?.props.style).paddingLeft).toBe(24);
  });

  it("holds at 200% text", async () => {
    await expectHoldsAtDoubleText(<PayBar {...payBarStates.everyPart} />);
  });
});
