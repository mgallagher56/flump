import { dark, light } from "@flump/tokens/native";
import { act, render, renderHook, screen } from "@testing-library/react-native";
import { NotificationFeedbackType, notificationAsync } from "expo-haptics";
import { AccessibilityInfo } from "react-native";
import { OFFLINE_EDITS } from "../../copy/offline";
import { ChangesWaitContext } from "../../device/changesWait";
import { FloatOverPageContext } from "../../device/floatOverPage";
import { useScreenReaderOn } from "../../device/useScreenReaderOn";
import { textStyle, viewStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { Toast, TOAST_MS } from "./Toast";
import { toastStates } from "./Toast.states";

const ui = (message: string | null, scheme: "light" | "dark" = "light") => (
  <ThemeProvider scheme={scheme}>
    <Toast message={message} testID="toast" />
  </ThemeProvider>
);

/** A page whose floating things are drawn nowhere. */
const floatNowhere = () => () => {};

/** A kept change, still waiting to be sent or not. */
const kept = (waiting: boolean) => (
  <ThemeProvider scheme="light">
    <ChangesWaitContext.Provider value={waiting}>
      <Toast message={OFFLINE_EDITS.kept} testID="toast" />
    </ChangesWaitContext.Provider>
  </ThemeProvider>
);

const pass = (ms: number) => act(() => jest.advanceTimersByTimeAsync(ms));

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

  describe("going away by itself", () => {
    beforeEach(async () => {
      jest.useFakeTimers();
      jest.spyOn(AccessibilityInfo, "isScreenReaderEnabled").mockResolvedValue(false);
      // The last answer is kept between messages, so between tests too.
      const reader = await renderHook(() => useScreenReaderOn());
      await reader.unmount();
    });
    afterEach(() => {
      jest.useRealTimers();
      jest.restoreAllMocks();
    });

    it("something done goes after five seconds, without being read out again", async () => {
      await render(ui("Saved"));
      await pass(TOAST_MS - 1);
      expect(screen.getByTestId("toast")).toBeOnTheScreen();
      await pass(1);
      expect(screen.queryByTestId("toast")).toBeNull();
      expect(announce).toHaveBeenCalledTimes(1);
    });

    it("a new message gets its own five seconds", async () => {
      const view = await render(ui("Saved"));
      await pass(TOAST_MS - 1000);
      await view.rerender(ui("Deleted"));
      await pass(TOAST_MS - 1);
      expect(screen.getByText("Deleted")).toBeOnTheScreen();
      await pass(1);
      expect(screen.queryByTestId("toast")).toBeNull();
    });

    it("an earlier message said again gets its five seconds too", async () => {
      const view = await render(ui("Saved"));
      await pass(TOAST_MS);
      await view.rerender(ui("Deleted"));
      await view.rerender(ui("Saved"));
      expect(screen.getByText("Saved")).toBeOnTheScreen();
    });

    it("the same message shows again once it has been cleared", async () => {
      const view = await render(ui("Saved"));
      await pass(TOAST_MS);
      await view.rerender(ui(null));
      await view.rerender(ui("Saved"));
      expect(screen.getByText("Saved")).toBeOnTheScreen();
    });

    it.each([
      ["an edit waiting to be sent", OFFLINE_EDITS.kept],
      ["a long message", "Saved. ".repeat(12)],
    ])("%s stays", async (_name, message) => {
      await render(ui(message));
      await pass(TOAST_MS * 10);
      expect(screen.getByTestId("toast")).toBeOnTheScreen();
    });

    it("an edit waiting to be sent goes five seconds after it is sent, a screen reader on or not", async () => {
      jest.spyOn(AccessibilityInfo, "isScreenReaderEnabled").mockResolvedValue(true);
      const view = await render(kept(true));
      await pass(TOAST_MS * 10);
      await view.rerender(kept(false));
      await pass(TOAST_MS - 1);
      expect(screen.getByTestId("toast")).toBeOnTheScreen();
      await pass(1);
      expect(screen.queryByTestId("toast")).toBeNull();
    });

    it("any other notice stays, whatever has been sent", async () => {
      await render(
        <ThemeProvider scheme="light">
          <ChangesWaitContext.Provider value={false}>
            <Toast message="Changed on the website." tone="notice" testID="toast" />
          </ChangesWaitContext.Provider>
        </ThemeProvider>,
      );
      await pass(TOAST_MS * 10);
      expect(screen.getByTestId("toast")).toBeOnTheScreen();
    });

    it("one the caller keeps on the page stays", async () => {
      await render(
        <ThemeProvider scheme="light">
          <Toast message="Kept" stays testID="toast" />
        </ThemeProvider>,
      );
      await pass(TOAST_MS * 10);
      expect(screen.getByTestId("toast")).toBeOnTheScreen();
    });

    it("stays while a screen reader is on, which may be reading it", async () => {
      jest.spyOn(AccessibilityInfo, "isScreenReaderEnabled").mockResolvedValue(true);
      await render(ui("Saved"));
      await pass(TOAST_MS * 10);
      expect(screen.getByTestId("toast")).toBeOnTheScreen();
    });

    it.each([
      ["one that stays", "Changed on the website.", "notice", 1],
      ["one that floats", "Saved", "done", 0],
    ] as const)(
      "asks to be brought into view only in the page: %s",
      async (_name, message, tone, times) => {
        const onInPage = jest.fn();
        await render(
          <ThemeProvider scheme="light">
            <FloatOverPageContext.Provider value={floatNowhere}>
              <Toast message={message} tone={tone} onInPage={onInPage} testID="toast" />
            </FloatOverPageContext.Provider>
          </ThemeProvider>,
        );
        expect(onInPage).toHaveBeenCalledTimes(times);
      },
    );

    it("asks for nothing once it has gone, though a screen reader is then switched on", async () => {
      const readers: Array<(on: boolean) => void> = [];
      const listen = (_event: string, heard: (on: boolean) => void) => {
        readers.push(heard);
        return { remove: jest.fn() };
      };
      jest.spyOn(AccessibilityInfo, "addEventListener").mockImplementation(listen);
      const onInPage = jest.fn();
      await render(
        <ThemeProvider scheme="light">
          <FloatOverPageContext.Provider value={floatNowhere}>
            <Toast message="Saved" onInPage={onInPage} testID="toast" />
          </FloatOverPageContext.Provider>
        </ThemeProvider>,
      );
      await pass(TOAST_MS);
      expect(readers).toHaveLength(1);
      await act(async () => readers[0]?.(true));
      expect(onInPage).not.toHaveBeenCalled();
    });

    it("tells the caller once when it has gone", async () => {
      const onGone = jest.fn();
      await render(
        <ThemeProvider scheme="light">
          <Toast message="Saved" onGone={onGone} testID="toast" />
        </ThemeProvider>,
      );
      await pass(TOAST_MS - 1);
      expect(onGone).not.toHaveBeenCalled();
      await pass(TOAST_MS);
      expect(onGone).toHaveBeenCalledTimes(1);
    });

    it("waits longer where the phone is set to give more time", async () => {
      jest.spyOn(AccessibilityInfo, "getRecommendedTimeoutMillis").mockResolvedValue(30_000);
      await render(ui("Saved"));
      await pass(29_999);
      expect(screen.getByTestId("toast")).toBeOnTheScreen();
      await pass(1);
      expect(screen.queryByTestId("toast")).toBeNull();
    });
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
