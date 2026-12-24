import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { ribbonLayout } from "./ribbonLayout";
import type { SettlePayment } from "./ribbonLayout";
import { SettleRibbons } from "./SettleRibbons";

const pay = (from: string, to: string, amount: number): SettlePayment => ({
  from: { id: from, name: from, tone: "teal" },
  to: { id: to, name: to },
  amount,
});

describe("ribbonLayout", () => {
  it("makes each ribbon as thick as its payment's share, stacked at the one person paid", () => {
    const { payers, paid, ribbons } = ribbonLayout([
      pay("Chloe", "Asha", 150),
      pay("Ben", "Asha", 50),
    ]);
    // All ribbons take 42 of the height: 150 of 200 is 31.5 and 50 of 200 is 10.5.
    expect(ribbons.map((r) => r.thickness)).toEqual([31.5, 10.5]);
    // Payers fill 8 to 92: Chloe from 8 (middle 8 + 15.75), Ben ends at 92 (middle 92 - 5.25).
    expect(payers.map((p) => p.middle)).toEqual([23.75, 86.75]);
    // Asha alone is centred: 42 thick from 29 to 71.
    expect(paid.map((p) => [p.name, p.total, p.middle])).toEqual([["Asha", 200, 50]]);
    expect(ribbons[0]?.path).toBe("M0 8 C50 8 50 29 100 29 L100 60.5 C50 60.5 50 39.5 0 39.5Z");
    // Ben's ribbon lands under Chloe's: 29 + 31.5 = 60.5.
    expect(ribbons[1]?.path).toContain(" 100 60.5 L100 71 ");
  });

  it("starts both of one payer's ribbons from their one place", () => {
    const { payers, paid, ribbons } = ribbonLayout([
      pay("Ben", "Asha", 100),
      pay("Ben", "Chloe", 100),
    ]);
    expect(payers.map((p) => [p.name, p.total, p.middle])).toEqual([["Ben", 200, 50]]);
    expect(paid.map((p) => p.name)).toEqual(["Asha", "Chloe"]);
    // 21 each, from 29 then from 50.
    expect(ribbons.map((r) => r.path.split(" C")[0])).toEqual(["M0 29", "M0 50"]);
  });
});

describe("SettleRibbons", () => {
  it("says each payment as a sentence and hides the drawing", () => {
    const { container } = render(
      <SettleRibbons payments={[pay("Chloe", "Asha", 130), pay("Ben", "Asha", 70)]} />,
    );
    expect(screen.getByText("Chloe pays Asha £130.00. Ben pays Asha £70.00.")).toBeDefined();
    const drawing = container.querySelector('[aria-hidden="true"]');
    expect(drawing?.querySelectorAll("[data-ribbon]")).toHaveLength(2);
    expect([...(drawing?.querySelectorAll("text") ?? [])].map((t) => t.textContent)).toEqual([
      "Chloe",
      "£130.00",
      "Ben",
      "£70.00",
      "Asha",
      "gets £200.00",
    ]);
  });
});
