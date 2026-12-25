import { BILLING_PLANS } from "@flump/api-contract";
import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vite-plus/test";
import { PLUS_KEY_TERMS, PLUS_TICK_LABEL } from "~/features/plus/plusKeyTerms";
import { CHECKOUT_FAILED, PlusOrder } from "./PlusOrder";

it("goes on to pay only for the plan whose own terms were ticked", () => {
  const onContinue = vi.fn();
  render(
    <PlusOrder
      button="Get Flump Plus"
      failed={CHECKOUT_FAILED}
      onContinue={onContinue}
      outcome={null}
      pending={false}
      people={1}
      plans={BILLING_PLANS}
      terms={PLUS_KEY_TERMS}
      tickLabel={PLUS_TICK_LABEL}
    />,
  );
  const buy = screen.getByRole<HTMLButtonElement>("button", { name: "Get Flump Plus" });
  fireEvent.click(screen.getByRole("radio", { name: /Monthly/ }));
  expect(screen.getByTestId("plus-key-terms").textContent).toBe(PLUS_KEY_TERMS.monthly);
  fireEvent.click(screen.getByRole("checkbox", { name: PLUS_TICK_LABEL }));
  fireEvent.click(screen.getByRole("radio", { name: /Annual/ }));
  expect(buy.disabled).toBe(true);
  fireEvent.click(screen.getByRole("checkbox", { name: PLUS_TICK_LABEL }));
  fireEvent.click(buy);
  expect(onContinue).toHaveBeenCalledExactlyOnceWith("annual");
});
