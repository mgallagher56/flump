import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { ArrangeBar } from "./ArrangeBar";

const show = (canReset: boolean) => {
  const on = { onAdd: vi.fn(), onReset: vi.fn(), onDone: vi.fn() };
  render(<ArrangeBar canReset={canReset} {...on} />);
  return on;
};

describe("ArrangeBar", () => {
  it("takes focus as it opens, described by how to move a card", () => {
    show(false);
    const bar = screen.getByRole("region", { name: "Changing this page" });
    expect(document.activeElement).toBe(bar);
    expect(bar.getAttribute("aria-describedby")).toBe("home-arrange-hint");
  });

  it("offers the default order only when there is one to go back to", () => {
    const { onReset } = show(true);
    fireEvent.click(screen.getByRole("button", { name: "Reset to default order" }));
    expect(onReset).toHaveBeenCalledOnce();
  });

  it("adds and finishes", () => {
    const { onAdd, onDone } = show(false);
    expect(screen.queryByRole("button", { name: "Reset to default order" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Add a card or chart" }));
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(onAdd).toHaveBeenCalledOnce();
    expect(onDone).toHaveBeenCalledOnce();
  });
});
