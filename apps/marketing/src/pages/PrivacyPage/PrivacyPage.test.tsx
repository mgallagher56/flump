import { BUSINESS_DETAILS, LEGAL_PAGES, pageIn } from "@flump/business-details";
import { expectPageRules } from "@repo/ui/testing";
import { render, screen, within } from "@testing-library/react";
import { HelmetProvider } from "react-helmet-async";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vite-plus/test";
import { PrivacyPage } from "./PrivacyPage";

const renderPage = () =>
  render(
    <HelmetProvider>
      <MemoryRouter>
        <PrivacyPage />
      </MemoryRouter>
    </HelmetProvider>,
  );

const sectionText = (name: string) => screen.getByRole("region", { name }).textContent ?? "";

describe("PrivacyPage", () => {
  it("has the sections a UK privacy notice needs, in order", () => {
    renderPage();
    const main = screen.getByRole("main");
    expect(screen.getByRole("heading", { level: 1, name: "Privacy notice" })).toBeDefined();
    expect(
      within(main)
        .getAllByRole("heading", { level: 2 })
        .map((h) => h.textContent),
    ).toEqual([
      "Who is responsible for your data",
      "What we hold and why",
      "Details about your clients",
      "Who we share data with",
      "Where your data is kept",
      "How long we keep it",
      "Your rights",
      "Complaints",
      "Other things to know",
      "Changes to this notice",
      "Related pages",
    ]);
    expectPageRules(main, { projectionNotices: 0 });
  });

  it("names the controller, its address and its mailbox from the business details", () => {
    renderPage();
    const who = sectionText("Who is responsible for your data");
    expect(who).toContain(BUSINESS_DETAILS.legalName.value);
    expect(who).toContain(BUSINESS_DETAILS.registeredOffice.value);
    expect(who).toContain(BUSINESS_DETAILS.supportEmail.value);
  });

  it("gives a lawful basis for every group of data it holds", () => {
    renderPage();
    const what = screen.getByRole("region", { name: "What we hold and why" });
    const groups = within(what)
      .getAllByRole("heading", { level: 3 })
      .map((h) => h.textContent);
    expect(groups).toEqual([
      "Your sign-in",
      "The figures and details you enter",
      "Accounts and costs you share with someone",
      "The AI connection (preview)",
      "Security records",
      "Server logs and error reports",
      "Invites",
      "Messages you send us",
      "Notes you send from the app",
      "Flump Plus and payments",
      "Emails about changes to our terms or this notice",
      "What we do not hold",
    ]);
    // Nine groups of data, each with its own "Lawful basis:" sentence, and a second one in
    // "Security records" for the record of which terms were agreed to (privacy notice 0.2). The
    // group for the questions after a check-in went with them (privacy notice 0.5); "Send
    // feedback" notes came in privacy notice 0.8, Flump Plus and payments in 0.9 (one basis for
    // Stripe plans and one for phone purchases) with the emails about changes.
    expect((what.textContent?.match(/Lawful basis:/g) ?? []).length).toBe(12);
    // The emails about changes give two bases, one for the terms and one for this notice.
    expect(what.textContent).toContain(
      "Lawful basis for emails about our terms: our contract with you",
    );
    expect(what.textContent).toContain(
      "Lawful basis for emails about this notice: our legitimate interests",
    );
    expect(what.textContent).not.toMatch(/questions after a check-in|feel worse|does people good/);
    expect(what.textContent).toContain(
      "Lawful basis: our legitimate interest in keeping a record of the agreement between us.",
    );
    expect(what.textContent).toContain(
      "Flump does not ask who the other person is, and it does not link or invite them.",
    );
  });

  it("covers client details: what, whose, and that the user decides", () => {
    renderPage();
    const clients = screen.getByRole("region", {
      name: "Details about your clients",
    });
    expect(clients.textContent).toContain("email address and postal address");
    expect(clients.textContent).toContain("You decide what goes in");
    // Privacy notice 0.7: list_invoices and list_work_log read invoices and work logs, never a
    // client's email or address, and a client name on an invoice only with names included; a
    // staging connection can propose client details on a draft invoice.
    expect(clients.textContent).not.toContain("cannot read invoices or work logs");
    expect(clients.textContent).toContain(
      "The AI connection can read your invoices and work logs, but never your clients' email or postal addresses. It reads a client's name only if you include names.",
    );
    expect(clients.textContent).toContain(
      "it can propose client details on a draft invoice. Nothing is saved until you save it in Flump.",
    );
    expect(clients.textContent).toContain(
      "Issued and paid invoices cannot be deleted one at a time.",
    );
    expect(within(clients).getByRole("link", { name: "terms of use" }).getAttribute("href")).toBe(
      "/terms#client-details",
    );
    // Privacy notice 0.6 (S23 follow-ups ruling 4): the phone shows client details but keeps none,
    // and the PDF and CSV files it shares are deleted when the share menu closes.
    expect(clients.textContent).toContain(
      "In the app on your phone, your clients' details are shown but not kept on the phone. If you share an invoice as a PDF or export a CSV file, the app makes the file, passes it to your phone's share menu and deletes its own copy when the menu closes. Where the file goes after that is up to you.",
    );
  });

  it("says an AI connection only proposes changes, and nothing is saved until the user saves it", () => {
    renderPage();
    const what = sectionText("What we hold and why");
    expect(what).toContain("whether it may propose changes");
    expect(what).toContain(
      "When you save changes, we keep what they replaced so that you can undo them.",
    );
    const sharing = sectionText("Who we share data with");
    expect(sharing).not.toContain("send figures for you to import");
    expect(sharing).toContain(
      "your AI app can also propose changes to your figures and records, including deletes. Nothing is saved until you tick the changes you want and save them in Flump.",
    );
  });

  it("says what a Send feedback note holds, why, and that summaries never identify the sender", () => {
    renderPage();
    const what = sectionText("What we hold and why");
    // Privacy notice 0.8: feedback_reports holds kind, message, source, app version and platform,
    // linked to the user id; the owner's inbox shows the sender's sign-in email.
    expect(what).toContain(
      "We also keep the page or screen you sent it from, the app version and whether you used the web, iOS or Android app.",
    );
    expect(what).toContain(
      "Nothing else is sent with it: no figures, screenshots or other details from the app.",
    );
    expect(what).toContain(
      "We read notes with your sign-in email address so that we can reply to you.",
    );
    expect(what).toContain(
      "Lawful basis: our legitimate interest in finding and fixing faults and improving Flump.",
    );
    expect(what).toContain(
      "Please leave out account numbers and amounts unless they help explain it, and leave out health details or anything else sensitive.",
    );
    expect(what).toContain(
      "We may write our own summary of a note in our list of planned work. We keep that list on GitHub (GitHub, Inc., a US company) and may later keep it on a public board. The summary does not use your words and leaves out your name, your email address and anything else that identifies you.",
    );
    const rights = sectionText("Your rights");
    expect(rights).toContain(
      "invite records, notes you send from the app and emails about this notice.",
    );
  });

  it("names each provider and its country, and says data leaves the UK", () => {
    renderPage();
    const sharing = sectionText("Who we share data with");
    for (const provider of [
      "Railway Corporation",
      "WorkOS, Inc.",
      "Functional Software, Inc.",
      "Resend, Inc.",
      "RevenueCat, Inc.",
    ]) {
      expect(sharing).toContain(provider);
    }
    expect((sharing.match(/a US company/g) ?? []).length).toBe(5);
    expect(sectionText("Where your data is kept")).toContain("all five providers above");
    const where = sectionText("Where your data is kept");
    expect(where).toContain("So your data leaves the UK.");
    expect(where).toContain("UK-US data bridge");
    expect(where).toContain("UK addendum to the standard contractual clauses");
  });

  it("states each retention period the code enforces", () => {
    renderPage();
    const kept = sectionText("How long we keep it");
    expect(kept).toContain("for 24 months. It holds a one-way code");
    expect(kept).toContain("the record of sensitive actions: 13 months");
    expect(kept).toContain("Your record of permissions: until you delete your account.");
    expect(kept).toContain("removed 30 days after its last change");
    // Privacy notice 0.7: staged changes are cleared at 7 days (IMPORT_EXPIRY_MS) and a saved set
    // keeps its undo data until the batch row goes 30 days on (import_batches retention).
    expect(kept).toContain(
      "Changes an AI connection proposes: changes you do not save are cleared after 7 days. You can undo a saved set of changes for 30 days. The set, with what it replaced, is removed 30 days after its last change.",
    );
    expect(kept).toContain("undo an update to Flump: up to 90 days");
    expect(kept).toContain("do not use Flump for 24 months");
    expect(kept).toContain(
      "Invite records: for as long as you are in the test phase, then 30 days.",
    );
    // Privacy notice 0.8 (owner, 11 December 2026, revised 11:15 PM): the retention purge deletes a
    // note 12 months after created_at (retention.ts feedback_reports); the owner or erasure may
    // delete it sooner; a financial reset keeps it (USER_DATA_REGISTRY reset "keep").
    expect(kept).toContain(
      "Notes you send from the app: for 12 months after you send them, or less if we delete them or you delete your account. Deleting your financial data does not delete them. A summary already in our list of planned work stays, as it does not identify you.",
    );
    expect(kept).toContain("Backups: any backup of the database is kept for a limited period.");
    expect(kept).not.toContain("35 days");
  });

  it("sets the right to object apart and says how to use every right", () => {
    renderPage();
    const rights = screen.getByRole("region", { name: "Your rights" });
    const objection = Array.from(rights.querySelectorAll("p > strong")).map((s) => s.textContent);
    expect(objection).toHaveLength(1);
    expect(objection[0]).toMatch(
      /^You can object to any use that rests on our legitimate interest/,
    );
    expect(rights.textContent).toContain('"Data and export", then "Download your data"');
    expect(rights.textContent).toContain("We answer within one month.");
  });

  it("offers a complaint to Flump, acknowledged within 30 days, and to the ICO", () => {
    renderPage();
    const complaints = screen.getByRole("region", { name: "Complaints" });
    expect(complaints.textContent).toContain("within 30 days");
    expect(
      within(complaints)
        .getByRole("link", { name: "ico.org.uk/make-a-complaint" })
        .getAttribute("href"),
    ).toBe("https://ico.org.uk/make-a-complaint/");
  });

  it("dates version 0.9 from 20 December 2026, the day the registry applies it", () => {
    renderPage();
    const changes = screen.getByRole("region", {
      name: "Changes to this notice",
    });
    const [newest, previous] = within(changes).getAllByRole("listitem");
    // It applies the day it was written, as 0.7 and 0.8 did (owner, 11 December 2026), so the line
    // names no later date. Terms 0.3 applies from 3 January 2027, after 14 days' notice.
    expect(newest?.textContent).toMatch(
      /^Version 0\.9, 20 December 2026: adds Flump Plus payments/,
    );
    expect(newest?.textContent).not.toContain("applying from");
    expect(previous?.textContent).toMatch(
      /^Version 0\.8, 11 December 2026: adds the notes you send/,
    );
    expect(pageIn(LEGAL_PAGES, "privacy").history[0]).toEqual({
      version: "0.9",
      updated: "20 December 2026",
      effectiveFrom: "2026-12-20",
    });
  });

  it("says what Flump keeps for Flump Plus, that Stripe holds the card, and Stripe's roles", () => {
    renderPage();
    const what = sectionText("What we hold and why");
    // Privacy notice 0.9: billing_customers holds the Stripe customer id; entitlement_grants holds
    // source, plan, provider_ref, status, current_period_end and ended_reason; billing_events holds
    // the event id, type and time with no user id (NON_USER_ENTITIES in user-data-registry.ts).
    expect(what).toContain("We never see or store your full card number.");
    expect(what).toContain("We keep the reference Stripe gives you as its customer.");
    expect(what).toContain(
      "whether it is monthly, annual or lifetime, and Stripe's reference for it",
    );
    expect(what).toContain("the date it is paid until and why it ended, if it has");
    expect(what).toContain("each message's reference, its type and when it came");
    expect(what).not.toContain("Flump takes no payments");
    const sharing = sectionText("Who we share data with");
    expect(sharing).toContain(
      "We give Stripe a reference to your Flump account, never your figures.",
    );
    expect(sharing).toContain("Stripe processes payments for us.");
    expect(sharing).toContain("it is a controller in its own right, under its own privacy notice");
  });

  it("says Flump Plus records last until the account goes, and what erasure does at Stripe", () => {
    renderPage();
    const kept = sectionText("How long we keep it");
    // entitlement_grants and billing_customers: deleteOnErasure, reset "keep"; deleting the
    // billing_customers row queues the Stripe customer, and StripeCleanup cancels every live
    // subscription, deletes the customer and retries until it succeeds.
    expect(kept).toContain(
      "Flump Plus records: until you delete your account. Deleting your financial data does not delete them or end Flump Plus.",
    );
    expect(kept).toContain(
      "we cancel any subscription at once and ask Stripe to delete the record. We keep trying until that is done.",
    );
    expect(kept).toContain("We have not yet set a period for removing it.");
    // The export has billingCustomer and entitlementGrants.
    expect(sectionText("Your rights")).toContain("The file includes your Flump Plus records.");
  });

  it("puts no body and no financial data in any mailto link", () => {
    renderPage();
    const mailtos = screen
      .getAllByRole("link")
      .map((a) => a.getAttribute("href") ?? "")
      .filter((href) => href.startsWith("mailto:"));
    expect(mailtos.length).toBeGreaterThanOrEqual(3);
    for (const href of mailtos) {
      expect(href).not.toMatch(/[?&]body=/i);
    }
  });
});
