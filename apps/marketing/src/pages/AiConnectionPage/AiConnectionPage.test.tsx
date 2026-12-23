import { expectPageRules } from "@repo/ui/testing";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { HelmetProvider } from "react-helmet-async";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { AI_TRUST_POINTS, AI_USES } from "../../utils/aiConnection";
import { AiConnectionPage } from "./AiConnectionPage";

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

describe("Marketing AI connection page (E42 S2b)", () => {
  it("is a feature page: name, h1, lead, how a tester gets it, and one call to action", () => {
    renderPage();
    const hero = screen.getByTestId("feature-hero");
    expect(screen.getByRole("heading", { level: 1, name: "Connect AI" })).toBeDefined();
    expect(
      within(hero).getByText(
        "Use Claude, ChatGPT or another AI assistant with the figures you keep in Flump.",
      ),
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

  it("leads with the three plain uses, each with its title, what it does and an example", () => {
    renderPage();
    const band = screen.getByRole("region", { name: "What you can do" });
    const cards = within(band).getAllByRole("listitem");
    expect(cards.map((li) => li.getAttribute("data-testid"))).toEqual([
      "ai-use-ask",
      "ai-use-spreadsheet",
      "ai-use-records",
    ]);
    expect(
      within(band)
        .getAllByRole("heading", { level: 3 })
        .map((h) => h.textContent),
    ).toEqual([
      "Ask about your figures",
      "Set up from your spreadsheet",
      "Keep your records up to date",
    ]);
    const spreadsheet = htmlElement(screen.getByTestId("ai-use-spreadsheet"));
    expect(spreadsheet.textContent).toContain(
      "Keep the figures from the spreadsheet you already use, without typing them in. Your AI assistant reads it and proposes everything, then you check and save it in Flump.",
    );
    const records = htmlElement(screen.getByTestId("ai-use-records"));
    expect(records.textContent).toContain(
      "Describe your work, hours and clients in your own words. Your AI assistant turns them into work log entries and draft invoices for you to check.",
    );
    for (const use of AI_USES) {
      expect(within(band).getByText(`For example: "${use.example}"`)).toBeDefined();
    }
    // A small orb on each card (the approved prototype), and no icon tile.
    expect(band.querySelectorAll("li [data-tile-tone]")).toHaveLength(0);
    expect(
      [...band.querySelectorAll("[data-glass-orb]")].map((orb) =>
        orb.getAttribute("data-orb-tone"),
      ),
    ).toEqual(["violet", "sky", "rose"]);
  });

  it("says what a person controls, in the order the owner listed it", () => {
    renderPage();
    const band = screen.getByRole("region", { name: "You stay in control" });
    expect(
      within(band)
        .getAllByRole("listitem")
        .map((li) => li.textContent),
    ).toEqual([
      "You choose what AI can use. Each area stays off until you share it.",
      "Names and details stay hidden unless you turn them on.",
      "Connected AI apps never get your notes, receipts or client contact details.",
      "Nothing is saved until you check it and save it in Flump.",
      "Tax and debt figures are worked out by Flump, not by the AI model.",
      "You can disconnect an AI app at any time.",
    ]);
    expect(AI_TRUST_POINTS).toHaveLength(6);
    // One stamp a line, and never the same one twice.
    const glyphs = [...band.querySelectorAll("li [data-tile-tone] svg")].map(
      (svg) => svg.innerHTML,
    );
    expect(glyphs).toHaveLength(6);
    expect(new Set(glyphs).size).toBe(6);
  });

  it("never suggests reading emails, Slack or messages, and says nothing of the in-app page questions", () => {
    renderPage();
    fireEvent.click(screen.getByRole("button", { name: /^Technical details/ }));
    const text = document.body.textContent ?? "";
    expect(text).not.toMatch(/e-?mail|slack|messages?\b|inbox|chats?\b|whatsapp|teams/i);
    expect(text).not.toMatch(/ask about this page/i);
    // No calculators, no "full read access" and no claim that names are always hidden.
    expect(text).not.toMatch(/calculator|full read access|always hidden|names are always/i);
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
    // By hand: what-you-can-do card, your-control canvas, setup card, more-detail canvas,
    // one-picture card, then the close on canvas.
    const bands = [...screen.getByRole("main").querySelectorAll(":scope > [data-tone-band]")];
    expect(bands.map((band) => [band.id, band.getAttribute("data-tone-band")])).toEqual([
      ["what-you-can-do", "card"],
      ["your-control", "canvas"],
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
      "While Flump is being tested, Connect AI is switched on one account at a time. Ask us to switch it on for yours.",
    );
    expect(within(section).getByRole("link", { name: "Ask us" }).getAttribute("href")).toBe(
      "/contact",
    );
  });

  it("gives each way in as its own card of numbered steps, the last for apps that cannot connect", () => {
    renderPage();
    // The web app withholds the token, the approval and the summary until an item is shared.
    expect(screen.getByTestId("mcp-setup-first").textContent).toBe(
      "First, turn on what AI can use, in Settings in Flump. The address for your AI app is there too.",
    );
    const ways = [...screen.getByTestId("mcp-setup-ways").querySelectorAll("[data-way]")];
    expect(
      ways.map((way) => [
        way.querySelector("h3")?.textContent,
        ...[...way.querySelectorAll("ol > li")].map((li) => li.textContent),
      ]),
    ).toEqual([
      [
        "Claude and ChatGPT",
        "1Add Flump as a connector, at the address in Flump.",
        "2Sign in with your Flump account.",
        "3Approve it in Flump.",
      ],
      [
        "Other AI apps",
        "1Create a token in Flump.",
        "2Add Flump to your AI app, at the address in Flump.",
        "3Paste the token when asked.",
      ],
      [
        "No AI app that can connect?",
        "1Copy a summary of your figures in Flump.",
        "2Paste it into any AI assistant.",
      ],
    ]);
  });

  it("keeps the technical details collapsed until asked", () => {
    renderPage();
    expect(screen.queryByTestId("mcp-technical-details")).toBeNull();
    expect(screen.queryByText("get_financial_snapshot")).toBeNull();
    const toggle = screen.getByRole("button", { name: /^Technical details/ });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(toggle);
    expect(screen.getByTestId("mcp-technical-details")).toBeDefined();
    expect(screen.getByText(/the Model Context Protocol \(MCP\)/)).toBeDefined();
    expect(
      screen.getByText("Each connection can make 60 tool calls a minute and 300 an hour."),
    ).toBeDefined();
    expect(screen.getByText("Flump's AI tools have no payment feature.")).toBeDefined();
    // No tool list and none of the old developer lines (owner, 21 December 2026).
    const details = screen.getByTestId("mcp-technical-details");
    expect([...details.querySelectorAll("dt")].map((dt) => dt.textContent)).toEqual([
      "Open standard",
      "Signing in",
      "Your figures",
      "Limits",
      "Payments",
    ]);
    expect(details.textContent).toContain(
      "Other apps that support MCP connect with a token you create in Flump.",
    );
    expect(details.textContent).toContain("which use the same calculation code as the Flump app.");
    expect(details.querySelectorAll("code")).toHaveLength(0);
    expect(details.textContent).not.toMatch(/readOnlyHint|local preview|get_[a-z_]+|stage_/);
  });

  it("makes no claim it cannot support", () => {
    renderPage();
    fireEvent.click(screen.getByRole("button", { name: /^Technical details/ }));
    const text = screen.getByRole("main").textContent ?? "";
    expect(text).not.toMatch(/should I|reclaim|escape|optimal|save tax|sample data/i);
    expect(text).not.toMatch(/never move money|strict|oauth-protected-resource|OAuth 2\.1/i);
    expect(text).not.toMatch(/PII-scrubbed|zero hallucinations|No credit card|free read-only/i);
    expect(text).not.toMatch(/deterministic|token-bucket|guardrail|runaway|amortisation/i);
    expect(screen.queryByText(/npx/)).toBeNull();
    expect(screen.queryByRole("tablist")).toBeNull();
  });

  it("uses monospace only on code samples and no all-caps text", () => {
    const { container } = renderPage();
    fireEvent.click(screen.getByRole("button", { name: /^Technical details/ }));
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
    expect(howTo.textContent).toBe("Connect AI is part of Flump Plus. See pricing.");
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
