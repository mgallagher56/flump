import { act, fireEvent, render, screen, userEvent } from "@testing-library/react-native";
import { AccessibilityInfo } from "react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { EarlierMonthForm } from "./EarlierMonthForm";
import type { EarlierMonthFormProps } from "./EarlierMonthForm";
import { earlierMonthFormStates } from "./EarlierMonthForm.states";

const [CURRENT, MORTGAGE, , CLOSED] = earlierMonthFormStates.open.inputs.accounts.map((a) => a.id);

const ui = (props: EarlierMonthFormProps) => (
  <ThemeProvider scheme="light">
    <EarlierMonthForm {...props} />
  </ThemeProvider>
);

async function show(props: Partial<EarlierMonthFormProps> = {}) {
  const onSave = jest.fn<
    ReturnType<EarlierMonthFormProps["onSave"]>,
    Parameters<EarlierMonthFormProps["onSave"]>
  >(async () => ({ status: "saved" }));
  const all = { ...earlierMonthFormStates.open, onSave, ...props };
  const view = await render(ui(all));
  return { onSave, all, view, user: userEvent.setup() };
}

const field = (name: string) => screen.getByLabelText(name);
const type = (name: string, text: string) => fireEvent.changeText(field(name), text);
const savePress = () => userEvent.setup().press(screen.getByTestId("earlier-month-save"));

async function pick(list: "month" | "year", option: string) {
  const user = userEvent.setup();
  await user.press(screen.getByTestId(`earlier-month-${list}`));
  await user.press(screen.getByRole("radio", { name: option }));
}

async function options(list: "month" | "year") {
  const user = userEvent.setup();
  await user.press(screen.getByTestId(`earlier-month-${list}`));
  const names = screen.getAllByRole("radio").map((r) => String(r.props.accessibilityLabel));
  await user.press(screen.getByTestId(`earlier-month-${list}-cancel`));
  return names;
}

describe("EarlierMonthForm", () => {
  afterEach(() => jest.restoreAllMocks());

  it("opens on the latest month with nothing recorded, each box empty with the last figure beside it", async () => {
    await show();
    expect(screen.getByRole("header", { name: "Balances for September 2026" })).toBeOnTheScreen();
    expect(screen.queryByTestId("earlier-month-recorded")).toBeNull();
    expect(field("Current account: balance").props.value).toBe("");
    expect(
      screen.getByText("Nothing recorded for September 2026. It was -£120.50 in August 2026"),
    ).toBeOnTheScreen();
    expect(field("Mortgage: amount owed").props.value).toBe("");
    expect(screen.getAllByText("Nothing recorded for September 2026")).toHaveLength(2);
    expect(screen.getByText("£875.25")).toBeOnTheScreen();
    expect(screen.getByText("Connected: updates from your bank")).toBeOnTheScreen();
    expect(screen.queryByLabelText("Joint account: balance")).toBeNull();
    expect(screen.getByTestId("earlier-month-ready")).toHaveTextContent(
      "0 of 3 balances ready to save. Empty ones are left as they are.",
    );
  });

  it("asks for a closed account only in the months before it closed, and says a filled month replaces", async () => {
    const said = jest.spyOn(AccessibilityInfo, "announceForAccessibility");
    await show();
    expect(field("Old ISA: balance")).toBeOnTheScreen();
    await pick("month", "October");
    expect(screen.queryByLabelText("Old ISA: balance")).toBeNull();
    // Kept as -180,400; asked for as what was owed.
    expect(field("Mortgage: amount owed").props.value).toBe("180,400");
    const note = "October 2026 already has balances. Saving replaces the ones shown.";
    expect(screen.getByTestId("earlier-month-recorded")).toHaveTextContent(note);
    expect(said).toHaveBeenCalledWith(note);
  });

  it("offers this year up to last month, every month of an earlier year, and years back to 2000", async () => {
    await show();
    const thisYear = await options("month");
    expect([thisYear.length, thisYear[0], thisYear.at(-1)]).toEqual([10, "January", "October"]);
    const years = await options("year");
    expect([years.length, years[0], years.at(-1)]).toEqual([27, "2026", "2000"]);
    await pick("year", "2025");
    expect(await options("month")).toHaveLength(12);
    await pick("month", "December");
    await pick("year", "2026");
    expect(screen.getByRole("header", { name: "Balances for October 2026" })).toBeOnTheScreen();
  });

  it("saves only the figure typed, never the earlier one shown beside an empty box", async () => {
    const { onSave } = await show();
    await type("Mortgage: amount owed", "181000");
    await savePress();
    expect(onSave.mock.calls[0]?.[0].payload.values).toEqual([
      { accountId: MORTGAGE, value: 181_000 },
    ]);
  });

  it("opens a connected account's months before the first its bank recorded", async () => {
    await show();
    expect(screen.queryByLabelText("Joint account: balance")).toBeNull();
    await pick("month", "August");
    expect(field("Joint account: balance").props.value).toBe("");
  });

  it("sends a debt as what was owed and an overdrawn balance with its minus, and leaves out an empty box", async () => {
    const { onSave } = await show();
    await type("Mortgage: amount owed", "181,000.25");
    await type("Current account: balance", "-50");
    await savePress();
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave.mock.calls[0]?.[0]).toMatchObject({
      month: "2026-09",
      payload: {
        values: [
          { accountId: CURRENT, value: -50 },
          { accountId: MORTGAGE, value: 181_000.25 },
        ],
      },
    });
    expect(JSON.stringify(onSave.mock.calls[0]?.[0].payload)).not.toContain(CLOSED);
  });

  it("with every box empty sends nothing and says so until one is filled", async () => {
    const { onSave } = await show();
    await type("Current account: balance", "");
    await savePress();
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByText("Enter at least one balance to save.")).toBeOnTheScreen();
    await type("Mortgage: amount owed", "1");
    expect(screen.queryByText("Enter at least one balance to save.")).toBeNull();
  });

  it.each([
    [
      "Mortgage: amount owed",
      "-5",
      "An amount owed cannot be below £0. Enter it without a minus sign.",
    ],
    ["Current account: balance", "12.345", "Enter an amount in pounds, such as 250 or 250.50."],
    ["Current account: balance", "10000000000", "Enter an amount below £10,000,000,000."],
  ])(
    "%s typed as %s: nothing is saved without it, and the box says what to change",
    async (name, text, words) => {
      const { onSave } = await show();
      await type(name, text);
      await savePress();
      expect(onSave).not.toHaveBeenCalled();
      expect(screen.getByText(words)).toBeOnTheScreen();
      expect(field(`${name}. ${words}`).props.value).toBe(text);
    },
  );

  it("keeps what was typed for a month while another is looked at, and never carries it over", async () => {
    await show();
    await type("Mortgage: amount owed", "199000");
    await pick("month", "October");
    expect(field("Mortgage: amount owed").props.value).toBe("180,400");
    await pick("month", "September");
    expect(field("Mortgage: amount owed").props.value).toBe("199,000");
  });

  it("follows a newer figure until something is typed, then holds what was typed over", async () => {
    const { onSave, all, view } = await show();
    const newer = (value: number) => ({
      ...all.inputs,
      details: all.inputs.details.map((d) => (d.month === 8 ? { ...d, value } : d)),
    });
    const august = "Nothing recorded for September 2026. It was £75.00 in August 2026";
    await view.rerender(ui({ ...all, inputs: newer(75) }));
    expect(screen.getByText(august)).toBeOnTheScreen();
    await type("Mortgage: amount owed", "1");
    await view.rerender(ui({ ...all, inputs: newer(90) }));
    expect(screen.getByText(august)).toBeOnTheScreen();
    await savePress();
    expect(onSave.mock.calls[0]?.[0].details).toEqual(newer(75).details);
  });

  it("after a save moves back a month, then on once a later month is saved, and keeps another month's figures", async () => {
    const said = jest.spyOn(AccessibilityInfo, "announceForAccessibility");
    const onSaved = jest.fn();
    await show({ onSaved });
    await pick("month", "June");
    await type("Mortgage: amount owed", "1");
    await pick("month", "March");
    await type("Mortgage: amount owed", "2");
    await savePress();
    const back = "Balances saved for March 2026. Now showing February 2026.";
    expect(screen.getByTestId("earlier-month-saved")).toHaveTextContent(back);
    expect(said).toHaveBeenCalledWith(back);
    expect(field("Mortgage: amount owed").props.value).toBe("");
    expect(onSaved).toHaveBeenLastCalledWith(false);
    await pick("month", "June");
    expect(field("Mortgage: amount owed").props.value).toBe("1");
    await savePress();
    expect(screen.getByTestId("earlier-month-saved")).toHaveTextContent(
      "Balances saved for June 2026. Now showing July 2026.",
    );
    expect(onSaved).toHaveBeenLastCalledWith(true);
  });

  it("keeps the saved figure in sight while another is typed over it", async () => {
    await show(earlierMonthFormStates.leftOut);
    await pick("month", "October");
    expect(screen.getByText("Recorded for October 2026")).toBeOnTheScreen();
    await type("Mortgage: amount owed", "179000");
    expect(
      screen.getByText("Recorded for October 2026: £180,400.00. Not counted in net worth"),
    ).toBeOnTheScreen();
  });

  it("offline with nowhere to keep it: what was typed stays, and Save is off", async () => {
    const { onSave } = await show({ offline: true });
    expect(screen.getByTestId("earlier-month-offline")).toBeOnTheScreen();
    await act(async () => fireEvent.press(screen.getByTestId("earlier-month-save")));
    expect(onSave).not.toHaveBeenCalled();
  });

  it("says an account the net worth choices leave out is not counted", async () => {
    await show(earlierMonthFormStates.leftOut);
    expect(
      screen.getByText("Nothing recorded for September 2026. Not counted in net worth"),
    ).toBeOnTheScreen();
  });

  it.each(Object.entries(earlierMonthFormStates))(
    "%s holds at 200%% text",
    async (_name, props) => {
      await expectHoldsAtDoubleText(<EarlierMonthForm {...props} />);
    },
  );
});
