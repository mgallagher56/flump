import { act, renderHook } from "@testing-library/react-native";
import { Keyboard } from "react-native";
import type { KeyboardEvent } from "react-native";
import {
  scrollToKeepPress,
  scrollToShowField,
  scrollToShowFrame,
  useKeyboardInset,
  useKeyboardShown,
} from "./keyboardInset";

describe("scrollToKeepPress", () => {
  // A 700 point scroll area from window y 100, scrolled to 400; an 80 point "Saved" toast from 720.
  const base = { overlayTop: 720, viewportTop: 100, viewport: 700, scrollY: 400, margin: 16 };

  it("scrolls a switch pressed under the toast up just above it (Android 200%, 20 Dec 2026)", () => {
    // Pressed at 760: its target 736 to 784 in the window, 1036 to 1084 in the content, plus 16
    // of room is 1100; 620 points show above the toast, so 1100 - 620 = 480.
    expect(scrollToKeepPress({ ...base, touchY: 760 })).toBe(480);
  });

  it("leaves the page where it is when the press is above the toast", () => {
    expect(scrollToKeepPress({ ...base, touchY: 400 })).toBeNull();
  });

  it("never scrolls back up for a press near the top", () => {
    expect(scrollToKeepPress({ ...base, touchY: 110 })).toBeNull();
  });
});

describe("scrollToShowField", () => {
  // A 700 point scroll area with a 330 point keyboard leaves 370 points to see, from scrollY.
  const base = { viewport: 700, inset: 330, margin: 16, scrollY: 0, fieldHeight: 56 };

  it("a field already above the keyboard needs no scroll", () => {
    // 100 + 56 + 16 = 172, inside 0 to 370.
    expect(scrollToShowField({ ...base, fieldY: 100 })).toBeNull();
    // Exactly on the edge: 298 + 56 + 16 = 370.
    expect(scrollToShowField({ ...base, fieldY: 298 })).toBeNull();
  });

  it("a field behind the keyboard scrolls up until its bottom clears it", () => {
    // 299 + 56 + 16 = 371, one over 370: scroll 1.
    expect(scrollToShowField({ ...base, fieldY: 299 })).toBe(1);
    // The 0% date's year box at 1,500: 1,500 + 56 + 16 - 370 = 1,202.
    expect(scrollToShowField({ ...base, fieldY: 1500 })).toBe(1202);
  });

  it("a field scrolled off the top lines up with the top", () => {
    // Scrolled to 500, the field at 200: 200 - 16 = 184.
    expect(scrollToShowField({ ...base, scrollY: 500, fieldY: 200 })).toBe(184);
  });

  it("a field taller than the room left shows its start", () => {
    // 400 high in 370 of room: line up its top, 900 - 16 = 884.
    expect(scrollToShowField({ ...base, fieldY: 900, fieldHeight: 400 })).toBe(884);
  });

  it("with no keyboard the whole viewport counts", () => {
    // 600 + 56 + 16 = 672 inside 700.
    expect(scrollToShowField({ ...base, inset: 0, fieldY: 600 })).toBeNull();
  });

  it("a pinned header over the top of the scroll area is not counted as visible", () => {
    const pinned = { ...base, scrollY: 500, covered: 150 };
    // 600 is inside 500 to 870 but under the header (500 to 650): to just below it, 600 - 16 - 150.
    expect(scrollToShowField({ ...pinned, fieldY: 600 })).toBe(434);
    // Just below the header already: no scroll.
    expect(scrollToShowField({ ...pinned, fieldY: 650 })).toBeNull();
    // Behind the keyboard: the bottom edge is unchanged, 1,500 + 56 + 16 - 370.
    expect(scrollToShowField({ ...pinned, fieldY: 1500 })).toBe(1202);
    // Taller than the 220 left between header and keyboard: its start just below the header.
    expect(scrollToShowField({ ...pinned, fieldY: 900, fieldHeight: 300 })).toBe(734);
  });
});

describe("scrollToShowFrame", () => {
  // An iPhone SE: a 700 point scroll area with a 357 point keyboard leaves 343 points to see.
  const se = { viewport: 700, inset: 357, margin: 16, scrollY: 0 };
  // Send feedback's message down to Send: from 1,000, 400 high (the failed alert showing), the
  // message box 100 down in it, 116 high. 400 + 16 = 416 does not fit in 343.
  const tooTall = { ...se, frameY: 1000, frameHeight: 400, fieldY: 1100, fieldHeight: 116 };

  it("a frame that fits shows whole, keepEnd or not", () => {
    const fits = { ...se, frameY: 1000, frameHeight: 300, fieldY: 1040, fieldHeight: 116 };
    // 1,000 + 300 + 16 - 343 = 973.
    expect(scrollToShowFrame(fits)).toBe(973);
    expect(scrollToShowFrame({ ...fits, keepEnd: true })).toBe(973);
  });

  it("too tall, without keepEnd: the box alone, as before (every FormField)", () => {
    // 1,100 + 116 + 16 - 343 = 889: the frame's end, at 1,416, stays behind the keyboard.
    expect(scrollToShowFrame(tooTall)).toBe(889);
  });

  it("too tall, with keepEnd: the frame's end just above the keyboard, the box still in view", () => {
    // 1,000 + 400 + 16 - 343 = 1,073: 1,073 to 1,416 shows the box (1,100 to 1,216) and Send.
    expect(scrollToShowFrame({ ...tooTall, keepEnd: true })).toBe(1073);
    // Already there: no scroll.
    expect(scrollToShowFrame({ ...tooTall, keepEnd: true, scrollY: 1073 })).toBeNull();
  });

  it("too tall, with keepEnd, when the box and the end cannot both show: the box's top wins", () => {
    // The box 40 down: its end-aligned 1,073 would put its top (1,040) off the top. 1,040 - 16.
    expect(scrollToShowFrame({ ...tooTall, keepEnd: true, fieldY: 1040 })).toBe(1024);
    // Under a 50 point pinned header: 1,040 - 16 - 50 = 974.
    expect(scrollToShowFrame({ ...tooTall, keepEnd: true, fieldY: 1040, covered: 50 })).toBe(974);
  });

  it("with keepEnd, a box taller than the room itself shows its start", () => {
    // 340 + 16 > 343: the box's top, 1,050 - 16 = 1,034.
    expect(scrollToShowFrame({ ...tooTall, keepEnd: true, fieldY: 1050, fieldHeight: 340 })).toBe(
      1034,
    );
  });
});

describe("useKeyboardInset", () => {
  it("is the keyboard's height while open and 0 once it closes", async () => {
    const listeners = new Map<string, (e: KeyboardEvent) => void>();
    jest.spyOn(Keyboard, "addListener").mockImplementation((name, fn) => {
      listeners.set(name, fn as (e: KeyboardEvent) => void);
      return { remove: jest.fn() };
    });
    const { result } = await renderHook(() => useKeyboardInset());
    expect(result.current).toBe(0);
    const show = listeners.get("keyboardWillShow") ?? listeners.get("keyboardDidShow");
    const hide = listeners.get("keyboardWillHide") ?? listeners.get("keyboardDidHide");
    await act(async () =>
      show?.({ endCoordinates: { height: 336, screenX: 0, screenY: 500, width: 400 } } as never),
    );
    expect(result.current).toBe(336);
    await act(async () => hide?.({} as never));
    expect(result.current).toBe(0);
  });
});

/** A keyboard event of this height, as iOS sends it. */
const keyboardEvent = (height: number): KeyboardEvent => ({
  duration: 0,
  easing: "keyboard",
  endCoordinates: { height, screenX: 0, screenY: 800 - height, width: 400 },
  startCoordinates: { height: 0, screenX: 0, screenY: 800, width: 400 },
  isEventFromThisApp: true,
});

/** Holds the keyboard listeners a hook adds, to show and hide the keyboard by hand. */
function listen() {
  const listeners = new Map<string, (e: KeyboardEvent) => void>();
  const remove = jest.fn();
  jest.spyOn(Keyboard, "addListener").mockImplementation((name, fn) => {
    listeners.set(name, fn);
    return { remove };
  });
  const show = () => listeners.get("keyboardWillShow") ?? listeners.get("keyboardDidShow");
  const hide = () => listeners.get("keyboardWillHide") ?? listeners.get("keyboardDidHide");
  return { show, hide, remove };
}

describe("useKeyboardShown", () => {
  afterEach(() => jest.restoreAllMocks());

  it("is true while the keyboard is open, of any height, and false once it closes", async () => {
    const { show, hide } = listen();
    jest.spyOn(Keyboard, "isVisible").mockReturnValue(false);
    const { result } = await renderHook(() => useKeyboardShown());
    expect(result.current).toBe(false);
    // A floating keyboard: open, with no height.
    await act(async () => show()?.(keyboardEvent(0)));
    expect(result.current).toBe(true);
    await act(async () => hide()?.(keyboardEvent(0)));
    expect(result.current).toBe(false);
  });

  it("starts true when the keyboard is already open, and stops listening on unmount", async () => {
    const { remove } = listen();
    jest.spyOn(Keyboard, "isVisible").mockReturnValue(true);
    const { result, unmount } = await renderHook(() => useKeyboardShown());
    expect(result.current).toBe(true);
    await act(async () => unmount());
    expect(remove).toHaveBeenCalledTimes(2);
  });
});
