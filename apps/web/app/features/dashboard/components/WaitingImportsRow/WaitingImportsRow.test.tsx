import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vite-plus/test";
import { WaitingImportsRow } from "./WaitingImportsRow";

vi.mock("react-router", async () => await vi.importActual("react-router"));

const show = (waiting: number) =>
  render(
    <MemoryRouter>
      <WaitingImportsRow waiting={waiting} />
    </MemoryRouter>,
  );

describe("WaitingImportsRow", () => {
  it("says how many imports wait and opens Imports", () => {
    show(2);
    const row = screen.getByRole("region", { name: "Imports to review" });
    expect(row.textContent).toContain("2 imports are waiting for your review.");
    expect(screen.getByRole("link", { name: "Review them" }).getAttribute("href")).toBe(
      "/app/imports",
    );
  });

  it("draws nothing when none waits", () => {
    expect(show(0).container.innerHTML).toBe("");
  });
});
