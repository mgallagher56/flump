import { Plus } from "@flump/icons/web";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { domAs } from "../../testing";
import { firstPrimaryAction, PageActions } from "./PageActions";
import type { PageAction } from "./PageActions";

const actions = (onAdd = vi.fn(), onCheckIn = vi.fn()): Array<PageAction> => [
  {
    id: "check-in",
    label: "Start monthly check-in",
    variant: "outline",
    href: "/app/accounts?checkIn=1",
    onSelect: onCheckIn,
  },
  { id: "add", label: "Add account", icon: Plus, href: "/app/accounts?add=1", onSelect: onAdd },
];

describe("PageActions", () => {
  it("draws every action in the section spot, in order, from md only", () => {
    const { container } = render(<PageActions actions={actions()} placement="section" />);
    const root = domAs(container.firstElementChild, HTMLElement);
    expect(root.getAttribute("data-shown-at")).toBe("md-up");
    expect(root.className).toContain("d_none");
    expect(root.className).toContain("md:d_flex");
    const links = screen.getAllByRole("link");
    expect(links.map((l) => l.textContent)).toEqual(["Start monthly check-in", "Add account"]);
    expect(links.map((l) => l.id)).toEqual(["check-in", "add"]);
    expect(links.map((l) => l.getAttribute("data-variant"))).toEqual(["outline", "primary"]);
  });

  it("gives the main action a medium button with its icon before the label", () => {
    render(<PageActions actions={actions()} />);
    const add = screen.getByRole("link", { name: "Add account" });
    // md: 24px side padding (sm has 16px).
    expect(add.className).toContain("px_6");
    expect(add.firstElementChild?.tagName.toLowerCase()).toBe("svg");
    expect(add.firstElementChild?.getAttribute("aria-hidden")).toBe("true");
  });

  it("draws only the main action in the header spot, below md, with a -phone id", () => {
    const { container } = render(<PageActions actions={actions()} placement="header" />);
    const root = domAs(container.firstElementChild, HTMLElement);
    expect(root.getAttribute("data-shown-at")).toBe("below-md");
    expect(root.className).toContain("md:d_none");
    const links = screen.getAllByRole("link");
    expect(links).toHaveLength(1);
    expect(links[0]?.id).toBe("add-phone");
    expect(links[0]?.getAttribute("data-testid")).toBe("add-phone");
    // Compact on a phone, as the header actions were, so the headline figure stays in view.
    expect(links[0]?.className).toContain("px_4");
  });

  it("runs onSelect on click and does not follow the link", () => {
    const onAdd = vi.fn();
    render(<PageActions actions={actions(onAdd)} />);
    const notPrevented = fireEvent.click(screen.getByRole("link", { name: "Add account" }));
    expect(notPrevented).toBe(false);
    expect(onAdd).toHaveBeenCalledTimes(1);
  });

  it("follows a link that has no onSelect", () => {
    render(
      <PageActions actions={[{ id: "go", label: "Add account", href: "/app/accounts?add=1" }]} />,
    );
    expect(fireEvent.click(screen.getByRole("link", { name: "Add account" }))).toBe(true);
  });

  it("draws a plain button when there is no link", () => {
    const onAdd = vi.fn();
    render(
      <PageActions
        actions={[{ id: "add-debt", label: "Add a debt", icon: Plus, onSelect: onAdd }]}
      />,
    );
    const button = screen.getByRole("button", { name: "Add a debt" });
    expect(button.getAttribute("type")).toBe("button");
    fireEvent.click(button);
    expect(onAdd).toHaveBeenCalledTimes(1);
  });

  it("draws nothing with no actions, or no primary in the header spot", () => {
    const outlineOnly: Array<PageAction> = [{ id: "c", label: "Check in", variant: "outline" }];
    expect(render(<PageActions actions={[]} />).container.innerHTML).toBe("");
    expect(
      render(<PageActions actions={outlineOnly} placement="header" />).container.innerHTML,
    ).toBe("");
  });

  it("finds the first primary as the page's main action", () => {
    expect(firstPrimaryAction(actions())?.id).toBe("add");
    expect(
      firstPrimaryAction([{ id: "c", label: "Check in", variant: "outline" }]),
    ).toBeUndefined();
    expect(firstPrimaryAction(undefined)).toBeUndefined();
  });
});
