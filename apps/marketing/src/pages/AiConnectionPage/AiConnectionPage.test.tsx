import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { expectPageRules } from "@repo/ui/testing";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { HelmetProvider } from "react-helmet-async";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { AI_STAGING_SENTENCE } from "../../utils/aiConnection";
import { AiConnectionPage, EXAMPLE_QUESTIONS } from "./AiConnectionPage";
import { MCP_TOOLS } from "./mcpTools";

/** The HTML element a query found, or a clear failure when it found none. */
function htmlElement(found: EventTarget | null | undefined): HTMLElement {
  if (!(found instanceof HTMLElement)) {
    throw new Error("Expected an HTML element");
  }
  return found;
}

const renderPage = (path = "/features/ai-connection") =>
  render(
    <HelmetProvider>
      <MemoryRouter initialEntries={[path]}>
        <AiConnectionPage />
      </MemoryRouter>
    </HelmetProvider>,
  );

/** Tool names registered by `packages/mcp`, read from its source (the single source of truth). */
const registeredToolNames = (): Array<string> => {
  const toolsDir = resolve(__dirname, "../../../../../packages/mcp/src/tools");
  const names: Array<string> = [];
  for (const group of ["read", "write"]) {
    for (const file of readdirSync(join(toolsDir, group))) {
      if (!file.endsWith(".ts") || file.endsWith(".test.ts")) {
        continue;
      }
      const source = readFileSync(join(toolsDir, group, file), "utf8");
      if (!source.includes("defineFlumpTool")) {
        continue;
      }
      for (const [, name] of source.matchAll(/^\s{2}name: "([a-z_]+)",$/gm)) {
        if (name !== undefined) {
          names.push(name);
        }
      }
    }
  }
  return names.sort();
};

/** A listed tool's description, by its name. */
const about = (name: string) => MCP_TOOLS.find((t) => t.name === name)?.description;

describe("Marketing AI connection page (E42 S2b)", () => {
  it("is a feature page: name, h1, lead, how a tester gets it, and one call to action", () => {
    renderPage();
    const hero = screen.getByTestId("feature-hero");
    expect(screen.getByRole("heading", { level: 1, name: "Connect AI" })).toBeDefined();
    expect(
      within(hero).getByText("Ask an AI assistant about the figures you have saved in Flump."),
    ).toBeDefined();
    // The decided tile wording: true for a tester whose account is not switched on (D5).
    expect(
      within(hero).getByText("Switched on for an account on request during testing."),
    ).toBeDefined();
    // Kept until the owner rules on it (plan section 7.1).
    expect(screen.getByTestId("mcp-preview-badge").textContent).toMatch(/preview/i);
    // Every hero offers Join the waitlist as its one primary button, and no invite request
    // (coordinator, 28 Nov 2026). The preview has no AI connection in it, so it opens at its top.
    const links = within(hero).getAllByRole("link");
    expect(links.map((a) => a.textContent)).toEqual(["Join the waitlist"]);
    expect(links[0]?.getAttribute("href")).toMatch(/\/login$/);
    expect(links[0]?.getAttribute("data-variant")).toBe("primary");
    expectPageRules(hero, { projectionNotices: 0 });
  });

  it("says what it does in three facts and shows three example questions", () => {
    renderPage();
    expect(
      screen.getByText(
        "Connect an AI assistant such as Claude Desktop to Flump and ask questions in your own words.",
      ),
    ).toBeDefined();
    expect(
      screen.getByText("Tax and debt figures are calculated by Flump, not by the AI model."),
    ).toBeDefined();
    expect(screen.getByText(AI_STAGING_SENTENCE)).toBeDefined();
    for (const q of EXAMPLE_QUESTIONS) {
      expect(screen.getByText(q)).toBeDefined();
    }
    expect(EXAMPLE_QUESTIONS).toHaveLength(3);
    // Question cards with a small orb each (the approved prototype), and no icon tile.
    expect(screen.getByRole("main").querySelectorAll("li [data-tile-tone]")).toHaveLength(0);
    const questions = screen.getByRole("region", { name: "Questions you could ask" });
    expect(
      [...questions.querySelectorAll("[data-glass-orb]")].map((orb) =>
        orb.getAttribute("data-orb-tone"),
      ),
    ).toEqual(["rose", "sky", "violet"]);
  });

  it("does not read as if every invited account can turn it on", () => {
    renderPage();
    const main = screen.getByRole("main").textContent ?? "";
    // The old present-tense steps are gone; "How to get it" (version 1) promises nothing.
    expect(screen.queryByRole("heading", { name: /how to turn it on/i })).toBeNull();
    expect(main).not.toMatch(/Request an invite and sign in to Flump/);
    expect(main).not.toMatch(/we switch|when you ask/i);
    expect(main).not.toMatch(/source code|coming soon|by invitation/i);
  });

  it("keeps the #setup anchor the web app links to, and marks no area in the strip", () => {
    renderPage();
    expect(document.getElementById("setup")).not.toBeNull();
    const strip = screen.getByTestId("area-strip");
    expect(within(strip).getAllByRole("link")).toHaveLength(5);
    expect(within(strip).queryByRole("link", { current: "page" })).toBeNull();
  });

  it("alternates the band tones after the canvas hero, as its approved prototype", () => {
    renderPage();
    // By hand from the approved prototype: what-you-see card, questions canvas, setup card,
    // more-detail canvas, one-picture card, then the close on canvas.
    const bands = [...screen.getByRole("main").querySelectorAll(":scope > [data-tone-band]")];
    expect(bands.map((band) => [band.id, band.getAttribute("data-tone-band")])).toEqual([
      ["what-you-see", "card"],
      ["questions", "canvas"],
      ["setup", "card"],
      ["more-detail", "canvas"],
      ["one-picture", "card"],
      ["get-started", "canvas"],
    ]);
  });

  it("says how to get it in the decided words (version 1), with 'Ask us' linking to Contact", () => {
    renderPage();
    const section = screen.getByRole("region", { name: "How to get it" });
    expect(section.id).toBe("setup");
    expect(screen.getByTestId("mcp-how-to-get-it").textContent).toBe(
      "While Flump is being tested, Connect AI is switched on one account at a time. Ask us to switch it on for yours. Once it is on, create an access token in Settings and add Flump to your AI assistant.",
    );
    expect(within(section).getByRole("link", { name: "Ask us" }).getAttribute("href")).toBe(
      "/contact",
    );
  });

  it("keeps the technical details collapsed until asked", () => {
    renderPage();
    expect(screen.queryByTestId("mcp-technical-details")).toBeNull();
    expect(screen.queryByText("get_financial_snapshot")).toBeNull();
    const toggle = screen.getByRole("button", { name: "Show technical details" });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(toggle);
    expect(screen.getByTestId("mcp-technical-details")).toBeDefined();
    expect(screen.getByText(/Institution names are replaced with generic labels/)).toBeDefined();
    expect(screen.getByText(/short for Model Context Protocol/)).toBeDefined();
    expect(screen.getByText(/The steps to connect are in the Flump app/)).toBeDefined();
    expect(document.body.textContent).toContain("Flump MCP tools have no payment feature");
    // Staging tools propose deletes, so the page never says no tool deletes data.
    expect(document.body.textContent).toContain(
      "No Flump MCP tool saves, changes or deletes your data by itself. A staging tool can propose a change or a delete, and you confirm it in Flump.",
    );
    expect(document.body.textContent).not.toContain("No Flump MCP tool deletes data");
  });

  it("names the year of birth among what get_profile_and_plan reads", () => {
    const tool = MCP_TOOLS.find((t) => t.name === "get_profile_and_plan");
    expect(tool?.description).toContain("year of birth");
  });

  it("names paid-off-by months and logged hours among what the tools read and propose", () => {
    expect(about("get_debt_overview")).toContain("paid-off-by month");
    expect(about("list_hours_log")).toContain("Pay page");
    expect(about("stage_changes")).toContain("logged hours and paid-off-by months");
    // The check-ins tool sends no free text.
    expect(about("list_check_ins")).toContain("No notes are sent.");
  });

  it("lists exactly the tools packages/mcp registers, with the right count", () => {
    const registered = registeredToolNames();
    expect(registered.length).toBeGreaterThanOrEqual(10);
    expect(MCP_TOOLS.map((t) => t.name).sort()).toEqual(registered);

    renderPage();
    fireEvent.click(screen.getByRole("button", { name: "Show technical details" }));
    for (const tool of MCP_TOOLS) {
      expect(screen.getByTestId(`mcp-tool-${tool.name}`)).toBeDefined();
    }
    const readTools = MCP_TOOLS.filter((t) => t.kind !== "stage").length;
    const staging = MCP_TOOLS.filter((t) => t.kind === "stage").length;
    expect(screen.getByText(`${readTools} tools that read`)).toBeDefined();
    expect(screen.getByText(`${staging} staging tools, off by default`)).toBeDefined();
  });

  it("uses the shared staging sentence (#661 meaning) and makes no claim it cannot support", () => {
    renderPage();
    fireEvent.click(screen.getByRole("button", { name: "Show technical details" }));
    const text = screen.getByRole("main").textContent ?? "";
    expect(text).toContain(AI_STAGING_SENTENCE);
    expect(text).not.toMatch(/should I|reclaim|escape|optimal|save tax|sample data/i);
    expect(text).not.toMatch(/never move money|strict|oauth-protected-resource|OAuth 2\.1/i);
    expect(text).not.toMatch(
      /PII-scrubbed|ChatGPT|zero hallucinations|No credit card|free read-only/i,
    );
    expect(text).not.toMatch(/deterministic|token-bucket|guardrail|runaway|amortisation/i);
    expect(screen.queryByText(/npx/)).toBeNull();
    expect(screen.queryByRole("tablist")).toBeNull();
  });

  it("uses monospace only on code samples and no all-caps text", () => {
    const { container } = renderPage();
    fireEvent.click(screen.getByRole("button", { name: "Show technical details" }));
    const main = htmlElement(container.querySelector("main"));
    for (const el of Array.from(main.querySelectorAll("*"))) {
      if (el.className && /mono/.test(String(el.className))) {
        expect(el.tagName).toBe("CODE");
      }
    }
    expect(main.innerHTML).not.toMatch(/uppercase/);
  });
});

describe("Marketing AI connection page: setup and code stay still (MK15)", () => {
  it("puts no orb or bubble field in the setup or technical details bands", () => {
    renderPage();
    for (const id of ["setup", "more-detail"]) {
      const band = htmlElement(document.getElementById(id));
      expect(band.querySelectorAll("[data-glass-orb], [data-bubble-field]"), id).toHaveLength(0);
    }
  });
});

describe("AiConnectionPage while Connect AI is not open to everyone (rollout flags)", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("says Coming soon in place of Preview", () => {
    vi.stubGlobal("__FLUMP_OPEN_AREAS__", ["pay", "budget"]);
    renderPage();
    expect(screen.getByTestId("coming-soon-badge").textContent).toBe("Coming soon");
    expect(screen.queryByTestId("mcp-preview-badge")).toBeNull();
  });

  it("keeps Preview once Connect AI is on for everyone", () => {
    vi.stubGlobal("__FLUMP_OPEN_AREAS__", ["connectAi"]);
    renderPage();
    expect(screen.queryByTestId("coming-soon-badge")).toBeNull();
    expect(screen.getByTestId("mcp-preview-badge")).toBeDefined();
  });
});

describe("AiConnectionPage once Flump Plus is open", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("says Connect AI is part of Flump Plus, with a link to pricing, when both are open", () => {
    vi.stubGlobal("__FLUMP_OPEN_AREAS__", ["plus", "connectAi"]);
    renderPage();
    expect(screen.getByText("Part of Flump Plus.")).toBeDefined();
    const howTo = screen.getByTestId("mcp-how-to-get-it");
    expect(howTo.textContent).toBe(
      "Connect AI is part of Flump Plus. See pricing. With Plus, create an access token in Settings and add Flump to your AI assistant.",
    );
    expect(within(howTo).getByRole("link", { name: "See pricing" }).getAttribute("href")).toBe(
      "/pricing",
    );
  });

  it("keeps the testing wording while Connect AI itself is not open", () => {
    vi.stubGlobal("__FLUMP_OPEN_AREAS__", ["plus"]);
    renderPage();
    expect(screen.queryByText("Part of Flump Plus.")).toBeNull();
    expect(screen.getByTestId("mcp-how-to-get-it").textContent).toContain(
      "switched on one account at a time",
    );
  });
});
