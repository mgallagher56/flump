import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { domAs } from "../../testing";
import { appLookRule } from "../../testing/appLookRules";
import { FormActions } from "../FormActions/FormActions";
import { Dialog } from "./Dialog";
import { dialogContentRecipe, dialogHeaderRecipe, dialogOverlayRecipe } from "./Dialog.styles";

const Harness = () => {
  const [open, setOpen] = useState(true);
  return (
    <>
      <button type="button">outside</button>
      <Dialog open={open} onOpenChange={setOpen} title="T">
        <button type="button">inside</button>
      </Dialog>
    </>
  );
};

const ReturnHarness = ({ removable = false }: { removable?: boolean }) => {
  const [open, setOpen] = useState(false);
  const [hasOpener, setHasOpener] = useState(true);
  return (
    <>
      {hasOpener ? (
        <button type="button" onClick={() => setOpen(true)}>
          open
        </button>
      ) : null}
      <button type="button">other</button>
      <Dialog open={open} onOpenChange={setOpen} title="T">
        <button type="button">inside</button>
        {removable ? (
          <button type="button" onClick={() => setHasOpener(false)}>
            remove opener
          </button>
        ) : null}
      </Dialog>
    </>
  );
};

const Saving = () => {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  return (
    <main>
      <button type="button" disabled={saving} onClick={() => setOpen(true)}>
        open
      </button>
      <Dialog open={open} onOpenChange={setOpen} title="T">
        <button
          type="button"
          onClick={() => {
            setSaving(true);
            setOpen(false);
          }}
        >
          confirm
        </button>
      </Dialog>
    </main>
  );
};

describe("Dialog primitive ARIA and footer", () => {
  it("caps its height in dynamic viewport units and to the space above the keyboard, above the bottom bar (R2-8)", () => {
    render(
      <Dialog open onOpenChange={() => {}} title="Add a record">
        x
      </Dialog>,
    );
    const dialog = screen.getByRole("dialog");
    expect(dialog.className).toContain(
      "max-h_min(94dvh,_calc(var(--visual-viewport-height,_100dvh)_*_0.94))",
    );
    expect(dialog.className).not.toMatch(/max-h_\d+vh/);
    // The overlay ends at the top of the on-screen keyboard.
    expect(dialog.parentElement?.className).toContain("bottom_var(--keyboard-inset,_0px)");
    // MobileBottomBar uses zIndex "header" (20); the overlay sits far above it.
    expect(dialog.parentElement?.className).toContain("z_200");
  });

  it("is labelled by its title and described by its description", () => {
    render(
      <Dialog open onOpenChange={() => {}} title="Add liability" description="Log a debt">
        x
      </Dialog>,
    );
    const dialog = screen.getByRole("dialog");
    const label = document.getElementById(dialog.getAttribute("aria-labelledby") ?? "");
    const desc = document.getElementById(dialog.getAttribute("aria-describedby") ?? "");
    expect(label?.textContent).toBe("Add liability");
    expect(desc?.textContent).toBe("Log a debt");
  });

  it("keeps the title in the accessibility tree when hideTitle is set", () => {
    render(
      <Dialog open onOpenChange={() => {}} title="Filters" hideTitle>
        x
      </Dialog>,
    );
    expect(screen.getByRole("dialog", { name: "Filters" })).toBeDefined();
  });

  it("renders the footer action row after the content", () => {
    render(
      <Dialog open onOpenChange={() => {}} title="T" footer={<button type="button">Save</button>}>
        <p>body</p>
      </Dialog>,
    );
    const save = screen.getByRole("button", { name: "Save" });
    expect(screen.getByRole("dialog").contains(save)).toBe(true);
    expect(screen.getByText("body").compareDocumentPosition(save)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
  });

  it("puts footerLeading in the action row's leading group, apart from the footer", () => {
    render(
      <Dialog
        open
        onOpenChange={() => {}}
        title="T"
        footer={<button type="button">Save</button>}
        footerLeading={<button type="button">Delete</button>}
      >
        <p>body</p>
      </Dialog>,
    );
    const remove = screen.getByRole("button", { name: "Delete" });
    const save = screen.getByRole("button", { name: "Save" });
    expect(remove.closest("[data-form-actions-leading]")).not.toBeNull();
    expect(save.closest("[data-form-actions-main]")).not.toBeNull();
    expect(remove.closest("[data-form-actions]")).toBe(save.closest("[data-form-actions]"));
  });
});

describe("Dialog action row", () => {
  it("holds every action row in view: its own footer's and one that ends a form inside", () => {
    const { rerender } = render(
      <Dialog open onOpenChange={() => {}} title="T" footer={<button type="button">Save</button>}>
        <p>body</p>
      </Dialog>,
    );
    const heldBar = "[&_[data-form-actions]]:pos_sticky";
    expect(screen.getByRole("dialog").className).toContain(heldBar);
    expect(
      screen.getByRole("button", { name: "Save" }).closest("[data-form-actions]"),
    ).toBeTruthy();
    rerender(
      <Dialog open onOpenChange={() => {}} title="T">
        <form>
          <FormActions>
            <button type="submit">Add</button>
          </FormActions>
        </form>
      </Dialog>,
    );
    expect(screen.getByRole("dialog").className).toContain(heldBar);
    expect(screen.getByRole("button", { name: "Add" }).closest("[data-form-actions]")).toBeTruthy();
  });
});

describe("Dialog primitive", () => {
  it("renders nothing while closed", () => {
    render(
      <Dialog open={false} onOpenChange={() => {}} title="Hello">
        body
      </Dialog>,
    );
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("exposes role=dialog, aria-modal and an accessible name and description", () => {
    render(
      <Dialog open onOpenChange={() => {}} title="Add liability" description="Log a debt">
        <input aria-label="Name" />
      </Dialog>,
    );
    const dialog = screen.getByRole("dialog", { name: "Add liability" });
    expect(dialog.getAttribute("aria-modal")).toBe("true");
    expect(dialog.getAttribute("aria-describedby")).toBeTruthy();
  });

  it("closes on Escape", () => {
    const onOpenChange = vi.fn();
    render(
      <Dialog open onOpenChange={onOpenChange} title="T">
        <button type="button">inner</button>
      </Dialog>,
    );
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape", code: "Escape" });
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("close button has a label and requests close", () => {
    const onOpenChange = vi.fn();
    render(
      <Dialog open onOpenChange={onOpenChange} title="T" closeLabel="Close settings">
        x
      </Dialog>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Close settings" }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("moves focus into the dialog and traps it", () => {
    render(<Harness />);
    const dialog = screen.getByRole("dialog");
    expect(dialog.contains(document.activeElement)).toBe(true);
    // Focus guards are rendered by Radix's FocusScope (trapped) while open.
    expect(document.querySelectorAll("[data-radix-focus-guard]").length).toBeGreaterThan(0);
  });

  it("starts focus on the control initialFocus names, else on the first control", () => {
    const { unmount } = render(
      <Dialog
        open
        onOpenChange={() => {}}
        title="T"
        initialFocus={() => document.getElementById("second")}
      >
        <button type="button">first</button>
        <input id="second" aria-label="second" />
      </Dialog>,
    );
    expect(document.activeElement).toBe(screen.getByRole("textbox", { name: "second" }));
    unmount();
    render(
      <Dialog open onOpenChange={() => {}} title="T" initialFocus={() => null}>
        <input id="second" aria-label="second" />
      </Dialog>,
    );
    expect(document.activeElement).not.toBe(screen.getByRole("textbox", { name: "second" }));
    expect(screen.getByRole("dialog").contains(document.activeElement)).toBe(true);
  });

  it("returns focus to the previously focused element on close", async () => {
    render(<ReturnHarness />);
    const opener = screen.getByRole("button", { name: "open" });
    opener.focus();
    fireEvent.click(opener);
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape", code: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(opener));
  });

  it("restores focus after the close button and after an overlay click", async () => {
    render(<ReturnHarness />);
    const opener = screen.getByRole("button", { name: "open" });
    opener.focus();
    fireEvent.click(opener);
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(document.activeElement).toBe(opener));

    opener.focus();
    fireEvent.click(opener);
    const overlay = domAs(screen.getByRole("dialog").parentElement, HTMLElement);
    // Radix registers its outside-pointer listener on the next tick.
    await new Promise((resolve) => {
      setTimeout(resolve, 20);
    });
    fireEvent.pointerDown(overlay);
    fireEvent.click(overlay);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(opener));
  });

  it("lands on the main landmark when the save it confirmed has disabled the opener", async () => {
    render(<Saving />);
    const opener = screen.getByRole("button", { name: "open" });
    opener.focus();
    fireEvent.click(opener);
    fireEvent.click(screen.getByRole("button", { name: "confirm" }));
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("main")));
  });

  it("does not steal focus that has moved elsewhere", async () => {
    render(<ReturnHarness />);
    const opener = screen.getByRole("button", { name: "open" });
    const other = screen.getByRole("button", { name: "other" });
    opener.focus();
    fireEvent.click(opener);
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape", code: "Escape" });
    other.focus();
    await new Promise((resolve) => {
      setTimeout(resolve, 20);
    });
    expect(document.activeElement).toBe(other);
  });

  it("falls back to the last pointer target when the opener never took focus", async () => {
    render(<ReturnHarness />);
    const opener = screen.getByRole("button", { name: "open" });
    const active = document.activeElement;
    if (active instanceof HTMLElement || active instanceof SVGElement) {
      active.blur();
    }
    fireEvent.pointerDown(opener);
    fireEvent.click(opener);
    expect(document.activeElement).not.toBe(opener);
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape", code: "Escape" });
    await waitFor(() => expect(document.activeElement).toBe(opener));
  });

  it("does not throw when the opener is gone and lands on the main landmark", async () => {
    render(
      <main>
        <ReturnHarness removable />
      </main>,
    );
    const opener = screen.getByRole("button", { name: "open" });
    opener.focus();
    fireEvent.click(opener);
    fireEvent.click(screen.getByRole("button", { name: "remove opener" }));
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape", code: "Escape" });
    const main = domAs(document.querySelector("main"), HTMLElement);
    await waitFor(() => expect(document.activeElement).toBe(main));
    expect(main.hasAttribute("tabindex")).toBe(false);
  });
});

describe("keyboard inset while open", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("publishes the space above the on-screen keyboard while open", () => {
    // A stand-in visualViewport: 476 of an 812 tall page visible, so 812 - 476 = 336 covered.
    const viewport = Object.assign(new EventTarget(), { height: 476, offsetTop: 0 });
    vi.stubGlobal("visualViewport", viewport);
    vi.spyOn(window, "innerHeight", "get").mockReturnValue(812);
    const { unmount } = render(
      <Dialog open onOpenChange={() => {}} title="Controls">
        x
      </Dialog>,
    );
    expect(document.documentElement.style.getPropertyValue("--keyboard-inset")).toBe("336px");
    unmount();
  });
});

describe("Dialog motion (owner A4, 20 December 2026)", () => {
  it("fades the scrim in on open and out on close", () => {
    const motion = dialogOverlayRecipe.raw()._motionSafe;
    expect(motion?.animationName).toBe("fadeIn");
    expect(motion?._closed?.animationName).toBe("fadeOut");
  });

  it("animates the panel out as well as in, with an exit that differs from the enter", () => {
    // Radix keeps a closing dialog mounted only while a new animation runs on data-state=closed.
    const motion = dialogContentRecipe.raw()._motionSafe;
    expect(motion?.animationName).toEqual({ mdDown: "slideUp", md: "scaleIn" });
    expect(motion?._closed?.animationName).toEqual({ mdDown: "slideOutDown", md: "scaleOut" });
    expect(motion?.animationDuration).toBe("slow");
    expect(motion?._closed?.animationDuration).toBe("base");
    expect(motion?._closed?.animationTimingFunction).toBe("exit");
  });

  it("puts the scrim and the panel on one timing, so neither outlasts the other", () => {
    const overlay = dialogOverlayRecipe.raw()._motionSafe;
    const content = dialogContentRecipe.raw()._motionSafe;
    expect(overlay?.animationDuration).toBe(content?.animationDuration);
    expect(overlay?._closed?.animationDuration).toBe(content?._closed?.animationDuration);
  });
});

describe("Dialog panel corners (app redesign 2.9)", () => {
  it("rounds all four corners at 24px at every width, flush edges included", () => {
    // The web app's look (app-look.css): all four corners, outranking the marketing panel's
    // top-only and flush-edge corners.
    expect(dialogContentRecipe.raw()).toBeDefined();
    expect(appLookRule(':where([data-look="app"]) div[data-dialog] {')).toEqual({
      "border-radius": "var(--radii-tray)",
    });
  });
});

describe("Dialog headerStart", () => {
  it("draws its content in the header row, beside the close button", () => {
    render(
      <Dialog headerStart={<span>Budget</span>} hideTitle onOpenChange={() => {}} open title="T">
        x
      </Dialog>,
    );
    const close = screen.getByRole("button", { name: "Close" });
    const start = screen.getByText("Budget");
    expect(start.parentElement?.parentElement).toBe(close.parentElement);
  });
});

describe("Dialog size screen", () => {
  it("fills the window, and is a window of its own from 1800px", () => {
    const content = dialogContentRecipe.raw({ size: "screen" });
    expect(content.height).toBe("100dvh");
    expect(content.maxWidth).toBe("100%");
    expect(content["@media screen and (min-width: 112.5rem)"]).toMatchObject({
      maxWidth: "1120px",
      height: "auto",
    });
    // No gap round a dialog that fills the window.
    expect(dialogOverlayRecipe.raw({ size: "screen" }).padding).toEqual({ base: "0", md: "0" });
  });

  it("comes in from the left on a phone, with its close button on that side", () => {
    const content = dialogContentRecipe.raw({ size: "screen" });
    expect(content._motionSafe).toMatchObject({
      animationName: { mdDown: "sheetInLeft", md: "scaleIn" },
      _closed: { animationName: { mdDown: "sheetOutLeft", md: "scaleOut" } },
    });
    expect(dialogHeaderRecipe.raw({ size: "screen" }).flexDirection).toEqual({
      base: "row-reverse",
      md: "row",
    });
  });

  it("starts the focus where the caller says, scrolled into view", () => {
    const scrolled = vi.fn();
    render(
      <Dialog
        initialFocus={() => {
          const last = document.getElementById("last");
          if (last) {
            last.getBoundingClientRect = () => new DOMRect(0, 5000, 100, 40);
            last.scrollIntoView = scrolled;
          }
          return last;
        }}
        onOpenChange={() => {}}
        open
        title="T"
      >
        <button type="button">first</button>
        <button id="last" type="button">
          last
        </button>
      </Dialog>,
    );
    expect(document.activeElement?.textContent).toBe("last");
    expect(scrolled).toHaveBeenCalledWith({ block: "nearest", inline: "nearest" });
  });
});
