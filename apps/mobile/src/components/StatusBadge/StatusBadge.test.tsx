import { contrast } from "@flump/tokens/contrast";
import { dark, light, radii } from "@flump/tokens/native";
import { render, screen } from "@testing-library/react-native";
import { textStyle, viewStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { StatusBadge } from "./StatusBadge";
import { statusBadgeStates } from "./StatusBadge.states";

const boxOf = () => viewStyle(screen.getByTestId("b").props.style);
const textOf = (label: string) => textStyle(screen.getByText(label).props.style);

describe("StatusBadge", () => {
  it.each([
    ["light", light],
    ["dark", dark],
  ] as const)("neutral uses the neutral status tokens in %s", async (scheme, tokens) => {
    await render(
      <ThemeProvider scheme={scheme}>
        <StatusBadge label="Left out of net worth" testID="b" />
      </ThemeProvider>,
    );
    expect(boxOf().backgroundColor).toBe(tokens.colors["status.neutral.bg"]);
    expect(boxOf().borderColor).toBe(tokens.colors["status.neutral.border"]);
    expect(textOf("Left out of net worth").color).toBe(tokens.colors["status.neutral.text"]);
  });

  it.each([
    ["light", light],
    ["dark", dark],
  ] as const)("info uses the info status tokens in %s", async (scheme, tokens) => {
    await render(
      <ThemeProvider scheme={scheme}>
        <StatusBadge label="Calculated" tone="info" testID="b" />
      </ThemeProvider>,
    );
    expect(boxOf().backgroundColor).toBe(tokens.colors["status.info.bg"]);
    expect(boxOf().borderColor).toBe(tokens.colors["status.info.border"]);
    expect(textOf("Calculated").color).toBe(tokens.colors["status.info.text"]);
  });

  it.each([
    ["positive", "Saved", "light", light],
    ["positive", "Saved", "dark", dark],
    ["warning", "Expired", "light", light],
    ["warning", "Expired", "dark", dark],
  ] as const)("%s uses its status tokens in %s", async (tone, label, scheme, tokens) => {
    await render(
      <ThemeProvider scheme={scheme}>
        <StatusBadge label={label} tone={tone} testID="b" />
      </ThemeProvider>,
    );
    expect(boxOf().backgroundColor).toBe(tokens.colors[`status.${tone}.bg`]);
    expect(boxOf().borderColor).toBe(tokens.colors[`status.${tone}.border`]);
    expect(textOf(label).color).toBe(tokens.colors[`status.${tone}.text`]);
    // The words on their fill, at AA for text (4.5:1).
    expect(
      contrast(
        tokens.colors[`status.${tone}.text`],
        tokens.colors[`status.${tone}.bg`],
        tokens.colors["surface.card"],
      ),
    ).toBeGreaterThanOrEqual(4.5);
  });

  it.each([
    [1.4, radii.full],
    [1.5, radii.xl],
  ])(
    "at %s times text its corners are %s, never cutting across wrapped words",
    async (scale, r) => {
      await render(
        <ThemeProvider scheme="light" textScale={scale}>
          <StatusBadge label="Essential, counted" testID="b" />
        </ThemeProvider>,
      );
      expect(boxOf().borderRadius).toBe(r);
    },
  );

  it("is not a control", async () => {
    await render(
      <ThemeProvider scheme="light">
        <StatusBadge label="Calculated" testID="b" />
      </ThemeProvider>,
    );
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("draws a mark before the words only when given one, hidden from screen readers", async () => {
    const view = await render(
      <ThemeProvider scheme="light">
        <StatusBadge label="Illustration, not saved" icon="circle-dashed" testID="b" />
      </ThemeProvider>,
    );
    const mark = screen.getByTestId("b-icon", { includeHiddenElements: true });
    expect(mark.props.importantForAccessibility).toBe("no-hide-descendants");
    expect(screen.queryByTestId("b-icon")).toBeNull();
    expect(boxOf().flexDirection).toBe("row");
    await view.rerender(
      <ThemeProvider scheme="light">
        <StatusBadge label="Illustration, not saved" testID="b" />
      </ThemeProvider>,
    );
    expect(screen.queryByTestId("b-icon", { includeHiddenElements: true })).toBeNull();
  });

  it("at 200% text on a narrow screen the pill keeps to its row and its words wrap whole (S13 device check)", async () => {
    await render(
      <ThemeProvider scheme="light" textScale={2}>
        <StatusBadge label="Illustration, not saved" icon="circle-dashed" testID="b" />
      </ThemeProvider>,
    );
    expect(boxOf()).toMatchObject({ maxWidth: "100%", flexShrink: 1 });
    const words = screen.getByText("Illustration, not saved").props;
    expect(textStyle(words.style).flexShrink).toBe(1);
    // Wraps, never truncates; a break inside a word steps the words smaller (Text's wholeWords).
    expect(words.numberOfLines).toBeUndefined();
    expect(words.onTextLayout).toBeDefined();
  });

  it.each(Object.entries(statusBadgeStates))("%s holds at 200%% text", async (_name, props) => {
    await expectHoldsAtDoubleText(<StatusBadge {...props} />);
  });
});
