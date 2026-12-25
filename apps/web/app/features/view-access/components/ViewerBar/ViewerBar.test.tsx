import { fireEvent, render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { describe, expect, it, vi } from "vite-plus/test";
import { ViewerBar } from "./ViewerBar";

vi.mock("react-router", async () => await vi.importActual("react-router"));

describe("<ViewerBar />", () => {
  it("says view only, and offers the list, printing and signing out", () => {
    const onPrint = vi.fn();
    render(
      <RouterProvider
        router={createMemoryRouter([{ path: "/", element: <ViewerBar onPrint={onPrint} /> }])}
      />,
    );
    expect(screen.getByText("View only")).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Everyone who shares with you" }).getAttribute("href"),
    ).toBe("/view");
    fireEvent.click(screen.getByRole("button", { name: "Print or save as PDF" }));
    expect(onPrint).toHaveBeenCalledOnce();
    // `watchLogoutForms` clears this browser's own data on this form's submit.
    const form = screen.getByRole("button", { name: "Sign out" }).closest("form");
    expect(form?.getAttribute("action")).toBe("/logout");
    expect(form?.getAttribute("method")).toBe("post");
  });

  it("leaves out what does not apply on the list", () => {
    render(
      <RouterProvider
        router={createMemoryRouter([{ path: "/", element: <ViewerBar onList /> }])}
      />,
    );
    expect(screen.queryByRole("link", { name: "Everyone who shares with you" })).toBeNull();
    expect(screen.queryByRole("button", { name: /Print/ })).toBeNull();
  });
});
