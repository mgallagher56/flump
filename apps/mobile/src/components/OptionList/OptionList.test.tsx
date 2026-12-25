import { appColours } from "@flump/tokens/app-colours";
import { dark, light } from "@flump/tokens/native";
import { render, screen, userEvent, within } from "@testing-library/react-native";
import { selectionAsync } from "expo-haptics";
import { StyleSheet } from "react-native";
import { stringProp } from "../../testing/hostTree";
import { viewStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { OptionList } from "./OptionList";
import { optionListStates } from "./OptionList.states";

const labelColour = (text: string) =>
  (StyleSheet.flatten(screen.getByText(text).props.style) as { color?: string }).color;

const styleOf = (testID: string) =>
  viewStyle(screen.getByTestId(testID, { includeHiddenElements: true }).props.style);

describe("OptionList", () => {
  beforeEach(() => jest.useRealTimers());

  it("is a radio group named by its label, one radio per option, the chosen one checked", async () => {
    await render(
      <ThemeProvider scheme="light">
        <OptionList {...optionListStates.theme} testID="theme" />
      </ThemeProvider>,
    );
    // Not `accessible` itself, which would make one element of the whole list on iOS: found by id.
    const group = screen.getByTestId("theme");
    expect([group.props.accessibilityRole, group.props.accessibilityLabel]).toEqual([
      "radiogroup",
      "Colour theme",
    ]);
    const radios = within(group).getAllByRole("radio");
    expect(
      radios.map((r) => [r.props.accessibilityLabel, r.props.accessibilityState.checked]),
    ).toEqual([
      ["System", true],
      ["Light", false],
      ["Dark", false],
    ]);
    // Position in the group, as a screen reader reads a native radio list.
    expect(radios.map((r) => stringProp(r, "accessibilityHint"))).toEqual([
      "1 of 3",
      "2 of 3",
      "3 of 3",
    ]);
    for (const radio of radios) {
      expect(StyleSheet.flatten(radio.props.style)).toMatchObject({ minHeight: 48, minWidth: 48 });
    }
    expect(screen.getByTestId("theme-dark")).toBe(radios[2]);
  });

  it("pressing an option chooses it; pressing the chosen one asks for nothing", async () => {
    const onChange = jest.fn();
    await render(
      <ThemeProvider scheme="light">
        <OptionList {...optionListStates.theme} onChange={onChange} />
      </ThemeProvider>,
    );
    jest.mocked(selectionAsync).mockClear();
    const user = userEvent.setup();
    await user.press(screen.getByRole("radio", { name: "Dark" }));
    await user.press(screen.getByRole("radio", { name: "System" }));
    expect(onChange.mock.calls).toEqual([["dark"]]);
    expect(selectionAsync).toHaveBeenCalledTimes(1);
  });

  it("shows a colour beside its name, and one option can be off by itself", async () => {
    const onChange = jest.fn();
    await render(
      <ThemeProvider scheme="light">
        <OptionList {...optionListStates.colours} onChange={onChange} />
      </ThemeProvider>,
    );
    expect(styleOf("option-swatch-sky")).toMatchObject({
      backgroundColor: appColours.sky.swatch[1],
    });
    expect(screen.getByRole("radio", { name: "Mint" }).props.accessibilityState).not.toMatchObject({
      disabled: true,
    });
    await userEvent.setup().press(screen.getByRole("radio", { name: "Sky" }));
    expect(onChange).not.toHaveBeenCalled();
  });

  it("disabled, every option ignores presses, says it is disabled, and the choice is unchanged", async () => {
    const onChange = jest.fn();
    await render(
      <ThemeProvider scheme="light">
        <OptionList {...optionListStates.disabled} onChange={onChange} />
      </ThemeProvider>,
    );
    const first = screen.getByRole("radio", { name: "1st" });
    expect(first.props.accessibilityState).toMatchObject({ disabled: true, checked: false });
    expect(screen.getByRole("radio", { name: "2nd" }).props.accessibilityState).toMatchObject({
      disabled: true,
      checked: true,
    });
    await userEvent.setup().press(first);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("enabled by default", async () => {
    await render(
      <ThemeProvider scheme="light">
        <OptionList {...optionListStates.days} />
      </ThemeProvider>,
    );
    expect(screen.getByRole("radio", { name: "1st" }).props.accessibilityState).toMatchObject({
      disabled: false,
    });
  });

  it("while saving, every option ignores presses and says it is busy", async () => {
    const onChange = jest.fn();
    await render(
      <ThemeProvider scheme="light">
        <OptionList {...optionListStates.saving} onChange={onChange} />
      </ThemeProvider>,
    );
    const second = screen.getByRole("radio", { name: "2nd" });
    expect(second.props.accessibilityState).toMatchObject({ busy: true });
    await userEvent.setup().press(second);
    expect(onChange).not.toHaveBeenCalled();
  });

  it.each([
    ["light", light],
    ["dark", dark],
  ] as const)("%s: the chosen mark is the primary colour", async (scheme, set) => {
    await render(
      <ThemeProvider scheme={scheme}>
        <OptionList {...optionListStates.days} />
      </ThemeProvider>,
    );
    const dot = screen.getByTestId("option-dot-2", { includeHiddenElements: true });
    expect(viewStyle(dot.props.style).backgroundColor).toBe(set.colors["primary.solid"]);
    expect(screen.queryByTestId("option-dot-1", { includeHiddenElements: true })).toBeNull();
  });

  // Copied from native.generated.ts: radioChecked, tabTrack and tabCurrent (W1 elevation.ts), and
  // the colours the segmented track and its chosen segment draw in.
  const DEPTH = {
    light: {
      radioChecked:
        "inset 0 0 0 1px #14171c, inset 0 1px 0 0 rgba(255, 255, 255, 0.8), 0 4px 12px -6px rgba(15, 42, 42, 0.25)",
      tabTrack: "inset 0 1px 3px 0 rgba(15, 42, 42, 0.08)",
      tabCurrent: "inset 0 1px 0 0 rgba(255, 255, 255, 0.8), 0 1px 3px 0 rgba(15, 42, 42, 0.14)",
      sunken: "#dfeee9",
      borderSubtle: "#d5e5e0",
      card: "#f8fcfa",
      textPrimary: "#0f2a2a",
      textMuted: "#476060",
    },
    dark: {
      radioChecked:
        "inset 0 0 0 1px #6fd0ba, inset 0 1px 0 0 rgba(255, 255, 255, 0.1), 0 4px 12px -6px rgba(0, 0, 0, 0.25)",
      tabTrack: "inset 0 1px 3px 0 rgba(0, 0, 0, 0.08)",
      tabCurrent: "inset 0 1px 0 0 rgba(255, 255, 255, 0.1), 0 1px 3px 0 rgba(0, 0, 0, 0.14)",
      sunken: "#0f1216",
      borderSubtle: "#242931",
      card: "#1d2128",
      textPrimary: "#f1eee8",
      textMuted: "#a9afb9",
    },
  } as const;

  it.each(["light", "dark"] as const)(
    "%s: the chosen radio mark is raised with radioChecked; the others are flat",
    async (scheme) => {
      await render(
        <ThemeProvider scheme={scheme}>
          <OptionList {...optionListStates.days} />
        </ThemeProvider>,
      );
      expect(styleOf("option-ring-2").boxShadow).toBe(DEPTH[scheme].radioChecked);
      expect(styleOf("option-ring-1").boxShadow).toBeUndefined();
      expect(styleOf("option-ring-3").boxShadow).toBeUndefined();
    },
  );

  it.each(["light", "dark"] as const)(
    "%s: segmented is a sunken tabTrack with the chosen segment raised on the card with tabCurrent",
    async (scheme) => {
      const t = DEPTH[scheme];
      await render(
        <ThemeProvider scheme={scheme}>
          <OptionList {...optionListStates.segmented} testID="type" />
        </ThemeProvider>,
      );
      expect(styleOf("type-track")).toMatchObject({
        backgroundColor: t.sunken,
        borderColor: t.borderSubtle,
        borderWidth: 1,
        borderRadius: 16,
        boxShadow: t.tabTrack,
      });
      expect(styleOf("type-residential")).toMatchObject({
        backgroundColor: t.card,
        borderRadius: 12,
        boxShadow: t.tabCurrent,
      });
      const other = styleOf("type-btl");
      expect([other.backgroundColor, other.boxShadow]).toEqual([undefined, undefined]);
      expect(labelColour("Residential")).toBe(t.textPrimary);
      expect(labelColour("Buy to let")).toBe(t.textMuted);
      // No radio marks in a segmented track: the raised segment is the mark.
      expect(screen.queryAllByTestId(/^option-ring-/, { includeHiddenElements: true })).toEqual([]);
    },
  );

  it("segmented keeps the radio group: named, one radio per option with its place, the chosen checked", async () => {
    const onChange = jest.fn();
    await render(
      <ThemeProvider scheme="light">
        <OptionList {...optionListStates.segmented} onChange={onChange} testID="type" />
      </ThemeProvider>,
    );
    const group = screen.getByTestId("type");
    expect([group.props.accessibilityRole, group.props.accessibilityLabel]).toEqual([
      "radiogroup",
      "Property type",
    ]);
    expect(
      within(group)
        .getAllByRole("radio")
        .map((r) => [
          r.props.accessibilityLabel,
          r.props.accessibilityState.checked,
          r.props.accessibilityHint,
        ]),
    ).toEqual([
      ["Residential", true, "1 of 2"],
      ["Buy to let", false, "2 of 2"],
    ]);
    for (const radio of within(group).getAllByRole("radio")) {
      expect(StyleSheet.flatten(radio.props.style)).toMatchObject({ minHeight: 48, minWidth: 48 });
    }
    await userEvent.setup().press(screen.getByRole("radio", { name: "Buy to let" }));
    expect(onChange.mock.calls).toEqual([["btl"]]);
  });

  it("three segments sit closer, and a short label is drawn but the full one read out", async () => {
    await render(
      <ThemeProvider scheme="light">
        <OptionList {...optionListStates.segmentedThree} />
      </ThemeProvider>,
    );
    const settings = screen.getByRole("radio", { name: "Invoicing settings" });
    expect(within(settings).getByText("Settings")).toBeOnTheScreen();
    expect(StyleSheet.flatten(settings.props.style)).toMatchObject({ paddingHorizontal: 8 });
  });

  it.each(Object.entries(optionListStates))("%s holds at 200%% text", async (_name, props) => {
    await expectHoldsAtDoubleText(<OptionList {...props} />);
  });
  it("labelHidden: the group is still named for a screen reader, its name not shown", async () => {
    // Web's Mortgage tabs carry aria-label="Property type" with no visible label.
    await render(
      <ThemeProvider scheme="light">
        <OptionList {...optionListStates.segmented} testID="tabs" />
      </ThemeProvider>,
    );
    const group = screen.getByTestId("tabs");
    expect([group.props.accessibilityRole, group.props.accessibilityLabel]).toEqual([
      "radiogroup",
      "Property type",
    ]);
    // Still on screen for a screen reader to read, in web's visually hidden box: not shown.
    expect(screen.getByText("Property type")).toBeOnTheScreen();
    expect(StyleSheet.flatten(screen.getByTestId("tabs-label").props.style)).toMatchObject({
      position: "absolute",
      width: 1,
      height: 1,
      overflow: "hidden",
    });
  });

  it("a line under a segment is read out with its name", async () => {
    await render(
      <ThemeProvider scheme="light">
        <OptionList {...optionListStates.segmentedLines} />
      </ThemeProvider>,
    );
    expect(screen.getByRole("radio", { name: "Employed. Paid through PAYE" })).toBeOnTheScreen();
    expect(screen.getByText("You pay tax yourself")).toBeOnTheScreen();
  });

  it.each(["pills", "stamps"] as const)("%s: a press picks", async (name) => {
    const onChange = jest.fn();
    const { options } = optionListStates[name];
    await render(
      <ThemeProvider scheme="light">
        <OptionList {...optionListStates[name]} onChange={onChange} />
      </ThemeProvider>,
    );
    const second = screen.getByRole("radio", { name: options[1]?.label });
    await userEvent.setup().press(second);
    expect(onChange.mock.calls).toEqual([[options[1]?.value]]);
  });

  it("stamps: the chosen one alone has a tick", async () => {
    await render(
      <ThemeProvider scheme="light">
        <OptionList {...optionListStates.stamps} />
      </ThemeProvider>,
    );
    const badge = viewStyle(screen.getByTestId("option-tick-renting").props.style);
    expect(badge).toMatchObject({ width: 18, height: 18 });
    expect(screen.queryByTestId("option-tick-mortgage")).toBeNull();
  });
});
