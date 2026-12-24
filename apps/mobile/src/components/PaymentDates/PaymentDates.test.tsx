import { render, screen, userEvent } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { AtPageWidth, styleOf } from "../../testing/pageLayout";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { PaymentDates } from "./PaymentDates";
import type { PaymentDatesProps } from "./PaymentDates";
import { paymentDatesStates } from "./PaymentDates.states";

const draw = (props: PaymentDatesProps) =>
  render(
    <ThemeProvider scheme="light">
      <PaymentDates {...props} />
    </ThemeProvider>,
  );

/** The card on a page this wide, or on a phone (null). */
const at = (width: number | null) => (
  <AtPageWidth width={width}>
    <PaymentDates {...paymentDatesStates.withPaymentsOnAccount} />
  </AtPageWidth>
);

describe("PaymentDates", () => {
  it("starts on payments on account when they are expected, each date read with its amount", async () => {
    // A £2,712 bill: half is £1,356, so 2,712 + 1,356 = £4,068 in January and £1,356 in July.
    await draw(paymentDatesStates.withPaymentsOnAccount);
    expect(screen.getByRole("header", { name: "Payment dates" })).toBeOnTheScreen();
    expect(screen.getByRole("radio", { name: "Payments on account (expected)" })).toBeChecked();
    expect(screen.getByTestId("payment-dates-reason")).toHaveTextContent(
      "HMRC usually asks for payments on account when the bill is £1,000 or more, so this estimate expects them.",
    );
    expect(
      screen.getByLabelText(
        "Due 31 January 2028, £4,068, This year's bill plus the first payment towards next year",
      ),
    ).toBeOnTheScreen();
    expect(
      screen.getByLabelText("Due 31 July 2028, £1,356, Second payment on account"),
    ).toBeOnTheScreen();
    expect(
      screen.getByText("Assumes you made no payments on account for 2026/27."),
    ).toBeOnTheScreen();
  });

  it("shows the bill alone under all at once, and still says when HMRC asks for more", async () => {
    await draw(paymentDatesStates.withPaymentsOnAccount);
    await userEvent.press(screen.getByRole("radio", { name: "All at once" }));
    expect(
      screen.getByLabelText(
        "Due 31 January 2028, £2,712, One payment for this year's bill, with nothing towards next year",
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId("payment-dates-july")).toBeNull();
    expect(screen.getByTestId("payment-dates-reason")).toHaveTextContent(
      /^HMRC asks for payments on account when the bill is £1,000 or more/,
    );
  });

  it.each([
    ["under £1,000", paymentDatesStates.underThreshold, /under £1,000/],
    ["mostly taken at source", paymentDatesStates.takenAtSource, /more than 80%/],
  ])("%s: expects one payment and says why", async (_name, props, why) => {
    await draw(props);
    expect(screen.getByRole("radio", { name: "All at once (expected)" })).toBeChecked();
    expect(screen.queryByTestId("payment-dates-july")).toBeNull();
    expect(screen.getByTestId("payment-dates-reason")).toHaveTextContent(why);
  });

  it("each due date is in tabular numerals, as the app's other dates", async () => {
    await draw(paymentDatesStates.withPaymentsOnAccount);
    for (const id of ["payment-dates-january-date", "payment-dates-july-date"]) {
      const date = screen.getByTestId(id);
      expect(StyleSheet.flatten(date.props.style).fontVariant).toEqual(["tabular-nums"]);
    }
  });

  it("the two dates side by side on a wide page, 12 apart as web's deadlines from sm; stacked elsewhere", async () => {
    const { rerender } = await render(at(null));
    // A phone: one under the other, 12 apart, as when they sat in the card's body.
    expect(styleOf("payment-dates-deadlines")).toEqual({ gap: 12 });
    expect(styleOf("payment-dates-july")).toEqual({ gap: 4 });
    const july = screen.getByTestId("payment-dates-july");
    await rerender(at(1024));
    // Web's `gap: 3`: 12 across as 6 either side of each half, the row 6 past each edge.
    expect(styleOf("payment-dates-deadlines")).toMatchObject({
      flexDirection: "row",
      flexWrap: "wrap",
      marginHorizontal: -6,
    });
    for (const id of ["payment-dates-january", "payment-dates-july"]) {
      expect(styleOf(id)).toEqual({ gap: 4, width: "50%", paddingHorizontal: 6 });
    }
    expect(screen.getByTestId("payment-dates-july")).toBe(july);
  });

  it.each(Object.entries(paymentDatesStates))("%s holds at 200%% text", async (_n, props) => {
    await expectHoldsAtDoubleText(<PaymentDates {...props} />);
  });
});
