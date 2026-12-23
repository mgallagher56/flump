import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { domAs } from "../../testing";
import { TOAST_ANNOUNCE_SLOT_MS, ToastProvider, useOptionalToast, useToast } from "./Toast";
import type { ToastApi, ToastOptions } from "./Toast";
import { toastIconRecipe, toastRecipe } from "./Toast.styles";

const Trigger = ({
  options,
  label = "Show",
}: {
  options: ToastOptions | string;
  label?: string;
}) => {
  const { toast } = useToast();
  return (
    <button type="button" onClick={() => toast(options)}>
      {label}
    </button>
  );
};

const Burst = () => {
  const { toast } = useToast();
  return (
    <button
      type="button"
      onClick={() => {
        toast("First");
        toast("Second");
      }}
    >
      Burst
    </button>
  );
};

const Many = () => {
  const { toast } = useToast();
  return (
    <button
      type="button"
      onClick={() => {
        toast({ title: "Err", tone: "danger" });
        toast("One");
        toast("Two");
      }}
    >
      Many
    </button>
  );
};

/** Raises a toast and takes it back in one press, so it never reaches the screen. */
const ThinkAgain = () => {
  const { toast, dismiss } = useToast();
  return (
    <button type="button" onClick={() => dismiss(toast("Never seen"))}>
      Think again
    </button>
  );
};

const setup = (options: ToastOptions | string) =>
  render(
    <ToastProvider>
      <Trigger options={options} />
    </ToastProvider>,
  );

const show = () => fireEvent.click(screen.getByRole("button", { name: "Show" }));
const advance = (ms: number) =>
  act(() => {
    vi.advanceTimersByTime(ms);
  });

describe("Toast", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("throws a clear error outside the provider", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => render(<Trigger options="x" />)).toThrow(/ToastProvider/);
    spy.mockRestore();
  });

  it("shows a toast and announces it politely", () => {
    setup("Copied");
    show();
    expect(screen.getByRole("list", { name: "Notifications" }).textContent).toContain("Copied");
    advance(100);
    expect(screen.getByRole("status").textContent).toBe("Copied");
  });

  it("announces errors assertively", () => {
    setup({ title: "Could not save", tone: "danger" });
    show();
    advance(100);
    expect(screen.getByRole("alert").textContent).toBe("Error: Could not save");
    expect(screen.getByRole("status").textContent).toBe("");
  });

  it("auto-dismisses non-error toasts after about 5 seconds", () => {
    setup("Copied");
    show();
    advance(4900);
    expect(screen.queryByRole("list")).not.toBeNull();
    advance(200);
    expect(screen.queryByRole("list")).toBeNull();
  });

  it("never auto-dismisses error toasts", () => {
    setup({ title: "Could not save", tone: "danger", durationMs: 100 });
    show();
    advance(60_000);
    expect(screen.getByRole("list").textContent).toContain("Could not save");
  });

  it("keeps a toast with durationMs 0 until dismissed", () => {
    setup({ title: "Saved", durationMs: 0 });
    show();
    advance(60_000);
    expect(screen.queryByRole("list")).not.toBeNull();
  });

  it("pauses while hovered and resumes the remaining time", () => {
    setup("Copied");
    show();
    const item = screen.getByRole("listitem");
    advance(3000);
    fireEvent.pointerEnter(item, { pointerType: "mouse" });
    advance(60_000);
    expect(screen.queryByRole("list")).not.toBeNull();
    fireEvent.pointerLeave(item, { pointerType: "mouse" });
    advance(1900);
    expect(screen.queryByRole("list")).not.toBeNull();
    advance(200);
    expect(screen.queryByRole("list")).toBeNull();
  });

  it("pauses while focus is inside the toast", () => {
    setup({
      title: "Copied",
      durationMs: 5000,
      action: <button type="button">Undo</button>,
    });
    show();
    fireEvent.focus(screen.getByRole("button", { name: "Undo" }));
    advance(60_000);
    expect(screen.queryByRole("list")).not.toBeNull();
    fireEvent.blur(screen.getByRole("button", { name: "Undo" }), { relatedTarget: document.body });
    advance(5100);
    expect(screen.queryByRole("list")).toBeNull();
  });

  it("dismisses with the button and with Escape", () => {
    setup({ title: "Could not save", tone: "danger" });
    show();
    fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(screen.queryByRole("list")).toBeNull();
    show();
    fireEvent.keyDown(screen.getByRole("button", { name: "Dismiss" }), { key: "Escape" });
    expect(screen.queryByRole("list")).toBeNull();
  });

  it("announces identical polite text again with a no-break space", () => {
    setup("Copied");
    show();
    advance(100);
    expect(screen.getByRole("status").textContent).toBe("Copied");
    advance(TOAST_ANNOUNCE_SLOT_MS);
    show();
    advance(100);
    expect(screen.getByRole("status").textContent).toBe("Copied\u00A0");
    advance(TOAST_ANNOUNCE_SLOT_MS);
    show();
    advance(100);
    // Third in a row: must differ from the previous emitted text, so the space is dropped.
    expect(screen.getByRole("status").textContent).toBe("Copied");
  });

  it("re-announces identical danger text, per channel", () => {
    setup({ title: "Could not save", tone: "danger" });
    show();
    advance(100);
    expect(screen.getByRole("alert").textContent).toBe("Error: Could not save");
    advance(TOAST_ANNOUNCE_SLOT_MS);
    show();
    advance(100);
    expect(screen.getByRole("alert").textContent).toBe("Error: Could not save\u00A0");
  });

  it("does not add a space when the previous message on that channel differs", () => {
    render(
      <ToastProvider>
        <Trigger options="Copied" label="A" />
        <Trigger options={{ title: "Saved" }} label="B" />
        <Trigger options={{ title: "Copied", tone: "danger" }} label="C" />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "A" }));
    advance(TOAST_ANNOUNCE_SLOT_MS + 100);
    fireEvent.click(screen.getByRole("button", { name: "B" }));
    advance(100);
    expect(screen.getByRole("status").textContent).toBe("Saved");
    advance(TOAST_ANNOUNCE_SLOT_MS);
    fireEvent.click(screen.getByRole("button", { name: "A" }));
    advance(100);
    expect(screen.getByRole("status").textContent).toBe("Copied");
    // A polite "Copied" earlier does not affect the assertive channel.
    fireEvent.click(screen.getByRole("button", { name: "C" }));
    advance(100);
    expect(screen.getByRole("alert").textContent).toBe("Error: Copied");
  });

  it("announces two toasts raised in the same tick one after the other", () => {
    render(
      <ToastProvider>
        <Burst />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Burst" }));
    advance(100);
    expect(screen.getByRole("status").textContent).toBe("First");
    advance(TOAST_ANNOUNCE_SLOT_MS);
    advance(100);
    expect(screen.getByRole("status").textContent).toBe("Second");
  });

  it("prefixes non-neutral announcements with the tone word", () => {
    setup({ title: "Payment plan saved", tone: "positive" });
    show();
    advance(100);
    expect(screen.getByRole("status").textContent).toBe("Success: Payment plan saved");
  });

  it("persists toasts with an action or long text by default", () => {
    setup({ title: "Moved to archive", action: <button type="button">Undo</button> });
    show();
    advance(60_000);
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    cleanup();
    setup("A".repeat(81));
    show();
    advance(60_000);
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
  });

  it("pauses while the document is hidden", () => {
    setup("Copied");
    show();
    advance(2000);
    Object.defineProperty(document, "hidden", { configurable: true, value: true });
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    advance(60_000);
    expect(screen.queryByRole("list")).not.toBeNull();
    Object.defineProperty(document, "hidden", { configurable: true, value: false });
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    advance(3100);
    expect(screen.queryByRole("list")).toBeNull();
  });

  it("a touch pointer does not pause the timer", () => {
    setup("Copied");
    show();
    fireEvent.pointerEnter(screen.getByRole("listitem"), { pointerType: "touch" });
    advance(5100);
    expect(screen.queryByRole("list")).toBeNull();
  });

  it("evicts the oldest non-error toast first when over maxVisible", () => {
    render(
      <ToastProvider maxVisible={2}>
        <Many />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Many" }));
    const items = screen.getAllByRole("listitem").map((li) => li.textContent);
    expect(items).toHaveLength(2);
    expect(items[0]).toContain("Err");
    expect(items[1]).toContain("Two");
  });

  it("caps visible toasts at maxVisible", () => {
    render(
      <ToastProvider maxVisible={2}>
        <Trigger options="One" />
      </ToastProvider>,
    );
    show();
    show();
    show();
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
  });
});

const OptionalProbe = ({ onApi }: { onApi: (api: ToastApi | null) => void }) => {
  onApi(useOptionalToast());
  return null;
};

describe("useOptionalToast", () => {
  afterEach(cleanup);

  it("returns null outside the provider instead of throwing", () => {
    let api: ToastApi | null | undefined;
    expect(() =>
      render(
        <OptionalProbe
          onApi={(value) => {
            api = value;
          }}
        />,
      ),
    ).not.toThrow();
    expect(api).toBeNull();
  });

  it("returns the toast API inside the provider", () => {
    let api: ToastApi | null = null;
    render(
      <ToastProvider>
        <OptionalProbe
          onApi={(value) => {
            api = value;
          }}
        />
      </ToastProvider>,
    );
    expect(api).not.toBeNull();
    act(() => {
      api?.toast("Saved");
    });
    expect(screen.getByRole("list", { name: "Notifications" }).textContent).toContain("Saved");
  });

  it("keeps the toast list clear of the side safe-area insets (P15)", () => {
    setup("Saved");
    show();
    const cls = screen.getByRole("list", { name: "Notifications" }).className;
    expect(cls).toContain("env(safe-area-inset-left,_0px)");
    expect(cls).toContain("env(safe-area-inset-right,_0px)");
  });
});

const Controls = () => {
  const { toast, dismissAll } = useToast();
  return (
    <>
      <button
        type="button"
        onClick={() => {
          toast({ title: "Could not save", tone: "danger" });
          toast("Copied");
        }}
      >
        Two
      </button>
      <button type="button" onClick={dismissAll}>
        Clear all
      </button>
    </>
  );
};

describe("Toast timing and dismissal details", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("auto-dismisses a title of exactly the long-text limit, 80 characters", () => {
    setup("A".repeat(80));
    show();
    advance(5100);
    expect(screen.queryByRole("list")).toBeNull();
  });

  it("counts the description towards long text", () => {
    // 10 + 75 = 85 characters, over the 80 limit, so the toast stays.
    setup({ title: "B".repeat(10), description: "C".repeat(75) });
    show();
    advance(60_000);
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
  });

  it("starts paused when the document is already hidden", () => {
    Object.defineProperty(document, "hidden", { configurable: true, value: true });
    try {
      setup("Copied");
      show();
      advance(60_000);
      expect(screen.queryByRole("list")).not.toBeNull();
    } finally {
      Object.defineProperty(document, "hidden", { configurable: true, value: false });
    }
  });

  it("stays paused while focus moves between controls inside the toast", () => {
    setup({ title: "Copied", durationMs: 5000, action: <button type="button">Undo</button> });
    show();
    const undo = screen.getByRole("button", { name: "Undo" });
    fireEvent.focus(undo);
    fireEvent.blur(undo, { relatedTarget: screen.getByRole("button", { name: "Dismiss" }) });
    advance(60_000);
    expect(screen.queryByRole("list")).not.toBeNull();
  });

  it("dismisses on Escape only, not on other keys", () => {
    setup({ title: "Could not save", tone: "danger" });
    show();
    fireEvent.keyDown(screen.getByRole("button", { name: "Dismiss" }), { key: "Enter" });
    expect(screen.queryByRole("list")).not.toBeNull();
  });

  it("drops an older error rather than the new toast when only errors are older", () => {
    render(
      <ToastProvider maxVisible={1}>
        <Controls />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Two" }));
    const items = screen.getAllByRole("listitem");
    expect(items).toHaveLength(1);
    expect(items[0]?.textContent).toContain("Copied");
  });

  it("drops a toast taken back before it was drawn, list and all", () => {
    render(
      <ToastProvider>
        <ThinkAgain />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Think again" }));
    expect(screen.queryByRole("list")).toBeNull();
  });

  it("dismisses one toast and leaves the others, and clears them all", () => {
    render(
      <ToastProvider>
        <Controls />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Two" }));
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    fireEvent.click(domAs(screen.getAllByRole("button", { name: "Dismiss" })[0], HTMLElement));
    const left = screen.getAllByRole("listitem");
    expect(left).toHaveLength(1);
    expect(left[0]?.textContent).toContain("Copied");
    fireEvent.click(screen.getByRole("button", { name: "Two" }));
    fireEvent.click(screen.getByRole("button", { name: "Clear all" }));
    expect(screen.queryByRole("listitem")).toBeNull();
  });
});

/** Raises toasts by name through the API, so a test controls each one. */
const setupApi = (props: { maxVisible?: number } = {}, strict = false) => {
  let api: ToastApi | null = null;
  const tree = (
    <ToastProvider {...props}>
      <OptionalProbe
        onApi={(value) => {
          api = value;
        }}
      />
    </ToastProvider>
  );
  const view = render(strict ? <StrictMode>{tree}</StrictMode> : tree);
  const raise = (options: ToastOptions | string) => act(() => void api?.toast(options));
  return { ...view, raise };
};
const item = (title: string) => domAs(screen.getByText(title).closest("li"), HTMLLIElement);
const dismissItem = (title: string) =>
  fireEvent.click(within(item(title)).getByRole("button", { name: "Dismiss" }));

const endFade = (li: HTMLElement) =>
  act(() => {
    const end = new Event("animationend", { bubbles: true });
    Object.defineProperty(end, "animationName", { value: "fadeOut" });
    li.dispatchEvent(end);
  });

describe("Toast fading out", () => {
  // The test DOM reads no recipe styles, so the fade is given here: a toast slides in, and fades
  // out once it is closed. Presence then waits for the end of the fade.
  const motion = document.createElement("style");
  motion.textContent =
    'li[data-state="open"] { animation-name: slideUp } li[data-state="closed"] { animation-name: fadeOut }';
  beforeEach(() => {
    vi.useFakeTimers();
    document.head.append(motion);
  });
  afterEach(() => {
    motion.remove();
    vi.useRealTimers();
  });

  it("fades a dismissed toast out, out of reach, and drops it at the end of the fade", () => {
    const { raise } = setupApi();
    raise("Copied");
    const li = item("Copied");
    expect(li.dataset.state).toBe("open");
    expect(li.hasAttribute("inert")).toBe(false);
    dismissItem("Copied");
    expect(item("Copied")).toBe(li);
    expect(li.dataset.state).toBe("closed");
    expect(li.hasAttribute("inert")).toBe(true);
    endFade(li);
    expect(screen.queryByRole("list")).toBeNull();
  });

  it("lets each of two fading toasts finish its own fade", () => {
    const { raise } = setupApi();
    raise("One");
    raise("Two");
    dismissItem("One");
    dismissItem("Two");
    endFade(item("One"));
    expect(screen.queryByText("One")).toBeNull();
    expect(item("Two").dataset.state).toBe("closed");
  });

  it("does not count a toast that is fading out towards the most shown", () => {
    const { raise } = setupApi({ maxVisible: 2 });
    raise({ title: "Could not save", tone: "danger" });
    raise("Copied");
    dismissItem("Could not save");
    raise("Saved");
    expect(item("Copied").dataset.state).toBe("open");
    expect(item("Saved").dataset.state).toBe("open");
  });
});

describe("Toast clean-up and looks", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it("stays when React mounts it twice, as strict mode does", () => {
    const { raise } = setupApi({}, true);
    raise("Copied");
    expect(screen.getByRole("listitem").textContent).toContain("Copied");
  });

  it("leaves no timer or page listener behind when it goes", () => {
    const added = vi.spyOn(document, "addEventListener");
    const removed = vi.spyOn(document, "removeEventListener");
    const { raise, unmount } = setupApi();
    raise({ title: "Could not save", tone: "danger" });
    const watcher = added.mock.calls.find(([type]) => type === "visibilitychange")?.[1];
    expect(watcher).toBeDefined();
    unmount();
    expect(removed).toHaveBeenCalledWith("visibilitychange", watcher);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("keeps the timer paused under the mouse when a touch leaves", () => {
    setup("Copied");
    show();
    const li = screen.getByRole("listitem");
    fireEvent.pointerEnter(li, { pointerType: "mouse" });
    fireEvent.pointerLeave(li, { pointerType: "touch" });
    advance(60_000);
    expect(screen.queryByRole("list")).not.toBeNull();
  });

  it("draws the border and icon in the tone's own colours", () => {
    const { raise } = setupApi();
    raise({ title: "Could not save", tone: "danger" });
    const li = item("Could not save");
    expect(li.className).toBe(toastRecipe({ tone: "danger" }));
    expect(li.className).not.toBe(toastRecipe({ tone: "neutral" }));
    expect(li.firstElementChild?.className).toBe(toastIconRecipe({ tone: "danger" }));
    expect(li.firstElementChild?.className).not.toBe(toastIconRecipe({ tone: "neutral" }));
  });
});
