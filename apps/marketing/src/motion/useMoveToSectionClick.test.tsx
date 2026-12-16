import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { LitCtas } from "../components/LitCtas/LitCtas";
import { useMoveToSectionClick } from "./useMoveToSectionClick";

const stubMotion = (reduce: boolean) =>
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: reduce && query.includes("reduce"),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));

afterEach(() => vi.unstubAllGlobals());

/** A page: the button, then a band headed by its heading, 1200px down under a 64px header. */
const Page = () => (
  <>
    <header>Header</header>
    <LitCtas href="#start" label="Try your ballpark figures" onClick={useMoveToSectionClick()} />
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

describe("useMoveToSectionClick", () => {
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
