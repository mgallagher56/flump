import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vite-plus/test";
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
});
