import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { OVERDRAFT_COPY, OverdraftCostCalculator } from "./OverdraftCostCalculator";

const balanceSlider = () => screen.getByLabelText(OVERDRAFT_COPY.balance);
const rateSlider = () => screen.getByLabelText(OVERDRAFT_COPY.rate);
const ratePill = () => screen.getByLabelText(`${OVERDRAFT_COPY.rate} input`);
const outcomes = () => screen.getByTestId("overdraft-outcomes");
const toolText = () => screen.getByTestId("overdraft-cost-tool").textContent ?? "";

describe("OverdraftCostCalculator", () => {
  it("shows one outcome card and the monthly figure as a line under it", () => {
    render(<OverdraftCostCalculator />);
    const cards = within(outcomes());
    // £1,200 at 39.9% EAR: £478.80 a year, £39.90 a month, read in whole pounds.
    expect(cards.getByText(OVERDRAFT_COPY.kpiYear)).toBeDefined();
    expect(cards.getByText("£479")).toBeDefined();
    expect(cards.getByText("£40")).toBeDefined();
    expect(outcomes().textContent).toContain(`£40 ${OVERDRAFT_COPY.monthLine}`);
    // One card only: the monthly figure is the card's own caption, not a second card or a loose line.
    expect(outcomes().children.length).toBe(1);
    expect(outcomes().querySelector("p")).toBeNull();
  });

  it("puts the sign-up button under the result, before the explainer and notice", () => {
    render(<OverdraftCostCalculator />);
    const button = screen.getByRole("button", { name: "Continue to sign up" });
    const notice = screen.getByTestId("projection-notice");
    const explainer = screen.getByRole("button", { name: OVERDRAFT_COPY.explainerTitle });
    expect(
      outcomes().compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      button.compareDocumentPosition(explainer) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(button.compareDocumentPosition(notice) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("hides its own title and intro when embedded, with no skipped heading level", () => {
    render(<OverdraftCostCalculator embedded />);
    expect(screen.queryByText(OVERDRAFT_COPY.title)).toBeNull();
    expect(screen.queryByText(OVERDRAFT_COPY.intro)).toBeNull();
    const levels = Array.from(
      screen.getByTestId("overdraft-cost-tool").querySelectorAll("h1, h2, h3, h4, h5, h6"),
    ).map((h) => Number(h.tagName.slice(1)));
    // The explainer is a drawer now, so the embedded body may hold no heading at all.
    if (levels.length > 0) {
      expect(levels[0]).toBe(2);
    }
    for (let i = 1; i < levels.length; i++) {
      expect((levels[i] ?? 0) - (levels[i - 1] ?? 0)).toBeLessThanOrEqual(1);
    }
  });

  it("shows its title as h2 when not embedded, and the working in a closed quiet drawer", () => {
    render(<OverdraftCostCalculator />);
    expect(screen.getByRole("heading", { level: 2, name: OVERDRAFT_COPY.title })).toBeDefined();
    const drawer = screen.getByRole("button", { name: OVERDRAFT_COPY.explainerTitle });
    expect(drawer.getAttribute("aria-expanded")).toBe("false");
    expect(toolText()).not.toContain(OVERDRAFT_COPY.explainer);
  });

  it("recalculates when the balance changes", () => {
    render(<OverdraftCostCalculator />);
    fireEvent.change(balanceSlider(), { target: { value: "2000" } });
    expect(within(outcomes()).getByText("£798")).toBeDefined();
    fireEvent.change(balanceSlider(), { target: { value: "0" } });
    expect(within(outcomes()).getAllByText("£0")).toHaveLength(2);
  });

  it("recalculates when the rate changes", () => {
    render(<OverdraftCostCalculator />);
    fireEvent.change(rateSlider(), { target: { value: "25" } });
    // £1,200 at 25%: £300 a year.
    expect(within(outcomes()).getByText("£300")).toBeDefined();
  });

  it("never shows a negative cost for a negative rate entry", () => {
    render(<OverdraftCostCalculator initialRate={-5} />);
    expect(toolText()).not.toMatch(/£-|-£|−£/);
    fireEvent.focus(ratePill());
    fireEvent.change(ratePill(), { target: { value: "-5" } });
    fireEvent.blur(ratePill());
    expect(toolText()).not.toMatch(/£-|-£|−£/);
    expect(within(outcomes()).getAllByText("£0")).toHaveLength(2);
  });

  it("shows one arrow on the sign-up button when the caller's label has its own", () => {
    render(<OverdraftCostCalculator ctaText="Interactive preview →" />);
    expect(screen.getByRole("button", { name: "Interactive preview" })).toBeDefined();
  });

  it("has three visible inputs at most and exactly one notice", () => {
    render(<OverdraftCostCalculator />);
    expect(screen.getAllByRole("slider").length).toBeLessThanOrEqual(3);
    expect(screen.getAllByTestId("projection-notice")).toHaveLength(1);
  });

  it("uses factual copy with no fixed example figures or alarm words", () => {
    render(<OverdraftCostCalculator initialBalance={500} initialRate={35} />);
    fireEvent.click(screen.getByRole("button", { name: OVERDRAFT_COPY.explainerTitle }));
    const text = toolText();
    expect(text).toContain(OVERDRAFT_COPY.explainer);
    expect(text).not.toMatch(/£1,200|39\.9|guaranteed|dangerous|stealth|checking|\/month|\/ year/i);
  });

  it("calls onSaveAndContinue with the entered balance", () => {
    const onSave = vi.fn();
    render(<OverdraftCostCalculator onSaveAndContinue={onSave} />);
    fireEvent.change(balanceSlider(), { target: { value: "800" } });
    fireEvent.click(screen.getByRole("button", { name: "Continue to sign up" }));
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ mode: "DEBT", totalUnsecuredDebt: 800 }),
    );
  });

  it("styles come from recipes, with no inline styles or alarm colours", () => {
    const tsx = readFileSync(join(__dirname, "OverdraftCostCalculator.tsx"), "utf8");
    const styles = readFileSync(join(__dirname, "OverdraftCostCalculator.styles.ts"), "utf8");
    expect(tsx).not.toContain("style={{");
    expect(`${tsx}${styles}`).not.toMatch(/status\.(danger|warning)|#[0-9a-f]{3,6}\b/i);
  });
});
