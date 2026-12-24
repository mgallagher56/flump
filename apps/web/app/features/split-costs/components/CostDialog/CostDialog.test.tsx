import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { DINNER, IDLE, LISBON, PRIYA, SAM, TODAY, TOM } from "../../splitCosts.fixtures";
import { CostDialog } from "./CostDialog";
import type { CostDialogProps } from "./CostDialog";

const show = (props: Partial<CostDialogProps> = {}) => {
  const onSave = vi.fn<CostDialogProps["onSave"]>();
  const dialog = (now: Partial<CostDialogProps>) => (
    <CostDialog
      cost="new"
      formKey="new"
      group={LISBON}
      state={IDLE}
      today={TODAY}
      onCancel={vi.fn()}
      onDelete={vi.fn()}
      idFor={(typed) => typed.id}
      onSave={onSave}
      {...props}
      {...now}
    />
  );
  const { rerender } = render(dialog({}));
  return {
    onSave,
    user: userEvent.setup(),
    now: (next: Partial<CostDialogProps>) => rerender(dialog(next)),
  };
};
const save = () => screen.getByRole("button", { name: "Save" });

/** Whose part of 10.00 between three has the odd penny in the form, for a cost under this id. */
const oddPennyUnder = async (id: string) => {
  const { onSave, user } = show({ idFor: () => id });
  await user.type(screen.getByRole("textbox", { name: "Amount" }), "10");
  await user.type(screen.getByRole("textbox", { name: "What was it for?" }), "Tram");
  const odd = screen.getByText("£3.34").closest("div")?.textContent;
  await user.click(save());
  expect(onSave.mock.calls[0]?.[0].id).toBe(id);
  cleanup();
  return odd;
};

const RATE_BOX = { name: "EUR for 1 GBP" };
const rateBox = () => screen.getByRole("textbox", RATE_BOX);
const described = () =>
  (rateBox().getAttribute("aria-describedby") ?? "")
    .split(" ")
    .map((id) => document.getElementById(id)?.textContent ?? "")
    .join(" ")
    .trim();
const readOut = () =>
  [...document.querySelectorAll("[aria-live=polite]")].map((el) => el.textContent).join("");
const inEuros = (user: ReturnType<typeof userEvent.setup>) =>
  user.selectOptions(screen.getByRole("combobox", { name: "Currency" }), "EUR");
const fetchMock = vi.fn<typeof fetch>();
/** A pound buys 1.25 euros on every day but the 1st, when it buys 1.2. */
const ratesByDay = async (input: RequestInfo | URL) => {
  const day = String(input).split("/").at(-1);
  return Response.json({ day, rates: { EUR: day?.endsWith("-01") ? 0.96 : 1, GBP: 0.8 } });
};
const daysAsked = () => fetchMock.mock.calls.map(([input]) => String(input));

beforeEach(() => {
  fetchMock.mockReset().mockResolvedValue(new Response("{}", { status: 503 }));
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

const nothing = () => undefined;

/** Holds each day's answer until the test gives it. */
const answersLater = () => {
  const answers = new Map<string, (rates: Record<string, number> | null) => void>();
  fetchMock.mockImplementation(async (input) => {
    const day = String(input).split("/").at(-1) ?? "";
    return new Promise((resolve) => {
      answers.set(day, (rates) => resolve(Response.json({ day: rates ? day : null, rates })));
    });
  });
  return (day: string, rates: Record<string, number> | null) =>
    act(async () => answers.get(day)?.(rates));
};

const percentage = (name: string) =>
  screen.getByRole("textbox", { name: `Percentage for ${name}` });
const percentages = (...names: Array<string>) =>
  names.map((name) => percentage(name).getAttribute("value"));
const byShares = (shares: Array<[string, number, number]>) => ({
  ...LISBON.costs[0],
  amount: 30,
  original: null,
  method: "shares" as const,
  parts: shares.map(([personId, count, amount]) => ({ personId, shares: count, amount })),
});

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

  it("splits by percentages, sharing what is left between the boxes not changed", async () => {
    const { onSave, user } = show();
    await user.type(screen.getByRole("textbox", { name: "Amount" }), "40");
    await user.type(screen.getByRole("textbox", { name: "What was it for?" }), "Boat");
    await user.click(screen.getByRole("radio", { name: "Percentages" }));
    expect(percentages("Sam", "Priya", "Tom")).toEqual(["34", "33", "33"]);
    await user.clear(percentage("Sam"));
    await user.type(percentage("Sam"), "50");
    expect(percentages("Sam", "Priya", "Tom")).toEqual(["50", "25", "25"]);
    // 50%, 25% and 25% of 40.00
    expect(screen.getByText("£20.00")).toBeDefined();
    expect(screen.getAllByText("£10.00")).toHaveLength(2);
    await user.click(save());
    expect(onSave.mock.calls[0]?.[0]).toMatchObject({
      method: "shares",
      people: [
        { personId: SAM, shares: 50 },
        { personId: PRIYA, shares: 25 },
        { personId: TOM, shares: 25 },
      ],
    });
  });

  it("holds percentages back until they make 100", async () => {
    const { onSave, user } = show();
    await user.type(screen.getByRole("textbox", { name: "Amount" }), "40");
    await user.type(screen.getByRole("textbox", { name: "What was it for?" }), "Boat");
    await user.click(screen.getByRole("radio", { name: "Percentages" }));
    for (const name of ["Sam", "Priya", "Tom"]) {
      await user.clear(percentage(name));
      await user.type(percentage(name), "30");
    }
    expect(screen.getByText("10% of the cost is still to be shared out.")).toBeDefined();
    await user.click(save());
    await user.type(percentage("Tom"), "0");
    expect(screen.getByText("That adds up to 360%. It needs to be 100%.")).toBeDefined();
    expect(onSave).not.toHaveBeenCalled();
    await user.clear(percentage("Tom"));
    await user.type(percentage("Tom"), "40");
    await user.click(save());
    expect(onSave.mock.calls[0]?.[0].people).toEqual([
      { personId: SAM, shares: 30 },
      { personId: PRIYA, shares: 30 },
      { personId: TOM, shares: 40 },
    ]);
  });

  it("shares a saved split out again as it was when somebody changes or is left out", async () => {
    // 50%, 30% and 20% of 30.00
    const cost = byShares([
      [SAM, 50, 15],
      [PRIYA, 30, 9],
      [TOM, 20, 6],
    ]);
    const { onSave, user } = show({ cost });
    await user.clear(percentage("Sam"));
    await user.type(percentage("Sam"), "40");
    expect(percentages("Sam", "Priya", "Tom")).toEqual(["40", "36", "24"]);
    await user.click(screen.getByRole("checkbox", { name: "Tom" }));
    expect(percentages("Sam", "Priya")).toEqual(["40", "60"]);
    await user.click(screen.getByRole("radio", { name: "Equally" }));
    await user.click(screen.getByRole("radio", { name: "Percentages" }));
    await user.click(save());
    expect(onSave.mock.calls[0]?.[0].people).toEqual([
      { personId: SAM, shares: 40 },
      { personId: PRIYA, shares: 60 },
    ]);
  });

  it("sends the split it opened with when somebody else changes the cost meanwhile", async () => {
    const cost = byShares([
      [SAM, 2, 20],
      [PRIYA, 1, 10],
    ]);
    const { now, onSave, user } = show({ cost });
    const lee = "00000000-0000-4000-8000-000000000099";
    now({
      cost: byShares([
        [SAM, 2, 15],
        [PRIYA, 1, 7.5],
        [lee, 1, 7.5],
      ]),
      group: {
        ...LISBON,
        people: [...LISBON.people, ...LISBON.people.slice(1, 2).map((p) => ({ ...p, id: lee }))],
      },
    });
    await user.click(save());
    expect(onSave.mock.calls[0]?.[0].people).toEqual([
      { personId: SAM, shares: 2 },
      { personId: PRIYA, shares: 1 },
    ]);
  });

  it("keeps the shares and amounts of a cost saved by shares until its split changes", async () => {
    // 2 and 1 of 30.00 is 20.00 and 10.00; 67% would be 20.10.
    const cost = byShares([
      [SAM, 2, 20],
      [PRIYA, 1, 10],
    ]);
    const { onSave, user } = show({ cost });
    expect(percentages("Sam", "Priya")).toEqual(["67", "33"]);
    expect(screen.getByText("£20.00")).toBeDefined();
    await user.click(save());
    expect(onSave.mock.calls[0]?.[0].people).toEqual([
      { personId: SAM, shares: 2 },
      { personId: PRIYA, shares: 1 },
    ]);
    await user.clear(percentage("Priya"));
    await user.type(percentage("Priya"), "40");
    expect(percentages("Sam", "Priya")).toEqual(["60", "40"]);
    await user.click(save());
    expect(onSave.mock.calls[1]?.[0].people).toEqual([
      { personId: SAM, shares: 60 },
      { personId: PRIYA, shares: 40 },
    ]);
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

  it("fills in the rate for the day of the cost, and says where it came from", async () => {
    fetchMock.mockImplementation(ratesByDay);
    const { onSave, user } = show();
    await user.type(screen.getByRole("textbox", { name: "Amount" }), "29");
    await user.type(screen.getByRole("textbox", { name: "What was it for?" }), "Tram");
    expect(fetchMock).not.toHaveBeenCalled();
    await inEuros(user);
    await waitFor(() => expect(rateBox()).toHaveProperty("value", "1.25"));
    // 29.00 / 1.25
    expect(described()).toBe("That is £23.20, at the rate for 22 Dec 2026 from frankfurter.dev.");
    // Another day has its own rate, and only the day is ever sent.
    fireEvent.change(screen.getByLabelText(/^Date/), { target: { value: "2026-12-01" } });
    await waitFor(() => expect(rateBox()).toHaveProperty("value", "1.2"));
    expect(daysAsked()).toEqual([
      "/api/exchange-rates/2026-12-22",
      "/api/exchange-rates/2026-12-01",
    ]);
    await user.click(save());
    expect(onSave.mock.calls[0]?.[0]).toMatchObject({
      amount: 24.17,
      original: { amount: 29, currency: "EUR", rate: 1.2 },
    });
  });

  it("keeps a rate that was typed, whatever the date, until the currency changes", async () => {
    fetchMock.mockImplementation(ratesByDay);
    const { user } = show();
    await inEuros(user);
    await waitFor(() => expect(rateBox()).toHaveProperty("value", "1.25"));
    await user.clear(rateBox());
    expect(rateBox()).toHaveProperty("value", "");
    await user.type(rateBox(), "1.3");
    fireEvent.change(screen.getByLabelText(/^Date/), { target: { value: "2026-12-01" } });
    expect(rateBox()).toHaveProperty("value", "1.3");
    expect(described()).toBe("");
    expect(daysAsked()).toHaveLength(1);
    await user.selectOptions(screen.getByRole("combobox", { name: "Currency" }), "GBP");
    await inEuros(user);
    await waitFor(() => expect(rateBox()).toHaveProperty("value", "1.2"));
  });

  it("uses the rate last used in the group when there is none to look up", async () => {
    const { onSave, user } = show();
    await user.type(screen.getByRole("textbox", { name: "Amount" }), "29");
    await user.type(screen.getByRole("textbox", { name: "What was it for?" }), "Tram");
    await inEuros(user);
    await waitFor(() => expect(rateBox()).toHaveProperty("value", "1.16"));
    // 29.00 / 1.16
    expect(described()).toBe("That is £25.00, at the last rate used in this group.");
    await user.click(save());
    expect(onSave.mock.calls[0]?.[0]).toMatchObject({
      amount: 25,
      original: { amount: 29, currency: "EUR", rate: 1.16 },
    });
  });

  it("asks for a rate when there is none at all, and reads out how it went", async () => {
    const answer = answersLater();
    const { user } = show({ group: { ...LISBON, costs: [] } });
    await inEuros(user);
    expect(described()).toBe("Looking up the rate for that day.");
    expect(readOut()).toBe("");
    await answer(TODAY, null);
    expect(described()).toBe("Flump could not find a rate, so enter yours.");
    expect(readOut()).toBe(described());
  });

  it("holds a save until the rate is in, and sends it once with that rate", async () => {
    const answer = answersLater();
    const { onSave, user } = show();
    await user.type(screen.getByRole("textbox", { name: "Amount" }), "29");
    await user.type(screen.getByRole("textbox", { name: "What was it for?" }), "Tram");
    await inEuros(user);
    await user.click(save());
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.queryByRole("alert")).toBeNull();
    await answer(TODAY, { EUR: 1, GBP: 0.8 });
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave.mock.calls[0]?.[0]).toMatchObject({
      amount: 23.2,
      original: { amount: 29, currency: "EUR", rate: 1.25 },
    });
  });

  it("asks for the rate, and sends nothing, when a held save turns out to have none", async () => {
    const answer = answersLater();
    const { onSave, user } = show({ group: { ...LISBON, costs: [] } });
    await user.type(screen.getByRole("textbox", { name: "Amount" }), "29");
    await user.type(screen.getByRole("textbox", { name: "What was it for?" }), "Tram");
    await inEuros(user);
    await user.click(save());
    await answer(TODAY, null);
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByRole("alert").textContent).toBe(
      "Enter a rate above zero, with up to 6 decimal places.",
    );
  });

  it("holds a save until another one is answered too, and sends it once", async () => {
    const answer = answersLater();
    const { now, onSave, user } = show({ state: { ...IDLE, saving: true } });
    await user.type(screen.getByRole("textbox", { name: "Amount" }), "29");
    await user.type(screen.getByRole("textbox", { name: "What was it for?" }), "Tram");
    await inEuros(user);
    await user.click(screen.getByRole("button", { name: "Save and add another" }));
    await answer(TODAY, { EUR: 1, GBP: 0.8 });
    expect(onSave).not.toHaveBeenCalled();
    now({ state: IDLE });
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    expect(onSave.mock.calls[0]?.[1]).toBe(true);
    now({ state: { ...IDLE, saving: true } });
    now({ state: { ...IDLE, error: "That change could not be saved." } });
    expect(onSave).toHaveBeenCalledTimes(1);
  });

  it("shows each part as it will be saved, under the id the cost goes under", async () => {
    const ids = [1, 2, 3, 4, 5, 6].map((n) => `00000000-0000-4000-8000-00000000000${n}`);
    const odd = new Set<string | undefined>();
    for (const id of ids) {
      odd.add(await oddPennyUnder(id));
    }
    expect(odd.size).toBeGreaterThan(1);
  });

  it("does not send a held save once something else is typed", async () => {
    const answer = answersLater();
    const { onSave, user } = show();
    await user.type(screen.getByRole("textbox", { name: "Amount" }), "29");
    await user.type(screen.getByRole("textbox", { name: "What was it for?" }), "Tram");
    await inEuros(user);
    await user.click(save());
    await user.type(screen.getByRole("textbox", { name: "What was it for?" }), " home");
    await answer(TODAY, { EUR: 1, GBP: 0.8 });
    expect(onSave).not.toHaveBeenCalled();
  });

  it("never fills the box somebody is in: it waits until they leave it empty", async () => {
    const answer = answersLater();
    const { user } = show();
    await inEuros(user);
    await user.click(rateBox());
    await answer(TODAY, { EUR: 1, GBP: 0.8 });
    expect(rateBox()).toHaveProperty("value", "");
    await user.type(rateBox(), "1.3");
    expect(rateBox()).toHaveProperty("value", "1.3");
    await inEuros(user);
    expect(rateBox()).toHaveProperty("value", "1.25");
  });

  it("shows only the rate for the day in the form, whichever answer comes first", async () => {
    const answer = answersLater();
    const { user } = show();
    await inEuros(user);
    fireEvent.change(screen.getByLabelText(/^Date/), { target: { value: "2026-12-01" } });
    await answer(TODAY, { EUR: 1, GBP: 0.8 });
    expect(rateBox()).toHaveProperty("value", "");
    await answer("2026-12-01", { EUR: 0.96, GBP: 0.8 });
    expect(rateBox()).toHaveProperty("value", "1.2");
    fireEvent.change(screen.getByLabelText(/^Date/), { target: { value: "2026-12-02" } });
    expect(rateBox()).toHaveProperty("value", "");
  });

  it("keeps the rate a saved cost has, and looks nothing up", async () => {
    fetchMock.mockImplementation(ratesByDay);
    const dinner = LISBON.costs.find((c) => c.id === DINNER);
    if (!dinner?.original) {
      throw new Error("no dinner");
    }
    show({ cost: { ...dinner, original: { ...dinner.original, rate: 1.1 } } });
    expect(rateBox()).toHaveProperty("value", "1.1");
    fireEvent.change(screen.getByLabelText(/^Date/), { target: { value: "2026-12-01" } });
    expect(rateBox()).toHaveProperty("value", "1.1");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("asks for no day from years ago, such as one with its year half typed", async () => {
    fetchMock.mockImplementation(ratesByDay);
    const { user } = show();
    fireEvent.change(screen.getByLabelText(/^Date/), { target: { value: "0202-12-01" } });
    await inEuros(user);
    expect(rateBox()).toHaveProperty("value", "1.16");
    expect(fetchMock).not.toHaveBeenCalled();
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
        idFor={(typed) => typed.id}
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
