import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { LitCtas, pointerLightAt } from "./LitCtas";

const stubMotion = (reduce: boolean) =>
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: reduce && query.includes("reduce"),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));

const box = { left: 100, top: 50, width: 200, height: 40 };

const moveOver = (element: Element, pointerType: string) =>
  act(() => {
    element.dispatchEvent(
      new PointerEvent("pointermove", { pointerType, clientX: 250, clientY: 60, bubbles: true }),
    );
  });

afterEach(() => vi.unstubAllGlobals());

/** A page: the button, then a band headed by its heading, 1200px down under a 64px header. */
const Page = () => (
  <>
    <header>Header</header>
    <LitCtas href="#start" label="Try your ballpark figures" />
    <section aria-labelledby="start-title" id="start">
      <h2 id="start-title">Start in minutes</h2>
    </section>
  </>
);

/** The element with this id, or a clear failure when there is none. */
function byId(id: string): HTMLElement {
  const found = document.getElementById(id);
  if (!found) {
    throw new Error(`Expected #${id}`);
  }
  return found;
}

/** Renders the page with the band 1200px down and a 64px header, and stubs the scroll. */
function setUp(reduce: boolean) {
  stubMotion(reduce);
  const scrollTo = vi.fn();
  vi.stubGlobal("scrollTo", scrollTo);
  render(<Page />);
  const header = screen.getByText("Header");
  Object.defineProperty(header, "offsetHeight", { configurable: true, value: 64 });
  vi.spyOn(byId("start"), "getBoundingClientRect").mockReturnValue(new DOMRect(0, 1200, 0, 0));
  const link = screen.getByRole("link", { name: "Try your ballpark figures" });
  return { scrollTo, link };
}

describe("pointerLightAt", () => {
  it("puts the light under the pointer and leans up to 2px across and 1.5px down", () => {
    // Pointer at (250, 60) in a box from (100, 50), 200 by 40: 150px and 10px in. Across, 150/200
    // is 0.75, so (0.75 - 0.5) x 4 = 1px; down, 10/40 is 0.25, so (0.25 - 0.5) x 3 = -0.75px.
    expect(pointerLightAt(250, 60, box)).toEqual({ lx: 150, ly: 10, tx: 1, ty: -0.75 });
    // The corners lean the most: (0 - 0.5) x 4 = -2 and (1 - 0.5) x 3 = 1.5.
    expect(pointerLightAt(100, 90, box)).toEqual({ lx: 0, ly: 40, tx: -2, ty: 1.5 });
  });

  it("does not lean in an empty box", () => {
    expect(pointerLightAt(5, 5, { left: 0, top: 0, width: 0, height: 0 })).toMatchObject({
      tx: 0,
      ty: 0,
    });
  });
});

describe("LitCtas", () => {
  it("renders one primary, lit call to action: the interactive preview, and no invite request", () => {
    stubMotion(false);
    render(<LitCtas />);
    const links = screen.getAllByRole("link");
    expect(links).toHaveLength(1);
    const preview = screen.getByRole("link", { name: "Interactive preview" });
    expect(preview.getAttribute("href")).toBe("/preview");
    expect(preview.getAttribute("data-variant")).toBe("primary");
    expect(preview.hasAttribute("data-light")).toBe(true);
    expect(screen.queryByText(/request an invite/i)).toBeNull();
  });

  it("sends the preview link to the section it is given", () => {
    stubMotion(false);
    render(<LitCtas href="/preview#preview-section-pay" />);
    expect(screen.getByRole("link", { name: "Interactive preview" }).getAttribute("href")).toBe(
      "/preview#preview-section-pay",
    );
  });

  it("writes the light under a mouse, once a frame, and settles the lean on leave", () => {
    stubMotion(false);
    const frames: Array<FrameRequestCallback> = [];
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => frames.push(cb));
    render(<LitCtas />);
    const preview = screen.getByRole("link", { name: "Interactive preview" });
    preview.getBoundingClientRect = () => box as DOMRect;
    moveOver(preview, "mouse");
    moveOver(preview, "mouse");
    expect(frames).toHaveLength(1);
    act(() => frames[0]?.(0));
    expect(preview.style.getPropertyValue("--lx")).toBe("150px");
    expect(preview.style.getPropertyValue("--tx")).toBe("1px");
    act(() => {
      preview.dispatchEvent(new PointerEvent("pointerout", { bubbles: true }));
    });
    expect(preview.style.getPropertyValue("--tx")).toBe("0px");
    expect(preview.style.getPropertyValue("--ty")).toBe("0px");
  });

  it("writes nothing for touch, or with reduced motion", () => {
    stubMotion(false);
    const frames: Array<FrameRequestCallback> = [];
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => frames.push(cb));
    const { unmount } = render(<LitCtas />);
    moveOver(screen.getByRole("link", { name: "Interactive preview" }), "touch");
    expect(frames).toHaveLength(0);
    unmount();
    stubMotion(true);
    render(<LitCtas />);
    moveOver(screen.getByRole("link", { name: "Interactive preview" }), "mouse");
    expect(frames).toHaveLength(0);
  });

  describe("a link to a band on the same page", () => {
    it("says what it is given, and keeps the band's address for a page without script", () => {
      const { link } = setUp(false);
      expect(link.getAttribute("href")).toBe("#start");
      expect(link.getAttribute("data-variant")).toBe("primary");
    });

    it("scrolls the band smoothly to just under the header and focuses its heading", () => {
      const { scrollTo, link } = setUp(false);
      const click = new MouseEvent("click", { bubbles: true, cancelable: true, button: 0 });
      act(() => {
        link.dispatchEvent(click);
      });
      // The browser's own jump is replaced: 1200 down, less the 64px header, from the top.
      expect(click.defaultPrevented).toBe(true);
      expect(scrollTo).toHaveBeenCalledWith({ top: 1136, behavior: "smooth" });
      expect(document.activeElement?.id).toBe("start-title");
      expect(document.activeElement?.getAttribute("tabindex")).toBe("-1");
    });

    it("jumps with no smooth scroll under reduced motion", () => {
      const { scrollTo, link } = setUp(true);
      fireEvent.click(link);
      expect(scrollTo).toHaveBeenCalledWith({ top: 1136, behavior: "auto" });
      expect(document.activeElement?.id).toBe("start-title");
    });

    it("leaves a modified click, such as a new tab, to the browser", () => {
      const { scrollTo, link } = setUp(false);
      const click = new MouseEvent("click", {
        bubbles: true,
        cancelable: true,
        button: 0,
        metaKey: true,
      });
      act(() => {
        link.dispatchEvent(click);
      });
      expect(click.defaultPrevented).toBe(false);
      expect(scrollTo).not.toHaveBeenCalled();
    });
  });
});
