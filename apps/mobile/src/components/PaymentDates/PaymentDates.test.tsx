import { render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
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

describe("PaymentDates", () => {
  it("with payments on account: web's line, and each date read with its amount and caption", async () => {
    await draw(paymentDatesStates.withPaymentsOnAccount);
    expect(screen.getByRole("header", { name: "Payment dates" })).toBeOnTheScreen();
    expect(screen.getByTestId("payment-dates-intro")).toHaveTextContent(
      "This estimate assumes HMRC asks for two payments on account, on 31 January and 31 July, because the estimated bill is £1,000 or more.",
    );
    expect(
      screen.getByLabelText(
        "Due 31 January 2028, £4,068, This year's bill plus the first payment towards next year",
      ),
    ).toBeOnTheScreen();
    expect(
      screen.getByLabelText("Due 31 July 2028, £1,356, Second payment on account"),
    ).toBeOnTheScreen();
    expect(screen.getByTestId("payment-dates-january-amount")).toHaveTextContent("£4,068");
  });

  it("under £1,000: one payment, no intro, and July says why with no figure (never £0)", async () => {
    await draw(paymentDatesStates.underThreshold);
    expect(screen.queryByTestId("payment-dates-intro")).toBeNull();
    expect(
      screen.getByLabelText("Due 31 January 2028, £640, One payment for this year's bill"),
    ).toBeOnTheScreen();
    expect(
      screen.getByLabelText(
        "Due 31 July 2028, No July payment, because the estimated bill is under £1,000",
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId("payment-dates-july-amount")).toBeNull();
    expect(screen.queryByText("£0")).toBeNull();
  });

  it("each due date is in tabular numerals, as the app's other dates", async () => {
    await draw(paymentDatesStates.withPaymentsOnAccount);
    for (const id of ["payment-dates-january-date", "payment-dates-july-date"]) {
      const date = screen.getByTestId(id);
      expect(StyleSheet.flatten(date.props.style).fontVariant).toEqual(["tabular-nums"]);
    }
    expect(screen.getByTestId("payment-dates-july-date")).toHaveTextContent("Due 31 July 2028");
  });

  it("mostly taken at source: July gives that reason", async () => {
    await draw(paymentDatesStates.takenAtSource);
    expect(
      screen.getByText(
        "No July payment, because more than 80% of your tax for the year is taken at source",
      ),
    ).toBeOnTheScreen();
  });

  it("a date it cannot read is web's placeholder, never NaN", async () => {
    await draw({
      payments: {
        ...paymentDatesStates.underThreshold.payments,
        january: { date: "2028-13-31", amount: 640 },
      },
    });
    expect(screen.getByText("Due Not set")).toBeOnTheScreen();
    expect(screen.queryByText(/NaN/)).toBeNull();
  });

  it.each(Object.entries(paymentDatesStates))("%s holds at 200%% text", async (_n, props) => {
    await expectHoldsAtDoubleText(<PaymentDates {...props} />);
  });
});
