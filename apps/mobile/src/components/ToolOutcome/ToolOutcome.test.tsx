import { light } from "@flump/tokens/native";
import { act, render, screen } from "@testing-library/react-native";
import { AccessibilityInfo } from "react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { SETTLE_MS, ToolOutcome } from "./ToolOutcome";
import type { ToolOutcomeProps } from "./ToolOutcome";
import { toolOutcomeStates } from "./ToolOutcome.states";

const ui = (props: ToolOutcomeProps) => (
  <ThemeProvider scheme="light">
    <ToolOutcome {...props} />
  </ThemeProvider>
);

describe("ToolOutcome", () => {
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("shows the headline in whole pounds with its caption, read as one", async () => {
    await render(ui(toolOutcomeStates.headlineOnly));
    expect(screen.getByTestId("tool-outcome-headline-figure")).toHaveTextContent("£479");
    expect(
      screen.getByLabelText(
        "Estimated interest a year, £479, £40 a month, charged to your current account.",
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId("tool-outcome-supporting-0")).toBeNull();
  });

  it("shows up to two supporting figures after the headline", async () => {
    await render(ui(toolOutcomeStates.withSupporting));
    expect(screen.getByTestId("tool-outcome-supporting-0-figure")).toHaveTextContent("£1,440");
    expect(screen.getByTestId("tool-outcome-supporting-1-figure")).toHaveTextContent("£359");
    expect(screen.queryByTestId("tool-outcome-supporting-2")).toBeNull();
  });

  it("shows the engine's words in place of a figure, never £0", async () => {
    await render(ui(toolOutcomeStates.words));
    expect(screen.getByTestId("tool-outcome-headline-text")).toHaveTextContent(
      "No balance to repay",
    );
    expect(screen.queryByText(/£0/)).toBeNull();
  });

  it("keeps a figure on one line, shrinking to fit, and lets the engine's words wrap", async () => {
    const view = await render(ui(toolOutcomeStates.withSupporting));
    for (const id of ["tool-outcome-headline-figure", "tool-outcome-supporting-0-figure"]) {
      expect(screen.getByTestId(id).props).toMatchObject({
        numberOfLines: 1,
        adjustsFontSizeToFit: true,
      });
    }
    // Never smaller at double text than it is drawn at the default size.
    expect(
      screen.getByTestId("tool-outcome-headline-figure").props.minimumFontScale,
    ).toBeGreaterThanOrEqual(0.5);
    await view.rerender(ui(toolOutcomeStates.words));
    expect(screen.getByTestId("tool-outcome-headline-text").props.numberOfLines).toBeUndefined();
  });

  it("shows a loss with a minus sign in the default ink, and a whole percentage", async () => {
    await render(ui(toolOutcomeStates.lossAndPercent));
    const loss = screen.getByTestId("tool-outcome-supporting-0-figure");
    expect(loss).toHaveTextContent("-£6,200");
    // Read out as web reads it, not as the raw sign.
    expect(screen.getByTestId("tool-outcome-supporting-0")).toHaveProp(
      "accessibilityLabel",
      expect.stringContaining("minus £6,200"),
    );
    // No colour of its own: the default ink.
    expect(loss).toHaveStyle({ color: light.colors["text.primary"] });
    expect(screen.getByTestId("tool-outcome-supporting-1-figure")).toHaveTextContent("20%");
    expect(
      screen.getByLabelText(
        "Tax share of taxable profit, 20%, Rent minus costs. Interest is not taken off.",
      ),
    ).toBeOnTheScreen();
  });

  it("shows pence when the engine says to, and whole pounds otherwise", async () => {
    await render(ui(toolOutcomeStates.pence));
    expect(screen.getByTestId("tool-outcome-headline-figure")).toHaveTextContent("£611.80");
    expect(
      screen.getByLabelText(
        "Estimated take-home from the next £1,000, £611.80, The rest goes to tax and other deductions.",
      ),
    ).toBeOnTheScreen();
    await render(
      ui({
        headline: { label: "Whole", value: { kind: "money", amount: 611.8, fractionDigits: 0 } },
      }),
    );
    expect(screen.getByTestId("tool-outcome-headline-figure")).toHaveTextContent("£612");
  });

  it("reads nothing on arrival, then the new outcome once the inputs settle", async () => {
    jest.useFakeTimers();
    const announce = jest
      .spyOn(AccessibilityInfo, "announceForAccessibility")
      .mockImplementation(() => {});
    const view = await render(ui(toolOutcomeStates.headlineOnly));
    await act(async () => jest.advanceTimersByTime(SETTLE_MS * 2));
    expect(announce).not.toHaveBeenCalled();
    await view.rerender(ui({ ...toolOutcomeStates.headlineOnly, announcement: "first" }));
    await act(async () => jest.advanceTimersByTime(SETTLE_MS - 1));
    // Another change before it settles: only the last is read.
    await view.rerender(ui({ ...toolOutcomeStates.headlineOnly, announcement: "second" }));
    await act(async () => jest.advanceTimersByTime(SETTLE_MS - 1));
    expect(announce).not.toHaveBeenCalled();
    await act(async () => jest.advanceTimersByTime(1));
    expect(announce).toHaveBeenCalledTimes(1);
    expect(announce).toHaveBeenCalledWith("second");
  });

  it.each(Object.entries(toolOutcomeStates))("%s holds at 200%% text", async (_name, props) => {
    await expectHoldsAtDoubleText(<ToolOutcome {...props} />);
  });
});
