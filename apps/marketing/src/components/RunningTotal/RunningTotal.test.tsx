import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { RunningTotal } from "./RunningTotal";

describe("RunningTotal", () => {
  it("steps down from the start to the rest, each part from where the last one ended", () => {
    const { container } = render(
      <RunningTotal
        label="Income to what is left"
        left={{ name: "Left", tone: "teal" }}
        start={{ name: "Income", amount: 200, tone: "sky" }}
        takenOff={[
          { name: "Costs", amount: 50, tone: "slate" },
          { name: "Tax", amount: 30.2, tone: "sky" },
        ]}
      />,
    );
    // 200 - 50 = 150, and 150 - 30.20 = 119.80. Of 200: 75%, 25%; 59.9%, 15.1%; 59.9%.
    expect(screen.getAllByRole("listitem").map((row) => row.textContent)).toEqual([
      "Income £200.00",
      "Costs, taken off £50.00",
      "Tax, taken off £30.20",
      "Left £119.80",
    ]);
    expect(
      [...container.querySelectorAll("[data-amount-bar]")].map((bar) => [
        bar.getAttribute("x"),
        bar.getAttribute("width"),
      ]),
    ).toEqual([
      ["0.00%", "100.00%"],
      ["75.00%", "25.00%"],
      ["59.90%", "15.10%"],
      ["0.00%", "59.90%"],
    ]);
  });
});
