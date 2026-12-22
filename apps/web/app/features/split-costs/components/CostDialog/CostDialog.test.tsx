import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";
import { DINNER, IDLE, LISBON, PRIYA, SAM, TODAY, TOM } from "../../splitCosts.fixtures";
import { CostDialog } from "./CostDialog";
import type { CostDialogProps } from "./CostDialog";

const show = (props: Partial<CostDialogProps> = {}) => {
  const onSave = vi.fn<CostDialogProps["onSave"]>();
  render(
    <CostDialog
      cost="new"
      formKey="new"
      group={LISBON}
      state={IDLE}
      today={TODAY}
      onCancel={vi.fn()}
      onDelete={vi.fn()}
      onSave={onSave}
      {...props}
    />,
  );
  return { onSave, user: userEvent.setup() };
};
const save = () => screen.getByRole("button", { name: "Save" });

describe("CostDialog", () => {
  it("needs only an amount and a name: paid by the reader, today, split equally", async () => {
    const { onSave, user } = show();
    await user.type(screen.getByRole("textbox", { name: "Amount" }), "10");
    await user.type(screen.getByRole("textbox", { name: "What was it for?" }), " Taxi ");
    await user.click(save());
    expect(onSave).toHaveBeenCalledTimes(1);
    const [cost, another] = onSave.mock.calls[0] ?? [];
    expect(cost).toEqual({
      id: expect.stringMatching(/^[0-9a-f-]{36}$/),
      what: "Taxi",
      amount: 10,
      paidBy: SAM,
      date: TODAY,
      method: "equal",
      people: [{ personId: SAM }, { personId: PRIYA }, { personId: TOM }],
      original: null,
    });
    expect(another).toBe(false);
  });

  it("shows each part, and shares it out again when someone is left out", async () => {
    const { onSave, user } = show();
    await user.type(screen.getByRole("textbox", { name: "Amount" }), "10");
    // 10.00 between three is 3.34, 3.33 and 3.33, whoever has the odd penny.
    const parts = screen.getAllByText(/^£3\.3[34]$/).map((el) => el.textContent);
    expect(parts.toSorted()).toEqual(["£3.33", "£3.33", "£3.34"]);
    await user.click(screen.getByRole("checkbox", { name: "Tom" }));
    expect(screen.getAllByText("£5.00")).toHaveLength(2);
    await user.type(screen.getByRole("textbox", { name: "What was it for?" }), "Taxi");
    await user.click(screen.getByRole("button", { name: "Save and add another" }));
    expect(onSave.mock.calls[0]?.[0].people).toEqual([{ personId: SAM }, { personId: PRIYA }]);
    expect(onSave.mock.calls[0]?.[1]).toBe(true);
  });

  it("sends nothing and says what is missing", async () => {
    const { onSave, user } = show();
    await user.click(save());
    expect(screen.getByText("Enter an amount above zero, such as 12.50.")).toBeDefined();
    expect(screen.getByText("Enter what it was for.")).toBeDefined();
    expect(onSave).not.toHaveBeenCalled();
  });

  it("splits by shares", async () => {
    const { onSave, user } = show();
    await user.type(screen.getByRole("textbox", { name: "Amount" }), "40");
    await user.type(screen.getByRole("textbox", { name: "What was it for?" }), "Boat");
    await user.click(screen.getByRole("radio", { name: "By shares" }));
    const sam = screen.getByRole("textbox", { name: "Shares for Sam" });
    await user.clear(sam);
    await user.type(sam, "2");
    // 2, 1 and 1 of 40.00
    expect(screen.getByText("£20.00")).toBeDefined();
    expect(screen.getAllByText("£10.00")).toHaveLength(2);
    await user.click(save());
    expect(onSave.mock.calls[0]?.[0]).toMatchObject({
      method: "shares",
      people: [
        { personId: SAM, shares: 2 },
        { personId: PRIYA, shares: 1 },
        { personId: TOM, shares: 1 },
      ],
    });
  });

  it("holds exact amounts back until they add up", async () => {
    const { onSave, user } = show();
    await user.type(screen.getByRole("textbox", { name: "Amount" }), "20");
    await user.type(screen.getByRole("textbox", { name: "What was it for?" }), "Lunch");
    await user.click(screen.getByRole("radio", { name: "Exact amounts" }));
    await user.type(screen.getByRole("textbox", { name: "Amount for Sam" }), "8");
    await user.type(screen.getByRole("textbox", { name: "Amount for Priya" }), "7");
    await user.type(screen.getByRole("textbox", { name: "Amount for Tom" }), "0");
    expect(screen.getByText("£5.00 is still to be shared out.")).toBeDefined();
    await user.click(save());
    expect(onSave).not.toHaveBeenCalled();
    await user.clear(screen.getByRole("textbox", { name: "Amount for Tom" }));
    await user.type(screen.getByRole("textbox", { name: "Amount for Tom" }), "5");
    await user.click(save());
    expect(onSave.mock.calls[0]?.[0].people).toEqual([
      { personId: SAM, amount: 8 },
      { personId: PRIYA, amount: 7 },
      { personId: TOM, amount: 5 },
    ]);
  });

  it("converts another currency at the rate last used in the group", async () => {
    const { onSave, user } = show();
    await user.type(screen.getByRole("textbox", { name: "Amount" }), "29");
    await user.type(screen.getByRole("textbox", { name: "What was it for?" }), "Tram");
    await user.selectOptions(screen.getByRole("combobox", { name: "Currency" }), "EUR");
    expect(screen.getByRole("textbox", { name: "EUR for 1 GBP" })).toHaveProperty("value", "1.16");
    // 29.00 / 1.16
    expect(screen.getByText("That is £25.00.")).toBeDefined();
    await user.click(save());
    expect(onSave.mock.calls[0]?.[0]).toMatchObject({
      amount: 25,
      original: { amount: 29, currency: "EUR", rate: 1.16 },
    });
  });

  it("takes what the bank charged in place of a rate", async () => {
    const { onSave, user } = show();
    await user.type(screen.getByRole("textbox", { name: "Amount" }), "29");
    await user.type(screen.getByRole("textbox", { name: "What was it for?" }), "Tram");
    await user.selectOptions(screen.getByRole("combobox", { name: "Currency" }), "EUR");
    await user.click(screen.getByRole("radio", { name: "What you were charged" }));
    await user.click(save());
    expect(onSave).not.toHaveBeenCalled();
    await user.type(screen.getByRole("textbox", { name: "Amount you were charged" }), "25.6");
    await user.click(save());
    expect(onSave.mock.calls[0]?.[0]).toMatchObject({
      amount: 25.6,
      original: { amount: 29, currency: "EUR", rate: null },
    });
  });

  it("opens a saved cost as it was, and keeps its id", async () => {
    const dinner = LISBON.costs.find((c) => c.id === DINNER) ?? "new";
    const { onSave, user } = show({ cost: dinner });
    expect(screen.getByRole("dialog", { name: "Edit cost" })).toBeDefined();
    expect(screen.getByRole("textbox", { name: "Amount" })).toHaveProperty("value", "58");
    expect(screen.getByRole("checkbox", { name: "Tom" })).toHaveProperty("checked", false);
    await user.click(save());
    expect(onSave.mock.calls[0]?.[0]).toEqual({
      id: DINNER,
      what: "Dinner",
      amount: 50,
      paidBy: PRIYA,
      date: "2026-12-19",
      method: "equal",
      people: [{ personId: SAM }, { personId: PRIYA }],
      original: { amount: 58, currency: "EUR", rate: 1.16 },
    });
  });

  it("goes to the first box that needs something", async () => {
    const { onSave, user } = show();
    await user.type(screen.getByRole("textbox", { name: "Amount" }), "10");
    await user.click(save());
    expect(document.activeElement).toBe(screen.getByRole("textbox", { name: "What was it for?" }));
    expect(onSave).not.toHaveBeenCalled();
  });

  it("says when an amount is too big, or a year has too many digits", async () => {
    const { onSave, user } = show();
    await user.type(screen.getByRole("textbox", { name: "Amount" }), "10000000000");
    await user.type(screen.getByRole("textbox", { name: "What was it for?" }), "Taxi");
    fireEvent.change(screen.getByLabelText(/^Date/), { target: { value: "12026-12-22" } });
    await user.click(save());
    expect(screen.getByText("Enter an amount below 10,000,000,000.")).toBeDefined();
    expect(screen.getByText("Enter a date.")).toBeDefined();
    expect(onSave).not.toHaveBeenCalled();
  });

  it("leaves out people who have left, unless they are in the cost already", () => {
    const people = LISBON.people.map((p) => (p.id === PRIYA ? { ...p, hasLeft: true } : p));
    const { unmount } = render(
      <CostDialog
        cost="new"
        formKey="new"
        group={{ ...LISBON, people }}
        state={IDLE}
        today={TODAY}
        onCancel={vi.fn()}
        onDelete={vi.fn()}
        onSave={vi.fn()}
      />,
    );
    expect(screen.queryByRole("checkbox", { name: "Priya" })).toBeNull();
    unmount();
    show({ cost: LISBON.costs[0], group: { ...LISBON, people } });
    expect(screen.getByRole("checkbox", { name: "Priya" })).toHaveProperty("checked", true);
  });

  it("keeps what was typed when a save is refused", async () => {
    const { user } = show({ state: { ...IDLE, error: "We did not save this." } });
    await user.type(screen.getByRole("textbox", { name: "Amount" }), "12");
    expect(screen.getByText("We did not save this.")).toBeDefined();
    expect(screen.getByRole("textbox", { name: "Amount" })).toHaveProperty("value", "12");
  });
});
