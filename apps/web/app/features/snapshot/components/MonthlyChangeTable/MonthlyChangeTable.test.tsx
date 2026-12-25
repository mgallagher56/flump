import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { MonthlyChangeTable } from "./MonthlyChangeTable";

describe("MonthlyChangeTable", () => {
  it("labels a calculated or confirmed figure wherever it appears (R2-5)", () => {
    render(
      <MonthlyChangeTable
        month="2026-11"
        previousMonth="2026-10"
        rows={[
          {
            accountId: "m",
            name: "Mortgage",
            isLiability: true,
            previous: 186_550,
            current: 185_999.56,
            effect: 550.44,
            carried: false,
            currentSource: "calculated",
          },
          {
            accountId: "p",
            name: "Pension",
            isLiability: false,
            previous: 9000,
            current: 9000,
            effect: 0,
            carried: false,
            currentSource: "confirmed",
          },
        ]}
      />,
    );
    expect(screen.getByText("Calculated")).toBeDefined();
    // "Confirmed", not "No change": a confirmed figure can sit beside a non-zero change.
    expect(screen.getByText("Confirmed")).toBeDefined();
    expect(screen.queryByText("No change")).toBeNull();
  });

  it("says an account had nothing recorded by the earlier month, never £0", () => {
    render(
      <MonthlyChangeTable
        month="2025-12"
        previousMonth="2024-12"
        rows={[
          {
            accountId: "i",
            name: "ISA",
            isLiability: false,
            previous: null,
            current: 5000,
            effect: 5000,
            carried: false,
          },
        ]}
      />,
    );
    const row = screen.getByRole("rowheader", { name: "ISA" }).closest("tr");
    expect(row?.textContent).toContain("Not recorded");
    expect(row?.textContent).not.toContain("£0");
  });

  it("shows each account's effect on net worth: a debt that falls is a positive effect", () => {
    render(
      <MonthlyChangeTable
        month="2026-10"
        previousMonth="2026-09"
        rows={[
          {
            accountId: "m",
            name: "Mortgage",
            isLiability: true,
            previous: 150_000,
            current: 149_500,
            effect: 500,
            carried: false,
          },
          {
            accountId: "c",
            name: "Current account",
            isLiability: false,
            previous: 2000,
            current: 2300,
            effect: 300,
            carried: true,
          },
          {
            accountId: "p",
            name: "Old pension",
            isLiability: false,
            previous: 9000,
            current: 9000,
            effect: 0,
            carried: true,
            addedLater: true,
          },
        ]}
      />,
    );
    expect(screen.getByRole("columnheader", { name: "Effect on net worth" })).toBeDefined();
    expect(screen.queryByText("Debts show the amount owed.")).toBeNull();
    expect(screen.queryByRole("heading")).toBeNull();
    const mortgage = screen.getByRole("rowheader", { name: "Mortgage (owed)" }).closest("tr");
    expect(mortgage?.textContent).toContain("£149,500");
    expect(mortgage?.textContent).toContain("+\u2060£500");
    expect(mortgage?.textContent).toContain("up £500");
    const current = screen.getByRole("rowheader", { name: "Current account" }).closest("tr");
    expect(current?.textContent).toContain("+\u2060£300");
    expect(current?.textContent).toContain("Carried forward");
    const pension = screen.getByRole("rowheader", { name: "Old pension" }).closest("tr");
    expect(pension?.textContent).toContain("Added later");
    expect(pension?.textContent).not.toContain("Carried forward");
  });
});
