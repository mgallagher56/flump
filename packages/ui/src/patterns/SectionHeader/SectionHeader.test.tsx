import { PiggyBank } from "@flump/icons/web";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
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
    // The stamp in the accent ink (G5), no longer the accent tint.
    expect(appLookRule('[data-tile-tone="accent"] {')["--stamp-ink"]).toBe("var(--colors-accent)");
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

  it("with a disclosure, the title is a keyboard button inside the heading, named by the title", async () => {
    const user = userEvent.setup();
    let toggled = 0;
    render(
      <SectionHeader
        description="What you can draw on."
        disclosure={{
          open: false,
          onToggle: () => toggled++,
          controls: "panel",
          summary: "4 months",
        }}
        icon={PiggyBank}
        id="room"
        title="Breathing room"
      />,
    );
    const button = screen.getByRole("button", { name: "Breathing room" });
    expect(button.id).toBe("room-toggle");
    expect(button.getAttribute("aria-controls")).toBe("panel");
    expect(screen.getByRole("heading", { level: 2, name: "Breathing room" })).toBeDefined();
    expect(screen.getByText("4 months").id).toBe("room-summary");
    expect(screen.queryByText("What you can draw on.")).toBeNull();
    button.focus();
    await user.keyboard("{Enter}");
    await user.keyboard(" ");
    expect(toggled).toBe(2);
  });
});
