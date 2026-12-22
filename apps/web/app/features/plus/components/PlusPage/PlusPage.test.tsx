import { fireEvent, render, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { describe, expect, it, vi } from "vite-plus/test";
import { RolloutFeaturesContext } from "~/hooks/useRolloutFeatures";
import { OutsideUk } from "~/testUtils/outsideUk";
import type { RolloutFeatures } from "~/utils/rollout";
import { CHECKOUT_FAILED, PlusPage } from "./PlusPage";

/** Renders with the rollout flags given, as the app shell provides them. */
const withFeatures = (features: RolloutFeatures, ui: ReactElement) =>
  render(<RolloutFeaturesContext.Provider value={features}>{ui}</RolloutFeaturesContext.Provider>);
const FREE = { plus: false, until: null, source: null } as const;

const TICK = "I have read the key terms. I want Flump Plus to start today and to pay now.";
const checkout = () => {
  const button = screen.getByRole("button", { name: "Continue to payment" });
  if (!(button instanceof HTMLButtonElement)) {
    throw new Error("expected a button");
  }
  return button;
};
const tick = () => {
  const box = screen.getByRole("checkbox", { name: TICK });
  if (!(box instanceof HTMLInputElement)) {
    throw new Error("expected a check box");
  }
  return box;
};

describe("<PlusPage />", () => {
  it("lists what Plus adds, the free limits and the two prices, with no option chosen", () => {
    withFeatures(["plus"], <PlusPage entitlements={FREE} onCheckout={vi.fn()} />);
    expect(screen.getByRole("heading", { level: 1, name: "Flump Plus" })).toBeDefined();
    const facts = screen.getByTestId("plus-facts").textContent ?? "";
    expect(facts).toContain("On Flump you can issue 3 a month.");
    expect(facts).toContain("On Flump you can attach 20 each tax year.");
    // Owner, 16 Dec 2026: banks stay off the Plus page until bank connection opens to buyers
    // (no web or phone screen connects a bank yet; E19 D3-B; claim register row PL2).
    expect(facts).toContain("Connect AI: connect an AI assistant to Flump.");
    expect(facts.toLowerCase()).not.toContain("bank");
    expect(facts).not.toContain("investment");
    expect(screen.getByRole("radio", { name: /Monthly/ }).closest("label")?.textContent).toContain(
      "£4.99 a month",
    );
    expect(screen.getByRole("radio", { name: /Annual/ }).closest("label")?.textContent).toContain(
      "£44.99 a year",
    );
    // Monthly and annual only: no lifetime option (owner, 22 December 2026).
    expect(screen.getAllByRole("radio")).toHaveLength(2);
    // Nothing is offered for payment until an option is chosen.
    expect(screen.queryByTestId("plus-key-terms")).toBeNull();
    expect(screen.queryByRole("button", { name: "Continue to payment" })).toBeNull();
  });

  it("leaves tax receipts out outside the UK, where no page takes one, and keeps the rest", () => {
    withFeatures(
      ["plus"],
      <OutsideUk>
        <PlusPage entitlements={FREE} onCheckout={vi.fn()} />
      </OutsideUk>,
    );
    const facts = [...screen.getByTestId("plus-facts").children].map((li) => li.textContent);
    expect(facts).toEqual([
      "Connect AI: connect an AI assistant to Flump.",
      "No monthly limit on issuing invoices. On Flump you can issue 3 a month.",
    ]);
  });

  it("shows the chosen option's signed key terms, and the button opens only once ticked", () => {
    const onCheckout = vi.fn();
    withFeatures(["plus"], <PlusPage entitlements={FREE} onCheckout={onCheckout} />);
    fireEvent.click(screen.getByRole("radio", { name: /Annual/ }));
    expect(screen.getByTestId("plus-key-terms").textContent).toBe(
      "Flump Plus annual. £44.99 a year, paid today and then every year. It renews until you cancel. You can cancel online at any time in Settings, under Manage subscription. Plus then stays on until the end of the year you have paid for. You can change your mind within 14 days of your first payment and get a full refund. To ask, use Send feedback in the menu.",
    );
    expect(tick().required).toBe(true);
    expect(tick().checked).toBe(false);
    expect(checkout().disabled).toBe(true);
    fireEvent.click(checkout());
    expect(onCheckout).not.toHaveBeenCalled();

    fireEvent.click(tick());
    expect(checkout().disabled).toBe(false);
    fireEvent.click(checkout());
    expect(onCheckout).toHaveBeenCalledTimes(1);
    expect(onCheckout).toHaveBeenCalledWith("annual");

    // Ticking off again closes the button.
    fireEvent.click(tick());
    expect(checkout().disabled).toBe(true);
  });

  it("clears the tick when the option changes, and shows the new option's terms", () => {
    const onCheckout = vi.fn();
    withFeatures(["plus"], <PlusPage entitlements={FREE} onCheckout={onCheckout} />);
    fireEvent.click(screen.getByRole("radio", { name: /Monthly/ }));
    fireEvent.click(tick());
    expect(tick().checked).toBe(true);
    fireEvent.click(screen.getByRole("radio", { name: /Annual/ }));
    expect(tick().checked).toBe(false);
    expect(checkout().disabled).toBe(true);
    expect(screen.getByTestId("plus-key-terms").textContent).toMatch(
      /^Flump Plus annual\. £44\.99 a year, paid today/,
    );
    fireEvent.click(tick());
    fireEvent.click(checkout());
    expect(onCheckout).toHaveBeenCalledWith("annual");
  });

  it("marks the button busy while Checkout opens", () => {
    withFeatures(["plus"], <PlusPage entitlements={FREE} pending onCheckout={vi.fn()} />);
    fireEvent.click(screen.getByRole("radio", { name: /Monthly/ }));
    expect(screen.getByTestId("plus-checkout").getAttribute("aria-busy")).toBe("true");
  });

  it("on already_plus, says they have Plus and links to Settings, with no error", () => {
    withFeatures(
      ["plus"],
      <PlusPage entitlements={FREE} outcome="already_plus" onCheckout={vi.fn()} />,
    );
    fireEvent.click(screen.getByRole("radio", { name: /Monthly/ }));
    const note = screen.getByTestId("plus-already");
    expect(note.textContent).toContain("You already have Flump Plus.");
    expect(screen.getByRole("link", { name: "See it in Settings" }).getAttribute("href")).toBe(
      "/app/settings?tab=security",
    );
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("says Checkout did not open when it failed", () => {
    withFeatures(["plus"], <PlusPage entitlements={FREE} outcome="failed" onCheckout={vi.fn()} />);
    fireEvent.click(screen.getByRole("radio", { name: /Monthly/ }));
    // A recoverable failure, not data loss or security: the warning tone, read out as status
    // (COPY-GUIDE 5.7), never the danger style or an alert.
    const note = screen.getByTestId("plus-checkout-error");
    expect(note.getAttribute("role")).toBe("status");
    expect(note.textContent).toBe(`Warning: ${CHECKOUT_FAILED}`);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByTestId("plus-already")).toBeNull();
  });

  it.each([
    [{ plus: true, until: null, source: "manual" } as const, "No end date"],
    [
      { plus: true, until: "2027-01-16T12:00:00.000Z", source: "stripe" } as const,
      "Paid until 16 January 2027",
    ],
  ])("with Plus already, says so (%#) instead of offering Checkout", (entitlements, status) => {
    withFeatures(["plus"], <PlusPage entitlements={entitlements} onCheckout={vi.fn()} />);
    expect(screen.getByRole("heading", { name: "You have Flump Plus" })).toBeDefined();
    expect(screen.getByTestId("plus-current-status").textContent).toBe(status);
    expect(screen.queryByRole("radio")).toBeNull();
    expect(screen.queryByRole("button", { name: "Continue to payment" })).toBeNull();
  });

  it("renders nothing while the plus area is off", () => {
    const { container } = withFeatures(
      ["budget"],
      <PlusPage entitlements={FREE} onCheckout={vi.fn()} />,
    );
    expect(container.innerHTML).toBe("");
  });
});
