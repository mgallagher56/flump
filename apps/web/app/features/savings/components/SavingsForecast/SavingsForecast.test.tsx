import { FORECAST } from "@flump/copy/savings";
import { fireEvent, render, screen } from "@testing-library/react";
import { cloneElement, useState } from "react";
import { describe, expect, it, vi } from "vite-plus/test";

vi.mock("recharts", async () => {
  const actual: any = await vi.importActual("recharts");
  return {
    ...actual,
    // A fixed size, so recharts draws its SVG (axes included) in jsdom.
    ResponsiveContainer: ({ children }: any) => (
      <div style={{ width: 500, height: 300 }}>
        {cloneElement(children, { width: 500, height: 300 })}
      </div>
    ),
  };
});

import { forecastOutcomeText, SavingsForecast } from "./SavingsForecast";
import type { SavingsForecastValues } from "./SavingsForecast";

const filled: SavingsForecastValues = {
  monthly: 300,
  rate: 4,
  years: 5,
  todaysMoney: false,
  goal: null,
};

const Harness = ({
  initial,
  savedRate,
}: {
  initial: SavingsForecastValues;
  savedRate?: number;
}) => {
  const [values, setValues] = useState(initial);
  return (
    <SavingsForecast
      savedRate={savedRate}
      startYear={2026}
      startingBalance={21_000}
      values={values}
      onChange={(key, value) => setValues((prev) => ({ ...prev, [key]: value }))}
    />
  );
};

describe("SavingsForecast", () => {
  it("shows one outcome figure, with what you pay in and the interest behind Show data", () => {
    render(<Harness initial={filled} />);
    const outcome = screen.getByTestId("savings-forecast-outcome");
    expect(outcome.textContent).toContain("Estimated balance in 5 years");
    expect(outcome.textContent).not.toContain("You pay in");
    expect(screen.queryByTestId("savings-forecast-split")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Show data/ }));
    const split = screen.getByTestId("savings-forecast-split");
    expect(split.textContent).toContain("You pay in£18,000");
    expect(split.textContent).toMatch(/Interest at 4%~£[\d,]+/);
    expect(screen.queryByText(FORECAST.prompt)).toBeNull();
  });

  // £21,000 for a year with nothing added: £21,630 at 3%, £21,840 at 4% and £22,050 at 5%.
  const oneYear = { ...filled, monthly: null, years: 1 };

  it("leads with a range a point either side of the rate, and says what it assumes", () => {
    render(<Harness initial={oneYear} savedRate={4} />);
    const outcome = screen.getByTestId("savings-forecast-outcome");
    expect(outcome.textContent).toContain("£21,600 to £22,100");
    expect(screen.getByTestId("savings-forecast-assumes").textContent).toBe(
      "Assumes nothing paid in and a rate between 3% and 5%. The dotted line uses the average of the rates you saved, 4%. The range comes from those two rates. It is not a best or worst case, and investments can fall in value.",
    );
    // One year on is two points, enough for a line.
    expect(document.querySelectorAll(".recharts-area")).toHaveLength(1);
    expect(screen.queryByText(FORECAST.prompt)).toBeNull();
  });

  it("gives each year at all three rates behind Show data", () => {
    render(<Harness initial={oneYear} />);
    fireEvent.click(screen.getByRole("button", { name: /Show data/ }));
    const cells = screen
      .getAllByRole("row")
      .map((row) => Array.from(row.children, (cell) => cell.textContent));
    expect(cells).toEqual([
      ["Year", "At 3%", "At 4%", "At 5%"],
      ["2026", "£21,000", "£21,000", "£21,000"],
      ["2027", "~£21,600", "~£21,800", "~£22,100"],
    ]);
  });

  it("gives one estimate and no band without a rate", () => {
    render(<Harness initial={{ ...filled, rate: null }} />);
    expect(screen.getByTestId("savings-forecast-outcome").textContent).toContain("~£39,000");
    expect(screen.getByTestId("savings-forecast-assumes").textContent).toBe(
      "Assumes the monthly amount set here and no interest. Add a rate to see a range.",
    );
    expect(document.querySelectorAll(".recharts-area")).toHaveLength(0);
  });

  it("explains the outcome figure from an info button in the card's corner (S7)", () => {
    render(<Harness initial={filled} />);
    const info = screen.getByRole("button", { name: "About Estimated balance in 5 years" });
    expect(info.parentElement?.previousElementSibling?.textContent).toBe(
      "Estimated balance in 5 years",
    );
  });

  it("draws the x and y axis lines on the chart (S7)", () => {
    const { container } = render(<Harness initial={filled} />);
    for (const axis of [".recharts-xAxis", ".recharts-yAxis"]) {
      const line = container.querySelector(`${axis} .recharts-cartesian-axis-line`);
      expect(line, axis).not.toBeNull();
      // The shared axis colour (chart.grid), as every chart's x axis.
      expect(line?.getAttribute("stroke")).toBe("var(--colors-chart-grid)");
    }
  });

  it("draws no chart and no outcome when nothing is paid in and there is no rate", () => {
    render(<Harness initial={{ ...filled, monthly: null, rate: null }} />);
    expect(screen.queryByTestId("savings-forecast-outcome")).toBeNull();
    expect(screen.getByText(FORECAST.prompt)).toBeDefined();
  });

  it("updates the outcome when the years change", () => {
    render(<Harness initial={filled} />);
    fireEvent.change(screen.getByLabelText("Years ahead"), {
      target: { value: "10" },
    });
    expect(screen.getByTestId("savings-forecast-outcome").textContent).toContain(
      "Estimated balance in 10 years",
    );
  });

  it("shows the time to a goal from Goal and inflation options", () => {
    render(<Harness initial={{ ...filled, goal: 30_000 }} />);
    expect(screen.getByTestId("savings-forecast-goal").textContent).toMatch(
      /^Estimated time to reach your goal at 4%: /,
    );
  });

  it("explains today's money and the goal in info icons the controls name", () => {
    render(<Harness initial={filled} />);
    const toggle = screen.queryByRole("button", { name: /Goal and inflation options/ });
    if (toggle?.getAttribute("aria-expanded") === "false") {
      fireEvent.click(toggle);
    }
    expect(screen.getByRole("button", { name: "About Today's money" })).toBeDefined();
    expect(screen.getByRole("button", { name: "About Your own goal" })).toBeDefined();
    expect(screen.getByLabelText("Show in today's money").getAttribute("aria-describedby")).toBe(
      "forecast-todays-money-info",
    );
    expect(screen.getByLabelText("Your own goal").getAttribute("aria-describedby")).toBe(
      "forecast-goal-info",
    );
    expect(document.getElementById("forecast-goal-info")?.textContent).toBe(
      "See how long it could take to reach an amount.",
    );
    expect(
      screen.queryByText("See how long it could take to reach an amount.", { selector: "p" }),
    ).toBeNull();
  });

  it("builds the announcement text", () => {
    expect(forecastOutcomeText(filled, 21_000)).toMatch(/^£[\d,]+ to £[\d,]+ in 5 years$/);
    expect(forecastOutcomeText({ ...filled, monthly: null, rate: null }, 21_000)).toBe(
      FORECAST.prompt,
    );
  });
});
