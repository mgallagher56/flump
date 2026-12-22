import { dark, light, radii } from "@flump/tokens/native";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { AccessibilityInfo, Alert, Platform } from "react-native";
import type { AlertButton, AlertOptions } from "react-native";
import { viewStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { ConfirmDialog } from "./ConfirmDialog";
import type { ConfirmDialogProps } from "./ConfirmDialog";
import { confirmDialogStates } from "./ConfirmDialog.states";

type AlertCall = [string, string, Array<AlertButton>, AlertOptions];

function setup(overrides: Partial<ConfirmDialogProps> = {}) {
  const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
  const props = {
    ...confirmDialogStates.destructive,
    onConfirm: jest.fn(),
    onCancel: jest.fn(),
    ...overrides,
  };
  const lastCall = () => alert.mock.calls.at(-1) as unknown as AlertCall;
  const press = (text: string) =>
    lastCall()[2]
      .find((b) => b.text === text)
      ?.onPress?.();
  return { alert, props, lastCall, press };
}

afterEach(() => jest.restoreAllMocks());

describe("ConfirmDialog on iOS", () => {
  it("draws nothing of its own: the platform draws the alert", async () => {
    const { props } = setup();
    const view = await render(<ConfirmDialog {...props} />);
    expect(view.toJSON()).toBeNull();
  });

  it("shows the platform alert with the title, consequence, Cancel and the action, in that order", async () => {
    const { alert, props, lastCall } = setup();
    await render(<ConfirmDialog {...props} />);
    expect(alert).toHaveBeenCalledTimes(1);
    const [title, message, buttons, options] = lastCall();
    expect(title).toBe("Delete this account?");
    expect(message).toBe("Its balance and history are removed. This cannot be undone.");
    expect(buttons.map((b) => [b.text, b.style])).toEqual([
      ["Cancel", "cancel"],
      ["Delete account", "destructive"],
    ]);
    expect(options.cancelable).toBe(true);
  });

  it("shows nothing while not visible", async () => {
    const { alert, props } = setup({ visible: false });
    await render(<ConfirmDialog {...props} />);
    expect(alert).not.toHaveBeenCalled();
  });

  it("the action button confirms and only confirms", async () => {
    const { props, press } = setup();
    await render(<ConfirmDialog {...props} />);
    press("Delete account");
    expect(props.onConfirm).toHaveBeenCalledTimes(1);
    expect(props.onCancel).not.toHaveBeenCalled();
  });

  it("Cancel cancels, and a dismiss after it is not a second answer", async () => {
    const { props, press, lastCall } = setup();
    await render(<ConfirmDialog {...props} />);
    press("Cancel");
    lastCall()[3].onDismiss?.();
    expect(props.onCancel).toHaveBeenCalledTimes(1);
    expect(props.onConfirm).not.toHaveBeenCalled();
  });

  it("a dismiss counts as Cancel", async () => {
    const { props, lastCall } = setup();
    await render(<ConfirmDialog {...props} />);
    lastCall()[3].onDismiss?.();
    expect(props.onCancel).toHaveBeenCalledTimes(1);
  });

  it("the default tone gives the action no destructive role", async () => {
    const { props, lastCall } = setup(confirmDialogStates.signOut);
    await render(<ConfirmDialog {...props} />);
    expect(lastCall()[2][1]).toMatchObject({ text: "Sign out", style: "default" });
  });

  it("a re-render while open does not show it again; showing it again after closing does", async () => {
    const { alert, props } = setup();
    const view = await render(<ConfirmDialog {...props} />);
    await view.rerender(<ConfirmDialog {...props} onConfirm={jest.fn()} />);
    expect(alert).toHaveBeenCalledTimes(1);
    await view.rerender(<ConfirmDialog {...props} visible={false} />);
    await view.rerender(<ConfirmDialog {...props} visible />);
    expect(alert).toHaveBeenCalledTimes(2);
  });

  it("calls the latest handlers, not the ones it was opened with", async () => {
    const { props, press } = setup();
    const view = await render(<ConfirmDialog {...props} />);
    const later = jest.fn();
    await view.rerender(<ConfirmDialog {...props} onConfirm={later} />);
    press("Delete account");
    expect(later).toHaveBeenCalledTimes(1);
    expect(props.onConfirm).not.toHaveBeenCalled();
  });
});

const dialog = (props: ConfirmDialogProps, scheme: "light" | "dark" = "light") => (
  <ThemeProvider scheme={scheme}>
    <ConfirmDialog {...props} />
  </ThemeProvider>
);

const fillOf = (testID: string) =>
  viewStyle(screen.getByTestId(testID).props.style).backgroundColor;

describe("ConfirmDialog on Android", () => {
  beforeEach(() => {
    jest.replaceProperty(Platform, "OS", "android");
  });

  it("draws our dialog, not the system's, with the title as its header", async () => {
    const { alert, props } = setup();
    await render(dialog(props));
    expect(alert).not.toHaveBeenCalled();
    expect(screen.getByRole("header", { name: "Delete this account?" })).toBeOnTheScreen();
    expect(
      screen.getByText("Its balance and history are removed. This cannot be undone."),
    ).toBeOnTheScreen();
    const [first, second] = screen.getAllByRole("button");
    expect(first).toHaveAccessibleName("Cancel");
    expect(second).toHaveAccessibleName("Delete account");
  });

  it.each([
    ["light", light],
    ["dark", dark],
  ] as const)("is a rounded card with a red delete in %s", async (scheme, tokens) => {
    const { props } = setup();
    await render(dialog(props, scheme));
    const card = viewStyle(screen.getByTestId("confirm-dialog-card").props.style);
    expect(card.backgroundColor).toBe(tokens.colors["surface.card"]);
    expect(card.borderRadius).toBe(radii.tray);
    const danger = tokens.colors["status.danger.solid"];
    expect(fillOf("confirm-dialog-confirm")).toBe(danger);
    expect(fillOf("confirm-dialog-cancel")).not.toBe(danger);
  });

  it("the default tone is not red", async () => {
    const { props } = setup(confirmDialogStates.signOut);
    await render(dialog(props));
    expect(fillOf("confirm-dialog-confirm")).toBe(light.colors["primary.solid"]);
  });

  it("shows nothing while not visible", async () => {
    const { props } = setup({ visible: false });
    await render(dialog(props));
    expect(screen.queryByTestId("confirm-dialog-card")).toBeNull();
  });

  it("a second tap on the action is not a second answer; showing it again asks afresh", async () => {
    const { props } = setup();
    const view = await render(dialog(props));
    const confirm = screen.getByTestId("confirm-dialog-confirm");
    await act(async () => {
      void fireEvent.press(confirm);
      void fireEvent.press(confirm);
    });
    expect(props.onConfirm).toHaveBeenCalledTimes(1);
    expect(props.onCancel).not.toHaveBeenCalled();
    await view.rerender(dialog({ ...props, visible: false }));
    await view.rerender(dialog(props));
    await fireEvent.press(screen.getByTestId("confirm-dialog-confirm"));
    expect(props.onConfirm).toHaveBeenCalledTimes(2);
  });

  it.each(["confirm-dialog-cancel", "confirm-dialog-scrim"])("a tap on %s cancels", async (id) => {
    const { props } = setup();
    await render(dialog(props));
    await fireEvent.press(screen.getByTestId(id, { includeHiddenElements: true }));
    expect(props.onCancel).toHaveBeenCalledTimes(1);
    expect(props.onConfirm).not.toHaveBeenCalled();
  });

  it("closes on any answer, even when the parent leaves it showing, as the system's alert does", async () => {
    const { props } = setup();
    await render(dialog(props));
    await fireEvent.press(screen.getByTestId("confirm-dialog-cancel"));
    expect(screen.queryByTestId("confirm-dialog-card")).toBeNull();
  });

  it.each([
    ["fades in", false, "fade"],
    ["appears at once when the phone asks for less motion", true, "none"],
  ] as const)("%s", async (_name, reduced, animation) => {
    jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(reduced);
    const { props } = setup();
    await render(dialog(props));
    await act(async () => {});
    expect(screen.getByTestId("confirm-dialog").props.animationType).toBe(animation);
  });

  it("the back button cancels", async () => {
    const { props } = setup();
    await render(dialog(props));
    await fireEvent(screen.getByTestId("confirm-dialog"), "requestClose");
    expect(props.onCancel).toHaveBeenCalledTimes(1);
  });

  it("holds at 200% text", async () => {
    await expectHoldsAtDoubleText(<ConfirmDialog {...confirmDialogStates.destructive} />);
  });
});
