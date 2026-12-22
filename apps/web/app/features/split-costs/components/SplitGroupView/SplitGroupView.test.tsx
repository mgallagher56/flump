import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import {
  DINNER,
  FLAT,
  IDLE,
  LISBON,
  LISBON_ACTIVITY,
  PRIYA,
  SAM,
  TODAY,
  TOM,
  VERSION,
} from "../../splitCosts.fixtures";
import { SplitGroupView } from "./SplitGroupView";
import type { SplitGroupViewProps } from "./SplitGroupView";

const show = (props: Partial<SplitGroupViewProps> = {}) => {
  const save = vi.fn<SplitGroupViewProps["save"]>();
  render(
    <MemoryRouter>
      <SplitGroupView
        activity={LISBON_ACTIVITY}
        group={LISBON}
        save={save}
        state={IDLE}
        today={TODAY}
        {...props}
      />
    </MemoryRouter>,
  );
  return { save, user: userEvent.setup() };
};
const list = (name: string) => within(screen.getByRole("list", { name }));

const pay = (from: string, amount: number, id: string) => ({
  id,
  from,
  to: SAM,
  amount,
  date: TODAY,
  createdAt: VERSION,
});

// Which sections are open is remembered.
beforeEach(() => localStorage.clear());

describe("SplitGroupView", () => {
  it("opens with where the reader stands and what the group cost them", () => {
    show();
    const hero = within(screen.getByTestId("split-your-balance"));
    // Sam paid 90.00 and Sam's own part is 30.00 + 25.00.
    expect(hero.getByText("You are owed")).toBeDefined();
    expect(hero.getByText("£35.00")).toBeDefined();
    expect(hero.getByText("Your cost is £55.00.")).toBeDefined();
    expect(screen.getByText("£140.00 in all")).toBeDefined();
  });

  it("lists one way to settle up, and starts a payment from it", async () => {
    const { save, user } = show();
    const settle = list("Settle up");
    expect(settle.getByText("Tom pays you")).toBeDefined();
    expect(settle.getByText("Priya pays you")).toBeDefined();
    expect(settle.getByText("£30.00")).toBeDefined();
    expect(settle.getByText("£5.00")).toBeDefined();
    await user.click(settle.getByRole("button", { name: "Mark as paid: Tom pays you" }));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Save" }));
    expect(save).toHaveBeenCalledWith({
      intent: "add-payment",
      payload: { id: expect.any(String), from: TOM, to: SAM, amount: 30, date: TODAY },
    });
  });

  it("shows a cost in both currencies with the reader's part, and edits it from its version", async () => {
    const { save, user } = show();
    const costs = list("Costs");
    expect(costs.getByText("19 Dec 2026, paid by Priya, paid as €58.00")).toBeDefined();
    expect(costs.getByText("Your part £25.00")).toBeDefined();
    await user.click(costs.getByRole("button", { name: "Dinner" }));
    const dialog = within(screen.getByRole("dialog", { name: "Edit cost" }));
    await user.type(dialog.getByRole("textbox", { name: "What was it for?" }), " out");
    await user.click(dialog.getByRole("button", { name: "Save" }));
    expect(save).toHaveBeenCalledWith({
      intent: "update-cost",
      id: DINNER,
      version: VERSION,
      payload: expect.objectContaining({ what: "Dinner out", amount: 50, paidBy: PRIYA }),
    });
  });

  it("deletes a cost from its form and puts a deleted one back from the activity", async () => {
    const { save, user } = show();
    await user.click(list("Costs").getByRole("button", { name: "Flat" }));
    await user.click(screen.getByRole("button", { name: "Delete cost" }));
    expect(save).not.toHaveBeenCalled();
    const sure = within(screen.getByRole("alertdialog", { name: "Delete Flat?" }));
    await user.click(sure.getByRole("button", { name: "Delete cost" }));
    expect(save).toHaveBeenCalledWith({ intent: "delete-cost", id: FLAT });
    await user.keyboard("{Escape}");
    await user.click(screen.getByRole("button", { name: /^Activity/ }));
    expect(screen.getByText("You deleted Taxi, £12.50")).toBeDefined();
    await user.click(screen.getByRole("button", { name: "Put it back: Taxi" }));
    expect(save).toHaveBeenLastCalledWith({
      intent: "restore-cost",
      id: LISBON_ACTIVITY[0]?.costId,
    });
  });

  it("offers no edit of someone with their own account, or of a former member", () => {
    const people = LISBON.people.map((p) => {
      if (p.id === PRIYA) {
        return { ...p, hasFlump: true };
      }
      return p.id === TOM ? { ...p, name: null } : p;
    });
    show({ group: { ...LISBON, people } });
    const rows = list("People");
    expect(rows.getByText("Former member")).toBeDefined();
    expect(rows.getAllByRole("button").map((b) => b.getAttribute("aria-label"))).toEqual([
      "Edit Sam",
    ]);
  });

  it("says so when leaving would delete the group, and only then", async () => {
    const { save, user } = show();
    await user.click(screen.getByRole("button", { name: "Leave group" }));
    const dialog = within(screen.getByRole("alertdialog", { name: "Delete Lisbon?" }));
    await user.click(dialog.getByRole("button", { name: "Delete group" }));
    expect(save).toHaveBeenCalledWith({ intent: "leave-group", payload: { deletesGroup: true } });
  });

  it("only leaves when somebody else in the group has an account", async () => {
    const people = LISBON.people.map((p) => (p.id === PRIYA ? { ...p, hasFlump: true } : p));
    const { save, user } = show({ group: { ...LISBON, people } });
    await user.click(screen.getByRole("button", { name: "Leave group" }));
    const dialog = within(screen.getByRole("alertdialog", { name: "Leave Lisbon?" }));
    await user.click(dialog.getByRole("button", { name: "Leave group" }));
    expect(save).toHaveBeenCalledWith({ intent: "leave-group", payload: { deletesGroup: false } });
  });

  it("dates the activity on the London clock", async () => {
    // Half past midnight in London, in British Summer Time.
    const [line] = LISBON_ACTIVITY.slice(-1);
    const { user } = show({
      activity: line ? [{ ...line, at: "2026-06-30T23:30:00.000Z" }] : [],
    });
    await user.click(screen.getByRole("button", { name: /^Activity/ }));
    expect(list("Activity").getByText("1 Jul 2026")).toBeDefined();
  });

  it("says everyone is settled once the payments are in", () => {
    show({ group: { ...LISBON, payments: [pay(TOM, 30, "p1"), pay(PRIYA, 5, "p2")] } });
    expect(screen.getByRole("heading", { name: "All settled" })).toBeDefined();
    expect(screen.queryByRole("list", { name: "Settle up" })).toBeNull();
    expect(screen.getByText("Your balance")).toBeDefined();
  });

  it("starts a new group on its first cost", async () => {
    const { user } = show({ group: { ...LISBON, costs: [] }, activity: [] });
    expect(screen.getByText("No costs yet")).toBeDefined();
    expect(screen.queryByRole("heading", { name: "Settle up" })).toBeNull();
    await user.click(screen.getByTestId("split-add-cost"));
    expect(screen.getByRole("dialog", { name: "Add a cost" })).toBeDefined();
  });
});
