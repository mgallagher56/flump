import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { expect, it, vi } from "vite-plus/test";

vi.mock("react-router", async () => await vi.importActual("react-router"));

import { YearPlanControls } from "./YearPlanControls";
import type { YearPlanControlsProps } from "./YearPlanControls";

const show = (over: Partial<YearPlanControlsProps> = {}) => {
  const props = {
    startMonth: null,
    onStartChange: vi.fn(),
    yearsAhead: 0,
    onYearsAheadChange: vi.fn(),
    bills: "landing",
    onBillsChange: vi.fn(),
    ukRules: true,
    ...over,
  } satisfies YearPlanControlsProps;
  render(
    <MemoryRouter>
      <YearPlanControls {...props} />
    </MemoryRouter>,
  );
  return props;
};

it("goes on a year, or back once it has", async () => {
  const first = show();
  await userEvent.click(screen.getByRole("button", { name: "The year after" }));
  expect(first.onYearsAheadChange).toHaveBeenCalledWith(1);
  const second = show({ yearsAhead: 1 });
  await userEvent.click(screen.getByRole("button", { name: "The year before" }));
  expect(second.onYearsAheadChange).toHaveBeenCalledWith(0);
});

it("explains the way bills are counted, and hands on a change", async () => {
  const { onBillsChange } = show();
  expect(screen.getByText(/A bill counts in full in the month it is due/)).toBeDefined();
  await userEvent.click(screen.getByRole("radio", { name: "Spread over the year" }));
  expect(onBillsChange).toHaveBeenCalledWith("spread");
});

it("names the UK tax year only under UK rules", () => {
  show({ ukRules: false });
  expect(screen.queryByRole("option", { name: /tax year/ })).toBeNull();
});

it("links to Plan next year only while it is on", () => {
  show();
  expect(screen.queryByRole("link")).toBeNull();
  show({ showsNextYear: true });
  expect(screen.getByRole("link", { name: "Plan next year" }).getAttribute("href")).toBe(
    "/app/plan-a-change/new?start=next-year",
  );
});
