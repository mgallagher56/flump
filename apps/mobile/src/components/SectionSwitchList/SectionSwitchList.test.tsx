import { SECTION_SWITCH_COPY } from "@flump/copy/intro";
import { render, screen, userEvent } from "@testing-library/react-native";
import { Dimensions } from "react-native";
import { stringProp } from "../../testing/hostTree";
import { viewStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { SectionSwitchList } from "./SectionSwitchList";
import { sectionSwitchListStates } from "./SectionSwitchList.states";

const switchNamed = (name: string) => screen.getByRole("switch", { name });

describe("SectionSwitchList", () => {
  afterEach(() => jest.restoreAllMocks());

  it("shows each open switch with the shared label and line, in order", async () => {
    await render(
      <ThemeProvider scheme="light">
        <SectionSwitchList {...sectionSwitchListStates.allOff} />
      </ThemeProvider>,
    );
    const names = screen
      .getAllByRole("switch")
      .map((node) => stringProp(node, "accessibilityLabel"));
    expect(names).toEqual([
      SECTION_SWITCH_COPY.tax.label,
      SECTION_SWITCH_COPY.mortgage.label,
      SECTION_SWITCH_COPY.landlord.label,
      SECTION_SWITCH_COPY.invoicing.label,
    ]);
    expect(screen.getByText(SECTION_SWITCH_COPY.landlord.description)).toBeOnTheScreen();
    for (const node of screen.getAllByRole("switch")) {
      expect(node.props.accessibilityState.checked).toBe(false);
    }
  });

  it("leaves out a switch whose area is not open", async () => {
    await render(
      <ThemeProvider scheme="light">
        <SectionSwitchList {...sectionSwitchListStates.someClosed} />
      </ThemeProvider>,
    );
    expect(screen.getAllByRole("switch")).toHaveLength(3);
    expect(screen.queryByRole("switch", { name: SECTION_SWITCH_COPY.invoicing.label })).toBeNull();
  });

  it("says which switch was pressed and to what", async () => {
    const onChange = jest.fn();
    await render(
      <ThemeProvider scheme="light">
        <SectionSwitchList {...sectionSwitchListStates.saving} onChange={onChange} />
      </ThemeProvider>,
    );
    expect(switchNamed(SECTION_SWITCH_COPY.mortgage.label).props.accessibilityState.checked).toBe(
      true,
    );
    const user = userEvent.setup();
    await user.press(switchNamed(SECTION_SWITCH_COPY.landlord.label));
    await user.press(switchNamed(SECTION_SWITCH_COPY.mortgage.label));
    expect(onChange.mock.calls).toEqual([
      ["landlord", true],
      ["mortgage", false],
    ]);
  });

  it("marks the switch being saved as busy and ignores its presses", async () => {
    const onChange = jest.fn();
    await render(
      <ThemeProvider scheme="light">
        <SectionSwitchList {...sectionSwitchListStates.saving} onChange={onChange} />
      </ThemeProvider>,
    );
    const invoicing = switchNamed(SECTION_SWITCH_COPY.invoicing.label);
    expect(invoicing.props.accessibilityState.busy).toBe(true);
    expect(switchNamed(SECTION_SWITCH_COPY.tax.label).props.accessibilityState.busy).toBe(false);
    await userEvent.setup().press(invoicing);
    expect(onChange).not.toHaveBeenCalled();
  });

  it.each(Object.entries(sectionSwitchListStates))("%s holds at 200%% text", async (_n, props) => {
    await expectHoldsAtDoubleText(<SectionSwitchList {...props} />);
  });

  it.each([
    [1, "center"],
    [3.12, "flex-start"],
  ])("at %s times text the stamp keeps its size and sits at the %s", async (fontScale, align) => {
    // Grown with the text it took the width "expenses" needed ("expense / s" at iOS's largest).
    jest.spyOn(Dimensions, "get").mockReturnValue({ width: 390, height: 844, scale: 3, fontScale });
    await render(
      <ThemeProvider scheme="light">
        <SectionSwitchList {...sectionSwitchListStates.allOff} />
      </ThemeProvider>,
    );
    const id = `${sectionSwitchListStates.allOff.testID}-tax`;
    const all = { includeHiddenElements: true };
    expect(viewStyle(screen.getByTestId(`${id}-tile`, all).props.style).width).toBe(40);
    expect(viewStyle(screen.getByTestId(`${id}-row`).props.style).alignItems).toBe(align);
  });
});
