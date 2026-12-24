import { spacing } from "@flump/tokens/native";
import { fireEvent, render, screen, userEvent, within } from "@testing-library/react-native";
import { useEffect } from "react";
import { AccessibilityInfo, TextInput } from "react-native";
import { asElement } from "../../testing/hostTree";
import { viewStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { pageLayoutFor, PageLayoutContext } from "../../theme/pageColumn";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { Text } from "../Text/Text";
import { ScenarioZone } from "./ScenarioZone";
import type { ScenarioZoneProps } from "./ScenarioZone";
import { scenarioZoneStates } from "./ScenarioZone.states";

const draw = (props: ScenarioZoneProps, scheme: "light" | "dark" = "light") =>
  render(
    <ThemeProvider scheme={scheme}>
      <ScenarioZone {...props} />
    </ThemeProvider>,
  );

const drawAt = (width: number | null) =>
  render(
    <ThemeProvider scheme="light">
      <PageLayoutContext.Provider
        value={width === null ? pageLayoutFor("column", 390, 16) : pageLayoutFor("wide", width, 40)}
      >
        <ScenarioZone {...scenarioZoneStates.modified} />
      </PageLayoutContext.Provider>
    </ThemeProvider>,
  );
const split = () => screen.getByTestId("scenario-zone-split");

/** A field that says when it is mounted and unmounted. */
function Field({ onMount, onUnmount }: { onMount: () => void; onUnmount: () => void }) {
  useEffect(() => {
    onMount();
    return onUnmount;
  }, [onMount, onUnmount]);
  return <TextInput testID="field" accessibilityLabel="Monthly spending" />;
}

/** The zone holding that field on a wide page this wide. */
const fieldAt = (width: number, onMount: () => void, onUnmount: () => void) => (
  <ThemeProvider scheme="light">
    <PageLayoutContext.Provider value={pageLayoutFor("wide", width, 40)}>
      <ScenarioZone {...scenarioZoneStates.modified}>
        <Field onMount={onMount} onUnmount={onUnmount} />
      </ScenarioZone>
    </PageLayoutContext.Provider>
  </ThemeProvider>
);

describe("ScenarioZone", () => {
  it("leaves its notice out where the screen shows its own", async () => {
    await draw({ ...scenarioZoneStates.open, noticeAbove: true });
    expect(screen.getByTestId("scenario-zone-content")).toBeOnTheScreen();
    expect(screen.queryByTestId("scenario-zone-notice")).toBeNull();
  });

  afterEach(() => jest.restoreAllMocks());

  it("is labelled an illustration, starts closed with its summary, and opens to its inputs", async () => {
    await draw(scenarioZoneStates.closed);
    expect(screen.getByRole("header", { name: "Estimate a change" })).toBeOnTheScreen();
    expect(screen.getByText("Illustration, not saved")).toBeOnTheScreen();
    expect(
      screen.getByText("Starting from your savings of £8,200 and essentials of £1,615 a month."),
    ).toBeOnTheScreen();
    expect(screen.queryByText("The inputs go here.")).toBeNull();
    const toggle = screen.getByRole("button", {
      name: "Show estimate: redundancy pay, a spending cut",
    });
    expect(toggle.props.accessibilityState).toMatchObject({ expanded: false });
    await userEvent.setup().press(toggle);
    expect(screen.getByText("The inputs go here.")).toBeOnTheScreen();
    expect(
      screen.getByText(
        "Starting from your budget. Breathing room shows once it has essential spending.",
      ),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole("button", { name: "Hide estimate" }).props.accessibilityState,
    ).toMatchObject({ expanded: true });
    expect(screen.getByTestId("scenario-zone-notice")).toBeOnTheScreen();
  });

  it("offers no Reset while nothing differs", async () => {
    await draw({ ...scenarioZoneStates.open, onReset: jest.fn(), isModified: false });
    expect(screen.getByText("The inputs go here.")).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Reset to saved figures" })).toBeNull();
  });

  it("offers Reset once an input differs, and Reset calls back", async () => {
    const onReset = jest.fn();
    await draw({ ...scenarioZoneStates.open, onReset, isModified: true });
    await userEvent.setup().press(screen.getByRole("button", { name: "Reset to saved figures" }));
    expect(onReset).toHaveBeenCalledTimes(1);
  });

  it("Reset moves a screen reader to the zone's heading", async () => {
    const focus = jest.mocked(AccessibilityInfo.sendAccessibilityEvent).mockClear();
    await draw({ ...scenarioZoneStates.open, onReset: jest.fn(), isModified: true });
    expect(focus).not.toHaveBeenCalled();
    await userEvent.setup().press(screen.getByRole("button", { name: "Reset to saved figures" }));
    expect(focus).toHaveBeenCalledTimes(1);
    const [target, event] = focus.mock.calls[0] ?? [];
    expect(event).toBe("focus");
    expect(target).toHaveProperty("props.testID", "scenario-zone-title");
  });

  it("shows its footer only while open, after Reset and before the notice", async () => {
    const footer = <Text testID="zone-footer">Update your details</Text>;
    await draw({ ...scenarioZoneStates.closed, footer });
    expect(screen.queryByTestId("zone-footer")).toBeNull();
    await screen.rerender(
      <ThemeProvider scheme="light">
        <ScenarioZone {...scenarioZoneStates.open} footer={footer} onReset={jest.fn()} isModified />
      </ThemeProvider>,
    );
    const content = screen.getByTestId("scenario-zone-content");
    const order = (content.props.children as Array<{ props?: { testID?: string } }>)
      .flat()
      .map((child) => child?.props?.testID ?? null)
      .filter(Boolean);
    expect(order).toEqual([
      "scenario-zone-split",
      "scenario-zone-reset",
      "zone-footer",
      "scenario-zone-notice",
    ]);
    // The outcome is drawn in the split, so before Reset, the footer and the notice.
    expect(
      within(screen.getByTestId("scenario-zone-split")).getByTestId("scenario-zone-result"),
    ).toBeOnTheScreen();
  });

  it("announces the outcome with its prefix only once something changed", async () => {
    const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibility");
    await draw({ ...scenarioZoneStates.open, announcement: "" });
    expect(announce).not.toHaveBeenCalled();
    await screen.rerender(
      <ThemeProvider scheme="light">
        <ScenarioZone {...scenarioZoneStates.open} announcement="Breathing room, about 3 months" />
      </ThemeProvider>,
    );
    expect(announce).toHaveBeenCalledWith("Illustration: Breathing room, about 3 months");
  });

  it("shows the projection notice once, under the outcome", async () => {
    await draw({ ...scenarioZoneStates.open, result: <Text>Outcome</Text> });
    expect(screen.getAllByTestId("scenario-zone-notice")).toHaveLength(1);
  });

  // Expected edges copied from native.generated.ts (border.input, border.strong).
  it.each([
    ["light", "#5e837a", "#678a82"],
    ["dark", "#737c88", "#7a8390"],
  ] as const)(
    "in %s, the dashed illustration card: no fill, a dashed %s edge, 24 point corners",
    async (scheme, edge, pill) => {
      await draw(scenarioZoneStates.closed, scheme);
      const box = viewStyle(screen.getByTestId("scenario-zone").props.style);
      expect(box).toMatchObject({
        borderWidth: 1,
        borderStyle: "dashed",
        borderColor: edge,
        borderRadius: 24,
        padding: 16,
      });
      // The canvas shows through: never a card or hero fill, and no shadow.
      expect(box.backgroundColor).toBeUndefined();
      expect(box.boxShadow).toBeUndefined();
      const toggle = viewStyle(screen.getByTestId("scenario-zone-toggle").props.style);
      expect(toggle).toMatchObject({ borderWidth: 1, borderColor: pill, borderRadius: 12 });
    },
  );

  it("the chip carries its dashed ring, which is never read", async () => {
    await draw(scenarioZoneStates.closed);
    expect(screen.getByText("Illustration, not saved")).toBeOnTheScreen();
    const mark = screen.getByTestId("scenario-zone-badge-icon", { includeHiddenElements: true });
    expect(mark.props.importantForAccessibility).toBe("no-hide-descendants");
    expect(screen.queryByTestId("scenario-zone-badge-icon")).toBeNull();
  });

  it("held open by the screen: a link elsewhere opens it, and the toggle says so back", async () => {
    const onOpenChange = jest.fn();
    await draw({ ...scenarioZoneStates.closed, open: false, onOpenChange });
    expect(screen.queryByTestId("scenario-zone-content")).toBeNull();
    await screen.rerender(
      <ThemeProvider scheme="light">
        <ScenarioZone {...scenarioZoneStates.closed} open onOpenChange={onOpenChange} />
      </ThemeProvider>,
    );
    expect(screen.getByTestId("scenario-zone-content")).toBeOnTheScreen();
    await userEvent.setup().press(screen.getByTestId("scenario-zone-toggle"));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("puts the screen's caveat first in the one notice", async () => {
    await draw({ ...scenarioZoneStates.open, noticeLead: "Some debts have no APR set." });
    expect(screen.getAllByTestId("scenario-zone-notice")).toHaveLength(1);
    expect(
      screen.getByText(/^Some debts have no APR set\. Guidance, not advice\./),
    ).toBeOnTheScreen();
  });

  it("with no basis, as web's Take-home zone: the summary while closed, no line while open", async () => {
    const { basis: _basis, ...withoutBasis } = scenarioZoneStates.closed;
    await draw(withoutBasis);
    expect(screen.getByTestId("scenario-zone-summary")).toHaveTextContent(
      "Starting from your savings of £8,200 and essentials of £1,615 a month.",
    );
    await userEvent.setup().press(screen.getByTestId("scenario-zone-toggle"));
    expect(screen.queryByTestId("scenario-zone-basis")).toBeNull();
    expect(screen.queryByTestId("scenario-zone-summary")).toBeNull();
    expect(screen.getByText("The inputs go here.")).toBeOnTheScreen();
  });

  it("shows its intro under the heading while closed and while open, as web's", async () => {
    const { intro } = scenarioZoneStates.closedWithIntro;
    await draw(scenarioZoneStates.closedWithIntro);
    expect(screen.getByTestId("scenario-zone-intro")).toHaveTextContent(intro);
    expect(screen.getByTestId("scenario-zone-summary")).toBeOnTheScreen();
    await userEvent.setup().press(screen.getByTestId("scenario-zone-toggle"));
    expect(screen.getByTestId("scenario-zone-intro")).toHaveTextContent(intro);
  });

  it("has no intro line unless one is given", async () => {
    await draw(scenarioZoneStates.closed);
    expect(screen.queryByTestId("scenario-zone-intro")).toBeNull();
  });

  it.each(Object.entries(scenarioZoneStates))("%s holds at 200%% text", async (_n, props) => {
    await expectHoldsAtDoubleText(<ScenarioZone {...props} />);
  });

  describe("on a wide page (tablet plan, piece 3)", () => {
    it("puts the inputs beside the outcome; reset and the notice stay full width below", async () => {
      await drawAt(1024);
      expect(viewStyle(split().props.style)).toMatchObject({ flexDirection: "row" });
      expect(
        within(screen.getByTestId("scenario-zone-split-controls")).getByText("The inputs go here."),
      ).toBeOnTheScreen();
      expect(
        within(screen.getByTestId("scenario-zone-split-results")).getByTestId(
          "scenario-zone-result",
        ),
      ).toBeOnTheScreen();
      expect(within(split()).queryByTestId("scenario-zone-reset")).toBeNull();
      expect(within(split()).queryByTestId("scenario-zone-notice")).toBeNull();
      expect(screen.getByTestId("scenario-zone-reset")).toBeOnTheScreen();
      expect(screen.getByTestId("scenario-zone-notice")).toBeOnTheScreen();
    });

    it("on a phone, or a wide page under 840, it is stacked with the phone's gaps", async () => {
      for (const width of [null, 839]) {
        await drawAt(width);
        // The split stacks: the inputs (12 apart) then the outcome, 16 apart, the zone's own
        // content gap, so the phone look is unchanged.
        const stacked = viewStyle(split().props.style);
        expect(stacked.flexDirection).toBeUndefined();
        expect(stacked.gap).toBe(spacing["4"]);
        expect(viewStyle(screen.getByTestId("scenario-zone-content").props.style).gap).toBe(
          spacing["4"],
        );
        const controls = screen.getByTestId("scenario-zone-split-controls");
        expect(within(controls).getByText("The inputs go here.")).toBeOnTheScreen();
        const inputs = asElement(controls.children[0]);
        expect(viewStyle(inputs?.props.style).gap).toBe(spacing["3"]);
        expect(
          within(screen.getByTestId("scenario-zone-split-results")).getByTestId(
            "scenario-zone-result",
          ),
        ).toBeOnTheScreen();
        await screen.unmount();
      }
    });

    it("keeps a focused input mounted while the page turns across 840", async () => {
      const mounts = jest.fn();
      const unmounts = jest.fn();
      const at = (width: number) => fieldAt(width, mounts, unmounts);
      await render(at(839));
      const field = screen.getByTestId("field");
      await fireEvent(field, "focus");
      expect(viewStyle(split().props.style).flexDirection).toBeUndefined();
      await screen.rerender(at(840));
      expect(viewStyle(split().props.style)).toMatchObject({ flexDirection: "row" });
      // The same field, never unmounted: its focus and words stay.
      expect(screen.getByTestId("field")).toBe(field);
      await screen.rerender(at(839));
      expect(screen.getByTestId("field")).toBe(field);
      expect(mounts).toHaveBeenCalledTimes(1);
      expect(unmounts).not.toHaveBeenCalled();
    });
  });
});
