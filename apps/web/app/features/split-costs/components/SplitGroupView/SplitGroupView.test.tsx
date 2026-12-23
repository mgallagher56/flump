import {
  AddSplitCostRequest,
  AddSplitPaymentRequest,
  SplitPersonRequest,
} from "@flump/api-contract";
import { CONFLICT_MESSAGE } from "@flump/copy/conflict";
import { COST_CHANGED_MEANWHILE } from "@flump/copy/splitCosts";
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
  LINK_TOKEN,
  TOM,
  VERSION,
} from "../../splitCosts.fixtures";
import { SplitGroupView } from "./SplitGroupView";
import type { SplitGroupViewProps } from "./SplitGroupView";

const show = (props: Partial<SplitGroupViewProps> = {}) => {
  const save = vi.fn<SplitGroupViewProps["save"]>();
  const page = (now: Partial<SplitGroupViewProps>) => (
    <MemoryRouter>
      <SplitGroupView
        activity={LISBON_ACTIVITY}
        group={LISBON}
        linkToken={null}
        save={save}
        state={IDLE}
        today={TODAY}
        {...props}
        {...now}
      />
    </MemoryRouter>
  );
  const { rerender } = render(page({}));
  return {
    save,
    user: userEvent.setup(),
    /** The page with an answer, or new details, in place of the ones it had. */
    answer: (now: Partial<SplitGroupViewProps>) => rerender(page(now)),
  };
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

const LATER = "2026-12-21T09:00:00.000Z";
const refused = { ...IDLE, error: "That change could not be saved." };
const dialog = () => within(screen.getByRole("dialog"));

const museum = (id: string, amount: number, updatedAt: string) => ({
  ...LISBON,
  costs: [
    {
      id,
      what: "Museum",
      amount,
      paidBy: SAM,
      date: TODAY,
      method: "equal" as const,
      parts: [SAM, PRIYA, TOM].map((personId) => ({
        personId,
        amount: amount / 3,
        shares: null,
      })),
      original: null,
      addedBy: SAM,
      createdAt: VERSION,
      updatedAt,
    },
    ...LISBON.costs,
  ],
});

const addMuseum = async () => {
  const shown = show();
  await shown.user.click(screen.getByRole("button", { name: "Add a cost" }));
  await shown.user.type(dialog().getByLabelText(/^Amount/), "30");
  await shown.user.type(dialog().getByLabelText(/^What/), "Museum");
  await shown.user.click(dialog().getByRole("button", { name: "Save" }));
  const id = AddSplitCostRequest.parse(shown.save.mock.calls[0]?.[0].payload).id;
  return { ...shown, id };
};
const idOf = (save: Awaited<ReturnType<typeof addMuseum>>["save"], call: number) =>
  AddSplitCostRequest.parse(save.mock.calls[call]?.[0].payload).id;
const addAgain = async (user: ReturnType<typeof userEvent.setup>, what = "Museum") => {
  await user.click(screen.getByRole("button", { name: "Add a cost" }));
  await user.type(dialog().getByLabelText(/^Amount/), "30");
  await user.type(dialog().getByLabelText(/^What/), what);
  await user.click(dialog().getByRole("button", { name: "Save" }));
};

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

  it("makes the link, keeps the form open to copy it, and asks before turning it off", async () => {
    const { save, user, answer } = show();
    await user.click(screen.getByRole("button", { name: "Share" }));
    await user.click(dialog().getByRole("button", { name: "Make a link" }));
    expect(save).toHaveBeenLastCalledWith({ intent: "turn-on-link" });
    answer({ linkToken: LINK_TOKEN, state: { ...IDLE, count: 1 } });
    expect(document.activeElement).toBe(dialog().getByLabelText("Link to this group"));
    await user.click(dialog().getByRole("button", { name: "Turn off the link" }));
    expect(save).toHaveBeenCalledOnce();
    const sure = within(screen.getByRole("alertdialog", { name: "Turn off the link?" }));
    await user.click(sure.getByRole("button", { name: "Turn off the link" }));
    expect(save).toHaveBeenLastCalledWith({ intent: "turn-off-link" });
  });

  it("ends the access of somebody who joined later, and offers it for nobody else", async () => {
    const { save, user } = show({
      group: {
        ...LISBON,
        people: LISBON.people.map((p) => ({ ...p, canEndAccess: p.id === PRIYA })),
      },
    });
    const buttons = screen.getAllByRole("button", { name: /^End access/ });
    expect(buttons.map((b) => b.getAttribute("aria-label"))).toEqual(["End access: Priya"]);
    await user.click(buttons[0]);
    const sure = within(screen.getByRole("alertdialog", { name: "End Priya's access?" }));
    await user.click(sure.getByRole("button", { name: "End access" }));
    expect(save).toHaveBeenCalledWith({ intent: "end-access", id: PRIYA, version: VERSION });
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

  it("keeps what was typed in a cost somebody else changed first, and the rest as they left it", async () => {
    const DINNER = LISBON.costs[0];
    const theirs = {
      ...LISBON,
      costs: [
        { ...DINNER, date: "2026-12-19", updatedAt: LATER },
        ...LISBON.costs.filter((c) => c.id !== DINNER.id),
      ],
    };
    const { save, answer, user } = show();
    await user.click(screen.getByRole("button", { name: new RegExp(DINNER.what) }));
    await user.type(dialog().getByLabelText(/^What was it for/), " by the sea");
    await user.click(dialog().getByRole("button", { name: "Save" }));
    answer({ state: { ...refused, conflict: true }, group: theirs });
    expect(dialog().getByText(COST_CHANGED_MEANWHILE)).toBeDefined();
    expect(dialog().getByLabelText(/^What was it for/)).toHaveProperty(
      "value",
      `${DINNER.what} by the sea`,
    );
    await user.click(dialog().getByRole("button", { name: "Save" }));
    expect(save).toHaveBeenLastCalledWith(
      expect.objectContaining({
        intent: "update-cost",
        version: LATER,
        payload: expect.objectContaining({ what: `${DINNER.what} by the sea`, date: "2026-12-19" }),
      }),
    );
  });

  describe("a cost typed again in a new form", () => {
    it("is the same cost after a lost answer, however often it is tried", async () => {
      const { id, save, answer, user } = await addMuseum();
      answer({ state: refused });
      await user.click(dialog().getByRole("button", { name: "Cancel" }));
      await addAgain(user);
      expect(idOf(save, 1)).toBe(id);
      // Saved after all, though that answer was lost too: the form corrects it.
      answer({ state: { ...refused }, group: museum(id, 30, VERSION) });
      await user.click(dialog().getByRole("button", { name: "Save" }));
      expect(save).toHaveBeenLastCalledWith(
        expect.objectContaining({ intent: "update-cost", id, version: VERSION }),
      );
    });

    it("is a cost of its own when it differs, or when the first is there to see", async () => {
      const { id, save, answer, user } = await addMuseum();
      answer({ state: refused });
      await user.click(dialog().getByRole("button", { name: "Cancel" }));
      await addAgain(user, "Tapas");
      expect(idOf(save, 1)).not.toBe(id);
      const tapas = idOf(save, 1);
      await user.click(dialog().getByRole("button", { name: "Cancel" }));
      answer({ state: refused, group: museum(tapas, 30, VERSION) });
      await addAgain(user, "Tapas");
      expect(idOf(save, 2)).not.toBe(tapas);
    });

    it("is a cost of its own once the first was saved, or its id was turned down", async () => {
      const { id, save, answer, user } = await addMuseum();
      answer({ state: { ...IDLE, count: 1, answers: 1 } });
      await addAgain(user);
      const second = idOf(save, 1);
      expect(second).not.toBe(id);
      answer({ state: { ...refused, count: 1, answers: 2, keyUsed: true } });
      await user.click(dialog().getByRole("button", { name: "Cancel" }));
      await addAgain(user);
      expect(idOf(save, 2)).not.toBe(second);
    });
  });

  describe("an add whose answer was lost, once it is seen to have been saved", () => {
    it("is corrected by the form that sent it, while nobody else has touched it", async () => {
      const { id, save, answer, user } = await addMuseum();
      answer({ state: refused, group: museum(id, 30, VERSION) });
      await user.click(dialog().getByRole("button", { name: "Save" }));
      expect(save).toHaveBeenLastCalledWith(
        expect.objectContaining({ intent: "update-cost", id, version: VERSION }),
      );
    });

    it("never undoes somebody else's change to it: the form starts again from theirs", async () => {
      const { id, save, answer, user } = await addMuseum();
      answer({ state: refused, group: museum(id, 60, LATER) });
      await user.click(dialog().getByRole("button", { name: "Save" }));
      expect(save).toHaveBeenCalledTimes(1);
      expect(dialog().getByText(CONFLICT_MESSAGE)).toBeDefined();
      expect(dialog().getByLabelText(/^Amount/)).toHaveProperty("value", "60");
      await user.click(dialog().getByRole("button", { name: "Save" }));
      expect(save).toHaveBeenLastCalledWith(
        expect.objectContaining({ intent: "update-cost", id, version: LATER }),
      );
    });

    it("holds for a person too: a name somebody else changed is not changed back", async () => {
      const { save, answer, user } = show();
      await user.click(screen.getByRole("button", { name: "Add a person" }));
      await user.type(dialog().getByLabelText(/^Name/), "An");
      await user.click(dialog().getByRole("button", { name: "Save" }));
      const id = SplitPersonRequest.parse(save.mock.calls[0]?.[0].payload).id;
      const withName = (name: string) => ({
        state: refused,
        group: {
          ...LISBON,
          people: [
            ...LISBON.people,
            { id, name, hasFlump: false, hasLeft: false, updatedAt: VERSION },
          ],
        },
      });
      answer(withName("An"));
      await user.type(dialog().getByLabelText(/^Name/), "a");
      await user.click(dialog().getByRole("button", { name: "Save" }));
      expect(save).toHaveBeenLastCalledWith(
        expect.objectContaining({ intent: "update-person", id, payload: { name: "Ana" } }),
      );
      answer(withName("Annabel"));
      await user.click(dialog().getByRole("button", { name: "Save" }));
      expect(save).toHaveBeenCalledTimes(2);
      expect(dialog().getByLabelText(/^Name/)).toHaveProperty("value", "Annabel");
    });
  });

  it("a payment tried again from a new form after a lost answer is the same payment", async () => {
    const { answer, save, user } = show();
    const tryOnce = async () => {
      await user.click(screen.getByRole("button", { name: "Mark as paid: Tom pays you" }));
      await user.click(dialog().getByRole("button", { name: "Save" }));
    };
    const ids = () =>
      save.mock.calls.map(([sent]) => AddSplitPaymentRequest.parse(sent.payload).id);
    await tryOnce();
    answer({ state: { ...IDLE, error: "Flump is not answering." } });
    await user.click(dialog().getByRole("button", { name: "Cancel" }));
    await tryOnce();
    expect(ids()[1]).toBe(ids()[0]);
    // Once that one is recorded, the next is another payment.
    answer({ state: { ...IDLE, count: 1 } });
    await tryOnce();
    expect(ids()[2]).not.toBe(ids()[0]);
  });

  it("says nothing went wrong when what it was to delete has gone", async () => {
    const tom = pay(TOM, 30, "00000000-0000-4000-8000-000000000201");
    const { answer, save, user } = show({ group: { ...LISBON, payments: [tom] } });
    await user.click(screen.getByRole("button", { name: /^Payments/ }));
    await user.click(screen.getByRole("button", { name: /^Delete payment/ }));
    await user.click(
      within(screen.getByRole("alertdialog")).getByRole("button", { name: "Delete payment" }),
    );
    expect(save).toHaveBeenCalledTimes(1);
    answer({ state: refused, group: LISBON });
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(screen.queryByText(refused.error)).toBeNull();
  });
});
