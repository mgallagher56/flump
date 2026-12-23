import { BUSINESS_DETAILS } from "@flump/business-details";
import { WEB_DELETE } from "@flump/copy/accountData";
import { expectPageRules } from "@repo/ui/testing";
import { render, screen, waitFor, within } from "@testing-library/react";
import { HelmetProvider } from "react-helmet-async";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vite-plus/test";
import { ContactPage } from "./ContactPage";

const renderPage = () =>
  render(
    <HelmetProvider>
      <MemoryRouter>
        <ContactPage />
      </MemoryRouter>
    </HelmetProvider>,
  );

describe("ContactPage", () => {
  it("renders the page heading, one email card and the security route as a line", () => {
    renderPage();
    expect(screen.getByRole("heading", { level: 1, name: "Contact Flump" })).toBeDefined();
    const main = screen.getByRole("main");
    expect(
      within(main)
        .getAllByRole("heading", { level: 2 })
        .map((h) => h.textContent),
    ).toEqual(["Email", "Delete your account"]);
    // The hero, labelled by the h1, the one email card and deleting an account, by their headings.
    expect(
      within(main)
        .getAllByRole("region")
        .map((r) => r.getAttribute("aria-labelledby")),
    ).toEqual(["contact-title", "contact-email", "delete-account-title"]);
    expectPageRules(main, { projectionNotices: 0 });
  });

  it("asks no one to request an invite and keeps pricing off the page", () => {
    renderPage();
    const main = screen.getByRole("main");
    expect(within(main).queryByRole("link", { name: /request an invite/i })).toBeNull();
    expect(main.textContent).not.toMatch(/for an invite|ask for|ask here|beta invite/i);
    expect(main.textContent).not.toMatch(/invite link|waitlist/i);
    expect(main.textContent).not.toMatch(/free|Nothing is charged/i);
  });

  it("describes the page without an invite request", async () => {
    renderPage();
    await waitFor(() => expect(document.title).toContain("Contact"));
    expect(document.querySelector('meta[name="description"]')?.getAttribute("content")).toBe(
      "Email Flump with a question or feedback, or to raise a complaint.",
    );
  });

  it("folds the placeholder notice into the email line and says it once", () => {
    renderPage();
    const text = screen.getByRole("main").textContent ?? "";
    const count = (text.match(/placeholder/g) ?? []).length;
    expect(count).toBe(BUSINESS_DETAILS.supportEmail.isPlaceholder ? 1 : 0);
    expect(text).toMatch(/Privacy requests and complaints come here too/);
  });

  it("says how to delete an account, what goes and what stays, at the address the stores link to", () => {
    const { container } = renderPage();
    const band = container.querySelector<HTMLElement>("#delete-account");
    expect(band).not.toBeNull();
    const section = within(screen.getByRole("region", { name: WEB_DELETE.heading }));
    const items = section.getAllByRole("listitem").map((li) => li.textContent);
    expect(items).toEqual([
      "Sign in to Flump and open Settings.",
      "Open Data, then select Delete account.",
      "Type DELETE to confirm.",
      ...WEB_DELETE.list(true),
    ]);
    expect(section.getByText(WEB_DELETE.retention, { exact: false })).toBeDefined();
    expect(section.getByRole("link", { name: "privacy notice" }).getAttribute("href")).toBe(
      "/privacy#how-long",
    );
    const mail = section.getByRole("link", { name: "email us" }).getAttribute("href");
    expect(mail).toBe(
      `mailto:${BUSINESS_DETAILS.supportEmail.value}?subject=Delete%20my%20Flump%20account`,
    );
  });

  it.each([
    ["not open", null, false],
    ["open to everyone", ["plus"], true],
  ])(
    "with Flump Plus %s, says or leaves out that a store plan is cancelled there",
    (_n, areas, said) => {
      vi.stubGlobal("__FLUMP_OPEN_AREAS__", areas);
      renderPage();
      expect(screen.queryByText(WEB_DELETE.storePlan) !== null).toBe(said);
      vi.unstubAllGlobals();
    },
  );

  it("has two mailto links: the card's and the one for deleting an account", () => {
    renderPage();
    const main = screen.getByRole("main");
    const hrefs = within(main)
      .getAllByRole("link")
      .map((a) => a.getAttribute("href") ?? "")
      .filter((h) => h.startsWith("mailto:"));
    const address = BUSINESS_DETAILS.supportEmail.value;
    expect(hrefs).toHaveLength(2);
    for (const href of hrefs) {
      expect(href.startsWith(`mailto:${address}`)).toBe(true);
    }
  });

  it("has no #beta section: nothing links to an invite request any more", () => {
    const { container } = renderPage();
    expect(container.querySelector("#beta")).toBeNull();
  });

  it("puts no financial data in any mailto body and no body at all", () => {
    renderPage();
    for (const a of screen.getAllByRole("link")) {
      const href = a.getAttribute("href") ?? "";
      if (href.startsWith("mailto:")) {
        expect(href).not.toMatch(/[?&]body=/i);
      }
    }
  });

  it("links to the security page", () => {
    renderPage();
    const main = screen.getByRole("main");
    expect(
      within(main).getByRole("link", { name: "Security and privacy" }).getAttribute("href"),
    ).toBe("/security");
  });

  it("lists what else comes here, what to leave out and the security route beside the email card", () => {
    renderPage();
    const notes = within(screen.getByRole("list", { name: "Before you write" }));
    expect(notes.getAllByRole("listitem").map((li) => li.textContent)).toEqual([
      "Privacy requests and complaints come here too.",
      "Please leave out account numbers, balances and other financial details.",
      "To report a security issue, see Security and privacy.",
    ]);
  });

  it("makes no response-time promise", () => {
    const { container } = renderPage();
    expect(container.textContent).not.toMatch(
      /business day|within \d+ (hours?|days?)|24 hours|reply (quickly|promptly)|respond (quickly|promptly)/i,
    );
  });
});
