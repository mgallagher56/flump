import { fireEvent, render, screen, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { describe, expect, it, vi } from "vite-plus/test";
import { ALL_FIGURES } from "../../fixtures";
import { ViewedPage } from "./ViewedPage";
import type { ViewedPageProps } from "./ViewedPage";

vi.mock("react-router", async () => await vi.importActual("react-router"));

const show = (more: Partial<ViewedPageProps> = {}) => {
  const props = {
    name: "Alex",
    currency: "GBP",
    figures: ALL_FIGURES,
    endsOn: "2027-03-25",
    onPrint: vi.fn(),
    onLeave: vi.fn(),
    leaving: false,
    leaveError: null,
    ...more,
  };
  const { container } = render(
    <RouterProvider
      router={createMemoryRouter([{ path: "/", element: <ViewedPage {...props} /> }])}
    />,
  );
  return { ...props, printed: container.querySelector('[data-print-root="page"]') };
};

describe("<ViewedPage />", () => {
  it("is titled by the first name, with the last day under it", () => {
    show();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Alex");
    expect(screen.getByText("Access ends on 25 March 2027")).toBeTruthy();
    expect(screen.getByText("View only")).toBeTruthy();
  });

  it("does without a name when none is saved", () => {
    show({ name: null });
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Shared finances");
  });

  it("prints the figures and what they are, and none of the page's own buttons", () => {
    const { printed, onPrint } = show();
    fireEvent.click(screen.getByRole("button", { name: "Print or save as PDF" }));
    expect(onPrint).toHaveBeenCalledOnce();
    expect(printed?.textContent).toContain("No figure is advice.");
    expect(printed?.querySelector("button, a")).toBeNull();
    expect(printed?.textContent).not.toContain("first and last day you looked");
  });

  it("stops looking only after a check, because it cannot be undone", () => {
    const { onLeave } = show();
    fireEvent.click(screen.getByRole("button", { name: "Stop looking at Alex's finances" }));
    expect(onLeave).not.toHaveBeenCalled();
    const dialog = screen.getByRole("alertdialog", { name: "Stop looking at Alex's finances?" });
    expect(dialog.textContent).toContain("You cannot undo this.");
    fireEvent.click(within(dialog).getByRole("button", { name: "Stop looking" }));
    expect(onLeave).toHaveBeenCalledOnce();
  });

  it("says when stopping did not work", () => {
    show({ leaveError: "We could not stop it." });
    fireEvent.click(screen.getByRole("button", { name: "Stop looking at Alex's finances" }));
    expect(screen.getByRole("alert").textContent).toContain("We could not stop it.");
  });
});
