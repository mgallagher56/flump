import { BUSINESS_DETAILS } from "@flump/business-details";
import { expectPageRules } from "@repo/ui/testing";
import { render, screen, waitFor, within } from "@testing-library/react";
import { HelmetProvider } from "react-helmet-async";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vite-plus/test";
import { AI_STAGING_SENTENCE } from "../../utils/aiConnection";
import { SecurityPage } from "./SecurityPage";

const renderPage = () =>
  render(
    <HelmetProvider>
      <MemoryRouter>
        <SecurityPage />
      </MemoryRouter>
    </HelmetProvider>,
  );

const sentences = (text: string) =>
  text
    .split(/(?<=\.)\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 20);

describe("SecurityPage (E16 PR 12)", () => {
  it("has an intro, the facts, then how the data is kept safe, and no cards repeating the intro", () => {
    renderPage();
    expect(screen.getByRole("heading", { level: 1, name: "Security and privacy" })).toBeDefined();
    const main = screen.getByRole("main");
    expect(within(main).getAllByRole("list", { name: "Security facts" })).toHaveLength(1);
    expect(
      within(main)
        .getAllByRole("heading", { level: 2 })
        .map((h) => h.textContent),
    ).toEqual(["How your data is kept safe", "Reporting a security issue"]);
    expect(within(main).getAllByRole("list", { name: "How your data is kept safe" })).toHaveLength(
      1,
    );
    expect(within(main).queryAllByRole("heading", { level: 3 })).toHaveLength(0);
    expectPageRules(main, { projectionNotices: 0 });
  });

  it("says no sentence twice", () => {
    renderPage();
    const all = sentences(screen.getByRole("main").textContent ?? "");
    expect(new Set(all).size).toBe(all.length);
    expect(screen.getAllByText(/no feature to make payments/i)).toHaveLength(1);
  });

  it("promises no bank connection or feed, and uses the shared staging sentence", () => {
    renderPage();
    const text = screen.getByRole("main").textContent ?? "";
    expect(text).not.toMatch(/coming soon|bank feed|bank connection/i);
    // Bank connection code exists behind an owner allow-list (bank-connections.access.ts) but no
    // screen offers it, so the page says "currently" rather than promising it never will.
    // Bank login and payments in one fact (owner feedback, 20 Dec 2026).
    expect(text).toContain(
      "Flump does not currently connect to your bank, so no bank login is needed, and it has no feature to make payments or move money.",
    );
    expect(text).toContain(AI_STAGING_SENTENCE);
  });

  it("has an honest title and no FCA claims", async () => {
    renderPage();
    await waitFor(() => expect(document.title).toBe("Security and privacy | Flump"));
    expect(screen.getByRole("main").textContent).not.toMatch(
      /AISP|FCA|authorised to perform|permissions ledger/i,
    );
  });

  it("claims only the protections built today, in plain words, and states data download, deletion and email rules", () => {
    renderPage();
    const bodyText = document.body.textContent ?? "";
    // Owner feedback, 20 Dec 2026: say how the data is kept safe. Only what the code does today
    // (see PROTECTION_FACTS): no algorithm or protocol names, no "bank-grade", no blanket claim
    // that every record is encrypted, no hosting region, nothing held outside the code.
    expect(bodyText).not.toMatch(
      /AES|TLS|HSTS|bank-grade|military|all (your|of your) (data|records) (is|are) encrypted|UK servers|never sell|visible only|business day|CSV|delete all your|close your account/i,
    );
    const protection = within(screen.getByRole("list", { name: "How your data is kept safe" }));
    expect(
      protection.getAllByRole("listitem").map((item) => item.getAttribute("data-fact")),
    ).toEqual(["sign-in", "stored-data", "ai-labels", "phone", "web", "no-trackers"]);
    // No guarantee, certification or hosting place in the protection claims (the footer's "UK
    // planner" is about the rules Flump follows, not where data is held).
    expect(screen.getByRole("main").textContent).not.toMatch(
      /end-to-end|encrypted at rest|fully encrypted|guarantee|100%|unhackable|GDPR|ISO ?27001|SOC ?2|\bUK\b/i,
    );
    // Word for word, so a stronger claim cannot slip in (decider, 21 Dec 2026).
    expect(protection.getAllByRole("listitem").map((item) => item.textContent)).toEqual([
      "Sign-in is handled by WorkOS, a specialist sign-in service, so Flump does not see or store your password.",
      "Flump's server connects to its database over an encrypted connection, and receipt images you keep with your records are encrypted before they are stored.",
      "By default, before an AI assistant reads your figures, Flump gives your accounts simple labels and removes well-known bank names and account numbers. The name and email address on your Flump account are not sent.",
      "On your phone, saved figures are encrypted, and you can lock the app and hide amounts.",
      "Flump limits repeated attempts at sensitive actions and uses strict browser security settings against common web attacks.",
      "Flump uses no advertising or tracking tools, and its error reports are set up to leave out personal details.",
    ]);
    expect(bodyText).toContain(
      "You can download a copy of your saved figures from Settings at any time.",
    );
    expect(bodyText).toContain("You can delete your account and saved data from Settings.");
    expect(bodyText).toContain("Flump never asks for a password, code or bank login by email.");
  });

  it("does not offer an enquiry form that cannot send", () => {
    renderPage();
    expect(screen.queryByRole("button", { name: /Contact security and support/i })).toBeNull();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("shows the security contact as one line with the address as a link", () => {
    renderPage();
    const { value, isPlaceholder } = BUSINESS_DETAILS.securityContact;
    const link = screen.getByRole("link", { name: value });
    expect(link.getAttribute("href")).toBe(`mailto:${value}`);
    expect(link.closest("p")?.textContent?.startsWith("Email ")).toBe(true);
    expect(/not monitored yet/i.test(document.body.textContent ?? "")).toBe(isPlaceholder);
  });

  it("marks each fact with one small orb, puts the security document beside them, and has no bubble field (the approved prototype)", () => {
    const { container } = renderPage();
    const facts = within(screen.getByRole("list", { name: "Security facts" })).getAllByRole(
      "listitem",
    );
    expect(
      facts.map((li) => li.querySelectorAll("[data-glass-orb]")[0]?.getAttribute("data-orb-tone")),
    ).toEqual(["sky", "violet", "sky", "teal", "rose"]);
    for (const li of facts) {
      expect(li.querySelectorAll("[data-glass-orb]")).toHaveLength(1);
    }
    expect(container.querySelectorAll('svg[data-scene="security"]')).toHaveLength(1);
    // Never a bubble behind text here; the orbs stay in the hero and beside the facts.
    expect(container.querySelector("[data-bubble-field]")).toBeNull();
    expect(container.querySelector("canvas")).toBeNull();
  });
});
