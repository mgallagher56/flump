import { dark, light } from "@flump/tokens/native";
import { act, fireEvent, render, screen, userEvent } from "@testing-library/react-native";
import type { ReactElement } from "react";
import { Dimensions } from "react-native";
import { textStyle, viewStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { expectWholeWords } from "../../testing/wholeWords";
import { ButtonsFillContext } from "../../theme/pageColumn";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { Icon, PlainIcons } from "../Icon/Icon";
import { Button } from "./Button";
import { buttonStates } from "./Button.states";
import { buttonMaxWidth, IOS_PRESSED_OPACITY, pressedStyle, rippleFor } from "./Button.styles";

const boxOf = (name: string) => viewStyle(screen.getByRole("button", { name }).props.style);
const labelOf = (name: string) => textStyle(screen.getByText(name).props.style);

/** A touch on the button's view, as React Native's responder system delivers it. */
const touch = (timestamp: number) => ({
  persist: () => {},
  currentTarget: { measure: () => {} },
  nativeEvent: {
    changedTouches: [],
    identifier: 0,
    locationX: 0,
    locationY: 0,
    pageX: 0,
    pageY: 0,
    target: 0,
    timestamp,
    touches: [],
  },
});
/** Holds a finger on the button (Pressability's grant), so its pressed style shows. */
const pressDown = (name: string) =>
  fireEvent(screen.getByRole("button", { name }), "responderGrant", touch(1));
/** Lifts it again. */
const lift = (name: string) =>
  fireEvent(screen.getByRole("button", { name }), "responderRelease", touch(500));

const faces = () =>
  JSON.stringify(screen.toJSON()).split('"type":"RNSVGLinearGradient"').length - 1;

const drawn = async (node: ReactElement) => {
  const view = await render(<ThemeProvider scheme="light">{node}</ThemeProvider>);
  const art = JSON.stringify(view.toJSON()).match(/"d":"[^"]+"/g);
  await view.unmount();
  return art;
};

describe("Button", () => {
  afterEach(() => jest.useRealTimers());

  it("primary is the teal fill with the foreground label, in each theme", async () => {
    await render(
      <ThemeProvider scheme="light">
        <Button label="Save" />
      </ThemeProvider>,
    );
    expect(boxOf("Save").backgroundColor).toBe(light.colors["primary.solid"]);
    expect(labelOf("Save").color).toBe(light.colors["primary.foreground"]);

    await render(
      <ThemeProvider scheme="dark">
        <Button label="Save" />
      </ThemeProvider>,
    );
    expect(boxOf("Save").backgroundColor).toBe(dark.colors["primary.solid"]);
  });

  it.each([
    ["secondary", "surface.card", "border.strong", "text.primary"],
    ["outline", null, "primary", "primary"],
    ["danger", "status.danger.solid", null, "text.onContrast"],
    ["dangerSubtle", null, "status.danger.border", "status.danger.text"],
    ["choice", "surface.card", "primary.border", "primary"],
    ["choiceStrong", "primary.subtle", "primary.border", "primary"],
  ] as const)("%s uses the web recipe's tokens", async (variant, fill, edge, label) => {
    await render(
      <ThemeProvider scheme="light">
        <Button variant={variant} label="Go" />
      </ThemeProvider>,
    );
    const box = boxOf("Go");
    expect(box.backgroundColor).toBe(fill ? light.colors[fill] : "transparent");
    expect(box.borderColor).toBe(edge ? light.colors[edge] : "transparent");
    expect(labelOf("Go").color).toBe(light.colors[label]);
  });

  // Shadows copied from native.generated.ts (W1 elevation.ts: buttonPrimary, buttonOutline).
  const PRIMARY_SHADOW = {
    light:
      "inset 0 1px 0 0 rgba(255, 255, 255, 0.2), 0 1px 2px 0 rgba(15, 42, 42, 0.18), 0 6px 14px -6px rgba(15, 42, 42, 0.35)",
    dark: "inset 0 1px 0 0 rgba(255, 255, 255, 0.2), 0 1px 2px 0 rgba(0, 0, 0, 0.18), 0 6px 14px -6px rgba(0, 0, 0, 0.35)",
  } as const;
  const OUTLINE_SHADOW = {
    light: "inset 0 1px 0 0 rgba(255, 255, 255, 0.8), 0 1px 2px 0 rgba(15, 42, 42, 0.08)",
    dark: "inset 0 1px 0 0 rgba(255, 255, 255, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.08)",
  } as const;

  it.each(["light", "dark"] as const)(
    "%s: primary takes the buttonPrimary shadow, outline and secondary the buttonOutline one, the rest none",
    async (scheme) => {
      await render(
        <ThemeProvider scheme={scheme}>
          <Button label="Primary" />
          <Button variant="outline" label="Outline" />
          <Button variant="secondary" label="Secondary" />
          <Button variant="ghost" label="Ghost" />
          <Button variant="danger" label="Danger" />
        </ThemeProvider>,
      );
      expect(boxOf("Primary").boxShadow).toBe(PRIMARY_SHADOW[scheme]);
      expect(boxOf("Outline").boxShadow).toBe(OUTLINE_SHADOW[scheme]);
      expect(boxOf("Secondary").boxShadow).toBe(OUTLINE_SHADOW[scheme]);
      expect(boxOf("Ghost").boxShadow).toBeUndefined();
      expect(boxOf("Danger").boxShadow).toBeUndefined();
    },
  );

  it("a disabled primary drops its shadow", async () => {
    await render(
      <ThemeProvider scheme="light">
        <Button disabled label="Save" />
      </ThemeProvider>,
    );
    expect(boxOf("Save").boxShadow).toBeUndefined();
  });

  it("only an enabled primary has the lit face (gradients.buttonPrimary)", async () => {
    await render(
      <ThemeProvider scheme="light">
        <Button label="Primary" />
        <Button variant="outline" label="Outline" />
      </ThemeProvider>,
    );
    expect(faces()).toBe(1);
    await render(
      <ThemeProvider scheme="light">
        <Button disabled label="Save" />
      </ThemeProvider>,
    );
    expect(faces()).toBe(0);
  });

  // Hex values copied from native.generated.ts (light), web's hover tokens per variant.
  it.each([
    ["primary", "#2c323b", null, null],
    ["secondary", "#e7f2ee", null, null],
    ["outline", "#e7f2ee", "#084f45", "#084f45"],
    ["ghost", "#e7f2ee", null, null],
    ["link", null, null, "#084f45"],
    ["dangerSubtle", "#fbe5e0", null, null],
  ] as const)(
    "%s while pressed takes web's hover look: fill %s, edge %s, label %s",
    async (variant, fill, edge, label) => {
      jest.useFakeTimers();
      await render(
        <ThemeProvider scheme="light">
          <Button variant={variant} label="Go" />
        </ThemeProvider>,
      );
      const resting = { box: boxOf("Go"), label: labelOf("Go").color };
      await pressDown("Go");
      const box = boxOf("Go");
      expect(box.backgroundColor).toBe(fill ?? resting.box.backgroundColor);
      expect(box.borderColor).toBe(edge ?? resting.box.borderColor);
      expect(labelOf("Go").color).toBe(label ?? resting.label);
      await lift("Go");
      // Pressability holds the pressed look for its minimum press time (130 ms) after a quick tap.
      await act(() => jest.advanceTimersByTime(200));
      jest.useRealTimers();
      expect(boxOf("Go").backgroundColor).toBe(resting.box.backgroundColor);
      expect(labelOf("Go").color).toBe(resting.label);
    },
  );

  // The check-in's choices (web's checkInButton:hover): soft mint fill, edge moved to primary.
  it.each(["choice", "choiceStrong"] as const)(
    "%s while pressed takes the soft mint fill with a primary edge",
    async (variant) => {
      await render(
        <ThemeProvider scheme="light">
          <Button variant={variant} label="Go" />
        </ThemeProvider>,
      );
      await pressDown("Go");
      expect(boxOf("Go").backgroundColor).toBe(light.colors["primary.subtleHover"]);
      expect(boxOf("Go").borderColor).toBe(light.colors.primary);
      expect(labelOf("Go").color).toBe(light.colors.primary);
    },
  );

  it.each(["light", "dark"] as const)(
    "%s: a check-in choice has the buttonOutline shadow; disabled, it is dashed and grey",
    async (scheme) => {
      const theme = scheme === "light" ? light : dark;
      await render(
        <ThemeProvider scheme={scheme}>
          <Button variant="choice" label="Keep" />
          <Button variant="choiceStrong" disabled label="Update" />
        </ThemeProvider>,
      );
      expect(boxOf("Keep").boxShadow).toBe(OUTLINE_SHADOW[scheme]);
      expect(boxOf("Keep").borderStyle).toBeUndefined();
      const off = boxOf("Update");
      expect(screen.getByRole("button", { name: "Update" })).toBeDisabled();
      expect(off.backgroundColor).toBe("transparent");
      expect(off.borderStyle).toBe("dashed");
      expect(off.borderColor).toBe(theme.colors["border.strong"]);
      expect(labelOf("Update").color).toBe(theme.colors["text.secondary"]);
    },
  );

  it("a pending button keeps its resting colours when pressed", async () => {
    await render(
      <ThemeProvider scheme="light">
        <Button pending label="Saving" />
      </ThemeProvider>,
    );
    await pressDown("Saving");
    expect(boxOf("Saving").backgroundColor).toBe("#14171c");
  });

  it("every size is at least 48 high; lg is 56", async () => {
    await render(
      <ThemeProvider scheme="light">
        <Button size="sm" label="Small" />
        <Button size="lg" label="Large" />
      </ThemeProvider>,
    );
    expect(boxOf("Small").minHeight).toBe(48);
    // control.lg (48) plus spacing 2 (8).
    expect(boxOf("Large").minHeight).toBe(56);
  });

  it("disabled uses the muted label and the theme's disabled fill, and is announced", async () => {
    await render(
      <ThemeProvider scheme="dark">
        <Button disabled label="Save" />
      </ThemeProvider>,
    );
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
    expect(boxOf("Save").backgroundColor).toBe(dark.colors["surface.subtle"]);
    expect(labelOf("Save").color).toBe(dark.colors["text.muted"]);
  });

  it("pending keeps its colours, is busy and ignores presses", async () => {
    const onPress = jest.fn();
    await render(
      <ThemeProvider scheme="light">
        <Button pending onPress={onPress} label="Saving" />
      </ThemeProvider>,
    );
    const button = screen.getByRole("button", { name: "Saving" });
    expect(button).toBeBusy();
    expect(boxOf("Saving").backgroundColor).toBe(light.colors["primary.solid"]);
    await userEvent.setup().press(button);
    expect(onPress).not.toHaveBeenCalled();
  });

  it("a ready button calls onPress once", async () => {
    const onPress = jest.fn();
    await render(
      <ThemeProvider scheme="light">
        <Button onPress={onPress} label="Save" />
      </ThemeProvider>,
    );
    await userEvent.setup().press(screen.getByRole("button", { name: "Save" }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("ripples on Android faintly in the label's ink, so the words stay clear, never when disabled", () => {
    const theme = { colors: light.colors } as Parameters<typeof rippleFor>[2];
    expect(rippleFor("primary", false, theme)).toEqual({
      color: `${light.colors["primary.foreground"]}29`,
      foreground: true,
    });
    expect(rippleFor("danger", false, theme)).toEqual({
      color: `${light.colors["text.onContrast"]}29`,
      foreground: true,
    });
    expect(rippleFor("primary", true, theme)).toBeUndefined();
  });

  it("dims only when pressed, and only on iOS", () => {
    expect(pressedStyle(true, "ios")).toEqual({ opacity: IOS_PRESSED_OPACITY });
    expect(pressedStyle(false, "ios")).toBeNull();
    expect(pressedStyle(true, "android")).toBeNull();
  });

  it("a link's words line up on the left when they wrap; other buttons stay centred", async () => {
    // Device check at 200% text: "Cookies and browser storage" wrapped centred under left links.
    await render(
      <ThemeProvider scheme="light">
        <Button label="Cookies and browser storage" variant="link" accessibilityRole="link" />
        <Button label="Save" />
      </ThemeProvider>,
    );
    expect(labelOf("Cookies and browser storage").textAlign).toBe("left");
    expect(labelOf("Save").textAlign).toBe("center");
  });

  it("link variant can be announced as a link", async () => {
    await render(
      <ThemeProvider scheme="light">
        <Button variant="link" accessibilityRole="link" label="Privacy notice" />
      </ThemeProvider>,
    );
    expect(screen.getByRole("link", { name: "Privacy notice" })).toBeOnTheScreen();
  });

  it.each(Object.entries(buttonStates))("%s holds at 200%% text", async (_name, props) => {
    await expectHoldsAtDoubleText(<Button {...props} />);
  });
  it("inline: a link in running text as web's basisLink, body.sm at regular weight, underlined, on the text edge, still 48 high", async () => {
    // Device check (M1 step 5): Accounts' links were bold label.md, larger than the prototype's.
    await render(
      <ThemeProvider scheme="light">
        <Button label="Change what counts" variant="link" size="inline" accessibilityRole="link" />
      </ThemeProvider>,
    );
    expect(labelOf("Change what counts")).toMatchObject({
      fontSize: 14,
      fontWeight: "400",
      textDecorationLine: "underline",
    });
    const box = viewStyle(screen.getByRole("link", { name: "Change what counts" }).props.style);
    expect(box).toMatchObject({ paddingHorizontal: 0, minHeight: 48, minWidth: 48 });
  });

  it("a link sits on the text edge: no padding or border beside its words, still 48 high", async () => {
    await render(
      <ThemeProvider scheme="light">
        <Button label="Your accounts" variant="link" accessibilityRole="link" />
      </ThemeProvider>,
    );
    const box = viewStyle(screen.getByRole("link", { name: "Your accounts" }).props.style);
    expect(box).toMatchObject({ paddingHorizontal: 0, borderWidth: 0, minHeight: 48 });
  });

  it("the label breaks only between words: a word too wide at the largest text shrinks instead", async () => {
    // Device check (M1 step 5, iOS AX5): "Add accou / nt".
    await render(
      <ThemeProvider scheme="light">
        <Button label="Add account" onPress={() => {}} />
      </ThemeProvider>,
    );
    await expectWholeWords(() => screen.getByText("Add account"), 0.875);
  });

  it("stops at 360 points on a tablet, growing with the text; a phone's fills its column", () => {
    expect(buttonMaxWidth(599, 1)).toBeUndefined();
    expect(buttonMaxWidth(600, 1)).toBe(360);
    expect(buttonMaxWidth(1366, 2)).toBe(720);
    expect(buttonMaxWidth(1366, 0.8)).toBe(360);
  });

  it("caps a button in a tablet's window, and not a link, which is words to wrap", async () => {
    const window = { width: 1024, height: 768, scale: 2, fontScale: 1 };
    const dimensions = jest.spyOn(Dimensions, "get").mockReturnValue(window);
    await render(
      <ThemeProvider scheme="light">
        <Button label="Start monthly check-in" />
        <Button label="Your accounts" variant="link" />
      </ThemeProvider>,
    );
    expect(boxOf("Start monthly check-in").maxWidth).toBe(360);
    expect(boxOf("Your accounts").maxWidth).toBeUndefined();
    dimensions.mockRestore();
  });

  it.each([
    ["start", 390, true],
    ["start", 1024, true],
    ["wide", 390, false],
    ["wide", 1024, true],
  ] as const)(
    "flush %s in a window %s wide: the words of a button with no edge start on the column's: %s",
    async (flush, width, pulled) => {
      const window = { width, height: 768, scale: 2, fontScale: 1 };
      const dimensions = jest.spyOn(Dimensions, "get").mockReturnValue(window);
      await render(
        <ThemeProvider scheme="light">
          <Button label="Add income" variant="ghost" size="sm" flush={flush} />
        </ThemeProvider>,
      );
      const { alignSelf, marginLeft = 0, paddingHorizontal, borderWidth } = boxOf("Add income");
      expect(alignSelf).toBe(pulled ? "flex-start" : undefined);
      expect(Number(marginLeft) + Number(paddingHorizontal) + Number(borderWidth)).toBe(
        pulled ? 0 : 17.5,
      );
      // Words that wrap start each line there too.
      expect(textStyle(screen.getByText("Add income").props.style).textAlign).toBe(
        pulled ? "left" : "center",
      );
      dimensions.mockRestore();
    },
  );

  it("flush wide leaves a button that fills its narrow column centred", async () => {
    const window = { width: 1024, height: 768, scale: 2, fontScale: 1 };
    const dimensions = jest.spyOn(Dimensions, "get").mockReturnValue(window);
    await render(
      <ThemeProvider scheme="light">
        <ButtonsFillContext value>
          <Button label="Close" variant="ghost" flush="wide" />
        </ButtonsFillContext>
      </ThemeProvider>,
    );
    expect(boxOf("Close").marginLeft).toBeUndefined();
    dimensions.mockRestore();
  });

  it("fills a column that is narrow already, on a tablet too", async () => {
    const window = { width: 1024, height: 768, scale: 2, fontScale: 1 };
    const dimensions = jest.spyOn(Dimensions, "get").mockReturnValue(window);
    await render(
      <ThemeProvider scheme="light">
        <ButtonsFillContext value>
          <Button label="Sign in" />
        </ButtonsFillContext>
      </ThemeProvider>,
    );
    expect(boxOf("Sign in").maxWidth).toBeUndefined();
    dimensions.mockRestore();
  });

  it.each([
    ["primary", "line"],
    ["secondary", "solid"],
    ["outline", "solid"],
  ] as const)("draws a %s button's icon in its %s form", async (variant, form) => {
    const solid = await drawn(<Icon name="pencil" />);
    const line = await drawn(
      <PlainIcons>
        <Icon name="pencil" />
      </PlainIcons>,
    );
    expect(solid).not.toEqual(line);
    expect(await drawn(<Button label="Edit" icon="pencil" variant={variant} />)).toEqual(
      form === "line" ? line : solid,
    );
  });

  it("a spinner takes the icon's place while pending, and words beside an icon can wrap", async () => {
    const view = await render(
      <ThemeProvider scheme="light">
        <Button label="Add a person" icon="plus" variant="outline" />
      </ThemeProvider>,
    );
    const spinners = () =>
      JSON.stringify(view.toJSON()).split('"type":"ActivityIndicator"').length - 1;
    const pictures = () => JSON.stringify(view.toJSON()).split('"type":"RNSVGSvgView"').length - 1;
    expect([pictures(), spinners()]).toEqual([1, 0]);
    expect(labelOf("Add a person")).toMatchObject({ flexShrink: 1 });
    await view.rerender(
      <ThemeProvider scheme="light">
        <Button label="Add a person" icon="plus" variant="outline" pending />
      </ThemeProvider>,
    );
    expect([pictures(), spinners()]).toEqual([0, 1]);
  });
});
