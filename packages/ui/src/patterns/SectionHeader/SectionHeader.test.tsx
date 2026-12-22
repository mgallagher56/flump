import { PiggyBank, Plus } from "@flump/icons/web";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { domAs } from "../../testing";
import { appLookRule } from "../../testing/appLookRules";
import { SectionHeader } from "./SectionHeader";
import { sectionHeader } from "./SectionHeader.styles";

describe("SectionHeader", () => {
  it("shows a decorative tile, an h2 title and one line of description", () => {
    const { container } = render(
      <SectionHeader
        description="What you can draw on, and how long it would last."
        domain="savings"
        icon={PiggyBank}
        title="Breathing room"
      />,
    );
    const heading = screen.getByRole("heading", { level: 2, name: "Breathing room" });
    expect(heading).toBeDefined();
    expect(screen.getByText("What you can draw on, and how long it would last.")).toBeDefined();
    const tile = container.querySelector("[data-tile-tone]");
    expect(tile?.getAttribute("data-tile-tone")).toBe("sage");
    expect(tile?.getAttribute("aria-hidden")).toBe("true");
  });

  it("sits on the dark section rule (border.section) so sections are clearly separated", () => {
    const { container } = render(<SectionHeader icon={PiggyBank} title="Breathing room" />);
    const root = domAs(container.firstElementChild, HTMLElement);
    expect(root.className).toContain("border.section");
    expect(root.className).not.toContain("border.subtle");
  });

  it("takes the accent tile, a heading level and a heading id", () => {
    const { container } = render(
      <SectionHeader
        as="h3"
        headingId="s-title"
        icon={PiggyBank}
        title="Your details"
        tone="accent"
      />,
    );
    expect(screen.getByRole("heading", { level: 3 }).id).toBe("s-title");
    const tile = domAs(container.querySelector("[data-tile-tone]"), HTMLElement);
    expect(tile.getAttribute("data-tile-tone")).toBe("accent");
    // The stamp in the accounts area's ink (G5), no longer the accent tint.
    expect(appLookRule('[data-tile-tone="accent"] {')["--stamp-ink"]).toBe(
      "var(--colors-chart-accounts)",
    );
  });

  it("pairs id and data-testid, and renders the addon and one action", () => {
    render(
      <SectionHeader
        action={<button type="button">Edit</button>}
        icon={PiggyBank}
        id="details-header"
        title="Your details"
        titleAddon={<span>Estimate</span>}
      />,
    );
    const root = screen.getByTestId("details-header");
    expect(root.id).toBe("details-header");
    expect(screen.getByRole("button", { name: "Edit" })).toBeDefined();
    expect(screen.getByText("Estimate")).toBeDefined();
  });

  it("draws the page's main action before the quiet action, from md, after the heading", () => {
    render(
      <SectionHeader
        action={<button type="button">Edit budget</button>}
        icon={PiggyBank}
        pageActions={[{ id: "add-common", label: "Add common budget items", icon: Plus }]}
        title="Where your money goes"
      />,
    );
    const add = screen.getByRole("button", { name: "Add common budget items" });
    const edit = screen.getByRole("button", { name: "Edit budget" });
    const heading = screen.getByRole("heading", { level: 2 });
    // Reading and focus order: heading, the main action, then "Edit budget".
    expect(heading.compareDocumentPosition(add) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(add.compareDocumentPosition(edit) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(domAs(add.parentElement, HTMLElement).getAttribute("data-shown-at")).toBe("md-up");
    // With a quiet action the slot is drawn at every width.
    expect(domAs(edit.parentElement, HTMLElement).className).not.toContain("d_none");
  });

  it("with only the page's main action, draws no slot below md", () => {
    render(
      <SectionHeader
        icon={PiggyBank}
        pageActions={[{ id: "add-debt", label: "Add a debt", icon: Plus }]}
        title="Your debts"
      />,
    );
    const spot = domAs(
      screen.getByRole("button", { name: "Add a debt" }).parentElement,
      HTMLElement,
    );
    const slot = domAs(spot.parentElement, HTMLElement).className;
    expect(slot).toContain("d_none");
    expect(slot).toContain("md:d_flex");
  });

  it("wraps the actions under the text, the tile staying beside the title (320px, 200% text)", () => {
    const raw = sectionHeader.raw();
    // The tile and the body share a row that never wraps; the body wraps text then actions.
    expect(raw.root?.flexWrap).toBeUndefined();
    expect(raw.body?.flexWrap).toBe("wrap");
    // The text gives way to the actions only down to 9rem (rem: it follows the text size).
    expect(raw.text?.minWidth).toBe("min(100%, 9rem)");
    expect(raw.action?.flexWrap).toBe("wrap");
  });

  it("leaves the description out when none is given", () => {
    const { container } = render(<SectionHeader icon={PiggyBank} title="History" />);
    expect(container.querySelector("p")).toBeNull();
  });
});

describe("SectionHeader title size (app redesign 2.14)", () => {
  it("sets a section h2 at 20px, 24px from lg, with the heading tracking", () => {
    const titleRow = sectionHeader.raw().titleRow;
    expect(titleRow["& h2"]).toEqual({
      fontSize: { base: "xl", lg: "2xl" },
      letterSpacing: "heading",
    });
  });

  it("puts the size on the h2 a PageSection renders", () => {
    render(<SectionHeader icon={PiggyBank} title="Savings" />);
    const heading = screen.getByRole("heading", { level: 2, name: "Savings" });
    expect(heading.parentElement?.className).toContain("[&_h2]:fs_xl");
    expect(heading.parentElement?.className).toContain("[&_h2]:lg:fs_2xl");
  });
});
