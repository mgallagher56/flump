import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vite-plus/test";
import { FigureWorking, setFigureWorkingHiddenReporter } from "./FigureWorking";
import { figureWorkingBodyRecipe, figureWorkingTriggerRecipe } from "./FigureWorking.styles";

beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

const netWorthWorking = {
  kind: "sum" as const,
  figureLabel: "net worth",
  parts: [
    { labelKey: "own", label: "what you own", sign: "+" as const, amount: 952_650 },
    { labelKey: "owe", label: "what you owe", sign: "-" as const, amount: 310_950 },
  ],
  total: 641_700,
  notes: ["Accounts you have chosen not to count (student loan) are left out."],
};

const penceWorking = {
  kind: "sum" as const,
  figureLabel: "paying each month",
  parts: [
    { labelKey: "a", label: "Card A", sign: "+" as const, amount: 100.4 },
    { labelKey: "b", label: "Card B", sign: "+" as const, amount: 100.4 },
  ],
  total: 200.8,
  resultLabel: "a month",
};

const formulaWorking = {
  kind: "formula" as const,
  figureLabel: "paid into ISAs this tax year",
  sentence: "£500 a month \u00d7 8 months since 6 April = £4,000 paid into adult ISAs.",
  notes: ["Lump sums, transfers and Junior ISAs are not counted."],
};

describe("FigureWorking", () => {
  it("renders a real button with a figure-specific name and small stamp, with content unmounted while closed", () => {
    render(<FigureWorking working={netWorthWorking} />);
    const trigger = screen.getByRole("button", { name: "How net worth is worked out" });
    expect(trigger.getAttribute("aria-haspopup")).toBe("dialog");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(trigger.querySelector("[data-stamp='small']")).not.toBeNull();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByText(/£952,650/)).toBeNull();
  });

  it("never opens on hover alone and opens on click with tabular-nums and spoken minus/equals", async () => {
    render(<FigureWorking working={netWorthWorking} />);
    const trigger = screen.getByRole("button", { name: "How net worth is worked out" });

    fireEvent.mouseEnter(trigger);
    fireEvent.pointerEnter(trigger);
    expect(screen.queryByRole("dialog")).toBeNull();

    fireEvent.click(trigger);
    const dialog = await screen.findByRole("dialog", { name: "How this is worked out" });
    expect(dialog).toBeDefined();
    expect(dialog.textContent).toContain("£952,650 what you own");
    expect(dialog.textContent).toContain("£310,950 what you owe");
    expect(dialog.textContent).toContain("£641,700");

    const hiddenSymbols = dialog.querySelectorAll("span[aria-hidden='true']");
    const hiddenText = [...hiddenSymbols].map((n) => n.textContent);
    expect(hiddenText).toContain("\u2212");
    expect(hiddenText).toContain("=");
    expect(dialog.textContent).toContain("minus");
    expect(dialog.textContent).toContain("equals");

    const bodyStyle = figureWorkingBodyRecipe.raw({}) as Record<string, unknown>;
    expect(bodyStyle.fontVariantNumeric).toBe("tabular-nums");
  });

  it("is a native button, so Enter and Space reach the browser's own activation; Escape closes and returns focus", async () => {
    // happy-dom has no keyboard activation for buttons and this package has no user-event, so the
    // real Enter and Space opening is checked with user-event in apps/web
    // (SavingsSummaryCards.test.tsx) and in this primitive's WithWorking story play.
    render(<FigureWorking working={netWorthWorking} />);
    const trigger = screen.getByRole("button", { name: "How net worth is worked out" });
    expect(trigger.tagName).toBe("BUTTON");
    expect(trigger.getAttribute("type")).toBe("button");

    trigger.focus();
    // Nothing cancels the keys, so the browser's default (click) is kept.
    expect(fireEvent.keyDown(trigger, { key: "Enter" })).toBe(true);
    expect(fireEvent.keyDown(trigger, { key: " " })).toBe(true);

    fireEvent.click(trigger);
    const dialog = await screen.findByRole("dialog", { name: "How this is worked out" });
    fireEvent.keyDown(dialog, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(document.activeElement).toBe(trigger);
  });

  it("pairs trigger data-working-id and body id/data-testid when id is given", async () => {
    render(<FigureWorking id="accounts-net-worth-working" working={netWorthWorking} />);
    const trigger = screen.getByRole("button", { name: "How net worth is worked out" });
    expect(trigger.getAttribute("data-working-id")).toBe("accounts-net-worth-working");
    expect(trigger.id).toBe("accounts-net-worth-working-trigger");
    expect(trigger.getAttribute("data-testid")).toBe("accounts-net-worth-working-trigger");

    fireEvent.click(trigger);
    await screen.findByRole("dialog", { name: "How this is worked out" });
    const body = screen.getByTestId("accounts-net-worth-working");
    expect(body.id).toBe("accounts-net-worth-working");
    expect(body.textContent).toContain("£641,700");
  });

  it("closes on outside click", async () => {
    render(
      <div>
        <FigureWorking working={netWorthWorking} />
        <button type="button">Outside</button>
      </div>,
    );
    fireEvent.click(screen.getByRole("button", { name: "How net worth is worked out" }));
    await screen.findByRole("dialog");
    fireEvent.pointerDown(screen.getByRole("button", { name: "Outside" }));
    fireEvent.click(screen.getByRole("button", { name: "Outside" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("renders pence fallback sums and formula sentences with spoken times/equals", async () => {
    render(
      <>
        <FigureWorking working={penceWorking} />
        <FigureWorking working={formulaWorking} />
      </>,
    );

    const penceBtn = screen.getByRole("button", { name: "How paying each month is worked out" });
    fireEvent.click(penceBtn);
    const penceDialog = await screen.findByRole("dialog");
    expect(penceDialog.textContent).toContain("£100.40 Card A + £100.40 Card B");
    expect(penceDialog.textContent).toContain("£200.80 a month.");
    fireEvent.keyDown(penceDialog, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    fireEvent.click(
      screen.getByRole("button", { name: "How paid into ISAs this tax year is worked out" }),
    );
    const formulaDialog = await screen.findByRole("dialog");
    expect(formulaDialog.textContent).toContain("times");
    expect(formulaDialog.textContent).toContain("equals");
    expect(formulaDialog.textContent).toContain("£4,000 paid into adult ISAs.");
  });

  describe("a working whose parts miss its total", () => {
    // 2,400 - 1,418.34 is 981.66, not 981.67: a builder bug.
    const broken = {
      kind: "sum" as const,
      figureLabel: "left over each month",
      parts: [
        { labelKey: "in", label: "money in", sign: "+" as const, amount: 2400 },
        { labelKey: "out", label: "going out", sign: "-" as const, amount: 1418.34 },
      ],
      total: 981.67,
    };
    const env = process.env.NODE_ENV;
    afterEach(() => {
      process.env.NODE_ENV = env;
      setFigureWorkingHiddenReporter(null);
      vi.restoreAllMocks();
    });

    it("fails loudly in tests and development", () => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      expect(() => render(<FigureWorking working={broken} />)).toThrow(/sum mismatch/);
    });

    it("in production shows no working at all rather than crash the page", () => {
      process.env.NODE_ENV = "production";
      const errors = vi.spyOn(console, "error").mockImplementation(() => {});
      const { container } = render(<FigureWorking working={broken} />);
      expect(container.innerHTML).toBe("");
      expect(screen.queryByRole("button")).toBeNull();
      expect(errors).not.toHaveBeenCalled();
    });

    it("in production reports the hidden working by id and gap size only, with no amounts", () => {
      process.env.NODE_ENV = "production";
      const report = vi.fn();
      setFigureWorkingHiddenReporter(report);
      render(<FigureWorking id="budget-left-over-working" working={broken} />);
      expect(report).toHaveBeenCalledExactlyOnceWith({
        workingId: "budget-left-over-working",
        gap: "pence",
      });
      const payload = JSON.stringify(report.mock.calls[0]?.[0]);
      // No figure of the working, and no digit at all, can be in what is sent.
      expect(payload).not.toMatch(/\d/);
      expect(payload).not.toContain("left over");
    });

    it("reports nothing when the working adds up, or in tests and development", () => {
      const report = vi.fn();
      setFigureWorkingHiddenReporter(report);
      vi.spyOn(console, "error").mockImplementation(() => {});
      expect(() => render(<FigureWorking working={broken} />)).toThrow(/sum mismatch/);
      process.env.NODE_ENV = "production";
      render(<FigureWorking id="net-worth-working" working={netWorthWorking} />);
      expect(report).not.toHaveBeenCalled();
    });
  });

  it("keeps 44px touch target on any-pointer coarse devices and forced-colours system rules", () => {
    const raw = figureWorkingTriggerRecipe.raw({}) as Record<string, unknown>;
    expect(raw["@media (any-pointer: coarse)"]).toBeDefined();
    expect(raw._highContrast).toBeDefined();
  });
});
