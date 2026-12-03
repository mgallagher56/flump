import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import type { Mock } from "vite-plus/test";
import {
  KEYBOARD_INSET_VAR,
  KEYBOARD_OPEN_ATTR,
  measureKeyboard,
  useVisualViewportInset,
  VISUAL_VIEWPORT_HEIGHT_VAR,
} from "./useVisualViewportInset";

/** A stand-in for `window.visualViewport`: jsdom has none. */
class FakeViewport extends EventTarget {
  height = 812;
  offsetTop = 0;
}

const root = document.documentElement;
const read = (name: string) => root.style.getPropertyValue(name);

describe("measureKeyboard", () => {
  it("is zero with no keyboard", () => {
    // 812 tall page, 812 visible, not panned: nothing covered.
    expect(measureKeyboard(812, { height: 812, offsetTop: 0 })).toEqual({ height: 812, inset: 0 });
  });

  it("is the part of the page under the keyboard", () => {
    // A 336px keyboard leaves 476 visible: 812 - 476 - 0 = 336.
    expect(measureKeyboard(812, { height: 476, offsetTop: 0 })).toEqual({
      height: 476,
      inset: 336,
    });
  });

  it("counts a page the browser has panned up", () => {
    // Panned 120px: the visible part ends at 120 + 476 = 596, so 812 - 596 = 216 is covered.
    expect(measureKeyboard(812, { height: 476, offsetTop: 120 })).toEqual({
      height: 476,
      inset: 216,
    });
  });

  it("ignores pinch zoom, which shrinks the visual viewport without a keyboard", () => {
    // Zoomed to 2x: 406 of the 812 visible, but nothing covers the page, so 0 and the full 812.
    expect(measureKeyboard(812, { height: 406, offsetTop: 200, scale: 2 })).toEqual({
      height: 812,
      inset: 0,
    });
  });

  it("never goes below zero", () => {
    // Rounding or a toolbar can make the visible part a pixel taller than the page.
    expect(measureKeyboard(812, { height: 813, offsetTop: 0 }).inset).toBe(0);
  });
});

describe("useVisualViewportInset", () => {
  let viewport: FakeViewport;

  beforeEach(() => {
    viewport = new FakeViewport();
    vi.stubGlobal("visualViewport", viewport);
    vi.spyOn(window, "innerHeight", "get").mockReturnValue(812);
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => {
      cb(0);
      return 1;
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("sets nothing while closed", () => {
    renderHook(() => useVisualViewportInset(false));
    expect(read(KEYBOARD_INSET_VAR)).toBe("");
  });

  it("publishes the visible height and the keyboard inset while open, and follows the keyboard", () => {
    const { unmount } = renderHook(() => useVisualViewportInset(true));
    expect(read(VISUAL_VIEWPORT_HEIGHT_VAR)).toBe("812px");
    expect(read(KEYBOARD_INSET_VAR)).toBe("0px");

    // The keyboard opens: 812 - 476 = 336 covered.
    act(() => {
      viewport.height = 476;
      viewport.dispatchEvent(new Event("resize"));
    });
    expect(read(VISUAL_VIEWPORT_HEIGHT_VAR)).toBe("476px");
    expect(read(KEYBOARD_INSET_VAR)).toBe("336px");

    unmount();
    expect(read(VISUAL_VIEWPORT_HEIGHT_VAR)).toBe("");
    expect(read(KEYBOARD_INSET_VAR)).toBe("");
  });

  it("marks the page while the keyboard is open, so a sheet can scroll as one piece", () => {
    // Frame id 0, so each resize schedules a fresh write (the shared stub returns 1 after running it).
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => {
      cb(0);
      return 0;
    });
    const { unmount } = renderHook(() => useVisualViewportInset(true));
    expect(root.hasAttribute(KEYBOARD_OPEN_ATTR)).toBe(false);
    act(() => {
      viewport.height = 476;
      viewport.dispatchEvent(new Event("resize"));
    });
    expect(root.hasAttribute(KEYBOARD_OPEN_ATTR)).toBe(true);
    act(() => {
      viewport.height = 812;
      viewport.dispatchEvent(new Event("resize"));
    });
    expect(root.hasAttribute(KEYBOARD_OPEN_ATTR)).toBe(false);
    act(() => {
      viewport.height = 476;
      viewport.dispatchEvent(new Event("resize"));
    });
    unmount();
    expect(root.hasAttribute(KEYBOARD_OPEN_ATTR)).toBe(false);
  });

  describe("bringing the focused field into view", () => {
    // Frames queue here and run only when flushed, so a test can tell "now" from "next frame".
    let frames: Map<number, FrameRequestCallback>;
    let nextId: number;
    const flush = () => {
      const queued = [...frames.values()];
      frames.clear();
      for (const cb of queued) {
        cb(0);
      }
    };
    let dialog: HTMLElement;
    let input: HTMLInputElement;
    let scroll: Mock<Element["scrollIntoView"]>;

    beforeEach(() => {
      frames = new Map();
      nextId = 1;
      vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => {
        const id = nextId++;
        frames.set(id, cb);
        return id;
      });
      vi.spyOn(window, "cancelAnimationFrame").mockImplementation((id) => {
        frames.delete(id);
      });
      dialog = document.createElement("div");
      dialog.setAttribute("role", "dialog");
      input = document.createElement("input");
      dialog.appendChild(input);
      document.body.appendChild(dialog);
      scroll = vi.fn<Element["scrollIntoView"]>();
      input.scrollIntoView = scroll;
      input.focus();
    });

    afterEach(() => dialog.remove());

    const openKeyboard = () => {
      viewport.height = 476;
      viewport.dispatchEvent(new Event("resize"));
      flush(); // the measuring frame: the sheet gets its new height
    };

    it("scrolls the field in on the frame after the sheet takes its new height, not before", () => {
      const { unmount } = renderHook(() => useVisualViewportInset(true));
      act(openKeyboard);
      expect(scroll).not.toHaveBeenCalled();
      act(flush);
      expect(scroll).toHaveBeenCalledTimes(1);
      expect(scroll).toHaveBeenCalledWith({ block: "nearest" });
      unmount();
    });

    it("leaves the field alone when focus has moved on by then", () => {
      const other = document.createElement("input");
      dialog.appendChild(other);
      const { unmount } = renderHook(() => useVisualViewportInset(true));
      act(openKeyboard);
      other.focus();
      act(flush);
      expect(scroll).not.toHaveBeenCalled();
      unmount();
    });

    it("cancels the scroll when the modal closes first", () => {
      const { unmount } = renderHook(() => useVisualViewportInset(true));
      act(openKeyboard);
      unmount();
      act(flush);
      expect(scroll).not.toHaveBeenCalled();
    });
  });

  it("leaves a focused field outside any dialog where it is", () => {
    const input = document.createElement("input");
    document.body.appendChild(input);
    const scroll = vi.fn();
    input.scrollIntoView = scroll;
    input.focus();
    const { unmount } = renderHook(() => useVisualViewportInset(true));
    act(() => {
      viewport.height = 476;
      viewport.dispatchEvent(new Event("resize"));
    });
    expect(scroll).not.toHaveBeenCalled();
    unmount();
    input.remove();
  });

  it("measures against innerHeight, not the small viewport iOS reports as clientHeight", () => {
    // iOS with toolbars collapsed: layout viewport 812, clientHeight still the small 740.
    vi.spyOn(root, "clientHeight", "get").mockReturnValue(740);
    const { unmount } = renderHook(() => useVisualViewportInset(true));
    act(() => {
      viewport.height = 476;
      viewport.dispatchEvent(new Event("resize"));
    });
    // 812 - 476 = 336, where clientHeight would give 740 - 476 = 264, 72px short.
    expect(read(KEYBOARD_INSET_VAR)).toBe("336px");
    unmount();
  });

  it("does not rewrite the variables when nothing changed", () => {
    const setProperty = vi.spyOn(root.style, "setProperty");
    const { unmount } = renderHook(() => useVisualViewportInset(true));
    const writes = setProperty.mock.calls.length;
    act(() => {
      viewport.dispatchEvent(new Event("scroll"));
      viewport.dispatchEvent(new Event("scroll"));
    });
    expect(setProperty.mock.calls.length).toBe(writes);
    unmount();
  });

  it("keeps the variables until the last of two open modals closes", () => {
    const first = renderHook(() => useVisualViewportInset(true));
    const second = renderHook(() => useVisualViewportInset(true));
    first.unmount();
    expect(read(KEYBOARD_INSET_VAR)).toBe("0px");
    second.unmount();
    expect(read(KEYBOARD_INSET_VAR)).toBe("");
  });

  it("follows the page panning under the keyboard", () => {
    const { unmount } = renderHook(() => useVisualViewportInset(true));
    // Panned 120px with 476 visible: 812 - (120 + 476) = 216 covered.
    act(() => {
      viewport.height = 476;
      viewport.offsetTop = 120;
      viewport.dispatchEvent(new Event("scroll"));
    });
    expect(read(KEYBOARD_INSET_VAR)).toBe("216px");
    unmount();
  });

  it("stops listening once closed", () => {
    const { unmount } = renderHook(() => useVisualViewportInset(true));
    unmount();
    act(() => {
      viewport.height = 476;
      viewport.dispatchEvent(new Event("resize"));
      viewport.dispatchEvent(new Event("scroll"));
    });
    expect(read(KEYBOARD_INSET_VAR)).toBe("");
  });

  it("stops listening once the second of two modals closes", () => {
    const first = renderHook(() => useVisualViewportInset(true));
    const second = renderHook(() => useVisualViewportInset(true));
    second.unmount();
    first.unmount();
    act(() => {
      viewport.height = 476;
      viewport.dispatchEvent(new Event("resize"));
    });
    expect(read(KEYBOARD_INSET_VAR)).toBe("");
  });

  it("removes the variables when the modal closes without unmounting", () => {
    const { rerender, unmount } = renderHook(({ open }) => useVisualViewportInset(open), {
      initialProps: { open: true },
    });
    expect(read(KEYBOARD_INSET_VAR)).toBe("0px");
    rerender({ open: false });
    expect(read(KEYBOARD_INSET_VAR)).toBe("");
    unmount();
  });

  it("asks for one frame per burst of events and cancels it on close", () => {
    vi.mocked(window.requestAnimationFrame).mockImplementation(() => 7);
    const cancel = vi.spyOn(window, "cancelAnimationFrame");
    const { unmount } = renderHook(() => useVisualViewportInset(true));
    act(() => {
      viewport.dispatchEvent(new Event("resize"));
      viewport.dispatchEvent(new Event("scroll"));
    });
    expect(window.requestAnimationFrame).toHaveBeenCalledTimes(1);
    unmount();
    expect(cancel).toHaveBeenCalledWith(7);
  });
});
