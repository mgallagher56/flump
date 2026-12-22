import { render, screen, userEvent } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { CurrencyFields } from "./CurrencyFields";
import { currencyFieldsStates } from "./CurrencyFields.states";
import { usePrice } from "./usePrice";
import type { Price, PriceOptions } from "./usePrice";

const seen = jest.fn((_price: Price) => undefined);

function Form(options: Partial<PriceOptions>) {
  const price = usePrice({ ownCurrency: "GBP", saved: null, ...options });
  seen(price);
  return (
    <CurrencyFields
      price={price}
      shown={(line) => line}
      chargedHint="On your statement."
      testID="price"
    />
  );
}

async function show(options: Partial<PriceOptions>) {
  await render(
    <ThemeProvider scheme="light">
      <Form {...options} />
    </ThemeProvider>,
  );
  return userEvent.setup();
}
const price = () => seen.mock.lastCall?.[0];

describe("CurrencyFields", () => {
  it("asks for nothing more in your own currency", async () => {
    await show(currencyFieldsStates.own);
    expect(screen.queryByTestId("price-rate")).toBeNull();
    expect(price()).toMatchObject({ amount: 12.5, original: null, ready: true });
  });

  it("turns a price in another currency into yours at the typed rate", async () => {
    const user = await show(currencyFieldsStates.byRate);
    expect(screen.getByText("That is £75.00.")).toBeOnTheScreen();
    await user.clear(screen.getByTestId("price-rate"));
    expect(price()?.ready).toBe(false);
    await user.type(screen.getByTestId("price-rate"), "1.1");
    // 99 / 1.1 = 90.
    expect(price()).toMatchObject({ amount: 90, ready: true });
  });

  it("takes what the bank charged in place of a rate", async () => {
    await show(currencyFieldsStates.charged);
    expect(screen.getByTestId("price-charged")).toBeOnTheScreen();
    expect(price()).toMatchObject({
      amount: 76.12,
      original: { amount: 99, currency: "USD", rate: null },
      ready: true,
    });
  });

  it.each(Object.entries(currencyFieldsStates))("holds at 200% text: %s", async (_name, saved) => {
    await expectHoldsAtDoubleText(<Form {...saved} />);
  });
});
