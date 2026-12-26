import { AI_SET_UP } from "@flump/copy/aiSetUp";
import { fireEvent, render, screen } from "@testing-library/react";
import type { ReactElement, ReactNode } from "react";
import { describe, expect, it, vi } from "vite-plus/test";
import { RolloutFeaturesContext } from "~/hooks/useRolloutFeatures";
import { OutsideUk } from "~/testUtils/outsideUk";
import type { RolloutFeatures } from "~/utils/rollout";
import { CHECKOUT_FAILED } from "../PlusOrder/PlusOrder";
import { PlusPage } from "./PlusPage";

vi.mock("~/features/plus/useBillingSession", () => ({
  useBillingSession: () => ({ start: vi.fn(), pending: false, outcome: null }),
}));

// The global setup renders router links as their children only; here the destination matters.
vi.mock("react-router", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react-router")>()),
  useRevalidator: () => ({ revalidate: vi.fn() }),
  Link: ({ children, to, ...rest }: { children?: ReactNode; to: string }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
}));

/** Renders with the rollout flags given, as the app shell provides them. */
const withFeatures = (features: RolloutFeatures, ui: ReactElement) =>
  render(<RolloutFeaturesContext.Provider value={features}>{ui}</RolloutFeaturesContext.Provider>);
const EVERYTHING: RolloutFeatures = [
  "plus",
  "homeCharts",
  "plans",
  "goalsInOrder",
  "yearPlan",
  "connectAi",
  "workLog",
  "selfAssessment",
];
const FREE = { plus: false, until: null, source: null, shared: false } as const;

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
/** The reason read with the button while it is off. */
const whyOff = () => {
  const id = checkout().getAttribute("aria-describedby");
  return id === null ? undefined : document.getElementById(id)?.textContent;
};

const choose = (name: RegExp | string) => fireEvent.click(screen.getByRole("radio", { name }));

const sections = () =>
  screen.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent);
const buyLinks = () => screen.queryAllByRole("link", { name: "Get Flump Plus" });

const pageFrom = (cameFromSetUp: boolean) => (
  <PlusPage cameFromSetUp={cameFromSetUp} entitlements={FREE} onCheckout={vi.fn()} />
);

/** What the Plus page says about charts to a person with these areas on. */
const chartsFor = (enabledPages: ReadonlyArray<string>) => {
  const { unmount } = withFeatures(
    ["plus", "homeCharts", "debt", "workLog"],
    <PlusPage enabledPages={enabledPages} entitlements={FREE} onCheckout={vi.fn()} />,
  );
  const words = screen.getByTestId("plus-charts").textContent;
  unmount();
  return words;
};

describe("<PlusPage />", () => {
  it("leads back to where they came from: Settings, or set-up from a file", () => {
    withFeatures(["plus"], pageFrom(false)).unmount();
    withFeatures(["plus"], pageFrom(true));
    expect(screen.getByRole("link", { name: "Back to your file" }).getAttribute("href")).toBe(
      "/app/start/ai",
    );
    expect(screen.queryByRole("link", { name: "Back to settings" })).toBeNull();
  });

  it("offers what Plus adds, widest use first, then both plans and the form, with no option chosen", () => {
    withFeatures(EVERYTHING, <PlusPage entitlements={FREE} onCheckout={vi.fn()} />);
    expect(screen.getByRole("heading", { level: 1, name: "Flump Plus" })).toBeDefined();
    expect(sections()).toEqual([
      "Charts of your own",
      "More than one plan",
      "Answers from your own figures",
      "If you work for yourself",
      "What is on each plan",
      "Choose your plan",
    ]);
    const work = screen.getByTestId("plus-work").textContent;
    expect(work).toContain(
      "On the free plan you can issue 3 invoices a month and attach 20 receipts each tax year.",
    );
    // Owner, 16 Dec 2026: banks stay off the Plus page until bank connection opens to buyers
    // (no web or phone screen connects a bank yet; E19 D3-B; claim register row PL2).
    expect(document.body.textContent?.toLowerCase()).not.toContain("bank");
    expect(screen.getByRole("radio", { name: /Monthly/ }).closest("label")?.textContent).toContain(
      "£4.99 a month",
    );
    expect(screen.getByRole("radio", { name: /Annual/ }).closest("label")?.textContent).toContain(
      "£44.99 a year",
    );
    // Monthly and annual only: no lifetime option (owner, 22 December 2026).
    expect(screen.getAllByRole("radio")).toHaveLength(2);
    // The next step shows from the start, and stays off until an option is chosen and ticked.
    expect(screen.queryByTestId("plus-key-terms")).toBeNull();
    expect(checkout().disabled).toBe(true);
    expect(whyOff()).toBe("Choose how you pay to continue.");
  });

  it("counts the charts of the areas this person has on", () => {
    expect(chartsFor(["invoicing"])).toContain("Invoices by month");
    expect(chartsFor(["invoicing"])).not.toContain("Debt countdown");
    expect(chartsFor(["debt"])).toContain("Debt countdown");
    expect(chartsFor(["debt"])).not.toContain("Invoices by month");
  });

  it("leads every button to the order form's heading, which can take focus", () => {
    withFeatures(EVERYTHING, <PlusPage entitlements={FREE} onCheckout={vi.fn()} />);
    // The opening, the four parts and the table.
    expect(buyLinks()).toHaveLength(6);
    for (const link of buyLinks()) {
      expect(link.getAttribute("href")).toBe("#plus-order");
    }
    const heading = document.getElementById("plus-order");
    expect(heading?.textContent).toBe("Choose your plan");
    expect(heading?.tabIndex).toBe(-1);
  });

  it("puts the part for people who work for themselves first for somebody self-employed", () => {
    withFeatures(EVERYTHING, <PlusPage entitlements={FREE} worksForSelf onCheckout={vi.fn()} />);
    expect(sections().slice(0, 2)).toEqual(["If you work for yourself", "Charts of your own"]);
  });

  it("still sells Plus while none of the other parts are open", () => {
    withFeatures(["plus"], <PlusPage entitlements={FREE} onCheckout={vi.fn()} />);
    expect(sections()).toEqual(["What is on each plan", "Choose your plan"]);
    expect(screen.queryByTestId("plus-chart-ownAndOwe")).toBeNull();
    expect(document.body.textContent).not.toContain("example figures");
  });

  it("says the charts and pictures show example figures", () => {
    withFeatures(EVERYTHING, <PlusPage entitlements={FREE} onCheckout={vi.fn()} />);
    expect(screen.getByTestId("plus-hero").textContent).toContain(
      "The charts and pictures on this page show example figures.",
    );
  });

  it("links back to the plan in Settings, where the page is opened from", () => {
    withFeatures(["plus"], <PlusPage entitlements={FREE} onCheckout={vi.fn()} />);
    expect(screen.getByRole("link", { name: "Back to settings" }).getAttribute("href")).toBe(
      "/app/settings?tab=plan",
    );
  });

  it("leaves tax receipts out outside the UK, where no page takes one, and keeps the rest", () => {
    withFeatures(
      EVERYTHING,
      <OutsideUk>
        <PlusPage entitlements={FREE} onCheckout={vi.fn()} />
      </OutsideUk>,
    );
    expect(document.body.textContent).not.toMatch(/receipt/i);
    expect(screen.getByTestId("plus-work").textContent).toContain(
      "On the free plan you can issue 3 invoices a month. Plus has no limit.",
    );
  });

  it("shows the chosen option's signed key terms, and the button opens only once ticked", () => {
    const onCheckout = vi.fn();
    withFeatures(["plus"], <PlusPage entitlements={FREE} onCheckout={onCheckout} />);
    fireEvent.click(screen.getByRole("radio", { name: /Annual/ }));
    expect(screen.getByTestId("plus-key-terms").textContent).toBe(
      "Flump Plus annual. £44.99 a year, paid today and then every year. It renews until you cancel. We email you a reminder 21 to 40 days before each renewal and another 7 to 14 days before it. You can cancel online at any time in Settings, under Manage subscription. Plus then stays on until the end of the year you have paid for. You can change your mind within 14 days of your first payment and get a full refund. Each time your plan renews, you have a new 14 days to change your mind and get a full refund of that payment. To ask, use Send feedback in the menu.",
    );
    expect(tick().required).toBe(true);
    expect(tick().checked).toBe(false);
    expect(checkout().disabled).toBe(true);
    expect(whyOff()).toBe("Tick the box above to continue.");
    fireEvent.click(checkout());
    expect(onCheckout).not.toHaveBeenCalled();

    fireEvent.click(tick());
    expect(checkout().disabled).toBe(false);
    expect(whyOff()).toBeUndefined();
    fireEvent.click(checkout());
    expect(onCheckout).toHaveBeenCalledTimes(1);
    expect(onCheckout).toHaveBeenCalledWith("annual", 1);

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
    expect(onCheckout).toHaveBeenCalledWith("annual", 1);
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
      "/app/settings?tab=plan",
    );
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("while a payment waits to be confirmed, offers no way to pay again", () => {
    withFeatures(
      ["plus", "plusForTwo"],
      <PlusPage entitlements={FREE} outcome="plus_confirming" onCheckout={vi.fn()} />,
    );
    expect(screen.getByText(AI_SET_UP.before.confirming)).toBeDefined();
    expect(screen.getByRole("button", { name: AI_SET_UP.before.checkAgain })).toBeDefined();
    expect(screen.queryByRole("radio")).toBeNull();
    expect(screen.queryByTestId("plus-checkout")).toBeNull();
    expect(buyLinks()).toHaveLength(0);
  });

  it("says Checkout did not open when it failed", () => {
    withFeatures(["plus"], <PlusPage entitlements={FREE} outcome="failed" onCheckout={vi.fn()} />);
    fireEvent.click(screen.getByRole("radio", { name: /Monthly/ }));
    // Something the person asked for did not happen: the error tone, read out at once.
    const note = screen.getByTestId("plus-checkout-error");
    expect(note.getAttribute("role")).toBe("alert");
    expect(note.textContent).toBe(`Error: ${CHECKOUT_FAILED}`);
    expect(screen.queryByTestId("plus-already")).toBeNull();
  });

  it.each([
    [{ plus: true, until: null, source: "manual", shared: false } as const, "No end date"],
    [
      { plus: true, until: "2027-01-16T12:00:00.000Z", source: "stripe", shared: false } as const,
      "Paid until 16 January 2027",
    ],
  ])("with Plus already, says so (%#) instead of offering Checkout", (entitlements, status) => {
    withFeatures(["plus"], <PlusPage entitlements={entitlements} onCheckout={vi.fn()} />);
    expect(screen.getByRole("heading", { name: "You have Flump Plus" })).toBeDefined();
    expect(screen.getByTestId("plus-current-status").textContent).toBe(status);
    expect(screen.queryByRole("radio")).toBeNull();
    expect(screen.queryByRole("button", { name: "Continue to payment" })).toBeNull();
    expect(buyLinks()).toHaveLength(0);
    expect(screen.getByRole("link", { name: "Your plan in Settings" })).toBeDefined();
  });

  it("renders nothing while the plus area is off", () => {
    const { container } = withFeatures(
      ["budget"],
      <PlusPage entitlements={FREE} onCheckout={vi.fn()} />,
    );
    expect(container.innerHTML).toBe("");
  });

  describe("the plan for two", () => {
    const BOTH: RolloutFeatures = ["plus", "plusForTwo"];

    it("is not offered while its switch is off, or the switches are not known", () => {
      for (const features of [["plus"], null] as const) {
        const { unmount } = withFeatures(
          features,
          <PlusPage
            canMoveTo={["monthly"]}
            entitlements={FREE}
            onCheckout={vi.fn()}
            onMoveToTwo={vi.fn()}
          />,
        );
        expect(screen.queryByRole("radio", { name: /one other person/ })).toBeNull();
        expect(screen.queryByTestId("plus-move")).toBeNull();
        unmount();
      }
    });

    it("has its own prices and key terms, and a new tick after changing who it is for", () => {
      const onCheckout = vi.fn();
      withFeatures(BOTH, <PlusPage entitlements={FREE} onCheckout={onCheckout} />);
      choose(/Monthly/);
      fireEvent.click(tick());
      choose(/You and one other person/);
      expect(screen.queryByTestId("plus-key-terms")).toBeNull();
      choose(/Annual.*£64\.99 a year/);
      expect(screen.getByTestId("plus-key-terms").textContent).toContain("£64.99 a year");
      expect(tick().checked).toBe(false);
      fireEvent.click(tick());
      fireEvent.click(checkout());
      expect(onCheckout).toHaveBeenCalledWith("annual", 2);
    });

    it("lets somebody who pays for a year move, on that plan's terms, to a year only", () => {
      const onMoveToTwo = vi.fn();
      withFeatures(
        BOTH,
        <PlusPage
          canMoveTo={["annual"]}
          entitlements={{ plus: true, until: null, source: "stripe", shared: false }}
          onCheckout={vi.fn()}
          onMoveToTwo={onMoveToTwo}
        />,
      );
      expect(screen.getAllByRole("radio")).toHaveLength(1);
      expect(screen.getByTestId("plus-key-terms").textContent).toContain("in place of your plan");
      const button = screen.getByRole("button", { name: "Continue to Stripe" });
      expect(button).toHaveProperty("disabled", true);
      fireEvent.click(screen.getByRole("checkbox"));
      fireEvent.click(button);
      expect(onMoveToTwo).toHaveBeenCalledWith("annual");
    });

    it("lets somebody whose Plus another person pays for buy their own", () => {
      withFeatures(
        BOTH,
        <PlusPage
          entitlements={{ plus: true, until: null, source: null, shared: true }}
          onCheckout={vi.fn()}
        />,
      );
      expect(screen.getByTestId("plus-current-status").textContent).toBe(
        "Somebody else pays for it",
      );
      expect(screen.getByRole("heading", { name: "Pay for your own" })).toBeDefined();
    });
  });
});
