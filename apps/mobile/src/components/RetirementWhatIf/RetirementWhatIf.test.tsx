import { ZONE } from "@flump/copy/retirement";
import { fireEvent, render, screen, userEvent, within } from "@testing-library/react-native";
import { useState } from "react";
import { Dimensions, StyleSheet } from "react-native";
import { asElement } from "../../testing/hostTree";
import { AtPageWidth, styleOf } from "../../testing/pageLayout";
import { usePageLayout } from "../../theme/pageColumn";
import { ScenarioZone } from "../ScenarioZone/ScenarioZone";
import { retirementWhatIfParts } from "./RetirementWhatIf";
import type { RetirementWhatIfProps } from "./RetirementWhatIf";
import { retirementWhatIfStates, retirementWhatIfWideStates } from "./RetirementWhatIf.states";

/**
 * The what-if as the Retirement screen assembles it: its two parts in a `ScenarioZone`, the inputs
 * as the zone's children and the outcome as its `result`, on a page as wide as the test draws it.
 */
function Zone(props: RetirementWhatIfProps) {
  const { wide } = usePageLayout();
  const { inputs, outcome } = retirementWhatIfParts({ ...props, wide });
  return (
    <ScenarioZone title={ZONE.tryTitle} result={outcome} testID="zone">
      {inputs}
    </ScenarioZone>
  );
}

/** The zone on a phone (null) or on a wide page this wide. */
const at = (props: RetirementWhatIfProps, width: number | null = null) => (
  <AtPageWidth width={width}>
    <Zone {...props} />
  </AtPageWidth>
);

const draw = async (props: RetirementWhatIfProps, width: number | null = null) => {
  const onType = jest.fn();
  const onChange = jest.fn();
  const onOpenPension = jest.fn();
  const view = await render(at({ ...props, onType, onChange, onOpenPension }, width));
  return { view, onType, onChange, onOpenPension };
};
const ID = "retirement-what-if";

function StatefulRetirementWhatIf({
  base,
  onType,
}: {
  base: RetirementWhatIfProps;
  onType: (key: keyof RetirementWhatIfProps["typed"], value: number | null) => void;
}) {
  const [typed, setTyped] = useState(base.typed);
  return (
    <Zone
      {...base}
      typed={typed}
      onType={(key, value) => {
        onType(key, value);
        setTyped((was) => ({ ...was, [key]: value }));
      }}
    />
  );
}

describe("RetirementWhatIf", () => {
  afterEach(() => jest.restoreAllMocks());

  it("typed ages and the contribution go to the caller as numbers", async () => {
    const { onType } = await draw(retirementWhatIfStates.saved);
    await fireEvent.changeText(screen.getByTestId(`${ID}-retirement-age`), "60");
    expect(onType).toHaveBeenLastCalledWith("retirementAge", 60);
    await fireEvent.changeText(screen.getByTestId(`${ID}-plan-to-age`), "");
    expect(onType).toHaveBeenLastCalledWith("planToAge", null);
    expect(screen.getByText("How long should your money last?")).toBeOnTheScreen();
    expect(screen.queryByText(/mid 80s/)).toBeNull();
    expect(screen.getByText("Until age", { includeHiddenElements: true })).toBeOnTheScreen();
    expect(screen.getByLabelText("How long should your money last? Until age")).toBe(
      screen.getByTestId(`${ID}-plan-to-age`),
    );
    await fireEvent.changeText(screen.getByTestId(`${ID}-contribution`), "9.5");
    expect(onType).toHaveBeenLastCalledWith("employeePercent", 9.5);
  });

  it("lower pay: not there while its area is off", async () => {
    await draw(retirementWhatIfStates.saved);
    expect(screen.queryByTestId(`${ID}-lower-pay`)).toBeNull();
  });

  it("lower pay: the two figures go to the caller, with what they change under them", async () => {
    const { onType } = await draw(retirementWhatIfStates.lowerPay);
    const pay = within(screen.getByTestId(`${ID}-lower-pay`));
    expect(pay.getByText(ZONE.lowerPay)).toBeOnTheScreen();
    expect(pay.getByText(/on the lower pay from age 60, at the same rates\./)).toBeOnTheScreen();
    expect(pay.getByText(/^Your State Pension figure is not changed here\./)).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByTestId(`${ID}-lower-pay-age`), "61");
    expect(onType).toHaveBeenLastCalledWith("lowerPayFromAge", 61);
    await fireEvent.changeText(screen.getByTestId(`${ID}-lower-pay-yearly`), "25000");
    expect(onType).toHaveBeenLastCalledWith("lowerPayYearly", 25_000);
  });

  it("with a saved salary: the percentage and the pay that counts switch with its tip", async () => {
    const { onChange } = await draw(retirementWhatIfStates.saved);
    expect(screen.queryByTestId(`${ID}-extra-monthly`)).toBeNull();
    await userEvent.setup().press(screen.getByTestId(`${ID}-qualifying`));
    expect(onChange).toHaveBeenCalledWith("useQualifyingEarnings", true);
    await userEvent.setup().press(screen.getByRole("button", { name: "About Pay that counts" }));
    // UK qualifying earnings for 2026/27: £6,240 to £50,270 a year.
    expect(
      screen.getByText("Counts only pay between £6,240 and £50,270 a year."),
    ).toBeOnTheScreen();
  });

  it("the pay that counts switch's label takes the row's width, so it shows beside the switch", async () => {
    await draw(retirementWhatIfStates.saved);
    // Without fill, InfoTip's label slot shrinks to its content, and the switch's words (flex 1)
    // collapse to no width: the label vanished on an iPhone (5 Dec 2026).
    const row = screen.getByTestId(`${ID}-qualifying-info-row`);
    const slot = StyleSheet.flatten(asElement(row.children[0])?.props.style);
    expect(slot?.flexGrow).toBe(1);
    const inSlot = asElement(asElement(row.children[0])?.children[0]);
    expect(StyleSheet.flatten(inSlot?.props.style)?.flex).toBeUndefined();
    const info = screen.getByTestId(`${ID}-qualifying-info-trigger`);
    expect(StyleSheet.flatten(info.props.style).marginLeft ?? 0).toBeGreaterThanOrEqual(0);
    expect(
      screen.getByText("Base contributions on pay that counts for your pension"),
    ).toBeOnTheScreen();
  });

  it("without a saved salary: extra pounds a month with web's helper, no percentage", async () => {
    const { onType } = await draw(retirementWhatIfStates.noSalary);
    expect(screen.queryByTestId(`${ID}-contribution`)).toBeNull();
    expect(
      screen.getByText("The amount going into the pension each month, including any tax relief."),
    ).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByTestId(`${ID}-extra-monthly`), "150");
    expect(onType).toHaveBeenLastCalledWith("extraMonthly", 150);
  });

  it("the growth case and tax-free cash are option lists in web's words and order", async () => {
    const { onChange } = await draw(retirementWhatIfStates.saved);
    const user = userEvent.setup();
    await user.press(screen.getByRole("radio", { name: "6% a year" }));
    expect(onChange).toHaveBeenCalledWith("growthCase", "higher");
    await user.press(screen.getByRole("radio", { name: "One lump sum" }));
    expect(onChange).toHaveBeenCalledWith("withdrawalMethod", "lumpSum");
    expect(screen.getByRole("radio", { name: "25% of each withdrawal" })).toBeChecked();
  });

  it("the result reads the engine's label, figure, note and State Pension age row as one item", async () => {
    const props = retirementWhatIfStates.saved;
    await draw(props);
    const { scenario } = props;
    expect(screen.getByTestId(`${ID}-outcome`)).toHaveTextContent(scenario.resultFigure ?? "");
    expect(screen.getByTestId(`${ID}-note`)).toHaveTextContent(scenario.note);
    expect(scenario.row?.label).toBe("From State Pension age (67)");
    expect(screen.getByTestId(`${ID}-row`)).toHaveTextContent(
      `${scenario.row?.label}${scenario.row?.value}`,
    );
  });

  it("retiring before the minimum pension age: the pension row first, read out with the result", async () => {
    const props = retirementWhatIfStates.beforePensionAge;
    await draw(props);
    const { pensionRow, row } = props.scenario;
    expect(pensionRow?.label).toBe("From age 57, with pensions");
    expect(screen.getByTestId(`${ID}-pension-row`)).toHaveTextContent(
      `${pensionRow?.label}${pensionRow?.value}`,
    );
    const read: unknown = screen.getByTestId(`${ID}-result`).props.accessibilityLabel;
    expect(read).toContain(
      `${pensionRow?.label}, ${pensionRow?.value}, ${row?.label}, ${row?.value}`,
    );
  });

  it("by the month: the result, its note and row say a month", async () => {
    await draw(retirementWhatIfStates.byMonth);
    expect(screen.getByText(/^Estimated monthly income from age/)).toBeOnTheScreen();
    expect(screen.getByTestId(`${ID}-note`)).toHaveTextContent(/ a month\./);
    expect(screen.getByTestId(`${ID}-row`)).toHaveTextContent(/ a month$/);
  });

  it.each([
    [1.4, "row"],
    [1.5, undefined],
  ])("at %s times text a result row's figure is laid out: %s", async (fontScale, direction) => {
    jest.spyOn(Dimensions, "get").mockReturnValue({ width: 390, height: 844, scale: 3, fontScale });
    await draw(retirementWhatIfStates.saved);
    // No direction is a column: the figure goes under its label.
    expect(styleOf(`${ID}-row`).flexDirection).toBe(direction);
  });

  it("an input out of bounds shows its line and no figure, chart or drawer", async () => {
    await draw(retirementWhatIfStates.outOfBounds);
    expect(screen.getByText("Enter an age from 44 to 80.")).toBeOnTheScreen();
    expect(screen.queryByTestId(`${ID}-result`)).toBeNull();
    expect(screen.queryByTestId(`${ID}-chart`)).toBeNull();
    expect(screen.queryByTestId(`${ID}-assumptions`)).toBeNull();
    // The saved check-ins are no what-if figure: they stay.
    expect(screen.getByTestId(`${ID}-counted`)).toBeOnTheScreen();
  });

  it("no figure for the inputs: web's line in its place, never £0", async () => {
    await draw({
      ...retirementWhatIfStates.saved,
      scenario: { ...retirementWhatIfStates.saved.scenario, resultFigure: undefined },
    });
    expect(
      screen.getByText("The estimate cannot be worked out for these figures."),
    ).toBeOnTheScreen();
    expect(screen.queryByText("£0")).toBeNull();
  });

  it("the drawer holds the assumptions, the cases and the years, and opens the Pension page", async () => {
    const { onOpenPension } = await draw(retirementWhatIfStates.saved);
    const user = userEvent.setup();
    await user.press(screen.getByText("Assumptions, pots and year by year"));
    expect(
      screen.getByText(
        "Monthly pension contributions are counted as the full amount going into the pension, including tax relief the provider adds.",
      ),
    ).toBeOnTheScreen();
    expect(screen.getByTestId(`${ID}-years-case-middle`)).toBeOnTheScreen();
    await user.press(screen.getByRole("link", { name: "Change them on the Pension page" }));
    expect(onOpenPension).toHaveBeenCalledTimes(1);
  });

  it("a rate saved without a salary: the drawer says so and links to the Pension page", async () => {
    const { onOpenPension } = await draw({
      ...retirementWhatIfStates.noSalary,
      scenario: {
        ...retirementWhatIfStates.noSalary.scenario,
        drawer: retirementWhatIfStates.noSalary.scenario.drawer
          ? { ...retirementWhatIfStates.noSalary.scenario.drawer, workplaceLine: null }
          : null,
      },
      workplaceSalaryNotSet: true,
    });
    const user = userEvent.setup();
    await user.press(screen.getByText("Assumptions, pots and year by year"));
    expect(
      screen.getByText(
        "Workplace pension: your salary is not set, so your contributions are not included.",
      ),
    ).toBeOnTheScreen();
    await user.press(screen.getByRole("link", { name: "Add your salary on the Pension page" }));
    expect(onOpenPension).toHaveBeenCalledTimes(1);
  });

  it("unreadable words keep the last readable figure and show the field error; blank stays blank", async () => {
    const onType = jest.fn();
    const { rerender } = await render(
      <AtPageWidth width={null}>
        <StatefulRetirementWhatIf base={retirementWhatIfStates.saved} onType={onType} />
      </AtPageWidth>,
    );
    const expectedOutcome = retirementWhatIfStates.saved.scenario.resultFigure ?? "";

    for (const [fieldId, errorText] of [
      [`${ID}-retirement-age`, "Enter a whole number, such as 12."],
      [`${ID}-plan-to-age`, "Enter a whole number, such as 12."],
      [`${ID}-contribution`, "Enter a percentage with up to 1 decimal place, such as 24.9."],
    ] as const) {
      const input = screen.getByTestId(fieldId);
      onType.mockClear();
      await fireEvent.changeText(input, "abc");
      expect(onType).not.toHaveBeenCalled();
      expect(screen.getByTestId(`${ID}-outcome`)).toHaveTextContent(expectedOutcome);
      expect(screen.getByText(errorText)).toBeOnTheScreen();
      await fireEvent.changeText(input, "");
      expect(screen.queryByText(errorText)).toBeNull();
      expect(input).toHaveDisplayValue("");
    }

    await rerender(
      <AtPageWidth width={null}>
        <StatefulRetirementWhatIf base={retirementWhatIfStates.noSalary} onType={onType} />
      </AtPageWidth>,
    );
    const extra = screen.getByTestId(`${ID}-extra-monthly`);
    onType.mockClear();
    await fireEvent.changeText(extra, "abc");
    expect(onType).not.toHaveBeenCalled();
    expect(screen.getByTestId(`${ID}-outcome`)).toHaveTextContent(
      retirementWhatIfStates.noSalary.scenario.resultFigure ?? "",
    );
    expect(screen.getByText("Enter an amount in pounds, such as 250 or 250.50.")).toBeOnTheScreen();
    await fireEvent.changeText(extra, "");
    expect(screen.queryByText("Enter an amount in pounds, such as 250 or 250.50.")).toBeNull();
    expect(extra).toHaveDisplayValue("");
  });

  it("Counted towards retirement: web's heading, its tip and the saved line", async () => {
    await draw(retirementWhatIfStates.saved);
    expect(screen.getByText("October 2026: £106,000")).toBeOnTheScreen();
    await userEvent
      .setup()
      .press(screen.getByRole("button", { name: "About Counted towards retirement" }));
    expect(
      screen.getByText(
        "The total of the accounts that count towards retirement at each monthly check-in.",
      ),
    ).toBeOnTheScreen();
  });

  describe("its two parts in the zone (tablet plan, piece 3)", () => {
    it("the inputs are the zone's inputs and the outcome its result, 16 under them on a phone", async () => {
      await draw(retirementWhatIfStates.saved);
      const inputs = screen.getByTestId("zone-split-controls");
      const results = screen.getByTestId("zone-split-results");
      expect(within(inputs).getByTestId(`${ID}-retirement-age`)).toBeOnTheScreen();
      expect(within(inputs).queryByTestId(`${ID}-result`)).toBeNull();
      expect(within(results).getByTestId(`${ID}-result`)).toBeOnTheScreen();
      expect(within(results).getByTestId(`${ID}-chart`)).toBeOnTheScreen();
      expect(within(results).getByTestId(`${ID}-counted`)).toBeOnTheScreen();
      expect(within(results).getByTestId(`${ID}-assumptions-toggle`)).toBeOnTheScreen();
      expect(within(results).queryByTestId(`${ID}-retirement-age`)).toBeNull();
      // Stacked: one column, the outcome 16 under the inputs, as when it was one component.
      expect(styleOf("zone-split").flexDirection).toBeUndefined();
      expect(styleOf("zone-split").gap).toBe(16);
    });

    it("on a phone, out of bounds with no counted line: no outcome at all, as before", async () => {
      await draw({ ...retirementWhatIfStates.outOfBounds, countedLine: null });
      expect(screen.queryByTestId("zone-split-results")).toBeNull();
      expect(screen.queryByTestId(`${ID}-results`)).toBeNull();
      expect(screen.queryByText(ZONE.resultEmpty)).toBeNull();
    });

    it("on a phone the outcome stays while the result or the counted line has something to say", async () => {
      const { outOfBounds, saved } = retirementWhatIfStates;
      const { view } = await draw(outOfBounds);
      expect(screen.getByTestId(`${ID}-counted`)).toBeOnTheScreen();
      expect(screen.queryByTestId(`${ID}-result`)).toBeNull();
      await view.unmount();
      await draw({ ...saved, countedLine: null });
      expect(screen.getByTestId(`${ID}-result`)).toBeOnTheScreen();
      expect(screen.queryByTestId(`${ID}-counted`)).toBeNull();
    });

    it("on a wide page the outcome sits beside the inputs, and the chart grows with it", async () => {
      await draw(retirementWhatIfStates.saved, 1024);
      expect(styleOf("zone-split").flexDirection).toBe("row");
      expect(styleOf("zone-split-controls").flexGrow).toBe(5);
      expect(styleOf("zone-split-results").flexGrow).toBe(7);
      const chart = screen.getByTestId(`${ID}-chart-figure`);
      await fireEvent(chart, "layout", { nativeEvent: { layout: { width: 520, height: 120 } } });
      // 0.3 of 520 is 156, more than the least, 120.
      expect(styleOf(`${ID}-chart-figure-drawing`).height).toBe(156);
    });

    it.each(Object.entries(retirementWhatIfWideStates))(
      "the gallery's %s sits split at 1024",
      async (_name, props) => {
        await draw(props, 1024);
        expect(styleOf("zone-split").flexDirection).toBe("row");
        expect(styleOf("zone-split-controls").flexGrow).toBe(5);
        expect(styleOf("zone-split-results").flexGrow).toBe(7);
      },
    );

    it("on a wide page, out of bounds with no counted line: web's empty prompt keeps the column", async () => {
      await draw({ ...retirementWhatIfStates.outOfBounds, countedLine: null }, 1024);
      expect(styleOf("zone-split").flexDirection).toBe("row");
      const results = screen.getByTestId("zone-split-results");
      expect(within(results).getByTestId(`${ID}-empty`)).toHaveTextContent(ZONE.resultEmpty);
      expect(
        screen.getByLabelText(
          `${retirementWhatIfStates.outOfBounds.scenario.resultLabel}, ${ZONE.resultEmpty}`,
        ),
      ).toBeOnTheScreen();
      // Never a figure worked out from figures out of bounds, nor its chart or drawer.
      expect(screen.queryByTestId(`${ID}-outcome`)).toBeNull();
      expect(screen.queryByTestId(`${ID}-chart`)).toBeNull();
      expect(screen.queryByTestId(`${ID}-assumptions`)).toBeNull();
    });

    it("on a wide page, out of bounds with a counted line: the prompt above the counted line", async () => {
      await draw(retirementWhatIfStates.outOfBounds, 1024);
      expect(screen.getByTestId(`${ID}-empty`)).toBeOnTheScreen();
      expect(screen.getByTestId(`${ID}-counted`)).toBeOnTheScreen();
    });

    it("turning across 840 keeps a typed age: the inputs move, not drawn afresh", async () => {
      const onType = jest.fn();
      const { rerender } = await render(
        <AtPageWidth width={null}>
          <StatefulRetirementWhatIf base={retirementWhatIfStates.saved} onType={onType} />
        </AtPageWidth>,
      );
      const age = screen.getByTestId(`${ID}-retirement-age`);
      await fireEvent.changeText(age, "61");
      await rerender(
        <AtPageWidth width={1024}>
          <StatefulRetirementWhatIf base={retirementWhatIfStates.saved} onType={onType} />
        </AtPageWidth>,
      );
      expect(screen.getByTestId(`${ID}-retirement-age`)).toBe(age);
      expect(age).toHaveDisplayValue("61");
    });
  });
});
