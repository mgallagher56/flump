import { light } from "@flump/tokens/native";
import { render, screen, within } from "@testing-library/react-native";
import { textStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { DataList } from "./DataList";
import { dataListStates } from "./DataList.states";

const at = (textScale: number) =>
  render(
    <ThemeProvider scheme="light" textScale={textScale}>
      <DataList {...dataListStates.months} testID="l" />
    </ThemeProvider>,
  );

describe("DataList", () => {
  it("reads each line as one item, with its note, in the order given", async () => {
    await render(
      <ThemeProvider scheme="light">
        <DataList {...dataListStates.months} testID="l" />
      </ThemeProvider>,
    );
    expect(screen.getByText("Balance by month")).toBeOnTheScreen();
    expect(screen.getByTestId("l-row-2026-10").props.accessibilityLabel).toBe(
      "October 2026, £186,550, Calculated",
    );
    expect(screen.getByTestId("l-row-2026-09").props.accessibilityLabel).toBe(
      "September 2026, £187,100",
    );
  });

  it("a total row has a stronger line above it and semibold words; other rows keep the hairline", async () => {
    await render(
      <ThemeProvider scheme="light">
        <DataList {...dataListStates.withTotal} testID="l" />
      </ThemeProvider>,
    );
    const heading = screen.getByText("What changes each month");
    expect(heading.props.accessibilityRole).toBe("header");
    expect(textStyle(heading.props.style).color).toBe(light.colors["text.primary"]);
    expect(textStyle(screen.getByTestId("l-row-net").props.style).borderTopColor).toBe(
      light.colors["border.strong"],
    );
    expect(textStyle(screen.getByText("Take-home pay").props.style).fontWeight).toBe("600");
    expect(textStyle(screen.getByText("+£283").props.style).fontWeight).toBe("600");
    expect(textStyle(screen.getByText("Income Tax").props.style).fontWeight).toBe("400");
  });

  it("a plain caption stays a secondary label, not a heading, so a group label never outranks its section", async () => {
    await render(
      <ThemeProvider scheme="light">
        <DataList {...dataListStates.withTotal} captionHeading={false} testID="l" />
      </ThemeProvider>,
    );
    const caption = screen.getByText("What changes each month");
    expect(caption.props.accessibilityRole).toBeUndefined();
    expect(textStyle(caption.props.style).color).toBe(light.colors["text.secondary"]);
  });

  it("speaks a change in words; figures are tabular in the ordinary colour", async () => {
    await render(
      <ThemeProvider scheme="light">
        <DataList {...dataListStates.changes} testID="l" />
      </ThemeProvider>,
    );
    expect(screen.getByTestId("l-row-c").props.accessibilityLabel).toBe(
      "Workplace pension, down £260",
    );
    const style = textStyle(screen.getByText("−£260").props.style);
    expect(style.fontVariant).toEqual(["tabular-nums"]);
    expect(style.color).toBe(light.colors["text.primary"]);
  });

  it("a second figure under the label, named, in tabular figures, read after the first", async () => {
    await render(
      <ThemeProvider scheme="light">
        <DataList {...dataListStates.changes} testID="l" />
      </ThemeProvider>,
    );
    expect(screen.getByTestId("l-row-b").props.accessibilityLabel).toBe(
      "Credit card (owed), up £35, October 2026 £1,765, Confirmed",
    );
    const style = textStyle(screen.getByText("October 2026: £1,765").props.style);
    expect(style.fontVariant).toEqual(["tabular-nums"]);
  });

  it("several figures, each named and on its own line, read in order after the first", async () => {
    await render(
      <ThemeProvider scheme="light">
        <DataList {...dataListStates.manyFigures} testID="l" />
      </ThemeProvider>,
    );
    expect(screen.getByTestId("l-row-2026-11").props.accessibilityLabel).toBe(
      "November 2026, £2,100, Savings £5,000, Cards and loans £1,765",
    );
    expect(screen.getByText("Savings: £5,000")).toBeOnTheScreen();
    expect(screen.getByText("Cards and loans: £1,765")).toBeOnTheScreen();
  });

  describe('at large text (S13 device check, 200% on 320 points: "Self-em / ployed profit")', () => {
    it("from 150% the figure sits under its label, never on the label's line", async () => {
      await at(1.5);
      const words = screen.getByTestId("l-words-2026-10");
      expect(within(words).getByText("£186,550")).toBeOnTheScreen();
      // The label breaks only between words.
      const label = screen.getByText("October 2026").props;
      expect(label.numberOfLines).toBeUndefined();
      expect(label.onTextLayout).toBeDefined();
    });

    it("below 150% the figure sits beside the label at its own width, the label giving way", async () => {
      await at(1.4);
      const words = screen.getByTestId("l-words-2026-10");
      expect(within(words).queryByText("£186,550")).toBeNull();
      expect(textStyle(screen.getByText("£186,550").props.style).flexShrink).toBe(0);
    });
  });

  it.each(Object.entries(dataListStates))("%s holds at 200%% text", async (_name, props) => {
    await expectHoldsAtDoubleText(<DataList {...props} />);
  });
});
