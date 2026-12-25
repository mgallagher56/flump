import { AI_SET_UP } from "@flump/copy/aiSetUp";
import { PLAN_ACTION } from "@flump/copy/plan";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vite-plus/test";
import { PORTAL_FAILED } from "../PlanSection/PlanSection";
import { PlusConfirming } from "./PlusConfirming";

const { revalidate } = vi.hoisted(() => ({ revalidate: vi.fn<() => Promise<undefined>>() }));
const { start, session } = vi.hoisted(() => ({
  start: vi.fn(),
  session: { outcome: "" },
}));
vi.mock("~/features/plus/useBillingSession", () => ({
  useBillingSession: () => ({ start, pending: false, outcome: session.outcome || null }),
}));
vi.mock("react-router", () => ({ useRevalidator: () => ({ revalidate }) }));

it("takes the focus from the button that went, and reads the plan again only on a press", async () => {
  const read = Promise.withResolvers<undefined>();
  revalidate.mockReturnValue(read.promise);
  render(<PlusConfirming />);
  expect(document.activeElement).toBe(screen.getByTestId("plus-confirming"));
  expect(screen.getByRole("status").textContent).toContain(AI_SET_UP.before.confirming);
  expect(revalidate).not.toHaveBeenCalled();
  const again = screen.getByRole("button", { name: AI_SET_UP.before.checkAgain });
  fireEvent.click(again);
  expect(revalidate).toHaveBeenCalledTimes(1);
  expect(again.getAttribute("aria-busy")).toBe("true");
  await act(async () => read.resolve(undefined));
  expect(again.getAttribute("aria-busy")).not.toBe("true");
});

it("leads to the payment page in Stripe, for a payment that never gets confirmed", () => {
  render(<PlusConfirming />);
  fireEvent.click(screen.getByRole("button", { name: PLAN_ACTION.manageSubscription }));
  expect(start).toHaveBeenCalledWith("portal");
});

it("says so when the payment page in Stripe does not open", () => {
  const { rerender } = render(<PlusConfirming />);
  expect(screen.queryByTestId("plus-confirming-error")).toBeNull();
  session.outcome = "failed";
  rerender(<PlusConfirming />);
  expect(screen.getByRole("alert").textContent).toContain(PORTAL_FAILED);
  session.outcome = "";
});
