import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { BalanceBars } from "./BalanceBars";
import type { PersonBalance } from "./BalanceBars";

const person = (id: string, balance: number): PersonBalance => ({
  id,
  name: id,
  tone: "teal",
  balance,
});

const barOf = (container: HTMLElement, id: string) => {
  const bar = container.querySelector(`[data-balance-bar="${id}"]`);
  return [bar?.getAttribute("x"), bar?.getAttribute("width")];
};

describe("BalanceBars", () => {
  it("says who is owed, who owes and who is settled, without the bars", () => {
    render(
      <BalanceBars
        balances={[person("Asha", 60), person("Ben", -60), person("Chloe", 0)]}
        label="Trip"
      />,
    );
    expect(screen.getByRole("list", { name: "Trip" })).toBeDefined();
    expect(
      screen.getAllByRole("listitem").map((row) => row.querySelector("div")?.textContent.trim()),
    ).toEqual(["Asha is owed £60.00", "Ben owes £60.00", "Chloe is settled up"]);
  });

  it("draws owed right of the zero line and owing left of it, on one scale", () => {
    const { container } = render(
      <BalanceBars
        balances={[person("a", 300), person("b", -100), person("c", -50)]}
        label="Trip"
      />,
    );
    // The longest bars are 100 left and 300 right, so 400 fills the width and zero is at 25%.
    expect(container.querySelector("line")?.getAttribute("x1")).toBe("25.00%");
    expect(barOf(container, "a")).toEqual(["25.00%", "75.00%"]);
    expect(barOf(container, "b")).toEqual(["0.00%", "25.00%"]);
    // 50 of 400 is 12.5, ending at the line: 25 - 12.5.
    expect(barOf(container, "c")).toEqual(["12.50%", "12.50%"]);
    for (const svg of container.querySelectorAll("svg")) {
      expect(svg.getAttribute("aria-hidden")).toBe("true");
    }
  });

  it("puts the line in the middle with no bars when everyone is settled", () => {
    const { container } = render(
      <BalanceBars balances={[person("a", 0), person("b", 0)]} label="Trip" />,
    );
    expect(container.querySelector("line")?.getAttribute("x1")).toBe("50.00%");
    expect(barOf(container, "a")).toEqual(["50.00%", "0.00%"]);
  });
});
