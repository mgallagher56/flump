import { render } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { PayBar } from "./PayBar";
import { BEFORE_TAX, SHARES } from "./PayBar.fixtures";

const setup = (children?: string, shares = SHARES) =>
  render(
    <PayBar beforeTax={3500} beforeTaxWorking={BEFORE_TAX} shares={shares}>
      {children}
    </PayBar>,
  ).container;

describe("<PayBar />", () => {
  it("draws each part as wide as its share, one after the other", () => {
    const parts = [...setup().querySelectorAll("rect[data-part]")].map((rect) => [
      rect.getAttribute("data-part"),
      Number(rect.getAttribute("x")),
      Number(rect.getAttribute("width")),
    ]);
    expect(parts).toEqual([
      ["takeHome", 0, 0.75],
      ["incomeTax", 0.75, expect.closeTo(0.15, 10)],
      ["pension", 0.9, expect.closeTo(0.1, 10)],
    ]);
  });

  it("names every part with its amount and share, so the bar is never the only copy", () => {
    const rows = [...setup().querySelectorAll("dl > div")].map((row) => row.textContent);
    expect(rows).toEqual([
      expect.stringMatching(/Take-home.*75%.*£2,625/),
      expect.stringMatching(/Income Tax.*15%.*£525/),
      expect.stringMatching(/Pension.*10%.*£350/i),
    ]);
  });

  it("names each working after the figure it explains", () => {
    const container = setup(
      undefined,
      SHARES.map((share) => ({ ...share, working: BEFORE_TAX })),
    );
    const figures = [...container.querySelectorAll("[data-working-id]")].map((trigger) => {
      const id = trigger.getAttribute("data-working-id") ?? "";
      return container.querySelector(`[id="${id.replace(/-working$/, "")}"]`)?.textContent;
    });
    expect(figures).toHaveLength(SHARES.length + 1);
    for (const figure of figures) {
      expect(figure).toMatch(/£\d/);
    }
  });

  it("shows what is given under the key", () => {
    expect(setup("Paid weekly").textContent).toContain("Paid weekly");
  });
});
