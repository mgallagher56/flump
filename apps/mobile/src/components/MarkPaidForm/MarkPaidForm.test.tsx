import { render, screen, userEvent } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { MarkPaidForm } from "./MarkPaidForm";
import type { MarkPaidFormProps } from "./MarkPaidForm";
import { markPaidFormStates } from "./MarkPaidForm.states";

async function renderForm(props: MarkPaidFormProps) {
  await render(
    <ThemeProvider scheme="light">
      <MarkPaidForm {...props} />
    </ThemeProvider>,
  );
}

async function typeDate(day: string, month: string, year: string) {
  const user = userEvent.setup();
  for (const [part, value] of [
    ["day", day],
    ["month", month],
    ["year", year],
  ] as const) {
    await user.clear(screen.getByTestId(`mark-paid-form-date-${part}`));
    await user.type(screen.getByTestId(`mark-paid-form-date-${part}`), value);
  }
  return user;
}

const warning = () => screen.getByTestId("mark-paid-form-other-income");

describe("MarkPaidForm", () => {
  beforeEach(() => jest.useRealTimers());

  it("shows web's words and starts on today, with its tax year", async () => {
    await renderForm(markPaidFormStates.today);
    expect(screen.getByText("Mark INV-0001 as paid?")).toBeOnTheScreen();
    expect(
      screen.getByText("You can change the paid date later, or mark the invoice as not paid."),
    ).toBeOnTheScreen();
    expect(screen.getByText("Paid date")).toBeOnTheScreen();
    expect(screen.getByText("The date the money reached you.")).toBeOnTheScreen();
    expect(screen.getByTestId("mark-paid-form-date-day").props.value).toBe("21");
    expect(screen.getByTestId("mark-paid-form-tax-year")).toHaveTextContent(
      "It will count as paid in the 2026/27 tax year.",
    );
  });

  it("sends today as it stands", async () => {
    const onConfirm = jest.fn();
    await renderForm({ ...markPaidFormStates.today, onConfirm });
    await userEvent.setup().press(screen.getByTestId("mark-paid-form-submit"));
    expect(onConfirm).toHaveBeenCalledWith("2026-11-21", true);
  });

  it("adds to Self Assessment by default, with web's words, and sends false once switched off", async () => {
    const onConfirm = jest.fn();
    await renderForm({ ...markPaidFormStates.today, onConfirm });
    const toggle = screen.getByRole("switch", { name: "Add to Self Assessment" });
    expect(toggle).toBeChecked();
    expect(
      screen.getByText(
        "Adds the subtotal before VAT to Self Assessment as one-off self-employed income.",
      ),
    ).toBeOnTheScreen();
    await userEvent.setup().press(toggle);
    await userEvent.setup().press(screen.getByTestId("mark-paid-form-submit"));
    expect(onConfirm).toHaveBeenCalledWith("2026-11-21", false);
  });

  it("refuses a date before the issue date, naming it, and sends nothing", async () => {
    const onConfirm = jest.fn();
    await renderForm({ ...markPaidFormStates.today, onConfirm });
    const user = await typeDate("5", "11", "2026");
    expect(screen.queryByTestId("mark-paid-form-tax-year")).toBeNull();
    await user.press(screen.getByTestId("mark-paid-form-submit"));
    expect(
      screen.getByText("The paid date cannot be before the issue date, 6 Nov 2026."),
    ).toBeOnTheScreen();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("refuses tomorrow and a date that does not exist", async () => {
    const onConfirm = jest.fn();
    await renderForm({ ...markPaidFormStates.today, onConfirm });
    let user = await typeDate("22", "11", "2026");
    await user.press(screen.getByTestId("mark-paid-form-submit"));
    expect(screen.getByText("The paid date cannot be after today.")).toBeOnTheScreen();
    user = await typeDate("31", "11", "2026");
    await user.press(screen.getByTestId("mark-paid-form-submit"));
    expect(screen.getByText("Enter a valid paid date.")).toBeOnTheScreen();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("shows the field line only on a submit, and clears it on the next edit, as web", async () => {
    await renderForm(markPaidFormStates.today);
    const user = await typeDate("22", "11", "2026");
    expect(screen.queryByText("The paid date cannot be after today.")).toBeNull();
    await user.press(screen.getByTestId("mark-paid-form-submit"));
    expect(screen.getByText("The paid date cannot be after today.")).toBeOnTheScreen();
    await user.clear(screen.getByTestId("mark-paid-form-date-day"));
    await user.type(screen.getByTestId("mark-paid-form-date-day"), "5");
    expect(screen.queryByText("The paid date cannot be after today.")).toBeNull();
    expect(
      screen.queryByText("The paid date cannot be before the issue date, 6 Nov 2026."),
    ).toBeNull();
    await user.press(screen.getByTestId("mark-paid-form-submit"));
    expect(
      screen.getByText("The paid date cannot be before the issue date, 6 Nov 2026."),
    ).toBeOnTheScreen();
  });

  it("sends the issue date itself, and the tax year follows the date typed", async () => {
    const onConfirm = jest.fn();
    await renderForm({ ...markPaidFormStates.today, onConfirm });
    const user = await typeDate("6", "11", "2026");
    expect(screen.getByTestId("mark-paid-form-tax-year")).toHaveTextContent(
      "It will count as paid in the 2026/27 tax year.",
    );
    await user.press(screen.getByTestId("mark-paid-form-submit"));
    expect(onConfirm).toHaveBeenCalledWith("2026-11-06", true);
  });

  it("cancels without sending", async () => {
    const onConfirm = jest.fn();
    const onCancel = jest.fn();
    await renderForm({ ...markPaidFormStates.today, onConfirm, onCancel });
    await userEvent.setup().press(screen.getByTestId("mark-paid-form-cancel"));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it.each(Object.entries(markPaidFormStates))(
    "%s holds at double text size",
    async (_name, props) => {
      await expectHoldsAtDoubleText(<MarkPaidForm {...props} />);
    },
  );
});

describe("MarkPaidForm outside the UK", () => {
  it("shows no tax year or Self Assessment switch, and never asks to add a record", async () => {
    const onConfirm = jest.fn();
    await render(
      <ThemeProvider scheme="light">
        <MarkPaidForm {...markPaidFormStates.outsideUk} onConfirm={onConfirm} />
      </ThemeProvider>,
    );
    expect(screen.queryByTestId("mark-paid-form-tax-year")).toBeNull();
    expect(screen.queryByRole("switch")).toBeNull();
    await userEvent.setup().press(screen.getByTestId("mark-paid-form-submit"));
    expect(onConfirm).toHaveBeenCalledWith("2026-11-21", false);
  });
});

describe("MarkPaidForm when Self Assessment already has other self-employed income", () => {
  it("starts switched off, says why, and sends what the person switches", async () => {
    const onConfirm = jest.fn();
    await renderForm({ ...markPaidFormStates.otherIncomeThatYear, onConfirm });
    expect(screen.getByRole("switch")).not.toBeChecked();
    expect(warning()).toHaveTextContent(/already has other self-employed income in 2026\/27/);
    expect(warning()).toHaveTextContent(/will not be added to Self Assessment/);
    const user = userEvent.setup();
    await user.press(screen.getByRole("switch"));
    expect(warning()).not.toHaveTextContent(/will not be added/);
    await user.press(screen.getByTestId("mark-paid-form-submit"));
    expect(onConfirm).toHaveBeenCalledWith("2026-11-21", true);
  });

  it("follows the paid date's tax year until it is switched by hand", async () => {
    await renderForm({
      ...markPaidFormStates.today,
      issueDate: "2026-04-01",
      otherIncomeTaxYears: ["2025/26"],
    });
    expect(screen.getByRole("switch")).toBeChecked();
    await typeDate("5", "4", "2026");
    expect(screen.getByRole("switch")).not.toBeChecked();
    await typeDate("6", "4", "2026");
    expect(screen.getByRole("switch")).toBeChecked();
  });

  it("waits switched off, claiming nothing, while Self Assessment loads", async () => {
    await renderForm({ ...markPaidFormStates.today, otherIncomeTaxYears: undefined });
    expect(screen.getByRole("switch")).not.toBeChecked();
    expect(screen.queryByTestId("mark-paid-form-other-income")).toBeNull();
  });

  it("starts switched off when Self Assessment could not be read", async () => {
    await renderForm({ ...markPaidFormStates.today, otherIncomeTaxYears: null });
    expect(screen.getByRole("switch")).not.toBeChecked();
    expect(screen.getByText(/We could not check Self Assessment/)).toBeOnTheScreen();
  });
});

describe("MarkPaidForm changing a paid date", () => {
  it("names no UK tax year outside the UK", async () => {
    await renderForm({
      ...markPaidFormStates.changeDate,
      ukRules: false,
      selfAssessmentOn: false,
      otherIncomeTaxYears: null,
    });
    await typeDate("5", "4", "2026");
    expect(screen.queryByText(/tax year|Self Assessment/)).toBeNull();
  });

  it("starts on the date it has, refuses that one, and names the tax years", async () => {
    const onConfirm = jest.fn();
    await renderForm({ ...markPaidFormStates.changeDate, onConfirm });
    expect(screen.getByText("Change the paid date of INV-0001")).toBeOnTheScreen();
    expect(screen.queryByRole("switch")).toBeNull();
    expect(screen.getByTestId("mark-paid-form-date-day").props.value).toBe("10");
    await userEvent.setup().press(screen.getByTestId("mark-paid-form-submit"));
    expect(
      screen.getByText("That is already the paid date. Choose a different one."),
    ).toBeOnTheScreen();
    const user = await typeDate("5", "4", "2026");
    expect(screen.getByTestId("mark-paid-form-tax-year")).toHaveTextContent(
      /moves from 2026\/27 to 2025\/26/,
    );
    expect(screen.getByTestId("mark-paid-form-other-income")).toHaveTextContent(/in 2025\/26/);
    await user.press(screen.getByTestId("mark-paid-form-submit"));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onConfirm).toHaveBeenCalledWith("2026-04-05", false);
  });
});
