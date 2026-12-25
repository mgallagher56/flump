import { expectPageRules } from "@repo/ui/testing";
import { render, screen, waitFor, within } from "@testing-library/react";
import { HelmetProvider } from "react-helmet-async";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { SelfEmployedPage } from "./SelfEmployedPage";
import { cards } from "./SelfEmployedPage.styles";

afterEach(() => {
  vi.unstubAllGlobals();
});

const EVERY_SWITCH = ["workLog", "taxPot", "receiptReading", "business"];

const renderPage = (switches: ReadonlyArray<string> = EVERY_SWITCH) => {
  vi.stubGlobal("__FLUMP_OPEN_AREAS__", switches);
  return render(
    <HelmetProvider>
      <MemoryRouter>
        <SelfEmployedPage />
      </MemoryRouter>
    </HelmetProvider>,
  );
};

const band = (id: string) => document.querySelector(`#${id}`)?.textContent ?? "";
const bandElement = (id: string) => {
  const element = document.querySelector<HTMLElement>(`#${id}`);
  if (!element) {
    throw new Error(`No band #${id}`);
  }
  return element;
};
const headings = (level: number) =>
  within(screen.getByRole("main"))
    .getAllByRole("heading", { level })
    .map((heading) => heading.textContent);
/** The class of the row a card's title sits in. */
const rowOf = (title: RegExp) =>
  screen.getByRole("heading", { level: 3, name: title }).closest("[class*='grid-tc']:not(ol)")
    ?.className;

const TAX = "£22,508.20 remaining from £30,000.00";
const POT = "Tax pot: £200 a month would reach the bill";
const RECEIPT = "Fill in from receipt";
const COMPANY = "£160.00 a month in regular costs";
const STEPS = ["Log your hours", "Make the invoice", "Mark it as paid", "See the estimate"];

describe("SelfEmployedPage", () => {
  it("has its picture beside the title", () => {
    renderPage();
    const main = screen.getByRole("main");
    expect(main.querySelector('[data-hero-picture="SelfEmployedPage"]')).not.toBeNull();
  });

  it("goes from work to the tax bill, what is left, the records and the company, then the close", async () => {
    renderPage();
    expect(headings(1)).toEqual(["Working for yourself"]);
    expect(headings(2)).toEqual([
      "From work to tax bill",
      "See what is remaining after tax",
      "Keep your records together",
      "If you run a company",
      "Ready to see your own figures?",
    ]);
    expect(headings(3)).toEqual([...STEPS, TAX, POT, RECEIPT, "Year by year", COMPANY]);
    expectPageRules(screen.getByTestId("self-employed-hero"), { projectionNotices: 0 });
    expectPageRules(screen.getByTestId("feature-final-cta"), { projectionNotices: 0 });
    await waitFor(() => expect(document.title).toBe("Working for yourself | Flump"));
  });

  it.each([
    { on: [], cardsShown: [TAX, "Year by year"] },
    { on: ["taxPot"], cardsShown: [TAX, POT, "Year by year"] },
    { on: ["receiptReading"], cardsShown: [TAX, RECEIPT, "Year by year"] },
    { on: ["business"], cardsShown: [TAX, "Year by year", COMPANY] },
  ])("with $on open, leaves out every card whose own switch is off", ({ on, cardsShown }) => {
    renderPage(["workLog", ...on]);
    expect(headings(3)).toEqual([...STEPS, ...cardsShown]);
    expect(screen.queryByText("If you run a company") !== null).toBe(on.includes("business"));
  });

  it("gives a card alone in its row the full width", () => {
    const { unmount } = renderPage(["workLog"]);
    expect(rowOf(/remaining from/)).toBe(cards({ columns: "one" }));
    expect(rowOf(/Year by year/)).toBe(cards({ columns: "one" }));
    unmount();
    renderPage();
    expect(rowOf(/remaining from/)).toBe(cards({ columns: "even" }));
    expect(rowOf(/Year by year/)).toBe(cards({ columns: "firstWider" }));
  });

  it("numbers the steps in a list and shows what each comes to", () => {
    renderPage();
    const steps = within(bandElement("how"));
    expect(steps.getAllByRole("listitem")).toHaveLength(4);
    expect(band("how")).toContain("20 hours at £40.00£800.00");
    expect(band("how")).toContain("Paid 14 Dec");
    expect(band("how")).toContain("Estimated tax bill£3,491.80Unverified estimate");
    expect(band("how")).toContain("Flump does not send anything to HMRC.");
  });

  it("says each picture's figures to a screen reader", () => {
    renderPage();
    expect(
      within(screen.getByRole("list", { name: "From income to what is remaining" }))
        .getAllByRole("listitem")
        .map((row) => row.textContent),
    ).toEqual([
      "Income £30,000.00",
      "Costs, taken off £4,000.00",
      "Income Tax, taken off £2,686.00",
      "National Insurance, taken off £805.80",
      "Remaining £22,508.20",
    ]);
    expect(
      [...document.querySelectorAll("main svg[role=img]")].map((svg) =>
        svg.getAttribute("aria-label"),
      ),
    ).toEqual([
      "Hours in a week: Mon 6h, Tue 4h, Wed 0h, Thu 7h, Fri 3h",
      "Tax pot: The pot holds £892 in December 2026. Adding £200 each month reaches £3,492 by 31 Jan 2028. Estimated bill: £3,492",
      "Income: 2025/26 £26,000, 2026/27 £30,000",
      "Costs: 2025/26 £3,100, 2026/27 £4,000",
    ]);
  });

  it("says the example leaves out payments on account, and that they can be included", () => {
    renderPage();
    expect(band("remaining")).toContain(
      "This example does not include them. You can choose to include them in your own monthly amount.",
    );
  });

  it("draws income and costs on one scale", () => {
    renderPage();
    // Of the largest, 30,000: 26,000 is 86.67%, 3,100 is 10.33% and 4,000 is 13.33%.
    expect(
      [...document.querySelectorAll("#records [data-bar]")].map((bar) =>
        bar.getAttribute("height"),
      ),
    ).toEqual(["86.67%", "100.00%", "10.33%", "13.33%"]);
  });

  it("tags every card of example figures, and labels each tax estimate as unverified", () => {
    renderPage();
    // Four steps, two cards, two cards and the company's.
    const main = within(screen.getByRole("main"));
    expect(document.querySelectorAll("#how, #remaining, #records, #company")).toHaveLength(4);
    expect(
      ["how", "remaining", "records", "company"].map(
        (id) => within(bandElement(id)).getAllByText("Example").length,
      ),
    ).toEqual([4, 2, 2, 1]);
    expect(main.getAllByTestId("unverified-label")).toHaveLength(3);
  });
});
