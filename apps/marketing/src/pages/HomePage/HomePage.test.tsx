import { documentDefinitions } from "@repo/ui";
import { render, screen, waitFor, within } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { HelmetProvider } from "react-helmet-async";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vite-plus/test";
import { HOME_FAQS } from "../../components/HomeFAQ/HomeFAQ";
import { HomePage } from "./HomePage";

const page = (
  <HelmetProvider>
    <MemoryRouter>
      <HomePage />
    </MemoryRouter>
  </HelmetProvider>
);

const renderHome = () => render(page);
const main = () => screen.getByRole("main");

/** The server's HTML, as a browser with no JavaScript gets it (MK1). */
const serverMain = () => {
  const doc = new DOMParser().parseFromString(renderToString(page), "text/html");
  return doc.querySelector("main") as HTMLElement;
};

// The order money moves (feature review, 9 Dec 2026).
const JOURNEY_STOPS = [
  "Income and take-home pay",
  "Budget and breathing room",
  "Debt and borrowing",
  "Savings and retirement",
  "Accounts and net worth",
  "Where you stand, on one page",
];

describe("Marketing HomePage (ROLLOUT-PLAN M1, prototype 11)", () => {
  it("has the decided h1 and lead, the call to action and the example picture in the hero", () => {
    renderHome();
    const hero = within(screen.getByTestId("home-hero"));
    expect(
      hero.getByRole("heading", { level: 1, name: "All your money. One clear picture." }),
    ).toBeDefined();
    expect(
      hero.getByText("Accounts, budget, income, savings, pension and debts in one place."),
    ).toBeDefined();
    expect(hero.getByRole("heading", { level: 2, name: "Monthly picture" })).toBeDefined();
    expect(hero.getAllByText("Example").length).toBeGreaterThanOrEqual(1);
    // The one call to action goes to "Start in minutes" on this page (owner, 16 Dec 2026).
    const start = hero.getByRole("link", { name: "Try your ballpark figures" });
    expect(start.getAttribute("href")).toBe("#start");
    expect(start.getAttribute("data-variant")).toBe("primary");
    expect(document.getElementById("start")?.getAttribute("data-home-section-name")).toBe(
      "Start in minutes",
    );
    expect(hero.queryByRole("link", { name: "Join the waitlist" })).toBeNull();
    expect(document.querySelector('a[href*="/sandbox"]')).toBeNull();
  });

  it("orders the bands hero, features, journey, start in minutes, mobile app, security, the pair, close", () => {
    renderHome();
    const bands = Array.from(main().children);
    expect(bands.map((el) => el.id || el.getAttribute("data-testid") || el.tagName)).toEqual([
      "home-hero",
      "features",
      "journey",
      "start",
      "mobile-app",
      "security",
      "DIV",
      "get-started",
    ]);
    // More detail beside the questions: canvas and card stacked, one card band side by side.
    const pair = Array.from(bands[6]?.children ?? []);
    expect(pair.map((s) => [s.id, s.getAttribute("data-tone-band")])).toEqual([
      ["more-detail", "canvas"],
      ["faq", "card"],
    ]);
  });

  it("uses prototype 11's card and canvas tones with no solid band anywhere", () => {
    renderHome();
    // The journey's own tone is the journey's (HomeJourney); these are the bands around it.
    const tones = Array.from(main().children)
      .slice(1)
      .filter((el) => el.id !== "journey")
      .map((el) => el.getAttribute("data-tone-band") ?? "pair");
    // Prototype 11's tones, then the owner's move of the mobile app (11 Dec 2026) and the merge of
    // "Try it" into Start in minutes (16 Dec 2026), which removed the card band between the mobile
    // app and security: security turns card so they alternate; the pair is canvas then card.
    expect(tones).toEqual(["card", "card", "canvas", "card", "pair", "canvas"]);
    // The owner's rulings: no solid mint band, no dark closing band, no tinted band.
    expect(main().querySelector('[data-tone-band="hero"], [data-tone-band="contrast"]')).toBeNull();
    expect(main().querySelector('[data-tone-band="teal"]')).toBeNull();
  });

  it("marks every band as a stop for the section control, each labelled by its heading", () => {
    renderHome();
    const stops = Array.from(main().querySelectorAll<HTMLElement>("[data-home-section]"));
    const outsideJourney = stops.filter((stop) => !stop.closest("#journey"));
    expect(outsideJourney.map((stop) => stop.getAttribute("data-home-section-name"))).toEqual([
      "One picture",
      "Five areas",
      "Start in minutes",
      "Mobile app",
      "Security",
      "More detail",
      "Questions",
      "Get started",
    ]);
    for (const stop of stops) {
      expect(stop.id, stop.getAttribute("data-home-section-name") ?? "").not.toBe("");
      const heading = document.getElementById(stop.getAttribute("aria-labelledby") ?? "");
      expect(heading?.tagName).toMatch(/^H[1-3]$/);
    }
    // The section control is mounted after hydration, alone: the header's "Reduce motion" replaced
    // the pause control that sat beside it (MK14).
    const control = screen.getByRole("navigation", { name: "Sections" });
    expect(control.closest("[data-stop-control]")?.querySelectorAll("button")).toHaveLength(
      control.querySelectorAll("button").length,
    );
    const reduce = within(screen.getByRole("banner")).getByRole("button", {
      name: "Reduce motion",
    });
    expect(reduce.getAttribute("aria-pressed")).toBe("false");
  });

  it("states the tagline in the title, never in the h1", async () => {
    renderHome();
    await waitFor(() => expect(document.title).toBe("Flump: finance without the fog"));
    expect(screen.getByRole("heading", { level: 1 }).textContent).not.toMatch(/fog/i);
  });

  // Invite links are shared by hand (owner, 28 Nov 2026): no invite request anywhere. The journey's
  // last stop and the close each offer Join the waitlist as the primary button (the hero's
  // goes to Start in minutes since 16 Dec 2026), and the close adds the sign-in line for people
  // who have an invite link.
  it("asks no one to request an invite: the waitlist three times, primary, and the close's sign-in line", () => {
    renderHome();
    expect(main().textContent).not.toMatch(/request an invite/i);
    expect(main().querySelector('a[href*="#beta"]')).toBeNull();
    const previews = within(main()).getAllByRole("link", { name: "Join the waitlist" });
    // The journey's last stop, the mobile app band and the close.
    expect(previews.map((a) => a.getAttribute("data-variant"))).toEqual([
      "primary",
      "primary",
      "primary",
    ]);
    // The interactive preview page was dropped (owner, 20 Dec 2026): nothing links to it.
    expect(document.querySelector('a[href^="/preview"]')).toBeNull();
    const lastStop = screen.getByRole("region", { name: "Where you stand, on one page" });
    expect(within(lastStop).getByRole("link", { name: "Join the waitlist" })).toBeDefined();
    const close = within(screen.getByTestId("home-final-cta"));
    expect(close.getByRole("link", { name: "Join the waitlist" })).toBeDefined();
    expect(close.getByTestId("invite-sign-in").textContent).toBe("Have an invite link? Sign in.");
    expect(
      close.getByRole("heading", { level: 2, name: "Ready to see where you stand?" }),
    ).toBeDefined();
  });

  it("shows the five area tiles and the AI connection tile, each linked to its page", () => {
    renderHome();
    const tiles = within(screen.getByRole("list", { name: "Flump features" }));
    expect(tiles.getAllByRole("link").map((a) => a.getAttribute("href"))).toEqual([
      "/features/accounts",
      "/features/budget",
      "/features/pay",
      "/features/savings-and-pension",
      "/features/debt-and-borrowing",
      "/features/ai-connection",
    ]);
    expect(tiles.getByText("Switched on for an account on request during testing.")).toBeDefined();
    expect(
      screen.getByRole("link", { name: "All Flump features on one page" }).getAttribute("href"),
    ).toBe("/features");
  });

  it("lists the six journey stops in reading order as sections, the last linking to the waitlist", () => {
    renderHome();
    const journeyEl = main().querySelector("#journey") as HTMLElement;
    const journey = within(journeyEl);
    // Prototype 11: the journey's heading, then each stop as its own section headed at level 2.
    expect(journey.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual([
      "From ballpark figures to one clear picture",
      ...JOURNEY_STOPS,
    ]);
    expect(journey.getAllByRole("region").map((r) => r.getAttribute("aria-labelledby"))).toEqual(
      journey
        .getAllByRole("heading", { level: 2 })
        .slice(1)
        .map((h) => h.id),
    );
    // The first five link to their area pages; the last ends on Join the waitlist.
    const lastStop = within(journey.getByRole("region", { name: "Where you stand, on one page" }));
    expect(lastStop.getByRole("link", { name: "Join the waitlist" }).getAttribute("href")).toMatch(
      /\/login$/,
    );
    expect(journey.getAllByRole("link", { name: "Join the waitlist" })).toHaveLength(1);
  });

  it("starts in minutes, then offers more detail, each linked to its area", () => {
    renderHome();
    const steps = within(screen.getByRole("region", { name: "Start in minutes" }));
    expect(steps.getAllByRole("heading", { level: 3 }).map((h) => h.textContent)).toEqual([
      "Enter ballpark figures",
      "See where you stand",
      "Add detail when you're ready",
      "Check in once a month",
    ]);
    const detail = within(screen.getByRole("region", { name: "More detail when you want it" }));
    expect(detail.getAllByRole("link").map((a) => [a.textContent, a.getAttribute("href")])).toEqual(
      [
        ["About income in Flump", "/features/pay"],
        ["About savings and retirement in Flump", "/features/savings-and-pension"],
        ["About debt and borrowing in Flump", "/features/debt-and-borrowing"],
        ["About accounts in Flump", "/features/accounts"],
      ],
    );
  });

  it("tries ballpark figures in Start in minutes with its one short notice, links Budget, and no calculator page", () => {
    const { container } = renderHome();
    // One band: "Try it with ballpark figures" merged into Start in minutes (owner, 16 Dec 2026).
    expect(screen.queryByRole("region", { name: "Try it with ballpark figures" })).toBeNull();
    // The old anchor stays, empty, inside the band so `/#where-you-stand` still lands here.
    expect(container.querySelector("#where-you-stand")?.closest("#start")).not.toBeNull();
    const tryIt = within(screen.getByRole("region", { name: "Start in minutes" }));
    expect(tryIt.getAllByRole("textbox")).toHaveLength(5);
    expect(tryIt.getByRole("link", { name: "About budget in Flump" }).getAttribute("href")).toBe(
      "/features/budget",
    );
    // The pay rise tool moved to the Pay page (owner, 4 Dec 2026). Take-home pay is worked out from
    // the ballpark salary (owner, 20 Dec 2026), so the page carries that one notice, in this band.
    expect(container.querySelector("#pay-rise")).toBeNull();
    const notes = main().querySelectorAll('[role="note"]');
    expect(notes).toHaveLength(1);
    expect(notes[0]?.closest("#start")).not.toBeNull();
    expect(container.querySelector('a[href^="/tools"], a[href^="/mcp"]')).toBeNull();
  });

  it("serves the whole page in reading order with no JavaScript: journey, every tile, every answer (MK1)", () => {
    const html = serverMain();
    const text = html.textContent ?? "";
    const order = [
      "All your money. One clear picture.",
      "Flump features",
      "From ballpark figures to one clear picture",
      ...JOURNEY_STOPS,
      "Start in minutes",
      "Enter ballpark figures",
      "Comes in and goes out",
      "What you own and owe",
      "See where you stand",
      "Net worth",
      "Check in once a month",
      "About the Flump app",
      "Security and privacy",
      "More detail when you want it",
      "Frequently asked questions",
      "Ready to see where you stand?",
    ];
    // Each heading is found after the one before it (a tile may repeat an area's name earlier).
    let from = 0;
    for (const heading of order) {
      const index = text.indexOf(heading, from);
      expect(index, `"${heading}" after position ${from}`).toBeGreaterThanOrEqual(from);
      from = index + heading.length;
    }
    expect(html.querySelectorAll('[aria-label="Flump features"] > li')).toHaveLength(6);
    for (const faq of HOME_FAQS) {
      expect(text).toContain(faq.q);
      // Every answer is in the page, open or not, so it reads and finds without script.
      const answer = html.querySelector(`#faq-answer-${faq.id}`);
      expect(answer?.textContent?.length ?? 0, faq.id).toBeGreaterThan(20);
    }
    // Sample figures are at their final value in the HTML, never part-way (MK10).
    // The mortgage sample's net worth: 5,000 + 21,000 + 175,000 − 155,000 − 1,200 − 4,800 = £40,000.
    expect(text).toContain("£40,000");
  });

  it("has no MCP section, code block, monospace pill, inline style or off-system colour (D13)", () => {
    renderHome();
    expect(main().querySelector("code, pre")).toBeNull();
    // No inline style in the server HTML (a range input may carry its fill as a CSS variable, but
    // the home page has none since the pay rise tool moved to the Pay page). In the browser the tilt-and-light hover (useTiltLight) writes only its own CSS
    // variables after mount.
    expect(serverMain().querySelector("[style]:not(input[type=range])")).toBeNull();
    for (const el of main().querySelectorAll("[style]")) {
      expect(el.getAttribute("style")).toMatch(/^(--[\w-]+: [^;]+;\s*)+$/);
    }
    expect(main().innerHTML).not.toMatch(/rgba\(|#[0-9a-f]{6}|mono/i);
    expect(main().textContent ?? "").not.toMatch(/Model Context Protocol|MCP server|Local CLI/);
    // The one MCP mention is the FAQ answer, and the footer links the page.
    expect(screen.getByRole("button", { name: /AI assistant/ })).toBeDefined();
    expect(
      screen.getByRole("contentinfo").querySelector('a[href="/features/ai-connection"]'),
    ).not.toBeNull();
  });

  it("keeps the £100k tax trap out of the home page body", () => {
    renderHome();
    expect(main().textContent ?? "").not.toMatch(/tax trap|60%|£100k/i);
  });

  it("promises no bank feed or connection and makes no regulatory claim", () => {
    const { container } = renderHome();
    const text = container.textContent ?? "";
    expect(text).not.toMatch(/bank feed|bank connection|Open Banking/i);
    // "Coming soon" only for the mobile app in the stores (owner, 9 Dec 2026), nowhere else: the
    // mobile app band and the hero's store badges, one per width (owner, 20 Dec 2026).
    const mobile = container.querySelector("#mobile-app");
    const heroStores = ["hero-store-badges", "hero-store-badges-narrow"].map(
      (id) => container.querySelector(`[data-testid="${id}"]`)?.textContent ?? "",
    );
    for (const stores of heroStores) {
      expect(stores).toMatch(/Coming soon to both stores\./);
    }
    const elsewhere = heroStores.reduce(
      (rest, stores) => rest.replace(stores, ""),
      text.replace(mobile?.textContent ?? "", ""),
    );
    expect(elsewhere).not.toMatch(/coming soon/i);
    expect(mobile?.textContent ?? "").toMatch(/Coming soon to both stores\./);
    expect(text).not.toMatch(/AISP|PISP|FCA-regulated/);
  });

  it("draws every picture as decoration: document pictures, hidden from assistive technology", () => {
    const { container } = renderHome();
    const scenes = [...container.querySelectorAll("svg[data-scene]")];
    expect(scenes.map((svg) => svg.getAttribute("data-scene"))).toEqual([
      "feature-accounts",
      "feature-budget",
      "feature-pay",
      "feature-savings-pension",
      "feature-debt",
      "feature-ai-connection",
      "security",
    ]);
    for (const svg of scenes) {
      expect(svg.getAttribute("aria-hidden")).toBe("true");
    }
  });
});

/**
 * The security band is as tall as its picture, so its space reserve in HomePage.styles.ts (MK11)
 * was measured with this picture height (Start in minutes has had no picture since 16 Dec 2026). A
 * picture that changes height makes its band arrive taller or shorter than reserved and the page
 * changes length as it is read: measure the bands again on the production build, update the
 * reserves, then these heights.
 */
const RESERVES_MEASURED_WITH = [["security", 212]] as const;

describe("Marketing HomePage band reserves (MK11)", () => {
  it.each(RESERVES_MEASURED_WITH)(
    "the %s picture is the height its band's reserve was measured with",
    (scene, height) => {
      expect(documentDefinitions[scene].height).toBe(height);
    },
  );
});
