import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { RingChart } from "./RingChart";

describe("RingChart", () => {
  it("adds the parts up in the middle and lists each beside the hidden drawing", () => {
    const { container } = render(
      <RingChart
        parts={[
          { id: "a", name: "Housing", amount: 800, tone: "teal" },
          { id: "b", name: "Bills", amount: 280, tone: "sky" },
        ]}
        per="a month"
        totalName="Costs"
      />,
    );
    expect(screen.getByText("£1,080")).toBeDefined();
    expect(screen.getAllByRole("term").map((term) => term.textContent)).toEqual([
      "Housing",
      "Bills",
    ]);
    expect(screen.getAllByRole("definition").map((amount) => amount.textContent)).toEqual([
      "£800",
      "£280",
    ]);
    expect(container.querySelectorAll("[data-ring-part]")).toHaveLength(2);
    expect(container.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
  });
});
