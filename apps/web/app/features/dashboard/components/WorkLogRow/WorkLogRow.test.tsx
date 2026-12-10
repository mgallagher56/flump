import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vite-plus/test";
import { LOG_WORK_ROUTE, WorkLogRow } from "./WorkLogRow";

vi.mock("react-router", async () => await vi.importActual("react-router"));

describe("<WorkLogRow />", () => {
  it("is a labelled section whose one button opens the work log's add form", () => {
    render(
      <MemoryRouter>
        <WorkLogRow />
      </MemoryRouter>,
    );
    expect(screen.getByRole("region", { name: "Work log and invoicing" })).toBeTruthy();
    expect(screen.getByText("Log hours as you go, then invoice from them.")).toBeTruthy();
    const link = screen.getByRole("link", { name: "Log work" });
    expect(link.getAttribute("href")).toBe(LOG_WORK_ROUTE);
    expect(LOG_WORK_ROUTE).toBe("/app/invoicing#log-work");
  });
});
