import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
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
    // One line per amount, the answer on its own line, the note under it.
    const rows = [...dialog.querySelectorAll("[data-figure-working-row]")].map((row) =>
      row.textContent?.replaceAll(/\s+/g, " ").trim(),
    );
    expect(rows).toEqual([
      "What you own £952,650",
      "−minus What you owe £310,950",
      "=equals Net worth £641,700",
    ]);
    expect(within(dialog).getByRole("list").querySelectorAll("li")).toHaveLength(3);
    expect(dialog.textContent).toMatch(/£641,700Accounts you have chosen not to count/);

    const hiddenSymbols = dialog.querySelectorAll("span[aria-hidden='true']");
    const hiddenText = [...hiddenSymbols].map((n) => n.textContent);
    expect(hiddenText).toContain("\u2212");
    expect(hiddenText).toContain("=");
    expect(dialog.textContent).toContain("minus");
    expect(dialog.textContent).toContain("equals");

    expect(figureWorkingBodyRecipe.raw({})).toHaveProperty(["fontVariantNumeric"], "tabular-nums");
  });

  it("speaks a negative answer with minus, not as a bare sign", async () => {
    // Worked by hand: 2,000 − 2,080 = −80, a short month.
    render(
      <FigureWorking
        working={{
          kind: "sum",
          figureLabel: "left over each month",
          parts: [
            { labelKey: "in", label: "Money in", sign: "+", amount: 2000 },
            { labelKey: "out", label: "Going out", sign: "-", amount: 2080 },
          ],
          total: -80,
        }}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "How left over each month is worked out" }));
    const dialog = await screen.findByRole("dialog", { name: "How this is worked out" });
    const result = dialog.querySelector("[data-figure-working-row='result']");
    expect(result?.textContent?.replaceAll(/\s+/g, " ").trim()).toBe(
      "=equals Left over each month − minus £80",
    );
  });

  it.each([
    ["Enter", "{Enter}"],
    ["Space", " "],
  ])("opens on %s from the keyboard alone; Escape closes and returns focus", async (_key, keys) => {
    // user-event presses the key as a browser does: keydown, keypress and keyup, then the
    // button's own activation (Enter on keydown, Space on keyup), which is a synthetic click, as
    // in a browser. Nothing here touches the pointer, so the dialog opens from the key alone.
    const user = userEvent.setup();
    render(<FigureWorking working={netWorthWorking} />);
    const trigger = screen.getByRole("button", { name: "How net worth is worked out" });
    expect(trigger.tagName).toBe("BUTTON");
    expect(trigger.getAttribute("type")).toBe("button");

    await user.tab();
    expect(document.activeElement).toBe(trigger);
    expect(screen.queryByRole("dialog")).toBeNull();
    await user.keyboard(keys);
    const dialog = await screen.findByRole("dialog", { name: "How this is worked out" });
    expect(dialog.textContent).toContain("£641,700");
    expect(trigger.getAttribute("aria-expanded")).toBe("true");

    await user.keyboard("{Escape}");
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

  it("shows its footer line after the notes, only while open", async () => {
    render(
      <FigureWorking
        footer={<a href="/app/savings">View your savings accounts</a>}
        working={formulaWorking}
      />,
    );
    expect(screen.queryByRole("link", { name: "View your savings accounts" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: /How paid into ISAs/ }));
    const dialog = await screen.findByRole("dialog");
    const link = within(dialog).getByRole("link", { name: "View your savings accounts" });
    expect(link.getAttribute("href")).toBe("/app/savings");
    // After the note, not before it.
    const note = within(dialog).getByText(/Lump sums, transfers/);
    expect(note.compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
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

  it("lays out a formula working's lines and answer, with its layout notes in place of its notes", async () => {
    render(
      <FigureWorking
        defaultOpen
        working={{
          kind: "formula",
          figureLabel: "debt-free date",
          sentence: "Estimated payoff in March 2029 at minimum payments of £305 a month.",
          lines: [{ label: "Minimum payments a month", amount: "£305" }],
          result: { label: "Estimated debt-free by", amount: "March 2029" },
          notes: ["Not shown when laid out."],
          layoutNotes: ["Worked out month by month, with no new borrowing."],
        }}
      />,
    );
    const dialog = await screen.findByRole("dialog");
    const rows = [...dialog.querySelectorAll("[data-figure-working-row]")].map((row) =>
      row.textContent?.replaceAll(/\s+/g, " ").trim(),
    );
    expect(rows).toEqual([
      "Minimum payments a month £305",
      "=equals Estimated debt-free by March 2029",
    ]);
    expect(dialog.textContent).toContain("Worked out month by month, with no new borrowing.");
    expect(dialog.textContent).not.toContain("Not shown when laid out.");
    expect(dialog.textContent).not.toContain("Estimated payoff in");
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
    expect(penceDialog.textContent).toContain("Card A £100.40");
    expect(penceDialog.textContent).toContain("Card B £100.40");
    expect(penceDialog.textContent).toContain("Paying each month £200.80");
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
    const raw = figureWorkingTriggerRecipe.raw({});
    expect(raw).toHaveProperty(["@media (any-pointer: coarse)"]);
    expect(raw).toHaveProperty(["_highContrast"]);
  });

  it("tints only the icon's disc when open, never the 44px box over the label", () => {
    const raw = figureWorkingTriggerRecipe.raw({});
    expect(raw).not.toHaveProperty(["&&[data-state='open']", "backgroundColor"]);
    expect(raw).toHaveProperty(["&&[data-state='open'] > svg", "background"], "primary.subtle");
    expect(raw).toMatchObject({
      "@media (any-pointer: coarse)": {
        "&&:is(:hover, [data-hover], :active, [data-active])": { backgroundColor: "transparent" },
      },
    });
    expect(raw).toHaveProperty(["_highContrast", "&&", "backgroundColor"], "transparent");
  });
});
