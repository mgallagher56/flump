import type { GoalOrderEntry } from "@flump/finance-engine";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { expect, it, vi } from "vite-plus/test";
import { GOAL_FACTS, SAVED_ORDER } from "../../fixtures";
import { GoalOrderPlanner } from "./GoalOrderPlanner";
import type { GoalOrderPlannerProps } from "./GoalOrderPlanner";

vi.mock("react-router", async () => await vi.importActual("react-router"));

const clearProblem = vi.fn<() => void>();
const keep = vi.fn<(order: Array<GoalOrderEntry>) => Promise<boolean>>();

const open = ({
  facts = GOAL_FACTS,
  order,
}: {
  facts?: GoalOrderPlannerProps["facts"];
  order?: Partial<GoalOrderPlannerProps["order"]>;
} = {}) => {
  clearProblem.mockReset();
  keep.mockReset().mockResolvedValue(true);
  render(
    <MemoryRouter>
      <GoalOrderPlanner
        facts={facts}
        order={{ saved: SAVED_ORDER, keep, saving: false, problem: null, clearProblem, ...order }}
      />
    </MemoryRouter>,
  );
};
const button = (name: string) => screen.getByRole("button", { name });
const rows = (list: string) =>
  within(screen.getByRole("list", { name: list }))
    .getAllByRole("listitem")
    .map((row) => row.textContent);

it("shows the month for each one in the saved order, and the rest with no month in it", async () => {
  open();
  expect(screen.getByText("Your budget leaves £95 each month.")).toBeDefined();
  const [card, holiday] = rows("Your order");
  expect(card).toContain("In this orderSeptember 2027");
  expect(card).toContain("At what you pay nowDecember 2028");
  expect(holiday).toContain("In this orderFebruary 2028");
  expect(holiday).toContain("Your own dateJune 2028");
  expect(rows("Not in your order")).toHaveLength(1);
  expect(rows("Not in your order")[0]).not.toContain("In this order");
  expect(screen.queryByRole("button", { name: "Keep this order" })).toBeNull();
});

it("sets an order being tried beside the saved one, and keeps it only when asked", async () => {
  open();
  await userEvent.click(button("Move Holiday up"));
  const [holiday, card] = rows("This order");
  expect(holiday).toContain("In this orderAugust 20276 months earlier");
  expect(card).toContain("In this orderFebruary 20285 months later");
  expect(card).toContain("In your saved orderSeptember 2027");
  expect(document.activeElement).toBe(button("Move Holiday up"));
  expect(await screen.findByText("Holiday is now 1 of 2.", {}, { timeout: 3000 })).toBeDefined();
  expect(keep).not.toHaveBeenCalled();
  await userEvent.click(button("Keep this order"));
  expect(keep).toHaveBeenCalledWith([SAVED_ORDER[1], SAVED_ORDER[0]]);
  expect(await screen.findByText("Your order is saved.", {}, { timeout: 3000 })).toBeDefined();
});

it("goes back to the saved order", async () => {
  open();
  await userEvent.click(button("Take out of the order: Card"));
  expect(document.activeElement).toBe(button("Add to the order: Card"));
  await userEvent.click(button("Back to your order"));
  expect(rows("Your order")[0]).toContain("Card");
});

it("starts empty, and takes the first one that is added", async () => {
  open({ order: { saved: [] } });
  expect(screen.getByText(/^Your order is empty/)).toBeDefined();
  await userEvent.click(button("Add to the order: Holiday"));
  expect(document.activeElement).toBe(button("Take out of the order: Holiday"));
  expect(rows("This order")).toHaveLength(1);
  expect(screen.queryByRole("button", { name: "Back to your order" })).toBeNull();
});

it("does nothing when the first one is moved up", async () => {
  open();
  await userEvent.click(button("Move Card up"));
  expect(rows("Your order")[0]).toContain("Card");
});

it("keeps the order being tried when it is not saved", async () => {
  open({ order: { problem: "failed" } });
  keep.mockResolvedValue(false);
  await userEvent.click(button("Move Holiday up"));
  await userEvent.click(button("Keep this order"));
  expect(clearProblem).toHaveBeenCalledTimes(1);
  expect(rows("This order")[0]).toContain("Holiday");
  expect(screen.getByText("We could not save your order. Try again.")).toBeDefined();
});

it("says that keeping an order is part of Plus", async () => {
  open({ order: { problem: "plus" } });
  expect(screen.getByText("Keeping an order of your goals is part of Flump Plus.")).toBeDefined();
});

it("gives no month while a payment may not be in the budget, and links to the budget", async () => {
  const items = GOAL_FACTS.items.map((item) => ({ ...item, inBudget: item.kind !== "debt" }));
  open({ facts: { ...GOAL_FACTS, items } });
  expect(
    screen.getByText(/cannot tell whether your budget counts the payment to Card/),
  ).toBeDefined();
  expect(screen.getByRole("link", { name: "Link a budget entry" }).getAttribute("href")).toBe(
    "/app/budget",
  );
  expect(rows("Your order")[0]).not.toContain("In this order");
});

it("says there is nothing to line up, and why a goal is not there", async () => {
  open({ facts: { ...GOAL_FACTS, items: [], withoutAmount: ["Sofa"] } });
  expect(screen.getByText("You have no goals or debts to line up")).toBeDefined();
  expect(screen.getByText("Sofa has no amount, so it cannot take a place yet.")).toBeDefined();
});

it("keeps the place of a saved goal that has no row, such as one already reached", async () => {
  const reached = { kind: "goal", id: "reached" };
  open({ order: { saved: [reached, ...SAVED_ORDER] } });
  await userEvent.click(button("Move Holiday up"));
  await userEvent.click(button("Keep this order"));
  expect(keep).toHaveBeenCalledWith([reached, SAVED_ORDER[1], SAVED_ORDER[0]]);
});

it("leaves a move made while an order is being saved", async () => {
  const saving = Promise.withResolvers<boolean>();
  open();
  keep.mockReturnValue(saving.promise);
  await userEvent.click(button("Move Holiday up"));
  await userEvent.click(button("Keep this order"));
  await userEvent.click(button("Take out of the order: Card"));
  await act(async () => saving.resolve(true));
  expect(rows("This order")).toHaveLength(1);
});
