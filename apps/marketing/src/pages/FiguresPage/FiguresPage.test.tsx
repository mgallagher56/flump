import { DELTA_PANEL_COPY } from "@repo/ui";
import { expectPageRules } from "@repo/ui/testing";
import { render, screen, waitFor, within } from "@testing-library/react";
import { HelmetProvider } from "react-helmet-async";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vite-plus/test";
import { SUPPORT_EMAIL } from "../../utils/site";
import { FiguresPage } from "./FiguresPage";

const renderPage = () =>
  render(
    <HelmetProvider>
      <MemoryRouter>
        <FiguresPage />
      </MemoryRouter>
    </HelmetProvider>,
  );

const mainText = () => screen.getByRole("main").textContent ?? "";

describe("FiguresPage", () => {
  it("goes from the rule to the examples, what is covered, then corrections, with one notice", async () => {
    renderPage();
    const main = screen.getByRole("main");
    expect(
      within(main).getByRole("heading", { level: 1, name: "How we check our figures" }),
    ).toBeDefined();
    expect(
      within(main)
        .getAllByRole("heading", { level: 2 })
        .map((h) => h.textContent),
    ).toEqual([
      "From the rule to your figure",
      "Six worked examples",
      "What the figures cover",
      "Corrections",
    ]);
    expectPageRules(main, { projectionNotices: 1 });
    await waitFor(() => expect(document.title).toBe("How we check our figures | Flump"));
  });

  it("numbers the three steps from the rule to the figure, in order", () => {
    renderPage();
    const steps = [...document.querySelectorAll("#from-rule-to-figure ol > li")];
    expect(
      steps.map((li) => [
        li.querySelector("[data-step-number]")?.textContent,
        li.querySelector("h3")?.textContent,
      ]),
    ).toEqual([
      ["1", "Find the rule"],
      ["2", "Work out the answer"],
      ["3", "Test every change"],
    ]);
  });

  it("leads the notice under the examples with the unverified estimate line", () => {
    renderPage();
    const notice = screen.getByTestId("projection-notice");
    expect(notice.closest("section")?.id).toBe("worked-examples");
    expect(notice.textContent?.startsWith(DELTA_PANEL_COPY.unverifiedBanner)).toBe(true);
  });

  it("never claims a person has signed the figures off, and says nothing of how Flump is built", () => {
    renderPage();
    const text = mainText();
    // The one "verified" is inside the label the page explains.
    expect(text.replaceAll(/unverified estimate/gi, "")).not.toMatch(/verified/i);
    expect(text).toContain(
      "No accountant or tax adviser has checked or signed off the tax figures yet",
    );
    // Marc, 22 December 2026: no line about AI helping to build Flump.
    expect(text).not.toMatch(/\bAI\b|chatbot|artificial intelligence/i);
    expect(text).not.toMatch(/guarantee|always right|100%|HMRC[- ]approved/i);
  });

  it("says which examples stop short of a person's own position", () => {
    renderPage();
    expect(mainText()).toContain(
      "Flump does not check whether anyone qualifies for Child Benefit.",
    );
    expect(mainText()).toContain("It does not show how long the pension money lasts.");
  });

  it("offers one address for a wrong figure, with no money in the subject", () => {
    renderPage();
    const link = screen.getByRole("link", { name: "Email us about a figure" });
    expect(link.getAttribute("href")).toBe(
      `mailto:${SUPPORT_EMAIL}?subject=A%20figure%20that%20looks%20wrong`,
    );
    expect(mainText()).toContain("This list started on 22 December 2026. Nothing is on it yet.");
  });
});
