import { fireEvent, render, screen, userEvent } from "@testing-library/react-native";
import { useState } from "react";
import type { ReactElement } from "react";
import { TextInput } from "react-native";
import { memorySectionOpenStore } from "../../device/sectionOpen";
import type { SectionOpenStore } from "../../device/sectionOpen";
import { expectStampLeavesRoom } from "../../testing/stampAtLargeText";
import { viewStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { SectionOpenProvider } from "../../theme/SectionOpenProvider/SectionOpenProvider";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { CollapsibleSection } from "./CollapsibleSection";
import type { CollapsibleSectionProps } from "./CollapsibleSection";
import { collapsibleSectionStates } from "./CollapsibleSection.states";

const HIDDEN = { includeHiddenElements: true } as const;

const draw = (ui: ReactElement, store: SectionOpenStore = memorySectionOpenStore()) =>
  render(
    <ThemeProvider scheme="light">
      <SectionOpenProvider store={store}>{ui}</SectionOpenProvider>
    </ThemeProvider>,
  );

const headerRule = () =>
  viewStyle(screen.getByTestId("collapsible-section-header").props.style).borderBottomWidth;

const toggle = (name: string) => screen.getByRole("button", { name });

/** A section whose open state the screen holds, starting open. */
function Held() {
  const [open, setOpen] = useState(true);
  return (
    <CollapsibleSection
      {...collapsibleSectionStates.closed}
      persistKey="held"
      open={open}
      onOpenChange={setOpen}
    />
  );
}

describe("CollapsibleSection", () => {
  it("its stamp stops growing at large text, so the heading has the room", async () => {
    await expectStampLeavesRoom(
      <CollapsibleSection {...collapsibleSectionStates.closed} />,
      "collapsible-section-tile",
    );
  });

  it("draws the rule under its header unless told not to", async () => {
    const view = await draw(<CollapsibleSection {...collapsibleSectionStates.closed} />);
    expect(headerRule()).toBeGreaterThan(0);
    await view.unmount();
    await draw(<CollapsibleSection {...collapsibleSectionStates.closed} ruled={false} />);
    expect(headerRule()).toBeUndefined();
  });

  it("starts closed: the title is a button, collapsed, with the summary as its hint and no content", async () => {
    await draw(<CollapsibleSection {...collapsibleSectionStates.closed} />);
    const button = toggle("Balance history");
    expect(button.props.accessibilityState).toMatchObject({ expanded: false });
    expect(button.props.accessibilityHint).toBe("4 months recorded");
    // Drawn once, heard once: the line under the title is hidden from screen readers.
    expect(screen.getByTestId("collapsible-section-summary", HIDDEN).props.children).toBe(
      "4 months recorded",
    );
    expect(screen.queryByText("This account's recorded balance each month.")).toBeNull();
    expect(screen.queryByText("The chart and each month's balance.")).toBeNull();
    expect(
      viewStyle(screen.getByTestId("collapsible-section-content", HIDDEN).props.style),
    ).toMatchObject({
      display: "none",
    });
  });

  it("opens on a press: expanded, the description in place of the summary, the content shown", async () => {
    const onOpenChange = jest.fn();
    await draw(
      <CollapsibleSection {...collapsibleSectionStates.closed} onOpenChange={onOpenChange} />,
    );
    const user = userEvent.setup();
    await user.press(toggle("Balance history"));
    const open = toggle("Balance history");
    expect(open.props.accessibilityState).toMatchObject({ expanded: true });
    expect(open.props.accessibilityHint).toBeUndefined();
    expect(screen.getByText("This account's recorded balance each month.")).toBeOnTheScreen();
    expect(screen.queryByTestId("collapsible-section-summary", HIDDEN)).toBeNull();
    expect(screen.getByText("The chart and each month's balance.")).toBeOnTheScreen();
    expect(onOpenChange).toHaveBeenLastCalledWith(true);
    await user.press(open);
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
    expect(screen.queryByText("The chart and each month's balance.")).toBeNull();
  });

  it("with defaultOpen starts open, and closes to its summary", async () => {
    await draw(<CollapsibleSection {...collapsibleSectionStates.open} />);
    expect(toggle("Your plan details").props.accessibilityState).toMatchObject({ expanded: true });
    expect(screen.getByText("The plan form.")).toBeOnTheScreen();
    await userEvent.setup().press(toggle("Your plan details"));
    expect(toggle("Your plan details").props.accessibilityHint).toBe(
      "Retirement age 62. Until age 90. Target £24,000 a year.",
    );
    expect(screen.queryByText("The plan form.")).toBeNull();
  });

  it("a description said elsewhere is drawn while open but skipped by a screen reader", async () => {
    await draw(<CollapsibleSection {...collapsibleSectionStates.open} descriptionSaidElsewhere />);
    const words = collapsibleSectionStates.open.description;
    expect(screen.getByText(words, HIDDEN)).toBeOnTheScreen();
    expect(screen.queryByText(words)).toBeNull();
  });

  it("with no summary, closed shows no line under the title", async () => {
    await draw(<CollapsibleSection {...collapsibleSectionStates.noSummary} />);
    expect(
      toggle("Estimated return from your recorded balances").props.accessibilityHint,
    ).toBeUndefined();
    expect(screen.queryByTestId("collapsible-section-summary", HIDDEN)).toBeNull();
    expect(screen.queryByTestId("collapsible-section-description", HIDDEN)).toBeNull();
  });

  it("remembers a press under its key, so the section mounts again as it was left", async () => {
    const store = memorySectionOpenStore();
    const props: CollapsibleSectionProps = {
      ...collapsibleSectionStates.closed,
      persistKey: "account.balance-history",
    };
    const first = await draw(<CollapsibleSection {...props} />, store);
    await userEvent.setup().press(toggle("Balance history"));
    expect(store.read("account.balance-history")).toBe(true);
    await first.unmount();
    await draw(<CollapsibleSection {...props} />, store);
    expect(toggle("Balance history").props.accessibilityState).toMatchObject({ expanded: true });
  });

  it("a remembered close wins over an open default; without a key nothing is kept", async () => {
    const store = memorySectionOpenStore({ "retirement.plan-details": false });
    const write = jest.spyOn(store, "write");
    await draw(
      <>
        <CollapsibleSection
          {...collapsibleSectionStates.open}
          persistKey="retirement.plan-details"
          testID="kept"
        />
        <CollapsibleSection {...collapsibleSectionStates.closed} testID="plain" />
      </>,
      store,
    );
    expect(toggle("Your plan details").props.accessibilityState).toMatchObject({
      expanded: false,
    });
    await userEvent.setup().press(toggle("Balance history"));
    expect(write).not.toHaveBeenCalled();
  });

  it("held by the screen: `open` wins, and a press still asks the screen and is remembered", async () => {
    const store = memorySectionOpenStore();
    await draw(<Held />, store);
    expect(toggle("Balance history").props.accessibilityState).toMatchObject({ expanded: true });
    await userEvent.setup().press(toggle("Balance history"));
    expect(toggle("Balance history").props.accessibilityState).toMatchObject({ expanded: false });
    // Closed is this section's default, so nothing is left in the map.
    expect(store.read("held")).toBeUndefined();
  });

  it("keeps what was typed while closed", async () => {
    await draw(
      <CollapsibleSection {...collapsibleSectionStates.open}>
        <TextInput testID="typed" accessibilityLabel="Typed" />
      </CollapsibleSection>,
    );
    await fireEvent.changeText(screen.getByTestId("typed"), "62");
    const user = userEvent.setup();
    await user.press(toggle("Your plan details"));
    await user.press(toggle("Your plan details"));
    expect(screen.getByTestId("typed")).toHaveDisplayValue("62");
  });

  it.each(Object.entries(collapsibleSectionStates))("%s holds at 200%% text", async (_n, props) => {
    await expectHoldsAtDoubleText(<CollapsibleSection {...props} />);
  });
});
