import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { FC } from "react";
import { describe, expect, it, vi } from "vite-plus/test";
import { PriceFields } from "./PriceFields";
import { usePrice } from "./usePrice";
import type { Price, PriceOptions } from "./usePrice";

const seen = vi.fn<(price: Price) => void>();
const Form: FC<Partial<PriceOptions>> = (options) => {
  const price = usePrice({ ownCurrency: "GBP", saved: null, ...options });
  seen(price);
  return (
    <PriceFields
      chargedHint="On your statement."
      idPrefix="price"
      price={price}
      shown={(line) => line}
    />
  );
};
const show = (options?: Partial<PriceOptions>) => {
  render(<Form {...options} />);
  return userEvent.setup();
};
const price = () => seen.mock.lastCall?.[0];
const field = (name: string) => screen.getByRole("textbox", { name });
const pickDollars = (user: ReturnType<typeof userEvent.setup>) =>
  user.selectOptions(screen.getByRole("combobox", { name: "Currency" }), "USD");

describe("PriceFields", () => {
  it("takes an amount in your own currency, and is not ready without one", async () => {
    const user = show();
    expect(price()?.ready).toBe(false);
    await user.type(field("Amount"), "12.50");
    expect(price()).toMatchObject({ amount: 12.5, original: null, ready: true });
  });

  it("can be left empty where the amount is optional", () => {
    show({ optional: true });
    expect(price()).toMatchObject({ amount: null, original: null, ready: true });
  });

  it("turns the price into your own money at the rate typed", async () => {
    const user = show();
    await user.type(field("Amount"), "99");
    await pickDollars(user);
    await user.type(field("USD for 1 GBP"), "1.32");
    expect(screen.getByText("That is £75.00.")).toBeDefined();
    expect(price()).toMatchObject({
      amount: 75,
      original: { amount: 99, currency: "USD", rate: 1.32 },
      ready: true,
    });
  });

  it("takes what the bank charged in place of a rate", async () => {
    const user = show();
    await user.type(field("Amount"), "99");
    await pickDollars(user);
    expect(price()?.ready).toBe(false);
    await user.click(screen.getAllByRole("radio")[1] ?? document.body);
    const [, charged] = screen.getAllByRole("textbox");
    await user.type(charged ?? document.body, "76.12");
    expect(price()).toMatchObject({
      amount: 76.12,
      original: { amount: 99, currency: "USD", rate: null },
      ready: true,
    });
  });
});
