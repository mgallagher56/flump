import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vite-plus/test";
import { PensionWidget } from "./PensionWidget";
import type { PensionWidgetProps } from "./PensionWidget";

vi.mock("react-router", async () => await vi.importActual("react-router"));

const data: PensionWidgetProps["data"] = {
  totalPensionBalance: 30_000,
  potsCount: 2,
};

const renderWidget = (props: PensionWidgetProps) =>
  render(
    <MemoryRouter>
      <PensionWidget {...props} />
    </MemoryRouter>,
  );

describe("PensionWidget", () => {
  it("with no pot, offers Pension's own add form, not the Accounts page", () => {
    renderWidget({ data: { ...data, potsCount: 0, totalPensionBalance: 0 } });
    expect(screen.getByRole("link", { name: /Add a pension/ }).getAttribute("href")).toBe(
      "/app/pension?add=1",
    );
  });

  it("shows the pots total and its one link", () => {
    renderWidget({ data });
    expect(screen.getByText("£30,000")).toBeTruthy();
    expect(screen.getAllByRole("link")).toHaveLength(1);
  });
});
