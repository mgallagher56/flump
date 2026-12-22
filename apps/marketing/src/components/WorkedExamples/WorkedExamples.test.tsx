import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { StillMotionProvider } from "../../context/StillMotionContext";
import { WorkedExamples } from "./WorkedExamples";

const detailsOf = (id: string): HTMLDetailsElement => {
  const element = document.getElementById(id);
  if (!(element instanceof HTMLDetailsElement)) {
    throw new Error(`No example #${id}`);
  }
  return element;
};

/** A money cell's drawn text, without the spoken form a screen reader hears ("minus £800"). */
const drawn = (cell: Element) =>
  (cell.querySelector('[aria-hidden="true"]') ?? cell).textContent ?? "";

const tableOf = (id: string) =>
  Array.from(detailsOf(id).querySelectorAll("tbody tr")).map((row) =>
    Array.from(row.children).map((cell, index) => (index === 0 ? cell.textContent : drawn(cell))),
  );

const renderExamples = () =>
  render(
    <StillMotionProvider>
      <WorkedExamples />
    </StillMotionProvider>,
  );

describe("WorkedExamples", () => {
  it("lists six examples, the first open and each with its title and result showing", () => {
    renderExamples();
    const list = screen.getByRole("list", { name: "Worked examples" });
    const all = Array.from(list.querySelectorAll("details"));
    expect(all.map((details) => details.open)).toEqual([true, false, false, false, false, false]);
    expect(all.map((details) => details.querySelector("summary")?.textContent)).toEqual([
      "A pay rise with a student loan£4,000 more pay is £2,520 more take-home pay a year",
      "A job with a small business beside it£6,500 profit means a tax bill of £1,300",
      "A landlord with a mortgage£12,000 of rent leaves £3,054 after costs, interest and tax",
      "Child Benefit when one partner earns more£2,382.35 of Child Benefit, less a £714 tax charge",
      "Stopping work at 60£19,514 a year after tax, then £29,552.08 once the State Pension starts",
      "The same pay in England and Scotland£40,000 is £32,319.60 take-home pay in England and £32,254.53 in Scotland",
    ]);
  });

  // The figures are worked out by hand in packages/finance-engine/src/worked-examples.ts.
  it("shows each step of an example with one column", () => {
    renderExamples();
    expect(tableOf("pay-rise")).toEqual([
      ["Extra pay", "£4,000"],
      ["Income Tax at 20%", "-£800"],
      ["National Insurance at 8%", "-£320"],
      ["Student loan at 9%", "-£360"],
      ["Extra take-home pay", "£2,520"],
    ]);
  });

  it("shows both columns of an example that compares two, with pence on every amount", () => {
    renderExamples();
    const headings = Array.from(detailsOf("england-and-scotland").querySelectorAll("thead th"));
    expect(headings.map((th) => th.textContent)).toEqual(["Step", "England", "Scotland"]);
    expect(tableOf("england-and-scotland")).toEqual([
      ["Pay", "£40,000.00", "£40,000.00"],
      ["Income Tax", "-£5,486.00", "-£5,551.07"],
      ["National Insurance", "-£2,194.40", "-£2,194.40"],
      ["Take-home pay", "£32,319.60", "£32,254.53"],
    ]);
  });

  it("opens and closes an example from its summary", () => {
    renderExamples();
    const details = detailsOf("landlord");
    const summary = details.querySelector("summary");
    if (!summary) {
      throw new Error("No summary");
    }
    fireEvent.click(summary);
    expect(details.open).toBe(true);
    fireEvent.click(summary);
    expect(details.open).toBe(false);
  });

  it("links every example to its rules on GOV.UK, in a new tab and saying so", () => {
    renderExamples();
    for (const details of screen
      .getByRole("list", { name: "Worked examples" })
      .querySelectorAll("details")) {
      const links = within(details).getAllByRole("link", { hidden: true });
      expect(links.length).toBeGreaterThan(0);
      for (const link of links) {
        expect(link.getAttribute("href")).toMatch(/^https:\/\/www\.gov\.uk\//);
        expect(link.getAttribute("target")).toBe("_blank");
        expect(link.textContent).toMatch(/\(opens in a new tab\)$/);
      }
    }
  });
});
