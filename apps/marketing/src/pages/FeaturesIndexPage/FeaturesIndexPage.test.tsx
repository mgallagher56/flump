import { expectPageRules } from "@repo/ui/testing";
import { render, screen, within } from "@testing-library/react";
import { HelmetProvider } from "react-helmet-async";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vite-plus/test";
import { openFeatureGroups } from "../../utils/featureIndex";
import { FeaturesIndexPage } from "./FeaturesIndexPage";

const renderPage = () =>
  render(
    <HelmetProvider>
      <MemoryRouter initialEntries={["/features"]}>
        <FeaturesIndexPage />
      </MemoryRouter>
    </HelmetProvider>,
  );

describe("FeaturesIndexPage", () => {
  it("is headed 'Everything Flump does' (the approved features prototype) and never 'What Flump covers' (D1)", () => {
    renderPage();
    expect(screen.getByRole("heading", { level: 1, name: "Everything Flump does" })).toBeDefined();
    expect(
      screen.getByText(
        "You add your figures once. Flump shows your net worth, what is left over each month, your income, your savings and what you owe.",
      ),
    ).toBeDefined();
    expect(screen.getByText("Select a line to read a little more.")).toBeDefined();
    expect(document.body.textContent).not.toMatch(/what flump covers/i);
    expectPageRules(screen.getByRole("main"), { projectionNotices: 0 });
  });

  it("shows Start here, then every group, each area heading linked to its page", () => {
    renderPage();
    expect(screen.getByRole("navigation", { name: "Start here" })).toBeDefined();
    const headings = screen
      .getAllByRole("heading", { level: 3 })
      .filter((heading) => heading.id.startsWith("group-"));
    expect(
      headings.map((heading) => [
        heading.textContent,
        heading.querySelector("a")?.getAttribute("href") ?? null,
      ]),
    ).toEqual([
      ["Home and setup", null],
      ["Accounts", "/features/accounts"],
      ["Budget", "/features/budget"],
      ["Income", "/features/pay"],
      ["Savings and retirement", "/features/savings-and-pension"],
      ["Debt and borrowing", "/features/debt-and-borrowing"],
      ["Connect AI", "/features/ai-connection"],
      ["Settings and your data", null],
    ]);
    expect(document.querySelectorAll("main details")).toHaveLength(
      openFeatureGroups().flatMap((group) => group.lines).length,
    );
    // The groups sit under their own band heading, not under Start here.
    const band = screen.getByRole("region", { name: "Every feature" });
    expect(within(band).getByRole("heading", { level: 2, name: "Every feature" })).toBeDefined();
    expect(within(band).getAllByRole("heading", { level: 3 })).toHaveLength(headings.length);
    // Start here comes before the index, and the hero before both.
    const order = ["features-title", "start-here-title", "group-home"].map((id) =>
      document.getElementById(id),
    );
    expect(order.every(Boolean)).toBe(true);
    expect(
      order[0]?.compareDocumentPosition(order[1] as Node) === Node.DOCUMENT_POSITION_FOLLOWING &&
        order[1]?.compareDocumentPosition(order[2] as Node) === Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBe(true);
  });

  it("offers Get started as the hero's one primary button, and no invite request", () => {
    renderPage();
    const main = screen.getByRole("main");
    expect(main.textContent).not.toMatch(/request an invite/i);
    const ctas = Array.from(main.querySelectorAll("[data-lit-ctas] a"));
    expect(ctas.map((a) => a.textContent)).toEqual(["Get started"]);
    expect(ctas[0]?.getAttribute("href")).toMatch(/\/signup$/);
    expect(ctas[0]?.getAttribute("data-variant")).toBe("primary");
  });
});
