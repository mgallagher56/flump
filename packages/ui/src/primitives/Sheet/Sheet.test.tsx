import { motionKeyframes } from "@flump/tokens";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { domAs } from "../../testing";
import { Sheet } from "./Sheet";
import {
  sheetBodyRecipe,
  sheetContentRecipe,
  sheetFooterRecipe,
  sheetHeaderRecipe,
} from "./Sheet.styles";

const ReturnHarness = () => {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        open
      </button>
      <Sheet open={open} onOpenChange={setOpen} title="Controls">
        <button type="button">inside</button>
      </Sheet>
    </>
  );
};

describe("Sheet primitive", () => {
  it("renders nothing while closed", () => {
    render(
      <Sheet open={false} onOpenChange={() => {}} title="Controls">
        x
      </Sheet>,
    );
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("exposes role=dialog, aria-modal, a name and a description", () => {
    render(
      <Sheet open onOpenChange={() => {}} title="Adjust inputs" description="Changes apply live">
        <input aria-label="Rate" />
      </Sheet>,
    );
    const sheet = screen.getByRole("dialog", { name: "Adjust inputs" });
    expect(sheet.getAttribute("aria-modal")).toBe("true");
    const desc = document.getElementById(sheet.getAttribute("aria-describedby") ?? "");
    expect(desc?.textContent).toBe("Changes apply live");
  });

  it("omits aria-describedby without a description", () => {
    render(
      <Sheet open onOpenChange={() => {}} title="Controls">
        x
      </Sheet>,
    );
    expect(screen.getByRole("dialog").hasAttribute("aria-describedby")).toBe(false);
  });

  it("keeps a hidden title in the accessibility tree", () => {
    render(
      <Sheet open onOpenChange={() => {}} title="Controls" hideTitle>
        x
      </Sheet>,
    );
    expect(screen.getByRole("dialog", { name: "Controls" })).toBeDefined();
  });

  it("closes on Escape and via the labelled close button", () => {
    const onOpenChange = vi.fn();
    render(
      <Sheet open onOpenChange={onOpenChange} title="Controls" closeLabel="Close controls">
        x
      </Sheet>,
    );
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape", code: "Escape" });
    expect(onOpenChange).toHaveBeenCalledWith(false);
    fireEvent.click(screen.getByRole("button", { name: "Close controls" }));
    expect(onOpenChange).toHaveBeenCalledTimes(2);
  });

  it("traps focus inside and returns it to the opener", async () => {
    render(<ReturnHarness />);
    const opener = screen.getByRole("button", { name: "open" });
    opener.focus();
    fireEvent.click(opener);
    expect(screen.getByRole("dialog").contains(document.activeElement)).toBe(true);
    expect(document.querySelectorAll("[data-radix-focus-guard]").length).toBeGreaterThan(0);
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape", code: "Escape" });
    await waitFor(() => expect(document.activeElement).toBe(opener));
  });

  it("keeps the footer outside the scrolling body", () => {
    render(
      <Sheet
        open
        onOpenChange={() => {}}
        title="T"
        side="right"
        footer={<button type="button">Apply</button>}
      >
        <p>body</p>
      </Sheet>,
    );
    const body = domAs(screen.getByText("body").parentElement, HTMLElement);
    const apply = screen.getByRole("button", { name: "Apply" });
    expect(body.contains(apply)).toBe(false);
    expect(screen.getByRole("dialog").contains(apply)).toBe(true);
  });

  it("renders through a portal on document.body", () => {
    render(
      <Sheet open onOpenChange={() => {}} title="T">
        x
      </Sheet>,
    );
    expect(screen.getByRole("dialog").parentElement).toBe(document.body);
  });

  it("has no decorative grab handle and is sized to its content (P31)", () => {
    render(
      <Sheet open onOpenChange={() => {}} title="T">
        <p>body</p>
      </Sheet>,
    );
    const sheet = screen.getByRole("dialog");
    // First child is the header (title and close), not an aria-hidden handle bar.
    expect(sheet.querySelector(":scope > [aria-hidden='true']")).toBeNull();
    expect(sheet.className).toContain("h_auto");
  });

  // jsdom has no layout, so these read the resolved style declarations; the SideRight story
  // checks the real layout (footer pinned to the bottom of the full-height sheet).
  it("bottom sheet body sizes to its content and never grows into an empty band (P31)", () => {
    const style = sheetBodyRecipe.raw({ side: "bottom" }) as { flex?: unknown };
    // flex-grow 0: no empty band; flex-shrink 1: it still shrinks to the height cap and scrolls.
    expect(style.flex).toBe("0 1 auto");
  });

  it("right sheet body grows from md so the footer sits at the bottom of the full-height sheet", () => {
    const style = sheetBodyRecipe.raw({ side: "right" }) as { flex?: unknown };
    // Under md the right sheet is a bottom sheet, so it keeps the content-sized body.
    expect(style.flex).toEqual({ base: "0 1 auto", md: "1 1 auto" });
  });

  it("keeps room inside the scrolling body, so fields and focus rings are never cut at its edges", () => {
    const style = sheetBodyRecipe.raw({ side: "bottom" });
    // The body reaches 2 into the sheet's own padding and pads itself by the same 2, so content
    // stays where it was but a 2px focus ring with a 2px offset, or a scrollbar, has room.
    expect(style.marginInline).toBe("-2");
    expect(style.paddingInline).toBe("2");
  });

  it("scrolls as one piece while the keyboard is open, so the fields get the room", () => {
    const keyboard = "html[data-keyboard-open] &";
    const content = sheetContentRecipe.raw({ side: "bottom" });
    const body = sheetBodyRecipe.raw({ side: "bottom" });
    expect(content[keyboard]).toEqual({ overflowY: "auto", overscrollBehavior: "contain" });
    // The body stops being its own scroller and takes its full height.
    expect(body[keyboard]).toEqual({ flex: "none", overflowY: "visible" });
    // Header and buttons scroll with the fields instead of holding their room.
    expect(sheetHeaderRecipe.raw().flexShrink).toBe(0);
    expect(sheetFooterRecipe.raw().flexShrink).toBe(0);
  });

  it("comes all the way from its edge, as far as it goes on the way out", () => {
    expect(motionKeyframes.sheetUp.from).toEqual(motionKeyframes.sheetDown.to);
    expect(motionKeyframes.sheetInRight.from).toEqual(motionKeyframes.sheetOutRight.to);
  });

  it("slides in solid: the sheet never fades, so the page never shows through it", () => {
    const bottom = sheetContentRecipe.raw({ side: "bottom" })._motionSafe;
    expect(bottom?.animationName).toBe("sheetUp");
    expect(bottom?._closed?.animationName).toBe("sheetDown");
    // The right sheet is a bottom sheet under md and a side sheet from md, with no overlap.
    const right = sheetContentRecipe.raw({ side: "right" })._motionSafe;
    expect(right?.animationName).toEqual({ mdDown: "sheetUp", md: "sheetInRight" });
    expect(right?._closed?.animationName).toEqual({ mdDown: "sheetDown", md: "sheetOutRight" });
    for (const name of ["sheetUp", "sheetInRight", "sheetDown", "sheetOutRight"] as const) {
      const frames = motionKeyframes[name];
      expect(JSON.stringify(frames)).not.toContain("opacity");
    }
  });

  it("passes its side to the body", () => {
    render(
      <Sheet open onOpenChange={() => {}} side="right" title="T">
        <p>body</p>
      </Sheet>,
    );
    expect(domAs(screen.getByText("body").parentElement, HTMLElement).className).toBe(
      sheetBodyRecipe({ side: "right" }),
    );
  });

  it("names its surface and side on the dialog element", () => {
    const { rerender } = render(
      <Sheet open onOpenChange={() => {}} title="T">
        x
      </Sheet>,
    );
    expect(screen.getByRole("dialog").getAttribute("data-sheet-side")).toBe("bottom");
    rerender(
      <Sheet open onOpenChange={() => {}} side="right" title="T">
        x
      </Sheet>,
    );
    expect(screen.getByRole("dialog").getAttribute("data-sheet-side")).toBe("right");
  });

  it("pads the sides and the side sheet's top by the safe-area insets (P15)", () => {
    render(
      <Sheet open onOpenChange={() => {}} side="right" title="T">
        x
      </Sheet>,
    );
    const cls = screen.getByRole("dialog").className;
    expect(cls).toContain("env(safe-area-inset-left,_0px)");
    expect(cls).toContain("env(safe-area-inset-right,_0px)");
    expect(cls).toContain("env(safe-area-inset-top,_0px)");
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
      <Sheet open onOpenChange={() => {}} title="Controls">
        x
      </Sheet>,
    );
    expect(document.documentElement.style.getPropertyValue("--keyboard-inset")).toBe("336px");
    unmount();
  });
});

describe("Sheet panel corners (app redesign 2.9)", () => {
  const corners = [
    "borderTopLeftRadius",
    "borderTopRightRadius",
    "borderBottomLeftRadius",
    "borderBottomRightRadius",
  ] as const;

  it.each(["bottom", "right"] as const)(
    "a %s sheet rounds all four corners at 24px, flush edges included",
    (side) => {
      const style = sheetContentRecipe.raw({ side });
      expect(style.borderRadius).toBe("tray");
      for (const corner of corners) {
        expect(style[corner], corner).toBeUndefined();
      }
      const md = style.md ?? {};
      expect(md.borderRadius).toBeUndefined();
      for (const corner of corners) {
        expect(md[corner], `md ${corner}`).toBeUndefined();
      }
    },
  );
});
