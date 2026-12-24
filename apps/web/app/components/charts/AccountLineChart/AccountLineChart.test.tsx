import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { ESTIMATE_ONLY, SAVINGS_RANGES, SAVINGS_YEAR } from "./__fixtures__/accountLineChart";
import { AccountLineChart } from "./AccountLineChart";

const lineOf = (name: string) =>
  screen.getByTestId("line-plot").querySelector(`[data-line="${name}"]`)?.getAttribute("points");
const dotsOf = () =>
  [...screen.getByTestId("line-plot").querySelectorAll("[data-dot]")].map((d) => [
    d.getAttribute("cx"),
    d.getAttribute("data-dot"),
  ]);

describe("AccountLineChart", () => {
  it("draws the recorded line, the estimate and a dot for each check-in", () => {
    render(<AccountLineChart domain="savings" id="line" ranges={SAVINGS_RANGES} />);
    expect(screen.getByRole("heading", { name: "Your savings over time" })).toBeDefined();
    expect(screen.getByText("Recorded at your check-ins, then an estimate")).toBeDefined();
    expect(lineOf("recorded")).toBe("0,100 12.5,92 25,80 37.5,80 50,58");
    expect(lineOf("estimate")).toBe("50,58 75,30 100,0");
    // The fourth month was carried, so it has no dot.
    expect(dotsOf()).toEqual([
      ["0%", "recorded"],
      ["12.5%", "recorded"],
      ["25%", "recorded"],
      ["50%", "recorded"],
    ]);
  });

  it("names the figure by the change, with the estimate in words", () => {
    render(<AccountLineChart domain="savings" id="line" ranges={SAVINGS_RANGES} />);
    expect(screen.getByRole("figure", { name: SAVINGS_YEAR.title })).toBeDefined();
    expect(screen.getByText(SAVINGS_YEAR.summary)).toBeDefined();
    expect(screen.getByText("The scale does not start at zero.")).toBeDefined();
  });

  it("switches between a year and every month", () => {
    render(<AccountLineChart domain="savings" id="line" ranges={SAVINGS_RANGES} />);
    fireEvent.click(screen.getByRole("radio", { name: "All" }));
    expect(screen.getByRole("figure", { name: "Up £8,480 since March 2024" })).toBeDefined();
    fireEvent.click(screen.getByRole("radio", { name: "Past year" }));
    expect(screen.getByRole("figure", { name: SAVINGS_YEAR.title })).toBeDefined();
  });

  it("shows an estimate alone, with no key and an open dot at now", () => {
    render(<AccountLineChart domain="pension" id="line" ranges={ESTIMATE_ONLY} />);
    expect(screen.getByText("An estimate from your saved figures")).toBeDefined();
    expect(screen.queryByRole("radio")).toBeNull();
    expect(screen.queryByRole("list", { name: "Chart key" })).toBeNull();
    expect(lineOf("recorded")).toBeUndefined();
    expect(dotsOf()).toEqual([["0%", "open"]]);
  });

  it("lists every month under Show data", () => {
    render(<AccountLineChart domain="savings" id="line" ranges={SAVINGS_RANGES} />);
    fireEvent.click(screen.getByRole("button", { name: /Show data/ }));
    const rows = screen.getAllByRole("row").map((r) => r.textContent);
    expect(rows).toEqual([
      "MonthAmount",
      "Dec 2025£9,900Recorded",
      "Dec 2026£12,480Recorded",
      "Dec 2027£16,048Estimate",
    ]);
    fireEvent.click(screen.getByRole("button", { name: /^Amount/ }));
    expect(screen.getAllByRole("row")[1]?.textContent).toBe("Dec 2027£16,048Estimate");
  });

  it("says the estimate is guidance, and nothing of the kind without one", () => {
    const { rerender } = render(
      <AccountLineChart domain="savings" id="line" ranges={SAVINGS_RANGES} />,
    );
    expect(screen.getAllByRole("note", { name: "Guidance, not advice" })).toHaveLength(1);
    const recordedOnly = { year: { ...SAVINGS_YEAR, ahead: [] }, all: null };
    rerender(<AccountLineChart domain="savings" id="line" ranges={recordedOnly} />);
    expect(screen.queryByRole("note")).toBeNull();
  });
});
