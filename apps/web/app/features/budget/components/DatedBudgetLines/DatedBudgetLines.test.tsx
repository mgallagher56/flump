import { SECTION_OPEN_STORAGE_KEY } from "@repo/ui";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vite-plus/test";
import { sampleBudgetEntries } from "../../sampleBudgetEntries";
import { DatedBudgetLines } from "./DatedBudgetLines";

const line = (over: Partial<ReturnType<typeof sampleBudgetEntries>[number]>) => ({
  ...sampleBudgetEntries()[1],
  ...over,
});
const change = { id: "n", name: "Nursery", isIncome: false, notSet: false };

describe("DatedBudgetLines", () => {
  beforeEach(() => localStorage.removeItem(SECTION_OPEN_STORAGE_KEY));

  it("shows nothing for a budget with no dates", () => {
    const { container } = render(
      <DatedBudgetLines changes={[]} ended={[]} month="2026-12" upcoming={[]} />,
    );
    expect(container.childElementCount).toBe(0);
  });

  it("says each month's changes, and what is left over or short then", () => {
    render(
      <DatedBudgetLines
        changes={[
          {
            month: "2027-01",
            changes: [{ ...change, kind: "starts", monthlyBefore: 0, monthlyAfter: 850 }],
            leftOver: -120,
          },
          {
            month: "2027-09",
            changes: [{ ...change, kind: "ends", monthlyBefore: 850, monthlyAfter: 0 }],
            leftOver: 730,
          },
          {
            month: "2027-10",
            changes: [{ ...change, kind: "changes", monthlyBefore: 10, monthlyAfter: 20 }],
            leftOver: null,
          },
        ]}
        ended={[]}
        month="2026-12"
        upcoming={[]}
      />,
    );
    const january = screen.getByRole("list", { name: "January 2027" });
    expect(january.textContent).toContain("NurseryStarts at £850 a month");
    expect(january.textContent).toContain("Short that month£120");
    const september = screen.getByRole("list", { name: "September 2027" });
    expect(september.textContent).toContain("£850 a month is no longer counted");
    expect(september.textContent).toContain("Left over that month£730");
    // Without an income row, or with a linked line not set, what is left over is unknown.
    expect(screen.getByRole("list", { name: "October 2027" }).textContent).not.toContain(
      "that month",
    );
  });

  it("keeps what is left over in view however many entries change in one month", () => {
    render(
      <DatedBudgetLines
        changes={[
          {
            month: "2027-01",
            changes: Array.from({ length: 12 }, (_, index) => ({
              ...change,
              id: `n${index}`,
              kind: "starts" as const,
              monthlyBefore: 0,
              monthlyAfter: 10,
            })),
            leftOver: 5,
          },
        ]}
        ended={[]}
        month="2026-12"
        upcoming={[]}
      />,
    );
    expect(screen.getByText("Left over that month")).toBeDefined();
  });

  it("lists entries yet to start and ended ones apart, closed to a count", () => {
    render(
      <DatedBudgetLines
        changes={[]}
        ended={[line({ id: "e", name: "Old flat", amount: 700, endMonth: "2026-10" })]}
        month="2026-12"
        upcoming={[line({ id: "u", name: "Clubs", amount: 40, startMonth: "2028-10" })]}
      />,
    );
    const upcoming = screen.getByTestId("budget-upcoming");
    expect(upcoming.textContent).toContain("1 entry");
    fireEvent.click(within(upcoming).getByRole("button", { name: /Coming up/ }));
    expect(within(upcoming).getByRole("list").textContent).toContain(
      "ClubsStarts October 2028.£40",
    );
    const ended = screen.getByTestId("budget-ended");
    fireEvent.click(within(ended).getByRole("button", { name: /Ended/ }));
    expect(within(ended).getByRole("list").textContent).toContain(
      "Old flatEnded October 2026.£700",
    );
  });
});
