import { act, render, screen, userEvent, waitFor } from "@testing-library/react-native";
import { AccessibilityInfo, Dimensions } from "react-native";
import { DINNER, LISBON, PRIYA, SAM, TODAY, TOM } from "../../data/splitCostsTestData";
import { textStyle, viewStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { LARGE_TEXT_SCALE } from "../../theme/useTextScale";
import { SplitCostForm } from "./SplitCostForm";
import type { SplitCostFormProps } from "./SplitCostForm";
import { splitCostFormStates } from "./SplitCostForm.states";

const f = (name: string) => `split-cost-form-${name}`;

async function show(over: Partial<SplitCostFormProps> = {}) {
  const props = {
    ...splitCostFormStates.add,
    onSave: jest.fn(),
    onDelete: jest.fn(),
    onInvalid: jest.fn(),
    onCancel: jest.fn(),
    ...over,
  };
  const form = (now: Partial<SplitCostFormProps> = {}) => (
    <ThemeProvider scheme="light">
      <SplitCostForm {...props} {...now} />
    </ThemeProvider>
  );
  const { rerender } = await render(form());
  return {
    props,
    user: userEvent.setup(),
    now: async (next: Partial<SplitCostFormProps>) => rerender(form(next)),
  };
}

const figures = () =>
  [SAM, PRIYA, TOM].map((id) => {
    const text: unknown = screen.queryByTestId(f(`figure-${id}`))?.props.children;
    return typeof text === "string" ? text : null;
  });

const sent = (props: Pick<SplitCostFormProps, "onSave">) =>
  jest.mocked(props.onSave).mock.calls.at(-1) ?? [];

/** A pound buys 1.25 euros on every day but the 1st, when it buys 1.2. */
const ratesByDay = async (day: string) => ({
  day,
  rates: { EUR: day.endsWith("-01") ? 0.96 : 1, GBP: 0.8 },
});
const inEuros = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.press(screen.getByTestId(f("currency")));
  await user.press(screen.getByTestId(f("currency-option-EUR")));
};
const rate = () => String(screen.getByTestId(f("rate")).props.value);

const nothing = () => undefined;

const percentages = (...ids: Array<string>) =>
  ids.map((id) => String(screen.getByTestId(f(`percentage-${id}`)).props.value));

const atTextScale = (fontScale: number) =>
  jest.spyOn(Dimensions, "get").mockReturnValue({ width: 390, height: 844, scale: 3, fontScale });
const nameStyle = () => viewStyle(screen.getByTestId(f(`person-${SAM}`)).parent?.props.style);
const hiddenAmounts = () =>
  screen
    .queryAllByText("£90.00", { includeHiddenElements: true })
    .map((line) => textStyle(line.props.style))
    .filter((style) => style.opacity === 0);
const heldLines = () => hiddenAmounts().filter((style) => style.height !== 0).length;
const heldWidths = () => hiddenAmounts().filter((style) => style.height === 0).length;

describe("SplitCostForm", () => {
  it("needs an amount and a name: paid by the reader, today, split equally between everyone", async () => {
    const { props, user } = await show();
    await user.type(screen.getByTestId(f("amount")), "30");
    await user.type(screen.getByTestId(f("what")), "  Train ");
    // 30.00 between three is 10.00 each.
    expect(figures()).toEqual(["£10.00", "£10.00", "£10.00"]);
    await user.press(screen.getByTestId(f("submit")));
    expect(sent(props)).toEqual([
      {
        id: splitCostFormStates.add.newId,
        what: "Train",
        amount: 30,
        paidBy: SAM,
        date: TODAY,
        method: "equal",
        people: [{ personId: SAM }, { personId: PRIYA }, { personId: TOM }],
        original: null,
      },
      false,
    ]);
  });

  it("splits between the ticked people only, and says when nobody is left", async () => {
    const { props, user } = await show();
    await user.type(screen.getByTestId(f("amount")), "30");
    await user.press(screen.getByTestId(f(`person-${TOM}`)));
    expect(figures()).toEqual(["£15.00", "£15.00", null]);
    await user.press(screen.getByTestId(f(`person-${SAM}`)));
    await user.press(screen.getByTestId(f(`person-${PRIYA}`)));
    expect(screen.getByTestId(f("split"))).toHaveTextContent("Choose at least one person.");
    await user.press(screen.getByTestId(f("submit")));
    expect(props.onSave).not.toHaveBeenCalled();
  });

  it("splits by percentages, sharing what is left between the boxes not changed", async () => {
    const { props, user } = await show();
    await user.type(screen.getByTestId(f("amount")), "40");
    await user.type(screen.getByTestId(f("what")), "Boat");
    await user.press(screen.getByTestId(f("method-shares")));
    expect(percentages(SAM, PRIYA, TOM)).toEqual(["34", "33", "33"]);
    await user.clear(screen.getByTestId(f(`percentage-${PRIYA}`)));
    await user.type(screen.getByTestId(f(`percentage-${PRIYA}`)), "50");
    expect(percentages(SAM, PRIYA, TOM)).toEqual(["25", "50", "25"]);
    // 25%, 50% and 25% of 40.00
    expect(figures()).toEqual(["£10.00", "£20.00", "£10.00"]);
    await user.press(screen.getByTestId(f("another")));
    expect(sent(props)[0]).toMatchObject({
      method: "shares",
      people: [
        { personId: SAM, shares: 25 },
        { personId: PRIYA, shares: 50 },
        { personId: TOM, shares: 25 },
      ],
    });
    expect(sent(props)[1]).toBe(true);
  });

  it("holds percentages back until they make 100", async () => {
    const { props, user } = await show();
    await user.type(screen.getByTestId(f("amount")), "40");
    await user.type(screen.getByTestId(f("what")), "Boat");
    await user.press(screen.getByTestId(f("method-shares")));
    await user.clear(screen.getByTestId(f(`percentage-${SAM}`)));
    await user.type(screen.getByTestId(f(`percentage-${SAM}`)), "110");
    expect(screen.getByTestId(f("split"))).toHaveTextContent(
      "That adds up to 110%. It needs to be 100%.",
    );
    await user.press(screen.getByTestId(f("submit")));
    expect(props.onSave).not.toHaveBeenCalled();
    expect(props.onInvalid).toHaveBeenCalled();
  });

  it("keeps the % beside its number up to the text size where the rows stack", async () => {
    const phone = atTextScale(1);
    await show(splitCostFormStates.percentages);
    phone.mockRestore();
    const input = screen.getByTestId(f(`percentage-${SAM}`));
    const box = viewStyle(input.parent?.props.style);
    const sign = textStyle(
      screen.getAllByText("%", { includeHiddenElements: true })[0]?.props.style,
    );
    const widestSign = Number(sign.fontSize) * LARGE_TEXT_SCALE;
    const edges = 2 * (Number(box.paddingHorizontal) + Number(box.borderWidth));
    const inputWidth = Number(textStyle(input.props.style).minWidth);
    expect(viewStyle(input.parent?.parent?.props.style).width).toBeGreaterThanOrEqual(
      inputWidth + Number(box.columnGap) + widestSign + edges,
    );
    expect(nameStyle().minWidth).toBe(136);
  });

  it.each([
    ["normal", 1, 3],
    ["large", 2, 0],
  ])(
    "holds each figure's line at %s text while the percentages do not make 100, so no row moves",
    async (_name, fontScale, widths) => {
      const phone = atTextScale(fontScale);
      const { user } = await show(splitCostFormStates.percentages);
      expect(heldLines()).toBe(0);
      expect(heldWidths()).toBe(widths);
      await user.clear(screen.getByTestId(f(`percentage-${SAM}`)));
      expect(heldLines()).toBe(3);
      await user.type(screen.getByTestId(f(`percentage-${SAM}`)), "0");
      phone.mockRestore();
      expect(figures()).toEqual([null, null, null]);
      expect(heldLines()).toBe(3);
      expect(heldWidths()).toBe(widths);
      expect(screen.queryAllByText("£90.00")).toHaveLength(0);
    },
  );

  it("leaves the names in an equal split without a least width", async () => {
    const phone = atTextScale(1);
    await show();
    phone.mockRestore();
    expect(nameStyle().minWidth).toBeUndefined();
  });

  it("sends the split it opened with when somebody else changes the cost meanwhile", async () => {
    const { props, user, now } = await show({ cost: splitCostFormStates.earlierShares.cost });
    const lee = "00000000-0000-4000-8000-000000000099";
    const latest = splitCostFormStates.percentages.cost;
    await now({
      cost: latest && {
        ...latest,
        parts: latest.parts.map((p) => (p.personId === TOM ? { ...p, personId: lee } : p)),
      },
      group: {
        ...LISBON,
        people: [...LISBON.people, ...LISBON.people.slice(1, 2).map((p) => ({ ...p, id: lee }))],
      },
    });
    await user.press(screen.getByTestId(f("submit")));
    expect(sent(props)[0]?.people).toEqual([
      { personId: SAM, shares: 2 },
      { personId: PRIYA, shares: 1 },
    ]);
  });

  it("keeps the shares and amounts of a cost saved by shares until its split changes", async () => {
    // 2 and 1 of 90.00 is 60.00 and 30.00; 67% would be 60.30.
    const cost = splitCostFormStates.earlierShares.cost;
    const { props, user } = await show({ cost });
    expect(percentages(SAM, PRIYA)).toEqual(["67", "33"]);
    expect(figures()).toEqual(["£60.00", "£30.00", null]);
    await user.clear(screen.getByTestId(f("what")));
    await user.type(screen.getByTestId(f("what")), "Rent");
    await user.press(screen.getByTestId(f("submit")));
    expect(sent(props)[0]?.what).toBe("Rent");
    expect(sent(props)[0]?.people).toEqual([
      { personId: SAM, shares: 2 },
      { personId: PRIYA, shares: 1 },
    ]);
    await user.clear(screen.getByTestId(f(`percentage-${PRIYA}`)));
    await user.type(screen.getByTestId(f(`percentage-${PRIYA}`)), "40");
    expect(percentages(SAM, PRIYA)).toEqual(["60", "40"]);
    await user.press(screen.getByTestId(f("submit")));
    expect(sent(props)[0]?.people).toEqual([
      { personId: SAM, shares: 60 },
      { personId: PRIYA, shares: 40 },
    ]);
  });

  it("holds an exact split until it adds up, saying what is left", async () => {
    const { props, user } = await show();
    await user.type(screen.getByTestId(f("amount")), "40");
    await user.type(screen.getByTestId(f("what")), "Shopping");
    await user.press(screen.getByTestId(f("method-exact")));
    await user.type(screen.getByTestId(f(`part-${SAM}`)), "10");
    await user.type(screen.getByTestId(f(`part-${PRIYA}`)), "25.50");
    await user.type(screen.getByTestId(f(`part-${TOM}`)), "0");
    expect(screen.getByTestId(f("split"))).toHaveTextContent("£4.50 is still to be shared out.");
    await user.press(screen.getByTestId(f("submit")));
    expect(props.onSave).not.toHaveBeenCalled();
    expect(props.onInvalid).toHaveBeenCalled();
    await user.clear(screen.getByTestId(f(`part-${TOM}`)));
    await user.type(screen.getByTestId(f(`part-${TOM}`)), "4.50");
    await user.press(screen.getByTestId(f("submit")));
    expect(sent(props)[0]?.people).toEqual([
      { personId: SAM, amount: 10 },
      { personId: PRIYA, amount: 25.5 },
      { personId: TOM, amount: 4.5 },
    ]);
  });

  it("fills in the rate for the day of the cost, and says where it came from", async () => {
    const loadRates = jest.fn(ratesByDay);
    const { props, user } = await show({ loadRates });
    await user.type(screen.getByTestId(f("amount")), "29");
    await user.type(screen.getByTestId(f("what")), "Tram");
    expect(loadRates).not.toHaveBeenCalled();
    await inEuros(user);
    await waitFor(() => expect(rate()).toBe("1.25"));
    // 29.00 / 1.25
    expect(
      screen.getByText("That is £23.20, at the rate for 22 Dec 2026 from frankfurter.dev."),
    ).toBeOnTheScreen();
    // Another day has its own rate.
    await user.clear(screen.getByTestId(f("date-day")));
    await user.type(screen.getByTestId(f("date-day")), "01");
    await waitFor(() => expect(rate()).toBe("1.2"));
    await user.press(screen.getByTestId(f("submit")));
    expect(sent(props)[0]).toMatchObject({
      amount: 24.17,
      original: { amount: 29, currency: "EUR", rate: 1.2 },
    });
  });

  it("keeps a rate that was typed, even while the day's is on its way", async () => {
    let answer: (rates: Awaited<ReturnType<typeof ratesByDay>>) => void = nothing;
    const loadRates = () =>
      new Promise<Awaited<ReturnType<typeof ratesByDay>>>((resolve) => {
        answer = resolve;
      });
    const { user } = await show({ loadRates });
    await inEuros(user);
    expect(screen.getByText("Looking up the rate for that day.")).toBeOnTheScreen();
    await user.type(screen.getByTestId(f("rate")), "1.3");
    await act(async () => answer(await ratesByDay(TODAY)));
    expect(rate()).toBe("1.3");
    expect(screen.queryByText(/frankfurter/)).toBeNull();
  });

  it("holds a save until the rate is in, reads the rate out, and sends it once", async () => {
    const said = jest.spyOn(AccessibilityInfo, "announceForAccessibility").mockClear();
    let answer: (rates: Awaited<ReturnType<typeof ratesByDay>>) => void = nothing;
    const loadRates = () =>
      new Promise<Awaited<ReturnType<typeof ratesByDay>>>((resolve) => {
        answer = resolve;
      });
    const { props, user } = await show({ loadRates });
    await user.type(screen.getByTestId(f("amount")), "29");
    await user.type(screen.getByTestId(f("what")), "Tram");
    await inEuros(user);
    await user.press(screen.getByTestId(f("submit")));
    expect(props.onSave).not.toHaveBeenCalled();
    expect(props.onInvalid).not.toHaveBeenCalled();
    await act(async () => answer(await ratesByDay(TODAY)));
    expect(props.onSave).toHaveBeenCalledTimes(1);
    expect(sent(props)[0]).toMatchObject({ amount: 23.2, original: { rate: 1.25 } });
    expect(said.mock.calls).toEqual([
      ["EUR for 1 GBP: 1.25, the rate for 22 Dec 2026 from frankfurter.dev."],
    ]);
    said.mockRestore();
  });

  it("says what is missing, and brings it into view, when a held save turns out to have no rate", async () => {
    const answer = Promise.withResolvers<null>();
    const { props, user } = await show({
      group: { ...LISBON, costs: [] },
      loadRates: () => answer.promise,
    });
    await user.type(screen.getByTestId(f("amount")), "29");
    await user.type(screen.getByTestId(f("what")), "Tram");
    await inEuros(user);
    await user.press(screen.getByTestId(f("submit")));
    expect(screen.queryByTestId(f("fix"))).toBeNull();
    await act(async () => answer.resolve(null));
    expect(props.onSave).not.toHaveBeenCalled();
    expect(props.onInvalid).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId(f("fix"))).toBeOnTheScreen();
  });

  it("keeps the rate a saved cost has, and looks nothing up", async () => {
    const dinner = LISBON.costs[0];
    if (!dinner?.original) {
      throw new Error("no dinner");
    }
    const loadRates = jest.fn(ratesByDay);
    await show({
      cost: { ...dinner, original: { ...dinner.original, rate: 1.1 } },
      loadRates,
    });
    expect(rate()).toBe("1.1");
    expect(loadRates).not.toHaveBeenCalled();
  });

  it("says when no rate can be found", async () => {
    const { user } = await show({ group: { ...LISBON, costs: [] }, loadRates: async () => null });
    await inEuros(user);
    expect(
      await screen.findByText("Flump could not find a rate, so enter yours."),
    ).toBeOnTheScreen();
  });

  it("with no connection, starts another currency with the rate last typed for it, and shows the converted amount", async () => {
    const { props, user } = await show();
    await user.press(screen.getByTestId(f("currency")));
    await user.press(screen.getByTestId(f("currency-option-EUR")));
    expect(screen.getByTestId(f("rate")).props.value).toBe("1.16");
    await user.type(screen.getByTestId(f("amount")), "29");
    await user.type(screen.getByTestId(f("what")), "Lunch");
    // 29.00 euros at 1.16 euros a pound is 25.00 pounds.
    expect(
      screen.getByText("That is £25.00, at the last rate used in this group."),
    ).toBeOnTheScreen();
    await user.press(screen.getByTestId(f("submit")));
    expect(sent(props)[0]).toMatchObject({
      amount: 25,
      original: { amount: 29, currency: "EUR", rate: 1.16 },
    });
  });

  it("takes what the bank charged in place of a rate", async () => {
    const { props, user } = await show();
    await user.press(screen.getByTestId(f("currency")));
    await user.press(screen.getByTestId(f("currency-option-USD")));
    // No dollar rate has been typed in this group.
    expect(screen.getByTestId(f("rate")).props.value).toBe("");
    await user.type(screen.getByTestId(f("amount")), "20");
    await user.type(screen.getByTestId(f("what")), "Taxi");
    await user.press(screen.getByTestId(f("submit")));
    expect(
      screen.getByText("Enter a rate above zero with up to 6 decimal places."),
    ).toBeOnTheScreen();
    await user.press(screen.getByTestId(f("rate-choice-charged")));
    await user.type(screen.getByTestId(f("charged")), "16.20");
    await user.press(screen.getByTestId(f("submit")));
    expect(sent(props)[0]).toMatchObject({
      amount: 16.2,
      original: { amount: 20, currency: "USD", rate: null },
    });
  });

  it("says what is missing only once Save is pressed, and sends nothing", async () => {
    const { props, user } = await show();
    expect(screen.queryByText("Enter what it was for.")).toBeNull();
    await user.press(screen.getByTestId(f("submit")));
    expect(screen.getByText("Enter an amount above zero, such as 12.50.")).toBeOnTheScreen();
    expect(screen.getByText("Enter what it was for.")).toBeOnTheScreen();
    await user.clear(screen.getByTestId(f("date-day")));
    expect(screen.getByText("Enter a date.")).toBeOnTheScreen();
    expect(props.onSave).not.toHaveBeenCalled();
    expect(props.onInvalid).toHaveBeenCalledTimes(1);
  });

  it("opens a saved cost as it was, keeps its id and offers Delete", async () => {
    const { props, user } = await show({ cost: LISBON.costs[0] ?? null });
    expect(screen.getByTestId(f("amount")).props.value).toBe("58");
    expect(screen.getByTestId(f("rate")).props.value).toBe("1.16");
    // Tom was not in it.
    expect(figures()).toEqual(["£25.00", "£25.00", null]);
    expect(screen.queryByTestId(f("another"))).toBeNull();
    await user.press(screen.getByTestId(f("submit")));
    expect(sent(props)[0]).toEqual({
      id: DINNER,
      what: "Dinner",
      amount: 50,
      paidBy: PRIYA,
      date: "2026-12-19",
      method: "equal",
      people: [{ personId: SAM }, { personId: PRIYA }],
      original: { amount: 58, currency: "EUR", rate: 1.16 },
    });
    await user.press(screen.getByTestId(f("delete")));
    expect(props.onDelete).toHaveBeenCalledTimes(1);
  });

  it("leaves out of a new cost whoever has left, and keeps them on a cost they were in", async () => {
    const people = LISBON.people.map((p) => (p.id === TOM ? { ...p, hasLeft: true } : p));
    const group = { ...LISBON, people };
    await show({ group });
    expect(screen.queryByTestId(f(`person-${TOM}`))).toBeNull();
    await show({ group, cost: LISBON.costs[1] ?? null });
    expect(screen.getByTestId(f(`person-${TOM}`))).toBeOnTheScreen();
  });

  it("sends nothing while a save is on its way", async () => {
    const { props, user } = await show({ cost: LISBON.costs[0] ?? null, saving: true });
    await user.press(screen.getByTestId(f("submit")));
    expect(props.onSave).not.toHaveBeenCalled();
  });

  it.each(Object.entries(splitCostFormStates))("holds at 200% text: %s", async (_name, props) => {
    await expectHoldsAtDoubleText(<SplitCostForm {...props} />);
  });
});
