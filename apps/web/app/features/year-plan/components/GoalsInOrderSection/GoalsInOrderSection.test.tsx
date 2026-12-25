import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { expect, it, vi } from "vite-plus/test";
import { GOAL_FACTS, SAVED_ORDER } from "../../fixtures";
import { GoalsInOrderSection } from "./GoalsInOrderSection";
import type { GoalsInOrderSectionProps } from "./GoalsInOrderSection";

vi.mock("react-router", async () => await vi.importActual("react-router"));

const onRetry = vi.fn<() => void>();
const open = (facts: GoalsInOrderSectionProps["facts"]) =>
  render(
    <MemoryRouter>
      <GoalsInOrderSection
        facts={facts}
        onRetry={onRetry}
        order={{
          saved: SAVED_ORDER,
          keep: async () => true,
          saving: false,
          problem: null,
          clearProblem: () => undefined,
        }}
      />
    </MemoryRouter>,
  );

it("has its heading at once, and the order when its code has loaded", async () => {
  open(GOAL_FACTS);
  expect(screen.getByRole("heading", { level: 2 }).textContent).toBe("Goals in order");
  expect((await screen.findByRole("list", { name: "Your order" })).textContent).toContain("Card");
});

it("never says there are no goals when they could not be read, and tries again", async () => {
  open(null);
  expect(screen.getByText("We could not load your goals.")).toBeDefined();
  expect(screen.queryByText(/no goals or debts/)).toBeNull();
  await userEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(onRetry).toHaveBeenCalledTimes(1);
});
