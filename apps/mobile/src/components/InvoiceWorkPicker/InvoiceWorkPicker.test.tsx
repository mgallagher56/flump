import { render, screen, userEvent } from "@testing-library/react-native";
import { Dimensions } from "react-native";
import { viewStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { InvoiceWorkPicker } from "./InvoiceWorkPicker";
import type { InvoiceWorkPickerProps } from "./InvoiceWorkPicker";
import { invoiceWorkPickerStates } from "./InvoiceWorkPicker.states";

const show = (props: InvoiceWorkPickerProps) =>
  render(
    <ThemeProvider scheme="light">
      <InvoiceWorkPicker {...props} />
    </ThemeProvider>,
  );

const [PASS, WIRING] = invoiceWorkPickerStates.oneTicked.shown.map((entry) => entry.id);

const windowSize = (width: number, fontScale: number) =>
  jest.spyOn(Dimensions, "get").mockReturnValue({ width, height: 844, scale: 3, fontScale });

const selectAllLayout = () => {
  const words = screen.getByTestId("invoice-work-picker-all-words");
  return [
    viewStyle(words.parent?.props.style).flexDirection,
    viewStyle(words.props.style).flexBasis,
  ];
};

describe("InvoiceWorkPicker", () => {
  afterEach(() => jest.restoreAllMocks());

  it("lists each entry with its date, client, hours and amount, and counts the ticked ones", async () => {
    await show(invoiceWorkPickerStates.oneTicked);
    expect(
      screen.getByRole("checkbox", { name: "Frontend accessibility pass, £625" }),
    ).toBeChecked();
    expect(
      screen.getByRole("checkbox", { name: "Backend contract wiring, £440" }),
    ).not.toBeChecked();
    expect(screen.getByText("19 Nov 2026 · No client set · 5.50 hrs")).toBeOnTheScreen();
    expect(screen.getByText("1 selected (10.00 hrs)")).toBeOnTheScreen();
  });

  it("ticks one entry, clears one, and ticks all shown", async () => {
    const onSelect = jest.fn();
    await show({ ...invoiceWorkPickerStates.oneTicked, onSelect });
    await userEvent.press(screen.getByTestId(`invoice-work-picker-entry-${WIRING}`));
    expect(onSelect).toHaveBeenLastCalledWith([PASS, WIRING]);
    await userEvent.press(screen.getByTestId(`invoice-work-picker-entry-${PASS}`));
    expect(onSelect).toHaveBeenLastCalledWith([]);
    const all = screen.getByRole("checkbox", { name: "Select all shown (2)" });
    expect(all).not.toBeChecked();
    await userEvent.press(all);
    expect(onSelect).toHaveBeenLastCalledWith([PASS, WIRING]);
  });

  it("sets Select all shown beside the count, and above it from 150% text", async () => {
    windowSize(390, 1);
    await show(invoiceWorkPickerStates.oneTicked);
    expect(selectAllLayout()).toEqual(["row", 176]);
    await screen.unmount();
    windowSize(390, 1.5);
    await show(invoiceWorkPickerStates.oneTicked);
    expect(selectAllLayout()).toEqual(["column", undefined]);
  });

  it("clears all shown on a second press", async () => {
    const onSelect = jest.fn();
    const { shown } = invoiceWorkPickerStates.oneTicked;
    await show({ ...invoiceWorkPickerStates.oneTicked, selected: shown, onSelect });
    const all = screen.getByRole("checkbox", { name: "Select all shown (2)" });
    expect(all).toBeChecked();
    await userEvent.press(all);
    expect(onSelect).toHaveBeenLastCalledWith([]);
  });

  it("asks for an entry only while none is ticked", async () => {
    await show(invoiceWorkPickerStates.nothingTicked);
    expect(screen.getByText("Select at least one work log entry.")).toBeOnTheScreen();
    await screen.unmount();
    await show({ ...invoiceWorkPickerStates.oneTicked, missing: true });
    expect(screen.queryByText("Select at least one work log entry.")).toBeNull();
  });

  it("says when nothing matches, with nothing to select", async () => {
    await show(invoiceWorkPickerStates.noneMatch);
    expect(screen.getByText("No unbilled work log entries match these filters.")).toBeOnTheScreen();
    expect(screen.getByRole("checkbox", { name: "Select all shown (0)" })).toBeDisabled();
  });

  it("stops at 200 entries: the last cannot be ticked, a ticked one can be cleared", async () => {
    await show(invoiceWorkPickerStates.full);
    expect(screen.getByText("200 selected (200.00 hrs)")).toBeOnTheScreen();
    expect(
      screen.getByText("A draft invoice takes up to 200 entries. Clear one to select another."),
    ).toBeOnTheScreen();
    expect(screen.getByRole("checkbox", { name: "Entry 1, £80" })).toBeEnabled();
    await userEvent.press(screen.getByTestId("invoice-work-picker-more-toggle"));
    expect(screen.getByRole("checkbox", { name: "Entry 201, £80" })).toBeDisabled();
  });

  it.each(Object.entries(invoiceWorkPickerStates))(
    "%s holds at 200%% text",
    async (_name, props) => {
      await expectHoldsAtDoubleText(<InvoiceWorkPicker {...props} />);
    },
  );
});
