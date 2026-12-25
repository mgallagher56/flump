import { materialGradients } from "@flump/tokens";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { scrollItemIntoView, updateOverflowCue } from "../../hooks/scrollStrip";
import { domAs } from "../../testing";
import { fakeAnimations } from "../../testing/fakeAnimations";
import { hasFocusableContent, SegmentedTabs, Tabs } from "./Tabs";
import { tabsList, tabTrigger } from "./Tabs.styles";

const SELECTED = '[role="tab"][data-state="active"]';
const rect = (left: number, right: number) => new DOMRect(left, 0, right - left, 0);

/** What each tab's aria-controls says, in order. */
const controls = () => screen.getAllByRole("tab").map((tab) => tab.getAttribute("aria-controls"));

describe("Tabs Primitive", () => {
  const items = [
    { value: "avalanche", label: "Avalanche" },
    { value: "snowball", label: "Snowball" },
    { value: "minimum", label: "Minimum only" },
  ];

  it("renders tab triggers and handles selection", () => {
    const handleSelect = vi.fn();
    render(<Tabs items={items} value="avalanche" onValueChange={handleSelect} />);

    const snowballBtn = screen.getByRole("tab", { name: "Snowball" });
    expect(snowballBtn).toBeDefined();
    fireEvent.keyDown(snowballBtn, { key: "Enter", code: "Enter" });
    expect(handleSelect).toHaveBeenCalledWith("snowball");
  });

  it("marks a tab only when a press focuses it, and clears the mark on a key or blur", () => {
    render(<Tabs items={items} value="avalanche" onValueChange={() => {}} />);
    const tab = screen.getByRole("tab", { name: "Snowball" });
    fireEvent.pointerDown(tab);
    fireEvent.focus(tab);
    expect(tab.hasAttribute("data-pointer-focus")).toBe(true);
    fireEvent.keyDown(tab, { key: "ArrowRight" });
    expect(tab.hasAttribute("data-pointer-focus")).toBe(false);
    fireEvent.pointerDown(tab);
    fireEvent.focus(tab);
    fireEvent.blur(tab);
    expect(tab.hasAttribute("data-pointer-focus")).toBe(false);
  });

  it("keeps the keyboard ring when a press did not focus the tab (Safari, ctrl-click)", async () => {
    render(<Tabs items={items} value="avalanche" onValueChange={() => {}} />);
    const tab = screen.getByRole("tab", { name: "Snowball" });
    fireEvent.pointerDown(tab);
    expect(tab.hasAttribute("data-pointer-focus")).toBe(false);
    fireEvent.pointerUp(tab);
    await new Promise((resolve) => {
      setTimeout(resolve, 0);
    });
    // Later keyboard focus lands on the tab: no mark, so the ring shows.
    fireEvent.focus(tab);
    expect(tab.hasAttribute("data-pointer-focus")).toBe(false);
  });

  it("wraps the list in a scroller that cannot widen its parent", () => {
    render(<Tabs items={items} value="avalanche" onValueChange={() => {}} />);
    const scroller = domAs(screen.getByRole("tablist").parentElement, HTMLElement);
    expect(scroller.hasAttribute("data-tabs-scroller")).toBe(true);
    expect(scroller.className).toContain("ov-x_auto");
    expect(scroller.className).toContain("contain_inline-size");
    expect(scroller.className).toContain("max-w_100%");
  });

  it("scrolls the selected tab into view sideways only", () => {
    const scroller = document.createElement("div");
    scroller.innerHTML =
      '<button role="tab" data-state="inactive"></button><button role="tab" data-state="active"></button>';
    const active = domAs(scroller.lastElementChild, HTMLElement);
    scroller.getBoundingClientRect = () => rect(0, 300);
    active.getBoundingClientRect = () => rect(280, 400);
    scrollItemIntoView(scroller, SELECTED);
    expect(scroller.scrollLeft).toBe(100);
    scroller.scrollLeft = 200;
    active.getBoundingClientRect = () => rect(-50, 70);
    scrollItemIntoView(scroller, SELECTED);
    expect(scroller.scrollLeft).toBe(150);
    // Already visible: no change.
    active.getBoundingClientRect = () => rect(10, 120);
    scrollItemIntoView(scroller, SELECTED);
    expect(scroller.scrollLeft).toBe(150);
    expect(() => scrollItemIntoView(null, SELECTED)).not.toThrow();
  });

  it("marks the edges that hide tabs, and neither when the list fits", () => {
    const scroller = document.createElement("div");
    const size = (scrollWidth: number, clientWidth: number, scrollLeft: number) => {
      Object.defineProperty(scroller, "scrollWidth", { value: scrollWidth, configurable: true });
      Object.defineProperty(scroller, "clientWidth", { value: clientWidth, configurable: true });
      scroller.scrollLeft = scrollLeft;
      updateOverflowCue(scroller);
    };
    size(300, 300, 0);
    expect(scroller.hasAttribute("data-overflow-start")).toBe(false);
    expect(scroller.hasAttribute("data-overflow-end")).toBe(false);
    size(500, 300, 0);
    expect(scroller.hasAttribute("data-overflow-start")).toBe(false);
    expect(scroller.hasAttribute("data-overflow-end")).toBe(true);
    size(500, 300, 100);
    expect(scroller.hasAttribute("data-overflow-start")).toBe(true);
    expect(scroller.hasAttribute("data-overflow-end")).toBe(true);
    size(500, 300, 200);
    expect(scroller.hasAttribute("data-overflow-start")).toBe(true);
    expect(scroller.hasAttribute("data-overflow-end")).toBe(false);
    expect(() => updateOverflowCue(null)).not.toThrow();
  });

  it("keeps every panel mounted and hides the inactive ones", () => {
    render(
      <Tabs
        items={items}
        panels={{ avalanche: <p>First panel</p>, snowball: <p>Second panel</p> }}
        value="snowball"
        onValueChange={vi.fn()}
      />,
    );
    expect(screen.getByText("Second panel")).toBeDefined();
    expect(screen.queryByRole("tabpanel", { hidden: false })?.textContent).toBe("Second panel");
    expect(screen.getByText("First panel", { ignore: "" }).closest("[hidden]")).not.toBeNull();
    const tab = screen.getByRole("tab", { name: "Snowball" });
    expect(document.getElementById(tab.getAttribute("aria-controls") ?? "")).not.toBeNull();
  });

  it("names the tab list with aria-label", () => {
    render(<Tabs aria-label="Sections" items={items} value="avalanche" onValueChange={vi.fn()} />);
    expect(screen.getByRole("tablist", { name: "Sections" })).toBeDefined();
  });

  it("does not emit a dangling aria-controls when no panels are given", () => {
    render(<Tabs items={items} value="avalanche" onValueChange={vi.fn()} />);
    for (const tab of screen.getAllByRole("tab")) {
      expect(tab.hasAttribute("aria-controls")).toBe(false);
    }
  });

  it("links the active tab to a real panel via the panels prop", () => {
    render(
      <Tabs
        items={items}
        value="snowball"
        onValueChange={vi.fn()}
        panels={{ avalanche: "A", snowball: "S", minimum: "M" }}
      />,
    );
    const tab = screen.getByRole("tab", { name: "Snowball" });
    const panel = screen.getByRole("tabpanel");
    expect(tab.getAttribute("aria-controls")).toBe(panel.id);
    expect(panel.getAttribute("aria-labelledby")).toBe(tab.id);
    expect(panel.textContent).toBe("S");
    // Radix keeps inactive panels in the DOM (hidden, empty), so aria-controls still resolves.
    const inactive = screen.getByRole("tab", { name: "Minimum only" });
    const target = document.getElementById(inactive.getAttribute("aria-controls") ?? "");
    expect(target?.hasAttribute("hidden")).toBe(true);
  });

  it("supports Tabs.Panel children and keepMounted", () => {
    render(
      <Tabs items={items} value="avalanche" onValueChange={vi.fn()}>
        <Tabs.Panel value="avalanche">First</Tabs.Panel>
        <Tabs.Panel value="snowball" keepMounted>
          Second
        </Tabs.Panel>
      </Tabs>,
    );
    expect(screen.getByText("First")).toBeDefined();
    const hidden = screen.getByText("Second", { selector: "[role=tabpanel]" });
    expect(hidden.getAttribute("data-state")).toBe("inactive");
    expect(screen.getByRole("tab", { name: "Snowball" }).getAttribute("aria-controls")).toBe(
      hidden.id,
    );
  });

  it("selects on arrow focus by default (automatic activation)", async () => {
    const onValueChange = vi.fn();
    render(<Tabs items={items} value="avalanche" onValueChange={onValueChange} />);
    const first = screen.getByRole("tab", { name: "Avalanche" });
    first.focus();
    fireEvent.keyDown(first, { key: "ArrowRight" });
    await waitFor(() => expect(onValueChange).toHaveBeenCalledWith("snowball"));
  });

  it("only moves focus on arrow keys with activationMode manual", async () => {
    const onValueChange = vi.fn();
    render(
      <Tabs
        activationMode="manual"
        items={items}
        value="avalanche"
        onValueChange={onValueChange}
      />,
    );
    const first = screen.getByRole("tab", { name: "Avalanche" });
    first.focus();
    fireEvent.keyDown(first, { key: "ArrowRight" });
    // Focus moves (Radix does it on a timer), selection does not.
    await waitFor(() =>
      expect(screen.getByRole("tab", { name: "Snowball" })).toBe(document.activeElement),
    );
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it("keeps SegmentedTabs as a deprecated alias of Tabs", () => {
    expect(SegmentedTabs).toBe(Tabs);
    expect(SegmentedTabs.Panel).toBe(Tabs.Panel);
  });

  it("applies the size variant to the list and triggers", () => {
    const { rerender } = render(
      <Tabs items={items} size="sm" value="avalanche" onValueChange={vi.fn()} />,
    );
    const smClass = screen.getByRole("tab", { name: "Avalanche" }).className;
    rerender(<Tabs items={items} value="avalanche" onValueChange={vi.fn()} />);
    expect(screen.getByRole("tab", { name: "Avalanche" }).className).not.toBe(smClass);
  });

  it("gives triggers a 44px touch height and wraps the row into a grid below 400px", () => {
    // Two tabs: three share one row (the ItemCounts story measures them).
    const two = items.slice(0, 2);
    render(<Tabs items={two} size="sm" value="avalanche" onValueChange={vi.fn()} />);
    const trigger = screen.getByRole("tab", { name: "Avalanche" }).className;
    // P05: 44px (the `touch` size) on coarse pointers, for both sizes.
    expect(trigger).toContain("[@media_(pointer:_coarse)]:min-h_touch");
    // P06, P07: below 400px the labels wrap inside equal grid cells instead of scrolling.
    expect(trigger).toContain("[@media_screen_and_(max-width:_399.98px)]:white-space_normal");
    const list = screen.getByRole("tablist").className;
    expect(list).toContain("[@media_screen_and_(max-width:_399.98px)]:d_grid");
    expect(list).toContain("[@media_screen_and_(max-width:_399.98px)]:w_100%");
    // Two equal columns, so two tabs sit side by side even at 320px (never one a row).
    expect(list).toContain(
      "[@media_screen_and_(max-width:_399.98px)]:grid-tc_repeat(2,_minmax(0,_1fr))",
    );
    expect(list).not.toContain("auto-fit");
  });

  it("warns in development when given more than four items", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const five = ["a", "b", "c", "d", "e"].map((v) => ({ value: v, label: v.toUpperCase() }));
    render(<Tabs items={five} value="a" onValueChange={vi.fn()} />);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("at most 4"));
    warn.mockClear();
    render(<Tabs items={five.slice(0, 4)} value="a" onValueChange={vi.fn()} />);
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });
  describe("panel tab stop (ARIA APG)", () => {
    const two = [
      { value: "a", label: "Controls" },
      { value: "b", label: "Text" },
    ];

    it("takes a panel with a button out of the tab order", async () => {
      render(
        <Tabs items={two} value="a" onValueChange={vi.fn()}>
          <Tabs.Panel value="a">
            <button type="button">Save</button>
          </Tabs.Panel>
        </Tabs>,
      );
      const panel = screen.getByRole("tabpanel", { name: "Controls" });
      await waitFor(() => expect(panel.hasAttribute("tabindex")).toBe(false));
      expect(panel.tabIndex).toBe(-1);
    });

    it("keeps a panel of plain text as a tab stop (tabIndex 0)", async () => {
      render(
        <Tabs items={two} value="b" onValueChange={vi.fn()}>
          <Tabs.Panel value="b">
            <p>Nothing to press here.</p>
          </Tabs.Panel>
        </Tabs>,
      );
      const panel = screen.getByRole("tabpanel", { name: "Text" });
      await new Promise((resolve) => {
        setTimeout(resolve, 0);
      });
      expect(panel.getAttribute("tabindex")).toBe("0");
    });

    it("schedules no update for a change that leaves the panel's tab stop as it was", async () => {
      // React reports a state update made outside act: a mutation that leaves the panel holding
      // something focusable must not set state at all.
      const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
      try {
        render(
          <Tabs items={two} value="a" onValueChange={vi.fn()}>
            <Tabs.Panel value="a">
              <button type="button">Save</button>
            </Tabs.Panel>
          </Tabs>,
        );
        const panel = screen.getByRole("tabpanel", { name: "Controls" });
        panel.append(document.createElement("button"));
        await new Promise((resolve) => {
          setTimeout(resolve, 0);
        });
        expect(error).not.toHaveBeenCalled();
        expect(panel.hasAttribute("tabindex")).toBe(false);
      } finally {
        error.mockRestore();
      }
    });

    it("re-checks when the panel content changes", async () => {
      const { rerender } = render(
        <Tabs items={two} value="a" onValueChange={vi.fn()} panels={{ a: <p>Loading</p> }} />,
      );
      const panel = screen.getByRole("tabpanel", { name: "Controls" });
      expect(panel.getAttribute("tabindex")).toBe("0");
      rerender(
        <Tabs
          items={two}
          value="a"
          onValueChange={vi.fn()}
          panels={{ a: <a href="#next">Next step</a> }}
        />,
      );
      await waitFor(() => expect(panel.hasAttribute("tabindex")).toBe(false));
      rerender(<Tabs items={two} value="a" onValueChange={vi.fn()} panels={{ a: <p>Done</p> }} />);
      await waitFor(() => expect(panel.getAttribute("tabindex")).toBe("0"));
    });

    it("hasFocusableContent ignores disabled, hidden-input and negative-tabindex elements", () => {
      const host = document.createElement("div");
      host.innerHTML =
        '<button disabled>x</button><input type="hidden"><span tabindex="-1">y</span><a>no href</a>';
      expect(hasFocusableContent(host)).toBe(false);
      host.innerHTML += '<span tabindex="0">z</span>';
      expect(hasFocusableContent(host)).toBe(true);
      expect(hasFocusableContent(null)).toBe(false);
    });
  });
});

describe("Tabs edges and panels", () => {
  const two = [
    { value: "a", label: "Controls" },
    { value: "b", label: "Text" },
  ];

  it("allows a pixel of rounding at either end before showing an overflow cue", () => {
    const scroller = document.createElement("div");
    Object.defineProperty(scroller, "scrollWidth", { value: 310, configurable: true });
    Object.defineProperty(scroller, "clientWidth", { value: 300, configurable: true });
    // 310 - 300 = 10 to scroll. At 1 the start is within a pixel, at 9 the end is.
    scroller.scrollLeft = 1;
    updateOverflowCue(scroller);
    expect(scroller.hasAttribute("data-overflow-start")).toBe(false);
    scroller.scrollLeft = 9;
    updateOverflowCue(scroller);
    expect(scroller.hasAttribute("data-overflow-end")).toBe(false);
  });

  it("does nothing for a list with no selected tab", () => {
    const scroller = document.createElement("div");
    scroller.innerHTML = '<button role="tab" data-state="inactive"></button>';
    expect(() => scrollItemIntoView(scroller, SELECTED)).not.toThrow();
  });

  it("points aria-controls at the panel when the panel changes its value or has its own id", () => {
    const tabs = (value: string, id?: string) => (
      <Tabs items={two} value={value} onValueChange={vi.fn()}>
        <Tabs.Panel id={id} value={value}>
          Panel
        </Tabs.Panel>
      </Tabs>
    );
    const [first, second] = two.map((item) => item.value);
    const { rerender } = render(tabs(first ?? ""));
    expect(controls()).toEqual([screen.getByRole("tabpanel").id, null]);
    rerender(tabs(second ?? ""));
    expect(controls()).toEqual([null, screen.getByRole("tabpanel").id]);
    rerender(tabs(second ?? "", "own-panel"));
    expect(controls()).toEqual([null, "own-panel"]);
  });

  it("drops aria-controls when a tab's panel is removed", () => {
    const { rerender } = render(
      <Tabs items={two} value="a" onValueChange={vi.fn()}>
        <Tabs.Panel value="a">First</Tabs.Panel>
      </Tabs>,
    );
    const tab = screen.getByRole("tab", { name: "Controls" });
    expect(tab.hasAttribute("aria-controls")).toBe(true);
    rerender(<Tabs items={two} value="a" onValueChange={vi.fn()} />);
    expect(tab.hasAttribute("aria-controls")).toBe(false);
  });

  it("renders no panel for an item missing from panels", () => {
    render(<Tabs items={two} value="a" onValueChange={vi.fn()} panels={{ a: "A" }} />);
    expect(screen.getByRole("tab", { name: "Text" }).hasAttribute("aria-controls")).toBe(false);
  });

  it("puts a given id on the panel", () => {
    render(
      <Tabs items={two} value="a" onValueChange={vi.fn()}>
        <Tabs.Panel id="controls-panel" value="a">
          First
        </Tabs.Panel>
      </Tabs>,
    );
    expect(screen.getByRole("tabpanel").id).toBe("controls-panel");
  });

  it("re-checks the tab stop when nested content changes or a button is enabled", async () => {
    const { rerender } = render(
      <Tabs
        items={two}
        value="a"
        onValueChange={vi.fn()}
        panels={{
          a: (
            <div>
              <p>Loading</p>
            </div>
          ),
        }}
      />,
    );
    const panel = screen.getByRole("tabpanel", { name: "Controls" });
    await waitFor(() => expect(panel.getAttribute("tabindex")).toBe("0"));
    rerender(
      <Tabs
        items={two}
        value="a"
        onValueChange={vi.fn()}
        panels={{
          a: (
            <div>
              <a href="#next">Next step</a>
            </div>
          ),
        }}
      />,
    );
    await waitFor(() => expect(panel.hasAttribute("tabindex")).toBe(false));

    rerender(
      <Tabs
        items={two}
        value="a"
        onValueChange={vi.fn()}
        panels={{
          a: (
            <button disabled type="button">
              Save
            </button>
          ),
        }}
      />,
    );
    await waitFor(() => expect(panel.getAttribute("tabindex")).toBe("0"));
    screen.getByRole<HTMLButtonElement>("button", { name: "Save" }).disabled = false;
    await waitFor(() => expect(panel.hasAttribute("tabindex")).toBe(false));
  });
});

describe("Tabs track and current tab (app redesign 2.6)", () => {
  it("sinks the track", () => {
    expect(tabsList.raw({}).boxShadow).toBe("tabTrack");
  });

  it("raises the current tab with a lit top: 32% in light, 4% in Midnight", () => {
    // A layer behind the label, so it can slide from tab to tab.
    const active = tabTrigger.raw({})._before;
    expect(active?.zIndex).toBe("-1");
    expect(tabTrigger.raw({})["&[data-state='active']::before"]).toEqual({ content: '""' });
    expect(active?.boxShadow).toBe("tabCurrent");
    expect(active?.backgroundColor).toBe("surface.card");
    // A token that switches with the theme.
    expect(active?.backgroundImage).toBe("token(gradients.tabCurrent)");
    expect(materialGradients.tabCurrent.value).toEqual({
      base: "linear-gradient(180deg, color-mix(in oklab, {colors.text.onContrast} 32%, transparent), transparent)",
      _dark:
        "linear-gradient(180deg, color-mix(in oklab, {colors.text.onContrast} 4%, transparent), transparent)",
    });
    expect(active?._highContrast).toEqual({ backgroundImage: "none" });
  });
});

describe("Tabs marker", () => {
  it("slides from the tab that was chosen to the next one", () => {
    const animations = fakeAnimations();
    const box = vi
      .spyOn(Element.prototype, "getBoundingClientRect")
      .mockReturnValue(new DOMRect(0, 0, 80, 32));
    const items = [
      { value: "a", label: "Monthly" },
      { value: "b", label: "Yearly" },
    ];
    const { rerender } = render(<Tabs items={items} onValueChange={vi.fn()} value="a" />);
    rerender(<Tabs items={items} onValueChange={vi.fn()} value="b" />);
    expect(animations.played).toHaveLength(1);
    expect(animations.played[0]?.element).toBe(screen.getByRole("tab", { name: "Yearly" }));
    expect(animations.played[0]?.options.pseudoElement).toBe("::before");
    box.mockRestore();
    animations.restore();
  });
});

const scroller = () => domAs(screen.getByRole("tablist").parentElement, HTMLElement);

/** Stands in for the browser's ResizeObserver, which has nothing to measure here. */
const fakeResizeObserver = () => {
  const watched: Array<Element> = [];
  const resize: Array<() => void> = [];
  const disconnect = vi.fn();
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(callback: () => void) {
        resize.push(callback);
      }
      observe(element: Element) {
        watched.push(element);
      }
      disconnect() {
        disconnect();
      }
    },
  );
  return { watched, resize, disconnect };
};

const tabs = (count: number) =>
  ["a", "b", "c", "d", "e", "f"].slice(0, count).map((value) => ({ value, label: value }));

const cues = () =>
  ["start", "end"].filter((edge) => scroller().hasAttribute(`data-overflow-${edge}`));

describe("Tabs: scrolling, resizing and panels in the page", () => {
  const three = [
    { value: "a", label: "Monthly" },
    { value: "b", label: "Yearly" },
    { value: "c", label: "All time" },
  ];
  const view = (value: string, items = three) => (
    <Tabs items={items} onValueChange={() => {}} value={value} />
  );

  /** Gives every element these widths. The scroller shows 0 to 300; each tab is 200 wide. */
  const layOut = (scrollWidth: number) => {
    vi.spyOn(Element.prototype, "scrollWidth", "get").mockReturnValue(scrollWidth);
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(300);
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function box(
      this: Element,
    ) {
      const index = three.findIndex((item) => item.label === this.textContent);
      if (index < 0) {
        return rect(0, 300);
      }
      const left = index * 200 - scroller().scrollLeft;
      return rect(left, left + 200);
    });
  };

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("brings the chosen tab into view and marks the edges that hide tabs", () => {
    layOut(600);
    const { rerender } = render(view("a"));
    expect(scroller().scrollLeft).toBe(0);
    expect(cues()).toEqual(["end"]);
    // The last tab ends at 600 and the list shows 300, so it scrolls by 300, to its end.
    rerender(view("c"));
    expect(scroller().scrollLeft).toBe(300);
    expect(cues()).toEqual(["start"]);
  });

  it("follows the person scrolling, until it leaves the page", () => {
    layOut(600);
    const { unmount } = render(view("a"));
    const list = scroller();
    list.scrollLeft = 100;
    fireEvent.scroll(list);
    expect(cues()).toEqual(["start", "end"]);
    unmount();
    list.scrollLeft = 0;
    fireEvent.scroll(list);
    expect(list.hasAttribute("data-overflow-start")).toBe(true);
  });

  it("measures again when the tabs change", () => {
    layOut(300);
    const { rerender } = render(view("a"));
    expect(cues()).toEqual([]);
    layOut(600);
    rerender(view("a", [...three]));
    expect(cues()).toEqual(["end"]);
  });

  it("measures again when it or its list is resized, and stops when it leaves the page", () => {
    const observer = fakeResizeObserver();
    layOut(300);
    const { unmount } = render(view("a"));
    expect(observer.watched).toEqual([scroller(), screen.getByRole("tablist")]);
    layOut(600);
    for (const callback of observer.resize) {
      callback();
    }
    expect(cues()).toEqual(["end"]);
    expect(observer.disconnect).not.toHaveBeenCalled();
    unmount();
    expect(observer.disconnect).toHaveBeenCalledTimes(1);
  });

  it("works in a browser without the observers it uses", () => {
    vi.stubGlobal("ResizeObserver", undefined);
    vi.stubGlobal("MutationObserver", undefined);
    const { unmount } = render(
      <Tabs items={three} onValueChange={() => {}} panels={{ a: <a href="#x">Go</a> }} value="a" />,
    );
    expect(screen.getByRole("tabpanel").hasAttribute("tabindex")).toBe(false);
    expect(() => unmount()).not.toThrow();
  });

  it("stops watching a panel's content when the panel leaves the page", () => {
    const disconnect = vi.spyOn(MutationObserver.prototype, "disconnect");
    const { rerender } = render(
      <Tabs items={three} onValueChange={() => {}} panels={{ a: "Text" }} value="a" />,
    );
    disconnect.mockClear();
    rerender(<Tabs items={three} onValueChange={() => {}} value="a" />);
    expect(disconnect).toHaveBeenCalled();
  });

  it("has its panel in the tab order in the server's page", () => {
    const html = renderToString(
      <Tabs items={three} onValueChange={() => {}} panels={{ a: "Text" }} value="a" />,
    );
    const page = document.createElement("div");
    page.innerHTML = html;
    expect(page.querySelector("[role=tabpanel]")?.getAttribute("tabindex")).toBe("0");
  });

  it("hides the empty panel of a tab that is not chosen", () => {
    render(
      <Tabs items={three} onValueChange={() => {}} value="a">
        <Tabs.Panel value="a">First</Tabs.Panel>
        <Tabs.Panel value="b">Second</Tabs.Panel>
      </Tabs>,
    );
    const target = screen.getByRole("tab", { name: "Yearly" }).getAttribute("aria-controls");
    expect(document.getElementById(target ?? "")?.hasAttribute("hidden")).toBe(true);
  });

  it("draws the list itself in the size asked for", () => {
    const { rerender } = render(view("a"));
    const usual = screen.getByRole("tablist").className;
    rerender(<Tabs items={three} onValueChange={() => {}} size="sm" value="a" />);
    expect(screen.getByRole("tablist").className).not.toBe(usual);
  });

  it("warns when a fifth tab is added later, but never in a production build", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const { rerender } = render(view("a", tabs(4)));
    expect(warn).not.toHaveBeenCalled();
    rerender(view("a", tabs(5)));
    expect(warn).toHaveBeenCalledTimes(1);
    vi.stubEnv("NODE_ENV", "production");
    rerender(view("a", tabs(6)));
    expect(warn).toHaveBeenCalledTimes(1);
  });
});
