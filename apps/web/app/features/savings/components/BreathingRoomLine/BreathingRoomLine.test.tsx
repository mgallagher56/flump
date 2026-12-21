import { figureUnknown } from "@flump/finance-engine";
import { SECTION_OPEN_STORAGE_KEY } from "@repo/ui";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createBrowserRouter, MemoryRouter, RouterProvider } from "react-router";
import { describe, expect, it, vi } from "vite-plus/test";
import { BreathingRoom } from "~/features/budget/components/BreathingRoom/BreathingRoom";
import { BreathingRoomLine } from "./BreathingRoomLine";

vi.mock("react-router", async () => await vi.importActual("react-router"));

const renderLine = (months: number | null) =>
  render(
    <MemoryRouter>
      <BreathingRoomLine months={months} />
    </MemoryRouter>,
  );

describe("BreathingRoomLine", () => {
  it("says the figure in Budget's words and links to Budget's section", () => {
    // 33 months is 2 years 9 months: 33 = 2 x 12 + 9.
    renderLine(33);
    const line = screen.getByTestId("savings-breathing-room");
    expect(line.textContent).toBe(
      "Breathing room: about 2 years 9 months. See how long your money lasts",
    );
    expect(line.querySelector('[data-figure="monthsOfCover"]')?.textContent).toBe(
      "about 2 years 9 months",
    );
    const link = screen.getByRole("link", { name: "See how long your money lasts" });
    expect(link.getAttribute("href")).toBe("/app/budget#breathing-room");
  });

  it("shows nothing while breathing room is unknown", () => {
    const { container } = renderLine(null);
    expect(container.textContent).toBe("");
  });

  it("keeps a real short figure: 1 month", () => {
    renderLine(1);
    expect(screen.getByTestId("savings-breathing-room").textContent).toContain(
      "Breathing room: about 1 month.",
    );
  });

  it("opens Budget's section, closed by default, when the link is followed", async () => {
    localStorage.removeItem(SECTION_OPEN_STORAGE_KEY);
    window.history.replaceState(null, "", "/app/savings");
    // A browser router, so the link changes the real address the section reads on arrival.
    const router = createBrowserRouter([
      { path: "/app/savings", element: <BreathingRoomLine months={33} /> },
      {
        path: "/app/budget",
        element: <BreathingRoom figure={figureUnknown(["budgetEssentials"], "not-set")} />,
      },
    ]);
    render(<RouterProvider router={router} />);
    fireEvent.click(screen.getByRole("link", { name: "See how long your money lasts" }));
    const toggle = await screen.findByRole("button", { name: /^How long your money lasts/ });
    await waitFor(() => expect(toggle.getAttribute("aria-expanded")).toBe("true"));
    // Arriving by the link is not the reader's choice, so nothing is remembered.
    expect(localStorage.getItem(SECTION_OPEN_STORAGE_KEY)).toBeNull();
    router.dispose();
    window.history.replaceState(null, "", "/");
  });
});
