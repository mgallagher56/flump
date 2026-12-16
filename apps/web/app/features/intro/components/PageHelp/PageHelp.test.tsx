import { PAGE_HELP_KEYS } from "@flump/api-contract";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { PageHelp } from "./PageHelp";

describe("<PageHelp />", () => {
  it("opens the page's help from the button, and Close closes it", () => {
    render(<PageHelp page="budget" />);
    expect(screen.queryByRole("dialog")).toBeNull();
    const button = screen.getByTestId("page-help-button");
    expect(button.textContent).toBe("How this page works");
    fireEvent.click(button);
    const dialog = screen.getByRole("dialog", { name: "How Budget works" });
    expect(dialog.textContent).toContain("Ballpark figures are fine to start");
    expect(dialog.textContent).toContain("Open this again from How this page works.");
    expect(screen.getByTestId("intro-chip").textContent).toBe("Budget");
    // The area's example with its note.
    expect(dialog.querySelector('svg[data-scene="feature-budget"]')).not.toBeNull();
    fireEvent.click(screen.getByTestId("page-help-close"));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("shows a section page's stamp and name, and Home's stamp with no chip", () => {
    const { unmount } = render(<PageHelp page="tax" />);
    fireEvent.click(screen.getByTestId("page-help-button"));
    expect(screen.getByTestId("intro-chip").textContent).toBe("Self Assessment");
    expect(screen.getByRole("dialog").querySelector("[data-intro-tiles]")).not.toBeNull();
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
