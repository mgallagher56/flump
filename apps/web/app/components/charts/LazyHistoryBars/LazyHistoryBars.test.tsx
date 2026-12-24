import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { LazyHistoryBars } from "./LazyHistoryBars";

const bar = (id: string, value: number) => ({ id, value, isCurrent: false });

describe("<LazyHistoryBars />", () => {
  it("draws nothing, not even a card, without a history", () => {
    const { container } = render(<LazyHistoryBars card bars={[]} id="b" of="invoices" />);
    expect(container.innerHTML).toBe("");
  });

  it("draws the chart once its code has loaded", async () => {
    render(<LazyHistoryBars bars={[bar("2026-10", 5), bar("2026-11", 0)]} id="b" of="invoices" />);
    expect(screen.queryByRole("figure")).toBeNull();
    const chart = await screen.findByRole("figure", { name: "Paid each month" });
    expect(chart.textContent).toContain("£5.00 paid from October 2026 to November 2026.");
  });
});
