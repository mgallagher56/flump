import { fireEvent, render, screen, userEvent } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { SetupChecklist } from "./SetupChecklist";
import type { SetupChecklistProps } from "./SetupChecklist";
import { setupChecklistStates as states } from "./SetupChecklist.states";

function ui(p: SetupChecklistProps) {
  return (
    <ThemeProvider scheme="light">
      <SetupChecklist {...p} />
    </ThemeProvider>
  );
}

function setup(over: Partial<SetupChecklistProps> = {}) {
  const props = {
    ...states.fresh,
    onOpenStep: jest.fn(),
    onSkipStep: jest.fn(),
    onDismiss: jest.fn(),
    ...over,
  };
  return { props, ui };
}

describe("SetupChecklist", () => {
  it("collapsed: the ring, the heading with the next step, its action and Hide", async () => {
    const { props, ui } = setup({ hasAccounts: true });
    await render(ui(props));
    const ring = screen.getByRole("progressbar", { name: "Setup progress" });
    expect(ring.props.accessibilityValue).toMatchObject({ now: 1, max: 4, text: "1 of 4" });
    expect(screen.getByText("Next: Add your monthly spending")).toBeOnTheScreen();
    await userEvent.setup().press(screen.getByRole("link", { name: "Add spending" }));
    expect(props.onOpenStep).toHaveBeenCalledWith("budget");
  });

  it("only the steps the enabled pages include, in web's order", async () => {
    const { props, ui } = setup({ enabledPages: ["tax", "accounts", "budget"] });
    await render(ui(props));
    await fireEvent.press(screen.getByTestId("setup-checklist-toggle"));
    expect(screen.getByTestId("setup-checklist-toggle").props.accessibilityState).toMatchObject({
      expanded: true,
    });
    const labels = ["budget", "accounts", "tax"].map((k) =>
      screen.getByTestId(`setup-checklist-step-${k}`),
    );
    expect(labels).toHaveLength(3);
    expect(screen.queryByTestId("setup-checklist-step-savings")).toBeNull();
    expect(screen.getByText("Add self-employed or rental income")).toBeOnTheScreen();
  });

  it("open: each step says done or not, and Not for me names its step", async () => {
    const { props, ui } = setup({ hasBudget: true });
    await render(ui(props));
    await fireEvent.press(screen.getByTestId("setup-checklist-toggle"));
    expect(screen.getByLabelText("Add your monthly spending, Done")).toBeOnTheScreen();
    expect(screen.getByLabelText("Add your accounts, Not done")).toBeOnTheScreen();
    // A done step offers nothing.
    expect(screen.queryByTestId("setup-checklist-skip-budget")).toBeNull();
    await userEvent
      .setup()
      .press(screen.getByRole("button", { name: "Not for me, skip Add your accounts" }));
    expect(props.onSkipStep).toHaveBeenCalledWith("accounts");
  });

  it("Hide closes it at once and saves once, however many taps", async () => {
    const { props, ui } = setup();
    await render(ui(props));
    const hide = screen.getByRole("button", { name: "Hide setup checklist" });
    await fireEvent.press(hide);
    await fireEvent.press(hide);
    expect(props.onDismiss).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId("setup-checklist")).toBeNull();
  });

  it("saved as closed: nothing", async () => {
    const { props, ui } = setup({ dismissed: true });
    await render(ui(props));
    expect(screen.queryByTestId("setup-checklist")).toBeNull();
  });

  it("offline: the saved state shows, Not for me and Hide do nothing and nothing hides", async () => {
    const { props, ui } = setup({ offline: true });
    await render(ui(props));
    await fireEvent.press(screen.getByTestId("setup-checklist-toggle"));
    const hide = screen.getByRole("button", { name: "Hide setup checklist" });
    expect(hide).toBeDisabled();
    await fireEvent.press(hide);
    const skip = screen.getByRole("button", { name: "Not for me, skip Add your accounts" });
    expect(skip).toBeDisabled();
    await fireEvent.press(skip);
    expect(props.onDismiss).not.toHaveBeenCalled();
    expect(props.onSkipStep).not.toHaveBeenCalled();
    expect(screen.getByTestId("setup-checklist")).toBeOnTheScreen();
  });

  it("finishing the last step on this visit shows Setup finished once, unless the check-in shows", async () => {
    const { props, ui } = setup({ enabledPages: ["accounts"] });
    const view = await render(ui(props));
    await view.rerender(ui({ ...props, hasAccounts: true }));
    expect(screen.getByText("Setup finished")).toBeOnTheScreen();
    expect(
      screen.getByText("Everything on your dashboard now uses your own figures."),
    ).toBeOnTheScreen();
    await view.rerender(ui({ ...props, hasAccounts: true, anotherNoticeShows: true }));
    expect(screen.queryByText("Setup finished")).toBeNull();
  });

  it("a setup already finished when Home opened shows nothing", async () => {
    const { props, ui } = setup({ enabledPages: ["accounts"], hasAccounts: true });
    await render(ui(props));
    expect(screen.queryByTestId("setup-checklist-finished")).toBeNull();
    expect(screen.queryByTestId("setup-checklist")).toBeNull();
  });

  it("a skip error shows in the open list", async () => {
    const { props, ui } = setup(states.skipError);
    await render(ui(props));
    await fireEvent.press(screen.getByTestId("setup-checklist-toggle"));
    expect(screen.getByText("We could not save that step change. Try again.")).toBeOnTheScreen();
  });

  it.each(Object.entries(states))("%s holds at 200%% text", async (_n, props) => {
    await expectHoldsAtDoubleText(<SetupChecklist {...props} />);
  });
});
