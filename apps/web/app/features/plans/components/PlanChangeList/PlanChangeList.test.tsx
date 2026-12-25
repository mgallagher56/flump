import { PLAN_USE } from "@flump/copy/planAChange";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vite-plus/test";
vi.mock("react-router", async () => await vi.importActual("react-router"));

import { CAR, CAR_CHANGE } from "../../plans.fixtures";
import type { PlanUseStep } from "../../planUse";
import { PlanChangeList } from "./PlanChangeList";

const elsewhere: PlanUseStep = {
  kind: "words",
  words: PLAN_USE.elsewhere.savings,
  link: { to: "/app/accounts/a1", label: PLAN_USE.goTo.savings },
};
const setup = (step: PlanUseStep | null, over: { busy?: boolean; outside?: boolean } = {}) => {
  const props = { onEdit: vi.fn(), onRemove: vi.fn() };
  render(
    <MemoryRouter>
      <PlanChangeList
        busy={over.busy ?? false}
        changes={[CAR_CHANGE]}
        labelledBy="heading"
        status={new Map([[CAR, over.outside ? "outside" : "counted"]])}
        stepOf={() => step}
        {...props}
      />
    </MemoryRouter>,
  );
  return { ...props, user: userEvent.setup() };
};

describe("<PlanChangeList />", () => {
  it("says where a figure is changed only once asked, and moves there", async () => {
    const { user } = setup(elsewhere);
    expect(screen.queryByText(PLAN_USE.elsewhere.savings, { exact: false })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Use in my budget: Car" }));
    const note = screen.getByText(PLAN_USE.elsewhere.savings, { exact: false });
    expect(document.activeElement).toBe(note);
    expect(screen.getByRole("link", { name: PLAN_USE.goTo.savings }).getAttribute("href")).toBe(
      "/app/accounts/a1",
    );
  });

  it("names the change each button is for", async () => {
    const { user, onEdit, onRemove } = setup(null);
    await user.click(screen.getByRole("button", { name: "Edit Car" }));
    expect(onEdit).toHaveBeenCalledExactlyOnceWith(CAR_CHANGE);
    await user.click(screen.getByRole("button", { name: "Remove Car" }));
    expect(onRemove).toHaveBeenCalledExactlyOnceWith(CAR_CHANGE);
    expect(screen.queryByText(PLAN_USE.use)).toBeNull();
  });

  it("does not offer a change that counts for nothing, and still lets it be edited", () => {
    setup(elsewhere, { outside: true });
    expect(screen.getByText(PLAN_USE.outside)).toBeDefined();
    expect(screen.queryByText(PLAN_USE.use)).toBeNull();
    expect(screen.getByRole("button", { name: "Edit Car" })).toBeDefined();
  });

  it("holds every row while a form is open", () => {
    setup(elsewhere, { busy: true });
    expect(screen.queryByRole("button")).toBeNull();
  });
});
