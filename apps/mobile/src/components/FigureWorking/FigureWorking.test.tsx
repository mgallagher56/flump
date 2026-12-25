import { render, screen, userEvent } from "@testing-library/react-native";
import { AccessibilityInfo } from "react-native";
import { textStyle } from "../../testing/styles";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { Text } from "../Text/Text";
import { FigureWorking, formattedOrNull } from "./FigureWorking";
import { figureWorkingStates } from "./FigureWorking.states";

/** A builder bug, kept out of the gallery: 3,200 − 2,750 is 450, not 500. */
const doesNotAddUp = {
  ...figureWorkingStates.sum.working,
  total: 500,
};

const renderWorking = (props: Parameters<typeof FigureWorking>[0]) =>
  render(
    <ThemeProvider scheme="light">
      <FigureWorking {...props} testID="working" />
    </ThemeProvider>,
  );

describe("FigureWorking", () => {
  afterEach(() => jest.restoreAllMocks());

  it("is a closed button named for its figure, beside the label it explains", async () => {
    await renderWorking({
      ...figureWorkingStates.sum,
      children: <Text>Left over each month</Text>,
    });
    const trigger = screen.getByRole("button", {
      name: "How left over each month is worked out",
    });
    expect(trigger.props.accessibilityState).toMatchObject({ expanded: false });
    expect(screen.getByText("Left over each month")).toBeOnTheScreen();
    expect(screen.queryByText("How this is worked out")).toBeNull();
  });

  it("with no working, a line with a figure at its end keeps both and has no button", async () => {
    await renderWorking({
      working: null,
      children: <Text>Take-home pay</Text>,
      end: <Text>£2,625</Text>,
    });
    expect(screen.getByText("Take-home pay")).toBeOnTheScreen();
    expect(screen.getByText("£2,625")).toBeOnTheScreen();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("withdrawn (offered off): no button or working, only the label", async () => {
    await renderWorking({
      ...figureWorkingStates.withdrawn,
      children: <Text testID="label">Left over each month</Text>,
    });
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.queryByText("How this is worked out")).toBeNull();
    expect(screen.getByTestId("label")).toHaveTextContent("Left over each month");
  });

  it("opens the working with its title and real numbers, read with minus and equals", async () => {
    const announce = jest
      .spyOn(AccessibilityInfo, "announceForAccessibility")
      .mockImplementation(() => {});
    await renderWorking(figureWorkingStates.sum);
    await userEvent
      .setup()
      .press(screen.getByRole("button", { name: "How left over each month is worked out" }));
    // Worked by hand: 3,200 − 2,750 = 450, one line per amount with a real minus sign.
    const spoken =
      "How this is worked out. Money in £3,200. minus Going out £2,750. equals Left over each month £450";
    expect(screen.getByTestId("working-title")).toHaveTextContent("How this is worked out");
    expect(screen.getByTestId("working-body")).toHaveTextContent(
      /^How this is worked outMoney in£3,200−Going out£2,750=Left over each month£450$/,
    );
    expect(screen.getByTestId("working-body").props.accessibilityLabel).toBe(spoken);
    expect(announce).toHaveBeenCalledWith(spoken);
  });

  it("speaks a negative answer with minus, not as a bare sign", async () => {
    // Worked by hand: 2,000 − 2,080 = −80, a short month.
    await renderWorking({
      working: {
        kind: "sum",
        figureLabel: "left over each month",
        parts: [
          { labelKey: "in", label: "Money in", sign: "+", amount: 2000 },
          { labelKey: "out", label: "Going out", sign: "-", amount: 2080 },
        ],
        total: -80,
      },
    });
    await userEvent
      .setup()
      .press(screen.getByRole("button", { name: "How left over each month is worked out" }));
    expect(screen.getByTestId("working-body").props.accessibilityLabel).toBe(
      "How this is worked out. Money in £2,000. minus Going out £2,080. equals Left over each month minus £80",
    );
  });

  it("shows a sum's note as its own line under the answer", async () => {
    await renderWorking(figureWorkingStates.sumWithNote);
    await userEvent
      .setup()
      .press(screen.getByRole("button", { name: "How left over each month is worked out" }));
    expect(screen.getByTestId("working-body")).toHaveTextContent(
      /^How this is worked outMoney in£3,200−Going out£2,750=Left over each month£450Money in is your income after tax\.$/,
    );
  });

  it("lays out a sentence working's lines, answer and layout note", async () => {
    await renderWorking(figureWorkingStates.formulaLines);
    await userEvent
      .setup()
      .press(
        screen.getByRole("button", { name: "How paid into ISAs this tax year is worked out" }),
      );
    expect(screen.getByTestId("working-body")).toHaveTextContent(
      /^How this is worked outSaved into adult ISAs each month£500×Months since 6 April8=Paid into ISAs this tax year£4,000Lump sums, transfers and Junior ISAs are not counted\.$/,
    );
    expect(screen.getByTestId("working-body").props.accessibilityLabel).toBe(
      "How this is worked out. Saved into adult ISAs each month £500. times Months since 6 April 8. equals Paid into ISAs this tax year £4,000. Lump sums, transfers and Junior ISAs are not counted.",
    );
  });

  it("shows a date or count working as its sentence", async () => {
    await renderWorking(figureWorkingStates.formula);
    await userEvent.setup().press(
      screen.getByRole("button", {
        name: "How how many months your savings cover is worked out",
      }),
    );
    expect(
      screen.getByText("£9,000 you could draw on, divided by £1,500 essential spending a month."),
    ).toBeOnTheScreen();
  });

  it("throws in development when the parts do not add up to the total", () => {
    // 3,200 − 2,750 is 450, not 500: a builder bug that must be caught before release.
    expect(() => formattedOrNull(doesNotAddUp, true)).toThrow(/parts sum to 450, total is 500/);
  });

  it("leaves a working that does not add up out of a release build", () => {
    expect(formattedOrNull(doesNotAddUp, false)).toBeNull();
    expect(formattedOrNull(figureWorkingStates.sum.working, false)?.text).toBe(
      "£3,200 money in − £2,750 going out = £450 left over each month.",
    );
  });

  it.each([
    [1.4, "50%"],
    [1.5, undefined],
  ])("at %s times text an amount's share of its line: %s", async (scale, maxWidth) => {
    await render(
      <ThemeProvider scheme="light" textScale={scale}>
        <FigureWorking {...figureWorkingStates.sum} testID="working" />
      </ThemeProvider>,
    );
    await userEvent
      .setup()
      .press(screen.getByRole("button", { name: "How left over each month is worked out" }));
    const amount = screen.getByText("£3,200", { includeHiddenElements: true });
    expect(textStyle(amount.props.style).maxWidth).toBe(maxWidth);
    // Under its label, in the label's own column, or beside it.
    const label = screen.getByText("Money in", { includeHiddenElements: true });
    expect(amount.parent === label.parent).toBe(maxWidth === undefined);
  });
});
