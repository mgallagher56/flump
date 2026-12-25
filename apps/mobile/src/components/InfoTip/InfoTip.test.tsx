import { dark, light } from "@flump/tokens/native";
import { fireEvent, render, screen, userEvent, within } from "@testing-library/react-native";
import { AccessibilityInfo, Dimensions, StyleSheet } from "react-native";
import { asElement, stringProp } from "../../testing/hostTree";
import { onPlatform } from "../../testing/platformOs";
import { textStyle, viewStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { Text } from "../Text/Text";
import { InfoTip } from "./InfoTip";
import { infoTipStates } from "./InfoTip.states";

/** An open tip beside a label, offered or withdrawn. */
const withdrawable = (offered: boolean) => (
  <ThemeProvider scheme="light">
    <InfoTip {...infoTipStates.closed} initiallyOpen offered={offered} testID="tip">
      <Text testID="tip-label">Left over each month</Text>
    </InfoTip>
  </ThemeProvider>
);

describe("InfoTip", () => {
  afterEach(() => jest.restoreAllMocks());

  it("starts closed, reveals the body when pressed, announces it, and closes without re-announcing", async () => {
    const announce = jest
      .spyOn(AccessibilityInfo, "announceForAccessibility")
      .mockImplementation(() => {});
    await render(
      <ThemeProvider scheme="light">
        <InfoTip {...infoTipStates.closed} testID="tip" />
      </ThemeProvider>,
    );

    const trigger = screen.getByRole("button", { name: "About Left over each month" });
    expect(trigger.props.accessibilityState).toMatchObject({ expanded: false });
    expect(screen.queryByText(infoTipStates.closed.body)).toBeNull();
    expect(announce).not.toHaveBeenCalled();

    await userEvent.setup().press(trigger);
    expect(
      screen.getByRole("button", { name: "About Left over each month" }).props.accessibilityState,
    ).toMatchObject({ expanded: true });
    expect(screen.getByText(infoTipStates.closed.body)).toBeOnTheScreen();
    expect(announce).toHaveBeenCalledTimes(1);
    expect(announce).toHaveBeenCalledWith(infoTipStates.closed.body);

    await userEvent
      .setup()
      .press(screen.getByRole("button", { name: "About Left over each month" }));
    expect(
      screen.getByRole("button", { name: "About Left over each month" }).props.accessibilityState,
    ).toMatchObject({ expanded: false });
    expect(screen.queryByText(infoTipStates.closed.body)).toBeNull();
    expect(announce).toHaveBeenCalledTimes(1);
  });

  it("Android: opening reads the body and not the state as well; closing says Collapsed", async () => {
    const announce = jest
      .spyOn(AccessibilityInfo, "announceForAccessibility")
      .mockImplementation(() => {});
    announce.mockClear();
    await onPlatform("android", async () => {
      await render(
        <ThemeProvider scheme="light">
          <InfoTip {...infoTipStates.closed} testID="tip" />
        </ThemeProvider>,
      );
      // A screen reader's own press: a touch draws a ripple, which has no native view here.
      await fireEvent(screen.getByTestId("tip-trigger"), "click", { nativeEvent: {} });
      expect(announce.mock.calls).toEqual([[infoTipStates.closed.body]]);
      await fireEvent(screen.getByTestId("tip-trigger"), "click", { nativeEvent: {} });
      expect(announce).toHaveBeenCalledTimes(2);
      expect(announce).toHaveBeenLastCalledWith("Collapsed");
    });
  });

  it("shows laid-out content in place of the body text, and still reads the body", async () => {
    await render(
      <ThemeProvider scheme="light">
        <InfoTip
          {...infoTipStates.open}
          content={<Text testID="laid-out">Laid out</Text>}
          spokenBody="Spoken body"
          title="How this is worked out"
          testID="tip"
        />
      </ThemeProvider>,
    );
    expect(screen.getByTestId("laid-out")).toBeOnTheScreen();
    expect(screen.queryByText(infoTipStates.open.body)).toBeNull();
    expect(screen.getByTestId("tip-body").props.accessibilityLabel).toBe(
      "How this is worked out. Spoken body",
    );
  });

  it("uses a custom accessible label when given and meets the 48 point touch target", async () => {
    await render(
      <ThemeProvider scheme="light">
        <InfoTip
          term="Left over each month"
          body={infoTipStates.closed.body}
          label="Explain left over each month"
          testID="tip"
        />
      </ThemeProvider>,
    );
    const trigger = screen.getByRole("button", { name: "Explain left over each month" });
    const style = viewStyle(trigger.props.style);
    expect(style.minWidth).toBeGreaterThanOrEqual(48);
    expect(style.minHeight).toBeGreaterThanOrEqual(48);
  });

  it.each([
    ["light", light],
    ["dark", dark],
  ] as const)(
    "uses semantic subtle surface, border and secondary text tokens in %s",
    async (scheme, tokens) => {
      await render(
        <ThemeProvider scheme={scheme}>
          <InfoTip {...infoTipStates.open} testID="tip" />
        </ThemeProvider>,
      );
      const panel = viewStyle(screen.getByTestId("tip-body").props.style);
      const text = textStyle(screen.getByText(infoTipStates.open.body).props.style);
      expect(panel.backgroundColor).toBe(tokens.colors["surface.subtle"]);
      expect(panel.borderColor).toBe(tokens.colors.border);
      expect(text.color).toBe(tokens.colors["text.secondary"]);
    },
  );

  it("places an optional label beside the trigger in a row with the panel full width below", async () => {
    await render(
      <ThemeProvider scheme="light">
        <InfoTip {...infoTipStates.closed} testID="tip">
          <Text>Left over each month</Text>
        </InfoTip>
      </ThemeProvider>,
    );
    const row = screen.getByTestId("tip-row");
    expect(viewStyle(row.props.style).flexDirection).toBe("row");
    expect(screen.getByText("Left over each month")).toBeOnTheScreen();
    await userEvent
      .setup()
      .press(screen.getByRole("button", { name: "About Left over each month" }));
    const tip = screen.getByTestId("tip");
    expect(tip.children.map((child) => stringProp(asElement(child), "testID"))).toEqual([
      "tip-row",
      "tip-body",
    ]);
  });

  it("open holds at 200% text", async () => {
    await expectHoldsAtDoubleText(<InfoTip {...infoTipStates.open} />);
  });
  it.each([
    [1, -32],
    [2, -16],
  ] as const)(
    "beside a label at %sx text the row is only the label's or glyph's height: the target reaches %s out above and below, half each way",
    async (textScale, spare) => {
      // Step 5 round 2 (C): the 48 point target made the KPI label row 48 high, so the label sat
      // 14 points lower than in the prototype. The target keeps its 48 points.
      jest
        .spyOn(Dimensions, "get")
        .mockReturnValue({ width: 390, height: 844, scale: 3, fontScale: textScale });
      await render(
        <ThemeProvider scheme="light">
          <InfoTip term="Loan to value" body="How much of the home is borrowed." testID="tip">
            <Text>Loan to value</Text>
          </InfoTip>
        </ThemeProvider>,
      );
      const trigger = viewStyle(
        screen.getByRole("button", { name: "About Loan to value" }).props.style,
      );
      expect(trigger).toMatchObject({ marginVertical: spare / 2, minHeight: 48 });
    },
  );
  it.each([
    [1, -32],
    [2, -16],
  ] as const)(
    "beside a label at %sx text: the i follows the words, taking only its glyph's width, its 48 point target reaching back %s",
    async (textScale, marginLeft) => {
      // Device check (M1 step 5): Loan to value's i sat at the card's far edge, and "Paying each
      // month" wrapped beside a 48 point i. The glyph is 16 points, 32 at 200% text.
      jest
        .spyOn(Dimensions, "get")
        .mockReturnValue({ width: 390, height: 844, scale: 3, fontScale: textScale });
      await render(
        <ThemeProvider scheme="light">
          <InfoTip term="Loan to value" body="How much of the home is borrowed." testID="tip">
            <Text>Loan to value</Text>
          </InfoTip>
        </ThemeProvider>,
      );
      const trigger = viewStyle(
        screen.getByRole("button", { name: "About Loan to value" }).props.style,
      );
      expect(trigger).toMatchObject({
        marginLeft,
        alignItems: "flex-end",
        minWidth: 48,
        minHeight: 48,
      });
    },
  );

  it.each([
    [1, -29],
    [2, -10],
  ] as const)(
    "a stamped i beside a label at %sx text keeps the row's gap clear before its disc (marginLeft %s)",
    async (textScale, marginLeft) => {
      // Device check (S12): at 200% text the stamped i's disc touched the label's end. The glyph is
      // 16 at 1x and 32 at 2x; the disc reaches 3/16 of it past each side (3 and 6). So the target
      // reaches back 48 - 16 - 3 = 29 at 1x and 48 - 32 - 6 = 10 at 2x, and the gap between the
      // words and the disc is the row's gap: gap + marginLeft + (48 - glyph - pad) = gap.
      jest
        .spyOn(Dimensions, "get")
        .mockReturnValue({ width: 390, height: 844, scale: 3, fontScale: textScale });
      await render(
        <ThemeProvider scheme="light">
          <InfoTip term="Total savings" body="All your pots." stamp testID="tip">
            <Text>Total savings</Text>
          </InfoTip>
        </ThemeProvider>,
      );
      const trigger = viewStyle(
        screen.getByRole("button", { name: "About Total savings" }).props.style,
      );
      const row = StyleSheet.flatten(screen.getByTestId("tip-row").props.style);
      expect(row.gap).toBe(8);
      expect(trigger).toMatchObject({ marginLeft, minWidth: 48, alignItems: "flex-end" });
      const glyph = 16 * textScale;
      const pad = (glyph * 3) / 16;
      expect(Number(row.gap) + marginLeft + (48 - glyph - pad)).toBe(8);
    },
  );

  it.each([
    [1, false, 0, -16],
    [2, false, 0, -8],
    [1, true, 3, -16],
  ] as const)(
    "with reachBack off at %sx text (stamp %s), the target reaches forward, never over the label (marginLeft %s)",
    async (textScale, stamp, marginLeft, marginVertical) => {
      // S22 device check at 320 dp: the hero's pressed square covered the label's end. The glyph
      // (16 at 1x, 32 at 2x) sits at the target's leading edge, a stamp's disc (3/16 of 16 = 3)
      // after the row's gap; above and below it reaches out (16 - 48) / 2 = -16, (32 - 48) / 2 = -8.
      jest
        .spyOn(Dimensions, "get")
        .mockReturnValue({ width: 320, height: 640, scale: 2, fontScale: textScale });
      await render(
        <ThemeProvider scheme="light">
          <InfoTip term="Left" body="Take-home less essentials." stamp={stamp} reachBack={false}>
            <Text>Left each month before housing</Text>
          </InfoTip>
        </ThemeProvider>,
      );
      const trigger = viewStyle(screen.getByRole("button", { name: "About Left" }).props.style);
      expect(trigger).toMatchObject({
        marginLeft,
        marginVertical,
        minWidth: 48,
        alignItems: "flex-start",
      });
    },
  );

  it.each([
    [1, false, "row"],
    [1.4, false, "row"],
    [1.5, false, "column"],
    [3.1, false, "column"],
    [3.1, true, "row"],
  ] as const)(
    'at %sx text with reachBack %s, the words and the "i" sit in a %s',
    async (textScale, reachBack, direction) => {
      // Device check at the largest iOS text size (16 Dec 2026): Budget's hero caption, a
      // sentence beside the full 48 point target, broke one word per line. From 150% a full-width
      // row puts the "i" under its words, as every other side-by-side row stacks at large text.
      jest
        .spyOn(Dimensions, "get")
        .mockReturnValue({ width: 402, height: 874, scale: 3, fontScale: textScale });
      await render(
        <ThemeProvider scheme="light">
          <InfoTip term="Safe" body="Worked out." stamp reachBack={reachBack} testID="tip">
            <Text>Safe to spend before flexible spending: £1,200 a month.</Text>
          </InfoTip>
        </ThemeProvider>,
      );
      const row = viewStyle(screen.getByTestId("tip-row").props.style);
      expect(row.flexDirection ?? "column").toBe(direction);
      if (direction === "column") {
        const slot = StyleSheet.flatten(
          asElement(screen.getByTestId("tip-row").children[0])?.props.style,
        );
        expect(slot?.alignSelf).toBe("stretch");
        // The target reaches up across the gap to the words, never over them.
        const trigger = viewStyle(screen.getByRole("button", { name: "About Safe" }).props.style);
        expect(trigger.marginTop).toBeGreaterThanOrEqual(-Number(row.gap));
        // The glyph keeps the leading edge, its stamp's disc in line with the words.
        expect(trigger).toMatchObject({ alignItems: "flex-start", minWidth: 48 });
        expect(trigger.marginLeft).toBeGreaterThan(0);
      }
    },
  );

  it("beside a switch that fills the row, the i's centre is 24 down, level with the switch on the label's first line", async () => {
    jest
      .spyOn(Dimensions, "get")
      .mockReturnValue({ width: 390, height: 844, scale: 3, fontScale: 1 });
    await render(
      <ThemeProvider scheme="light">
        <InfoTip term="Today's money" body="Prices rise." fill reachBack={false} besideControl>
          <Text>Show in current prices</Text>
        </InfoTip>
      </ThemeProvider>,
    );
    const trigger = viewStyle(
      screen.getByRole("button", { name: "About Today's money" }).props.style,
    );
    expect(trigger).toMatchObject({
      alignSelf: "flex-start",
      justifyContent: "center",
      marginVertical: 0,
      minHeight: 48,
    });
  });

  it.each([true, false])(
    "beside words the i is level with their middle, not at the top of the row (reachBack %s)",
    async (reachBack) => {
      jest
        .spyOn(Dimensions, "get")
        .mockReturnValue({ width: 390, height: 844, scale: 3, fontScale: 1 });
      await render(
        <ThemeProvider scheme="light">
          <InfoTip term="Left" body="Take-home less essentials." reachBack={reachBack}>
            <Text>Left each month</Text>
          </InfoTip>
        </ThemeProvider>,
      );
      expect(
        viewStyle(screen.getByRole("button", { name: "About Left" }).props.style),
      ).toMatchObject({ alignSelf: "center" });
    },
  );

  it.each([
    [1.4, "row", "auto"],
    [1.5, "column", undefined],
  ] as const)(
    "at %sx text a figure at the end of the line sits in a %s with the words and their i",
    async (textScale, direction, marginLeft) => {
      jest
        .spyOn(Dimensions, "get")
        .mockReturnValue({ width: 390, height: 844, scale: 3, fontScale: textScale });
      await render(
        <ThemeProvider scheme="light">
          <InfoTip term="Total" body="All of it." end={<Text>£20</Text>} testID="tip">
            <Text>Total you own</Text>
          </InfoTip>
        </ThemeProvider>,
      );
      const end = screen.getByText("£20").parent;
      expect(viewStyle(end?.props.style ?? {}).marginLeft).toBe(marginLeft);
      expect(viewStyle(end?.parent?.props.style).flexDirection ?? "column").toBe(direction);
      // Under the words, their row takes the column's width: a long label wraps in it, and the i stays in.
      expect(viewStyle(screen.getByTestId("tip-row").parent?.props.style)).toMatchObject(
        direction === "column" ? { alignSelf: "stretch" } : { flexShrink: 1 },
      );
      // The button is in the words' row, so it never comes after the figure.
      expect(within(screen.getByTestId("tip-row")).getByRole("button")).toBeOnTheScreen();
      expect(within(screen.getByTestId("tip-row")).queryByText("£20")).toBeNull();
    },
  );

  it("the label slot shrinks to its words rather than filling the row", async () => {
    await render(
      <ThemeProvider scheme="light">
        <InfoTip term="Loan to value" body="How much of the home is borrowed." testID="tip">
          <Text>Loan to value</Text>
        </InfoTip>
      </ThemeProvider>,
    );
    const row = screen.getByTestId("tip-row");
    const slot = StyleSheet.flatten(asElement(row.children[0])?.props.style);
    expect(slot?.flex).toBeUndefined();
    expect(slot?.flexShrink).toBe(1);
  });

  it("withdrawing an open tip closes it: offered again, it comes back closed", async () => {
    await render(withdrawable(true));
    expect(screen.getByTestId("tip-body")).toBeOnTheScreen();
    await screen.rerender(withdrawable(false));
    await screen.rerender(withdrawable(true));
    expect(
      screen.getByRole("button", { name: "About Left over each month" }).props.accessibilityState,
    ).toMatchObject({ expanded: false });
    expect(screen.queryByTestId("tip-body")).toBeNull();
  });

  it("withdrawn (offered off): no button or panel, the label kept mounted in the same place", async () => {
    await render(withdrawable(true));
    const label = screen.getByTestId("tip-label");
    expect(screen.getByTestId("tip-body")).toBeOnTheScreen();
    await screen.rerender(withdrawable(false));
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.queryByTestId("tip-body")).toBeNull();
    expect(screen.getByTestId("tip-label")).toBe(label);
  });
});
