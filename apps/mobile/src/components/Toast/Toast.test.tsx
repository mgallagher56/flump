import { dark, light } from "@flump/tokens/native";
import { render, screen } from "@testing-library/react-native";
import { NotificationFeedbackType, notificationAsync } from "expo-haptics";
import { AccessibilityInfo } from "react-native";
import { OFFLINE_EDITS } from "../../copy/offline";
import { textStyle, viewStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { Toast } from "./Toast";
import { toastStates } from "./Toast.states";

const ui = (message: string | null, scheme: "light" | "dark" = "light") => (
  <ThemeProvider scheme={scheme}>
    <Toast message={message} testID="toast" />
  </ThemeProvider>
);

describe("Toast", () => {
  let announce: jest.SpyInstance;
  beforeEach(() => {
    jest.mocked(notificationAsync).mockClear();
    announce = jest
      .spyOn(AccessibilityInfo, "announceForAccessibility")
      .mockImplementation(() => {});
  });
  afterEach(() => announce.mockRestore());

  it("shows nothing and announces nothing for a null message", async () => {
    await render(ui(null));
    expect(screen.queryByTestId("toast")).toBeNull();
    expect(announce).not.toHaveBeenCalled();
  });

  it("is a polite live region with the message as its words", async () => {
    await render(ui("Saved your October balances."));
    const toast = screen.getByTestId("toast");
    expect(toast.props.accessibilityRole).toBe("summary");
    // Announced, not a live region: Android would otherwise say it twice.
    expect(toast.props.accessibilityLiveRegion).toBeUndefined();
    expect(screen.getByText("Saved your October balances.")).toBeOnTheScreen();
  });

  it("announces each new message once, and not when it clears", async () => {
    const view = await render(ui("Saved your October balances."));
    expect(announce).toHaveBeenCalledWith("Saved your October balances.");
    await view.rerender(ui("Saved your October balances."));
    expect(announce).toHaveBeenCalledTimes(1);
    await view.rerender(ui(null));
    expect(announce).toHaveBeenCalledTimes(1);
    await view.rerender(ui("Saved your November balances."));
    expect(announce).toHaveBeenLastCalledWith("Saved your November balances.");
    expect(announce).toHaveBeenCalledTimes(2);
  });

  it.each([
    ["light", light],
    ["dark", dark],
  ] as const)(
    "is green with ordinary text once something is done, in %s",
    async (scheme, tokens) => {
      await render(ui("Saved.", scheme));
      const box = viewStyle(screen.getByTestId("toast").props.style);
      const text = textStyle(screen.getByText("Saved.").props.style);
      expect(box.backgroundColor).toBe(tokens.colors["status.positive.bg"]);
      expect(box.borderColor).toBe(tokens.colors["status.positive.border"]);
      expect(text.color).toBe(tokens.colors["text.primary"]);
    },
  );

  it("an edit kept until the phone is back online is a notice, not a success", async () => {
    await render(ui(OFFLINE_EDITS.kept));
    const box = viewStyle(screen.getByTestId("toast").props.style);
    expect(box.backgroundColor).toBe(light.colors["status.info.bg"]);
    expect(notificationAsync).not.toHaveBeenCalled();
  });

  it("a notice from the caller is not green and gives no success haptic", async () => {
    await render(
      <ThemeProvider scheme="light">
        <Toast message="This goal was removed somewhere else." tone="notice" testID="toast" />
      </ThemeProvider>,
    );
    const box = viewStyle(screen.getByTestId("toast").props.style);
    expect(box.backgroundColor).toBe(light.colors["status.info.bg"]);
    expect(notificationAsync).not.toHaveBeenCalled();
  });

  it("gives the success haptic once for each new message", async () => {
    const view = await render(ui("Saved."));
    await view.rerender(ui("Saved."));
    expect(notificationAsync).toHaveBeenCalledTimes(1);
    expect(notificationAsync).toHaveBeenCalledWith(NotificationFeedbackType.Success);
    await view.rerender(ui(null));
    expect(notificationAsync).toHaveBeenCalledTimes(1);
  });

  it("saved holds at 200% text", async () => {
    await expectHoldsAtDoubleText(<Toast {...toastStates.saved} />);
  });

  it.each([
    ["light", light],
    ["dark", dark],
  ] as const)(
    "overlay placement adds the overlay shadow in %s while inline stays flat",
    async (scheme, tokens) => {
      await render(
        <ThemeProvider scheme={scheme}>
          <Toast message="Saved" testID="inline-toast" />
          <Toast message="Saved" placement="overlay" testID="overlay-toast" />
        </ThemeProvider>,
      );
      const inlineBox = viewStyle(screen.getByTestId("inline-toast").props.style);
      const overlayBox = viewStyle(screen.getByTestId("overlay-toast").props.style);
      expect(inlineBox.boxShadow).toBeUndefined();
      expect(overlayBox.boxShadow).toBe(tokens.shadows.overlay);
    },
  );

  it("overlay holds at 200% text", async () => {
    await expectHoldsAtDoubleText(<Toast {...toastStates.overlay} />);
  });
});
