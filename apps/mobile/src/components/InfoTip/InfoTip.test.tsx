import { dark, light } from "@flump/tokens/native";
import { render, screen, userEvent } from "@testing-library/react-native";
import { AccessibilityInfo, Dimensions, StyleSheet } from "react-native";
import { asElement, stringProp } from "../../testing/hostTree";
import { textStyle, viewStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider";
import { Text } from "../Text";
import { InfoTip } from "./InfoTip";
import { infoTipStates } from "./InfoTip.states";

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
});
