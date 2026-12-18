import { PAGE_HELP_KEYS } from "@flump/api-contract";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { PageHelp } from "./PageHelp";

describe("<PageHelp />", () => {
  it("opens the page's help from the button, and Close closes it", () => {
    render(<PageHelp page="budget" />);
    expect(screen.queryByRole("dialog")).toBeNull();
    // A small icon button: its name is for assistive tech and the pointer's tooltip.
    const button = screen.getByRole("button", { name: "How this page works" });
    expect(button.textContent?.trim()).toBe("");
    expect(button.getAttribute("title")).toBe("How this page works");
    fireEvent.click(button);
    const dialog = screen.getByRole("dialog", { name: "How Budget works" });
    expect(dialog.textContent).toContain("Ballpark figures are fine to start");
    expect(dialog.textContent).toContain(
      "Open this again from the info button at the top of this page.",
    );
    expect(screen.getByTestId("intro-chip").textContent).toBe("Budget");
    // The area's example with its note.
    expect(dialog.querySelector('svg[data-scene="feature-budget"]')).not.toBeNull();
    fireEvent.click(screen.getByTestId("page-help-close"));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("keeps a page with no example to one column: a section's chip, Home's heading alone", () => {
    const { unmount } = render(<PageHelp page="tax" />);
    fireEvent.click(screen.getByTestId("page-help-button"));
    expect(screen.getByTestId("intro-chip").textContent).toBe("Self Assessment");
    // No large stamp filling half the dialog (Marc, 18 Dec 2026): the chip carries the icon.
    expect(screen.getByRole("dialog").querySelector("[data-intro-tiles]")).toBeNull();
    unmount();
    render(<PageHelp page="home" />);
    fireEvent.click(screen.getByTestId("page-help-button"));
    expect(screen.getByRole("dialog", { name: "How Home works" })).toBeDefined();
    expect(screen.queryByTestId("intro-chip")).toBeNull();
  });

  it("has a help for every page that offers one", () => {
    for (const page of PAGE_HELP_KEYS) {
      const { unmount } = render(<PageHelp page={page} />);
      fireEvent.click(screen.getByTestId("page-help-button"));
      expect(screen.getByRole("dialog").id).toBe(`page-help-${page}`);
      unmount();
    }
  });
});
