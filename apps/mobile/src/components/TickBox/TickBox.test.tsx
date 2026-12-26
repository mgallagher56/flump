import { contrast } from "@flump/tokens/contrast";
import { dark, light } from "@flump/tokens/native";
import { render, screen, userEvent } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { viewStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { TickBox } from "./TickBox";
import type { TickBoxProps } from "./TickBox";
import { tickBoxStates } from "./TickBox.states";

const draw = (props: TickBoxProps, scheme: "light" | "dark" = "light") =>
  render(
    <ThemeProvider scheme={scheme}>
      <TickBox {...props} testID="tick" />
    </ThemeProvider>,
  );

describe("TickBox", () => {
  it("says its own hint where the words shown cannot be read out", async () => {
    await render(
      <ThemeProvider scheme="light">
        <TickBox
          label="Gym"
          hint="It is •••• a month."
          accessibilityHint="It is Hidden a month."
          checked={false}
          onChange={jest.fn()}
          testID="tick"
        />
      </ThemeProvider>,
    );
    expect(screen.getByText("It is •••• a month.")).toBeOnTheScreen();
    expect(screen.getByTestId("tick").props.accessibilityHint).toBe("It is Hidden a month.");
  });

  it("is one checkbox named by its label, with its state and hint, at least 48 high", async () => {
    await draw(tickBoxStates.withHint);
    const box = screen.getByRole("checkbox", { name: "Add: Gym membership" });
    expect(box.props.accessibilityHint).toBe(tickBoxStates.withHint.hint);
    expect(box.props.accessibilityState).toMatchObject({ checked: false, disabled: false });
    expect(StyleSheet.flatten(box.props.style)).toMatchObject({
      minHeight: 48,
      // 12, 24 for the box and 12: one line sits in the middle, level with a figure beside it.
      paddingVertical: 12,
    });
    // The words shown stay the label, not the longer spoken name.
    expect(screen.getByText("Gym membership")).toBeOnTheScreen();
  });

  it("says it is ticked and draws the tick only then", async () => {
    const view = await draw(tickBoxStates.unticked);
    expect(screen.getByRole("checkbox").props.accessibilityState.checked).toBe(false);
    expect(screen.queryByTestId("tick-tick", { includeHiddenElements: true })).toBeNull();
    await view.rerender(
      <ThemeProvider scheme="light">
        <TickBox {...tickBoxStates.ticked} testID="tick" />
      </ThemeProvider>,
    );
    expect(screen.getByRole("checkbox").props.accessibilityState.checked).toBe(true);
    expect(screen.getByTestId("tick-tick", { includeHiddenElements: true })).toBeOnTheScreen();
  });

  it("says it is mixed and draws a dash when only some of its rows are ticked", async () => {
    await draw(tickBoxStates.mixed);
    expect(screen.getByRole("checkbox").props.accessibilityState.checked).toBe("mixed");
    expect(screen.getByTestId("tick-dash", { includeHiddenElements: true })).toBeOnTheScreen();
    expect(screen.queryByTestId("tick-tick", { includeHiddenElements: true })).toBeNull();
  });

  it("with a stamp is a card whose edge takes the primary colour once ticked", async () => {
    const view = await draw(tickBoxStates.stamped);
    expect(viewStyle(screen.getByRole("checkbox").props.style)).toMatchObject({
      borderColor: light.colors["border.subtle"],
    });
    await view.rerender(
      <ThemeProvider scheme="light">
        <TickBox {...tickBoxStates.stampedTicked} testID="tick" />
      </ThemeProvider>,
    );
    expect(viewStyle(screen.getByRole("checkbox").props.style)).toMatchObject({
      borderColor: light.colors.primary,
    });
  });

  it("as a tile is one named checkbox, its edge in the primary colour once ticked", async () => {
    await draw(tickBoxStates.tileTicked);
    const tile = screen.getByRole("checkbox", { name: tickBoxStates.tileTicked.label });
    expect(tile.props.accessibilityState).toMatchObject({ checked: true });
    expect(viewStyle(tile.props.style)).toMatchObject({
      flexDirection: "column",
      borderColor: light.colors.primary,
    });
  });

  it("as a tile has a layer over its backdrop, so TalkBack finds it where a finger lands beside the words", async () => {
    await draw(tickBoxStates.tileTicked);
    const [backdrop, layer] = screen.getByRole("checkbox").children;
    expect(backdrop).toHaveProperty("props.pointerEvents", "none");
    expect(layer).toBe(screen.getByTestId("tick-touch"));
    expect(layer).toHaveProperty("props.collapsable", false);
    expect(layer).not.toHaveProperty("props.pointerEvents");
  });

  it("calls onChange with the opposite of what it shows", async () => {
    const user = userEvent.setup();
    const onChange = jest.fn();
    const view = await draw({ label: "Row", checked: false, onChange });
    await user.press(screen.getByRole("checkbox"));
    expect(onChange).toHaveBeenLastCalledWith(true);
    await view.rerender(
      <ThemeProvider scheme="light">
        <TickBox label="Row" checked onChange={onChange} testID="tick" />
      </ThemeProvider>,
    );
    await user.press(screen.getByRole("checkbox"));
    expect(onChange).toHaveBeenLastCalledWith(false);
    expect(onChange).toHaveBeenCalledTimes(2);
  });

  it("is announced as disabled and ignores presses while disabled", async () => {
    const user = userEvent.setup();
    const onChange = jest.fn();
    await draw({ label: "Row", checked: true, disabled: true, onChange });
    const box = screen.getByRole("checkbox", { disabled: true });
    expect(box.props.accessibilityState).toMatchObject({ checked: true, disabled: true });
    await user.press(box);
    expect(onChange).not.toHaveBeenCalled();
  });

  it.each([
    ["light", light],
    ["dark", dark],
  ] as const)(
    "a ticked box is the primary fill with the foreground tick, at 3:1 or more, in %s",
    async (scheme, tokens) => {
      await draw(tickBoxStates.ticked, scheme);
      const style = viewStyle(
        screen.getByTestId("tick-box", { includeHiddenElements: true }).props.style,
      );
      expect(style.backgroundColor).toBe(tokens.colors["primary.solid"]);
      expect(
        StyleSheet.flatten(
          screen.getByTestId("tick-tick", { includeHiddenElements: true }).props.style,
        ).borderColor,
      ).toBe(tokens.colors["primary.foreground"]);
      expect(
        contrast(
          tokens.colors["primary.foreground"],
          tokens.colors["primary.solid"],
          tokens.colors["surface.card"],
        ),
      ).toBeGreaterThanOrEqual(3);
      expect(
        contrast(
          tokens.colors["primary.solid"],
          tokens.colors["surface.card"],
          tokens.colors["surface.canvas"],
        ),
      ).toBeGreaterThanOrEqual(3);
    },
  );

  it.each([
    ["light", light],
    ["dark", dark],
  ] as const)(
    "an unticked box has a strong edge on the card colour in %s",
    async (scheme, tokens) => {
      await draw(tickBoxStates.unticked, scheme);
      const style = viewStyle(
        screen.getByTestId("tick-box", { includeHiddenElements: true }).props.style,
      );
      expect(style).toMatchObject({
        borderColor: tokens.colors["border.strong"],
        backgroundColor: tokens.colors["surface.card"],
      });
      expect(
        contrast(
          tokens.colors["border.strong"],
          tokens.colors["surface.card"],
          tokens.colors["surface.canvas"],
        ),
      ).toBeGreaterThanOrEqual(3);
    },
  );

  it.each(Object.entries(tickBoxStates))("%s holds at 200%% text", async (_name, props) => {
    await expectHoldsAtDoubleText(<TickBox {...props} />);
  });
});
