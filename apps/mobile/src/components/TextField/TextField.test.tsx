import { dark, light } from "@flump/tokens/native";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { Dimensions, StyleSheet } from "react-native";
import { ScrollFieldIntoView } from "../../device/keyboardInset";
import { onPlatform } from "../../testing/platformOs";
import { viewStyle } from "../../testing/styles";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { TextField } from "./TextField";
import { textFieldStates } from "./TextField.states";

const ui = (
  props: Partial<Parameters<typeof TextField>[0]> = {},
  scheme: "light" | "dark" = "light",
) => (
  <ThemeProvider scheme={scheme}>
    <TextField
      value="Sam"
      onChangeText={jest.fn()}
      accessibilityLabel="First name"
      testID="field"
      {...props}
    />
  </ThemeProvider>
);

const box = () => viewStyle(screen.getByTestId("field-box").props.style);

describe("TextField", () => {
  it("is a text input named by its label, at least 48 high, reporting each change", async () => {
    const onChangeText = jest.fn();
    await render(ui({ onChangeText, autoComplete: "given-name" }));
    const input = screen.getByLabelText("First name");
    expect(input.props.value).toBe("Sam");
    expect(input.props.autoComplete).toBe("given-name");
    expect(box().minHeight).toBe(48);
    await fireEvent.changeText(input, "Samira");
    expect(onChangeText.mock.calls).toEqual([["Samira"]]);
  });

  it("shows an example in the empty box, in the quiet ink", async () => {
    await render(ui({ value: "", placeholder: "For example, Sam" }));
    const input = screen.getByLabelText("First name");
    expect(input.props.placeholder).toBe("For example, Sam");
    expect(input.props.placeholderTextColor).toBe(light.colors["text.muted"]);
  });

  it("a multiline field in a form scrolls again as it grows while focused, not otherwise", async () => {
    const showField = jest.fn();
    await render(
      <ScrollFieldIntoView.Provider value={showField}>
        {ui({ multiline: true })}
      </ScrollFieldIntoView.Provider>,
    );
    const input = screen.getByLabelText("First name");
    await fireEvent(input, "contentSizeChange", {
      nativeEvent: { contentSize: { width: 100, height: 90 } },
    });
    expect(showField).not.toHaveBeenCalled();
    await fireEvent(input, "focus");
    showField.mockClear();
    await fireEvent(input, "contentSizeChange", {
      nativeEvent: { contentSize: { width: 100, height: 120 } },
    });
    expect(showField).toHaveBeenCalledTimes(1);
  });

  it("calls onBlur when focus leaves, and shows the focus ring while focused", async () => {
    const onBlur = jest.fn();
    await render(ui({ onBlur }));
    const input = screen.getByLabelText("First name");
    await fireEvent(input, "focus");
    expect(box().borderColor).toBe(light.colors["border.focusRing"]);
    await fireEvent(input, "blur");
    expect(onBlur).toHaveBeenCalledTimes(1);
    expect(box().borderColor).toBe(light.colors["border.input"]);
  });

  it("not editable: says so, on a sunken surface", async () => {
    await render(ui({ editable: false }));
    const input = screen.getByLabelText("First name");
    expect(input.props.editable).toBe(false);
    expect(input.props.accessibilityState).toMatchObject({ disabled: true });
    expect(box().backgroundColor).toBe(light.colors["surface.sunken"]);
  });

  it("multiline: takes several lines up to its limit, starting three lines high with the text at the top and growing to four", async () => {
    // A phone at the normal text size (Jest's stand-in phone reports 200%).
    jest
      .spyOn(Dimensions, "get")
      .mockReturnValue({ width: 390, height: 844, scale: 3, fontScale: 1 });
    await render(ui({ multiline: true, maxLength: 4000 }));
    const input = screen.getByLabelText("First name");
    expect(input.props.multiline).toBe(true);
    expect(input.props.maxLength).toBe(4000);
    // body.md's line is 24 and the input is padded 10 above and below: three lines start it,
    // 3 x 24 + 20 = 92, and it stops growing at four, 4 x 24 + 20 = 116.
    expect(viewStyle(input.props.style)).toMatchObject({
      lineHeight: 24,
      minHeight: 92,
      maxHeight: 116,
      textAlignVertical: "top",
    });
    expect(box().alignItems).toBe("stretch");
    jest.restoreAllMocks();
  });

  it("multiline at 200% text: still three lines to start and four at most, not half as many", async () => {
    // The phone's 200% (Jest's stand-in phone): the phone doubles the 24 point line itself.
    await render(ui({ multiline: true }));
    // Lines of 48: 3 x 48 + 20 = 164 and 4 x 48 + 20 = 212.
    expect(viewStyle(screen.getByLabelText("First name").props.style)).toMatchObject({
      lineHeight: 24,
      minHeight: 164,
      maxHeight: 212,
    });
    // A gallery preview at 200% draws the doubled line itself, to the same heights.
    await render(
      <ThemeProvider scheme="light" textScale={2}>
        <TextField value="" onChangeText={jest.fn()} accessibilityLabel="Message" multiline />
      </ThemeProvider>,
    );
    expect(viewStyle(screen.getByLabelText("Message").props.style)).toMatchObject({
      lineHeight: 48,
      minHeight: 164,
      maxHeight: 212,
    });
  });

  it("one line by default, with no limit", async () => {
    await render(ui());
    const input = screen.getByLabelText("First name");
    expect(input.props.multiline).toBe(false);
    expect(input.props.maxLength).toBeUndefined();
    expect(viewStyle(input.props.style).minHeight).toBe(48);
    expect(box().alignItems).toBe("center");
  });

  it.each([
    ["light", light],
    ["dark", dark],
  ] as const)(
    "%s: a tinted box with the input border, the card surface while typing",
    async (scheme, set) => {
      await render(ui({}, scheme));
      expect(box()).toMatchObject({
        backgroundColor: set.colors["surface.subtle"],
        borderColor: set.colors["border.input"],
      });
      await fireEvent(screen.getByTestId("field"), "focus");
      expect(box()).toMatchObject({
        backgroundColor: set.colors["surface.card"],
        borderColor: set.colors["border.focusRing"],
      });
    },
  );

  it.each(Object.entries(textFieldStates))("%s holds at 200%% text", async (_name, props) => {
    // The typed words are the input's own, not a Text node: their size doubles and the box grows.
    const sizeAt = async (textScale: number) => {
      await render(
        <ThemeProvider scheme="light" textScale={textScale}>
          <TextField {...props} testID="field" />
        </ThemeProvider>,
      );
      const style = StyleSheet.flatten(
        screen.getByLabelText(props.accessibilityLabel).props.style,
      ) as { fontSize: number };
      expect([box().height, box().maxHeight]).toEqual([undefined, undefined]);
      return style.fontSize;
    };
    const normal = await sizeAt(1);
    expect(await sizeAt(2)).toBe(normal * 2);
  });
});

describe("TextField in a form", () => {
  it("asks the form to bring it above the keyboard when it gains focus", async () => {
    const showField = jest.fn();
    await render(
      <ScrollFieldIntoView.Provider value={showField}>{ui()}</ScrollFieldIntoView.Provider>,
    );
    expect(showField).not.toHaveBeenCalled();
    await fireEvent(screen.getByLabelText("First name"), "focus");
    expect(showField).toHaveBeenCalledTimes(1);
  });
});

// inputInset, copied from native.generated.ts (W1 elevation.ts, app redesign 2.8).
const INPUT_INSET = {
  light: "inset 0 1px 2px 0 rgba(15, 42, 42, 0.08), inset 0 -1px 0 0 rgba(255, 255, 255, 0.48)",
  dark: "inset 0 1px 2px 0 rgba(0, 0, 0, 0.08), inset 0 -1px 0 0 rgba(255, 255, 255, 0.06)",
} as const;

describe("TextField depth", () => {
  it.each(["light", "dark"] as const)(
    "%s: the field is pressed in with the inputInset shadow",
    async (scheme) => {
      await render(ui({}, scheme));
      expect(box().boxShadow).toBe(INPUT_INSET[scheme]);
    },
  );
  it("the text input itself is the 48 point touch target, running over the box's 1.5 point edge", async () => {
    // Device check (M1 step 5): the input was 45 dp inside a 48 dp box, so Android's touch target
    // was 45. Over the edge, the input fills the whole box: 48 - 2 x 1.5 + 2 x 1.5.
    await render(ui());
    const style = viewStyle(screen.getByTestId("field").props.style);
    expect(style.minHeight).toBe(48);
    expect(style.marginVertical).toBe(-1.5);
  });
});

const field = () => screen.getByTestId("field");

describe("TextField: the keyboard's key", () => {
  it.each([
    ["ios", "Done"],
    ["android", undefined],
  ] as const)(
    "%s: a number or decimal pad has a Done button above it on iOS; a text keyboard keeps its return key",
    async (os, label) => {
      await onPlatform(os, async () => {
        await render(ui({ keyboardType: "decimal-pad" }));
        expect(field().props.inputAccessoryViewButtonLabel).toBe(label);
        await render(ui({ keyboardType: "number-pad" }));
        expect(field().props.inputAccessoryViewButtonLabel).toBe(label);
        await render(ui({ keyboardType: "email-address" }));
        expect(field().props.inputAccessoryViewButtonLabel).toBeUndefined();
        await render(ui());
        expect(field().props.inputAccessoryViewButtonLabel).toBeUndefined();
      });
    },
  );

  // React Native sends the native submit only to the input itself (a test's fireEvent would also
  // reach TextField's own prop), so the input's props are what the phone acts on.
  it.each([
    ["ios", "decimal-pad", "blurAndSubmit", false],
    ["ios", "number-pad", "blurAndSubmit", false],
    ["ios", "email-address", undefined, true],
    ["android", "decimal-pad", undefined, true],
    ["android", "email-address", undefined, true],
  ] as const)(
    "%s, %s: submit behaviour %s, key submits: %s (a figure field's key on iOS only closes the keyboard)",
    async (os, keyboardType, submitBehavior, submits) => {
      await onPlatform(os, async () => {
        const onSubmitEditing = jest.fn();
        await render(ui({ keyboardType, onSubmitEditing }));
        expect(field().props.submitBehavior).toBe(submitBehavior);
        expect(field().props.onSubmitEditing).toBe(submits ? onSubmitEditing : undefined);
      });
    },
  );
});
