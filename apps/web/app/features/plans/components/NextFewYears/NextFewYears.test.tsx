import type { FeatureKey } from "@flump/api-contract";
import { NEXT_YEARS } from "@flump/copy/nextFewYears";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

vi.mock("react-router", async () => await vi.importActual("react-router"));
const features = vi.hoisted(() => vi.fn<() => ReadonlyArray<FeatureKey> | null>());
vi.mock("~/hooks/useRolloutFeatures", () => ({ useRolloutFeatures: features }));

import { CAR_PLAN, NEXT_YEARS_FACTS, NO_DATES, PLAN_ID } from "../../plans.fixtures";
import { NextFewYears } from "./NextFewYears";
import type { NextFewYearsProps } from "./NextFewYears";

const show = (over: Partial<NextFewYearsProps> = {}) =>
  render(
    <MemoryRouter>
      <NextFewYears
        facts={NEXT_YEARS_FACTS}
        goalsFailed={false}
        needsPlus={false}
        plans={[CAR_PLAN]}
        {...over}
      />
    </MemoryRouter>,
  );
const rows = () =>
  screen
    .getAllByRole("listitem")
    .map((item) => [item.textContent, within(item).getByRole("link").getAttribute("href")]);
const picker = () => screen.getByRole("combobox", { name: NEXT_YEARS.showPlan });

describe("<NextFewYears />", () => {
  beforeEach(() => features.mockReturnValue(null));

  it("lists the dates by year with a label on each estimate, and links each to its page", () => {
    show();
    expect(screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent)).toEqual([
      "2027",
      "2028",
      "Later",
      NEXT_YEARS.assumptions,
    ]);
    expect(rows()).toEqual([
      ["April Car insurance is due.", "/app/budget"],
      ["October Estimate New kitchen could be reached.", "/app/savings"],
      ["October Estimate Car loan could be paid off.", "/app/debt"],
      ["March The fixed rate on Home mortgage ends.", "/app/mortgage"],
      ["August Nursery ends.", "/app/budget"],
      ["2045 Estimate Home mortgage could be paid off.", "/app/mortgage"],
    ]);
    expect(screen.getByText("Children's accounts are not counted.")).toBeDefined();
    expect(document.body.textContent).not.toContain("£");
  });

  it("adds one plan's changes when asked, each called an illustration", async () => {
    show();
    expect(screen.queryByText(/in this plan/)).toBeNull();
    await userEvent.selectOptions(picker(), CAR_PLAN.name);
    const planPage = `/app/plan-a-change/${PLAN_ID}`;
    expect(rows()).toContainEqual([
      "April Illustration Car is in this plan for this month only.",
      planPage,
    ]);
    expect(rows()).toContainEqual(["June Illustration Rent changes in this plan.", planPage]);
    await userEvent.selectOptions(picker(), NEXT_YEARS.noPlan);
    expect(screen.queryByText(/in this plan/)).toBeNull();
  });

  it("offers no plan to pick while none holds a change", () => {
    show({ plans: [{ ...CAR_PLAN, changes: [] }] });
    expect(screen.queryByRole("combobox")).toBeNull();
  });

  it("leaves out the dates of a closed area", () => {
    features.mockReturnValue(["plans", "plus", "savingsGoals"]);
    show({ goalsFailed: true });
    expect(rows().map(([, page]) => page)).toEqual(["/app/budget", "/app/savings", "/app/budget"]);
    expect(screen.getByText(NEXT_YEARS.goalsFailed)).toBeDefined();
  });

  it("says nothing of goals that did not load while goals are closed", () => {
    features.mockReturnValue(["plans"]);
    show({ goalsFailed: true });
    expect(screen.queryByText(NEXT_YEARS.goalsFailed)).toBeNull();
    expect(screen.queryByText(NEXT_YEARS.plus, { exact: false })).toBeNull();
  });

  it("without Flump Plus shows the one line and link, and no date, count or picker", () => {
    show({ needsPlus: true });
    expect(screen.getByText(NEXT_YEARS.plus, { exact: false })).toBeDefined();
    expect(screen.getByRole("link", { name: NEXT_YEARS.plusLink }).getAttribute("href")).toBe(
      "/app/plus",
    );
    expect(screen.queryByRole("listitem")).toBeNull();
    expect(screen.queryByRole("combobox")).toBeNull();
    expect(document.body.textContent).not.toMatch(/\d/);
  });

  it("says when there is nothing to list", () => {
    show({ facts: NO_DATES, plans: [] });
    expect(screen.getByText(NEXT_YEARS.emptyTitle)).toBeDefined();
    expect(screen.getByText(NEXT_YEARS.empty)).toBeDefined();
    expect(screen.queryByText(NEXT_YEARS.assumptions)).toBeNull();
  });
});
