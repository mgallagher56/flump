import { LifeBuoy } from "@flump/icons/web";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { SECTION_OPEN_STORAGE_KEY, setOptionalStorageOff } from "../../hooks/optionalStorage";
import { CollapsibleSection } from "./CollapsibleSection";

const renderCollapsible = (props: Partial<Parameters<typeof CollapsibleSection>[0]> = {}) =>
  render(
    <CollapsibleSection
      description="How long your savings would cover the essentials."
      icon={LifeBuoy}
      id="money-lasts"
      summary="4 months"
      title="How long your money lasts"
      {...props}
    >
      <label>
        Months
        <input defaultValue="" />
      </label>
    </CollapsibleSection>,
  );

describe("CollapsibleSection", () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.location.hash = "";
  });
  afterEach(() => {
    window.localStorage.clear();
    window.location.hash = "";
  });

  it("starts closed, keeps its heading, and shows the summary in place of the description", () => {
    renderCollapsible();
    const button = screen.getByRole("button", { name: "How long your money lasts" });
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(button.closest("h2")).not.toBeNull();
    // The summary describes the button; the name and the heading stay the title alone.
    expect(button.getAttribute("aria-describedby")).toBe("money-lasts-header-summary");
    expect(screen.getByTestId("money-lasts-header-summary").textContent).toBe("4 months");
    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe("How long your money lasts");
    expect(screen.queryByText("How long your savings would cover the essentials.")).toBeNull();
    const content = document.getElementById(button.getAttribute("aria-controls") ?? "");
    expect(content?.dataset.state).toBe("closed");
    expect(content?.getAttribute("aria-hidden")).toBe("true");
    expect(content?.id).toBe(button.getAttribute("aria-controls"));
  });

  it("keeps the heading's letter and word spacing, which a button resets", () => {
    renderCollapsible();
    const button = screen.getByRole("button", { name: "How long your money lasts" });
    expect(button.className).toContain("ls_inherit");
    expect(button.className).toContain("word-spacing_inherit");
  });

  it("is a keyboard button inside an h2, named by the title, toggled by Enter and Space", async () => {
    const user = userEvent.setup();
    renderCollapsible();
    const button = screen.getByRole("button", { name: "How long your money lasts" });
    expect(button.id).toBe("money-lasts-header-toggle");
    expect(button.closest("h2")).not.toBeNull();
    expect(button.getAttribute("aria-controls")).toBe(screen.getByTestId("money-lasts-content").id);
    button.focus();
    await user.keyboard("{Enter}");
    expect(button.getAttribute("aria-expanded")).toBe("true");
    await user.keyboard(" ");
    expect(button.getAttribute("aria-expanded")).toBe("false");
  });

  it("opens and closes on press, keeping what was typed", () => {
    renderCollapsible();
    const button = screen.getByRole("button", { name: /^How long your money lasts/ });
    fireEvent.click(button);
    expect(button.getAttribute("aria-expanded")).toBe("true");
    expect(button.getAttribute("aria-describedby")).toBeNull();
    expect(screen.getByText("How long your savings would cover the essentials.")).toBeDefined();
    const input = screen.getByLabelText("Months");
    fireEvent.change(input, { target: { value: "6" } });
    fireEvent.click(button);
    fireEvent.click(button);
    expect(screen.getByLabelText<HTMLInputElement>("Months").value).toBe("6");
  });

  it("can start open", () => {
    renderCollapsible({ defaultOpen: true });
    expect(
      screen
        .getByRole("button", { name: /^How long your money lasts/ })
        .getAttribute("aria-expanded"),
    ).toBe("true");
  });

  it("remembers the reader's choice under its key, and only a change from the default", () => {
    const { unmount } = renderCollapsible({ persistKey: "budget.money-lasts" });
    fireEvent.click(screen.getByRole("button", { name: /^How long your money lasts/ }));
    expect(JSON.parse(window.localStorage.getItem(SECTION_OPEN_STORAGE_KEY) ?? "{}")).toEqual({
      "budget.money-lasts": true,
    });
    unmount();
    renderCollapsible({ persistKey: "budget.money-lasts" });
    const button = screen.getByRole("button", { name: /^How long your money lasts/ });
    expect(button.getAttribute("aria-expanded")).toBe("true");
    fireEvent.click(button);
    expect(window.localStorage.getItem(SECTION_OPEN_STORAGE_KEY)).toBeNull();
  });

  it("remembers nothing when optional storage is switched off", () => {
    setOptionalStorageOff(true);
    try {
      renderCollapsible({ persistKey: "budget.money-lasts" });
      fireEvent.click(screen.getByRole("button", { name: /^How long your money lasts/ }));
      expect(window.localStorage.getItem(SECTION_OPEN_STORAGE_KEY)).toBeNull();
    } finally {
      setOptionalStorageOff(false);
    }
  });

  it("opens when the page is linked to the section, without remembering it", () => {
    window.location.hash = "#money-lasts";
    renderCollapsible({ persistKey: "budget.money-lasts" });
    expect(
      screen
        .getByRole("button", { name: /^How long your money lasts/ })
        .getAttribute("aria-expanded"),
    ).toBe("true");
    expect(window.localStorage.getItem(SECTION_OPEN_STORAGE_KEY)).toBeNull();
  });

  it("stores a close of a section that starts open, and a link still opens it", () => {
    window.localStorage.setItem(SECTION_OPEN_STORAGE_KEY, '{"budget.money-lasts":false}');
    window.location.hash = "#money-lasts";
    renderCollapsible({ defaultOpen: true, persistKey: "budget.money-lasts" });
    expect(
      screen
        .getByRole("button", { name: /^How long your money lasts/ })
        .getAttribute("aria-expanded"),
    ).toBe("true");
    // The link's opening is not stored: the remembered close stays.
    expect(window.localStorage.getItem(SECTION_OPEN_STORAGE_KEY)).toBe(
      '{"budget.money-lasts":false}',
    );
  });

  it("opens on a later hash change and moves focus to its heading", async () => {
    renderCollapsible();
    window.location.hash = "#money-lasts";
    fireEvent(window, new HashChangeEvent("hashchange"));
    const button = screen.getByRole("button", { name: /^How long your money lasts/ });
    expect(button.getAttribute("aria-expanded")).toBe("true");
    await waitFor(() => {
      expect(document.activeElement).toBe(screen.getByRole("heading", { level: 2 }));
    });
  });

  it("takes a controlled open state and reports presses", () => {
    const changes: Array<boolean> = [];
    const { rerender } = render(
      <CollapsibleSection
        icon={LifeBuoy}
        open={false}
        title="Recorded history"
        onOpenChange={(next) => changes.push(next)}
      >
        x
      </CollapsibleSection>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Recorded history" }));
    expect(changes).toEqual([true]);
    rerender(
      <CollapsibleSection icon={LifeBuoy} open title="Recorded history">
        x
      </CollapsibleSection>,
    );
    expect(
      screen.getByRole("button", { name: "Recorded history" }).getAttribute("aria-expanded"),
    ).toBe("true");
  });

  it("keeps the content shown in print", () => {
    renderCollapsible();
    const content = document.getElementById(
      screen
        .getByRole("button", { name: /^How long your money lasts/ })
        .getAttribute("aria-controls") ?? "",
    );
    // Hidden by a data-state rule with a print override, never the hidden attribute.
    expect(content?.hasAttribute("hidden")).toBe(false);
  });

  it("does not reopen on a remount of the same history entry once the reader closed it", () => {
    window.history.replaceState({ key: "entry-1" }, "", "#money-lasts");
    const first = renderCollapsible();
    const button = screen.getByRole("button", { name: /^How long your money lasts/ });
    expect(button.getAttribute("aria-expanded")).toBe("true");
    fireEvent.click(button);
    first.unmount();
    renderCollapsible();
    expect(
      screen
        .getByRole("button", { name: /^How long your money lasts/ })
        .getAttribute("aria-expanded"),
    ).toBe("false");
    window.history.replaceState(null, "", window.location.pathname);
  });
});

const button = () => screen.getByRole("button", { name: /^How long your money lasts/ });

const isOpen = () => button().getAttribute("aria-expanded") === "true";

const go = (state: unknown, hash = "") =>
  window.history.replaceState(state, "", `${window.location.pathname}${hash}`);

const nextFrame = () =>
  act(
    () =>
      new Promise<void>((resolve) => {
        window.requestAnimationFrame(() => resolve());
      }),
  );

/** Arrives on a link. The test DOM fires hashchange for it, which browsers do not: let it pass. */
const arrive = async () => {
  const passed = new Promise((resolve) => {
    window.addEventListener("hashchange", resolve, { once: true });
  });
  go(null, "#money-lasts");
  await passed;
};

describe("CollapsibleSection links and focus", () => {
  beforeEach(() => {
    window.localStorage.clear();
    go(null);
  });
  afterEach(() => go(null));

  it("opens from a link whatever the page's history holds", () => {
    go("a plain text state", "#money-lasts");
    renderCollapsible();
    expect(isOpen()).toBe(true);
  });

  it("checks the link on every mount when the history entry has no name", () => {
    go({ key: 5 }, "#money-lasts");
    renderCollapsible().unmount();
    renderCollapsible();
    expect(isOpen()).toBe(true);
  });

  it("opens from a link added to an entry it has already mounted on", () => {
    go({ key: "entry-2" });
    renderCollapsible().unmount();
    go({ key: "entry-2" }, "#money-lasts");
    renderCollapsible();
    expect(isOpen()).toBe(true);
  });

  it("moves focus to the heading on arrival when nothing else has it", async () => {
    await arrive();
    renderCollapsible();
    await nextFrame();
    const heading = screen.getByRole("heading", { level: 2 });
    expect(document.activeElement).toBe(heading);
    // Reached by a link only, never by Tab.
    expect(heading.tabIndex).toBe(-1);
  });

  it("leaves focus where the reader has it on arrival", async () => {
    await arrive();
    render(<input aria-label="Search" />);
    screen.getByLabelText("Search").focus();
    renderCollapsible();
    await nextFrame();
    expect(isOpen()).toBe(true);
    expect(document.activeElement).toBe(screen.getByLabelText("Search"));
  });

  it("tells the newest caller that a link opened it, and nobody once it has gone", () => {
    const first = vi.fn();
    const latest = vi.fn();
    const props = { icon: LifeBuoy, id: "money-lasts", title: "How long your money lasts" };
    const { rerender, unmount } = render(
      <CollapsibleSection {...props} onOpenChange={first}>
        x
      </CollapsibleSection>,
    );
    rerender(
      <CollapsibleSection {...props} onOpenChange={latest}>
        x
      </CollapsibleSection>,
    );
    go(null, "#money-lasts");
    fireEvent(window, new HashChangeEvent("hashchange"));
    expect(latest.mock.calls).toEqual([[true]]);
    expect(first).not.toHaveBeenCalled();
    unmount();
    fireEvent(window, new HashChangeEvent("hashchange"));
    expect(latest).toHaveBeenCalledTimes(1);
  });

  it("listens for its own link after its id changes", () => {
    const { rerender } = render(
      <CollapsibleSection icon={LifeBuoy} id="one" title="How long your money lasts">
        x
      </CollapsibleSection>,
    );
    rerender(
      <CollapsibleSection icon={LifeBuoy} id="two" title="How long your money lasts">
        x
      </CollapsibleSection>,
    );
    go(null, "#two");
    fireEvent(window, new HashChangeEvent("hashchange"));
    expect(isOpen()).toBe(true);
  });

  it("moves when pressed, and not when it is first drawn open", () => {
    renderCollapsible({ defaultOpen: true });
    const content = screen.getByTestId("money-lasts-content");
    expect(content.hasAttribute("data-animate")).toBe(false);
    fireEvent.click(button());
    fireEvent.click(button());
    expect(content.hasAttribute("data-animate")).toBe(true);
  });

  it("can go without its tile and its rule, for a short section in a list of them", () => {
    const { container, unmount } = renderCollapsible();
    expect(container.querySelector("svg.lucide-life-buoy")).not.toBeNull();
    expect(container.innerHTML).toContain("bd-b-w_2px");
    unmount();
    const plain = renderCollapsible({ icon: undefined, ruled: false }).container;
    expect(plain.querySelector("svg.lucide-life-buoy")).toBeNull();
    expect(plain.innerHTML).not.toContain("bd-b-w_2px");
  });

  it("needs no one listening to a press", () => {
    const failed = vi.fn((event: Event) => event.preventDefault());
    window.addEventListener("error", failed);
    renderCollapsible();
    fireEvent.click(button());
    window.removeEventListener("error", failed);
    expect(isOpen()).toBe(true);
    expect(failed).not.toHaveBeenCalled();
  });
});
