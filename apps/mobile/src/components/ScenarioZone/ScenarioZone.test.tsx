import { dark, light } from "@flump/tokens/native";
import { render, screen, userEvent } from "@testing-library/react-native";
import { AccessibilityInfo, StyleSheet, type ViewStyle } from "react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider";
import { Text } from "../Text";
import { ScenarioZone, type ScenarioZoneProps } from "./ScenarioZone";
import { scenarioZoneStates } from "./ScenarioZone.states";

const draw = (props: ScenarioZoneProps, scheme: "light" | "dark" = "light") =>
  render(
    <ThemeProvider scheme={scheme}>
      <ScenarioZone {...props} />
    </ThemeProvider>,
  );

describe("ScenarioZone", () => {
  afterEach(() => jest.restoreAllMocks());

  it("is labelled an illustration, starts closed with its summary, and opens to its inputs", async () => {
    await draw(scenarioZoneStates.closed);
    expect(screen.getByRole("header", { name: "Model a change to your budget" })).toBeOnTheScreen();
    expect(screen.getByText("Illustration, not saved")).toBeOnTheScreen();
    expect(
      screen.getByText("Starts from your savings of £8,200 and essentials of £1,615 a month."),
    ).toBeOnTheScreen();
    expect(screen.queryByText("The inputs go here.")).toBeNull();
    const toggle = screen.getByRole("button", {
      name: "Show what-if: redundancy pay, a spending cut",
    });
    expect(toggle.props.accessibilityState).toMatchObject({ expanded: false });
    await userEvent.setup().press(toggle);
    expect(screen.getByText("The inputs go here.")).toBeOnTheScreen();
    expect(screen.getByText("Starting from your saved budget and accounts.")).toBeOnTheScreen();
    expect(
      screen.getByRole("button", { name: "Hide what-if" }).props.accessibilityState,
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
    const order = (content.props.children as { props?: { testID?: string } }[])
      .flat()
      .map((child) => child?.props?.testID ?? null)
      .filter(Boolean);
    expect(order).toEqual([
      "scenario-zone-result",
      "scenario-zone-reset",
      "zone-footer",
      "scenario-zone-notice",
    ]);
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

  it.each([
    ["light", light],
    ["dark", dark],
  ] as const)("sits on the card surface with the section border in %s", async (scheme, tokens) => {
    await draw(scenarioZoneStates.open, scheme);
    const box = StyleSheet.flatten(screen.getByTestId("scenario-zone").props.style) as ViewStyle;
    expect(box.backgroundColor).toBe(tokens.colors["surface.card"]);
    expect(box.borderColor).toBe(tokens.colors["border.section"]);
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

  it.each(Object.entries(scenarioZoneStates))("%s holds at 200%% text", async (_n, props) => {
    await expectHoldsAtDoubleText(<ScenarioZone {...props} />);
  });
});
