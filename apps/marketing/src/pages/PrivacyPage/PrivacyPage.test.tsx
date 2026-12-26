import { BUSINESS_DETAILS } from "@flump/business-details";
import { LEGAL_PAGES, pageIn } from "@flump/business-details/legal-pages";
import { expectPageRules } from "@repo/ui/testing";
import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vite-plus/test";
import { PrivacyPage } from "./PrivacyPage";

const renderPage = () =>
  render(
    <MemoryRouter>
      <PrivacyPage />
    </MemoryRouter>,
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
      "If someone added you to an expense group",
      "If someone gave you view-only access",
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
    expect(who).toContain(`Our registration number is ${BUSINESS_DETAILS.icoRegistration.value}.`);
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
      "Sharing a household",
      "View-only access",
      "Group expenses",
      "The AI connection",
      "Receipt reading",
      "Security records",
      "Server logs and error reports",
      "Messages you send us",
      "Notes you send from the app",
      "Flump Plus and payments",
      "Emails about changes to our terms or this notice",
      "Emails about your Flump Plus plan",
      "News and offers by email",
      "Counting visits",
      "The advert that brought you",
      "What we do not hold",
    ]);
    // Eight groups of data, each with its own "Lawful basis:" sentence, and a second one in
    // "Security records" for the record of which terms were agreed to (privacy notice 0.2). The
    // group for the questions after a check-in went with them (privacy notice 0.5); "Send
    // feedback" notes came in privacy notice 0.8, Flump Plus and payments in 0.9 (one basis for
    // Stripe plans and one for phone purchases) with the emails about changes; counting visits in 0.11;
    // news and offers by email, and receipt reading, in 0.13; Group expenses, and receipts as images only, in 0.14; Flump Plus for two in 0.15;
    // a second sentence in "Your sign-in", for changing the sign-in email, in 0.16.
    // The group for invites went when invites did, in 0.16 too, and AI answers (0.10) in 0.17.
    // Sharing a household came in 0.20 and View-only access in 0.22, and the advert
    // that brought somebody in 0.24, with one basis for a yes and one for no answer.
    // The emails about a Flump Plus plan came in 0.25.
    expect((what.textContent?.match(/Lawful basis:/g) ?? []).length).toBe(21);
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
      "Marking something as joint does not link or invite the other person, and Flump does not ask who they are.",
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
      "The AI connection can propose client details on a draft invoice. Nothing is saved until you save it in Flump.",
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
      "An AI app you approve can also propose changes to your figures and records, including deletes. Nothing is saved until you tick the changes you want and save them in Flump.",
    );
    expect(sectionText("How long we keep it")).toContain(
      "we delete the app's record 90 days after you disconnect it, or when you delete your account if that is sooner.",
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
      "notes you send from the app, counting visits, the name of the advert that brought you, the details of people without an account in an expense group, the log of receipts read, emails about this notice, the record of news emails you have stopped, the one-way code for a website sign-up, the email address of someone given view-only access, and the record of access that has ended.",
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
      "Anthropic, PBC",
      "Cloudflare, Inc.",
    ]) {
      expect(sharing).toContain(provider);
    }
    expect((sharing.match(/a US company/g) ?? []).length).toBe(7);
    expect(sectionText("Where your data is kept")).toContain(
      "All seven providers above are United States companies.",
    );
    expect(sectionText("Where your data is kept")).toContain(
      "Anthropic reads receipts in the United States.",
    );
    const where = sectionText("Where your data is kept");
    // Railway region europe-west4-drams3a (EU West, Amsterdam), checked 21 December 2026.
    expect(where).toContain("Our servers and database are in the EU, in the Netherlands.");
    expect(where).not.toContain("servers and database are in the United States");
    expect(where).toContain("data kept in the Netherlands needs no extra safeguard");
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
    // Privacy notice 0.8 (owner, 11 December 2026, revised 11:15 PM): the retention purge deletes a
    // note 12 months after created_at (feedback/retention-policies.ts); the owner or erasure may
    // delete it sooner; a financial reset keeps it (USER_DATA_REGISTRY reset "keep").
    expect(kept).toContain(
      "Notes you send from the app: for 12 months after you send them, or less if we delete them or you delete your account. Deleting your financial data does not delete them. A summary already in our list of planned work stays, as it does not identify you.",
    );
    expect(kept).toContain("Backups: any backup of the database is kept for a limited period.");
    expect(kept).not.toContain("35 days");
  });

  it("says what counting visits records, why, for how long, and how to object", () => {
    renderPage();
    const what = sectionText("What we hold and why");
    expect(what).toContain("We use our own copy of a counting tool, Umami, which sets no cookie.");
    expect(what).toContain("Your internet address is not kept.");
    expect(what).toContain(
      "changes every day, so the tool does not link your visits from one day to the next",
    );
    expect(what).toContain(
      "the site you came from, if your browser says, kept only as that site's address without the page",
    );
    expect(what).toContain(
      "Lawful basis: our legitimate interest in knowing which parts of Flump are used, so that we can improve them.",
    );
    expect(what).toContain(
      "We count visits to our website, to the Flump app and to our phone app, to know which pages and parts of Flump are used, so that we can improve them.",
    );
    expect(what).toContain(
      "Our phone app sends less. It sends the name of the screen you open, your phone's system and its main version number, whether it is a phone or a tablet, and your language. It sends no screen size and no site you came from. Your country, region and city are worked out in the same way. Our phone app counts nothing until you sign in.",
    );
    expect(what).toContain(
      'You can stop your visits being counted at any time, for free. On our website, press "Don\'t count my visits" on the cookies page. In the Flump app, switch off "Count my visits" in Settings. Or turn on your browser\'s setting that asks sites not to track you, which covers our website and the Flump app. In our phone app, switch off "Count my visits" in Settings, under "Data". That choice is kept on your phone. If you delete the app and install it again, switch it off again.',
    );
    // The no-tracker line stays true: Umami is Flump's own, not another company's tracker.
    expect(what).toContain("uses no advertising company's tools or trackers");
    expect(sectionText("How long we keep it")).toContain("Counting visits: 25 months.");
    expect(sectionText("Your rights")).toContain("notes you send from the app, counting visits,");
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

  it("lists versions 0.26 to 0.19 (from 12 January 2027), 0.18 and 0.17 (24 December 2026), 0.16 to 0.14 (23 December 2026), 0.13 and 0.12 (22 December 2026), 0.11 and 0.10 (21 December 2026, 0.18 to 0.10 from 5 January 2027) above 0.9 (20 December 2026)", () => {
    renderPage();
    const changes = screen.getByRole("region", {
      name: "Changes to this notice",
    });
    const [
      newest26,
      newest25,
      newest24,
      newest23,
      newest22,
      newest21,
      newest20,
      newest19,
      newest18,
      newest17,
      newest16,
      newest15,
      newest14,
      newest13,
      newest12,
      newest11,
      newest,
      previous,
      older,
    ] = within(changes).getAllByRole("listitem");
    expect(newest26?.textContent).toBe(
      "Version 0.26, 26 December 2026: says that an AI app you connect can read your past pay, or the expense groups you are in, if you share them with it. It gets other people's names only if you also turn on Show names and details.",
    );
    expect(newest25?.textContent).toBe(
      "Version 0.25, 26 December 2026: adds the emails we send about a Flump Plus plan you pay for on the web, and the record we keep of them.",
    );
    expect(newest24?.textContent).toBe(
      "Version 0.24, 26 December 2026: adds the advert that brought you. If you come from one of our adverts and create an account, we save the advert's name with it, unless you reject that when we ask. You can remove it in Settings.",
    );
    expect(newest23?.textContent).toBe(
      'Version 0.23, 26 December 2026: removes the line that said Flump is in a test phase, and the word "preview" from three headings. What we hold and how we use it stay the same.',
    );
    expect(newest22?.textContent).toBe(
      "Version 0.22, 25 December 2026: adds view-only access: what we hold when you let someone look at your figures, what they can see, how to stop it, how long we keep it, and a section for the person given access.",
    );
    expect(newest21?.textContent).toBe(
      "Version 0.21, 25 December 2026: our phone app can now also give RevenueCat your account reference from the screens for setting up with an AI app, not only from Settings. It still does so only when you choose to see the plans or restore purchases.",
    );
    expect(newest20?.textContent).toBe(
      "Version 0.20, 24 December 2026: adds sharing a household with one other person: what we hold, what each of you can see, how to stop, how long we keep it and what a copy of your data leaves out.",
    );
    expect(newest19?.textContent).toBe(
      "Version 0.19, 24 December 2026: adds past pay. When your pay changes, we keep the amount you had before and the month the new amount began. We do this so that you can see your pay over time. We keep these from the day this version is published. You can add, correct or remove past amounts.",
    );
    expect(newest18?.textContent).toBe(
      "Version 0.18, 24 December 2026: adds that any AI app you approve can propose changes, with no separate switch for it, and that we delete the record of an AI app 90 days after you disconnect it. Adds our registration number with the ICO, the UK's data protection regulator.",
    );
    expect(newest17?.textContent).toBe(
      "Version 0.17, 24 December 2026: removes AI answers, which Flump does not offer. Version 0.10 had added them. Anthropic now only reads receipts, if you turn that on.",
    );
    expect(newest16?.textContent).toBe(
      "Version 0.16, 23 December 2026: adds changing the email address you sign in with, and the email we send to the old address when you do. Adds Flump's own sign-in page: what we give WorkOS, the check by Cloudflare, the counts of sign-in tries and the pass your browser or phone keeps. This page can be in use from the day this version is published. Removes the part about invites, which Flump no longer uses. We have deleted the invite records we held.",
    );
    expect(newest15?.textContent).toBe(
      "Version 0.15, 23 December 2026: adds Flump Plus for two: what we keep when one person pays for another, what each of you can see, and how long we keep it.",
    );
    expect(newest14?.textContent).toBe(
      "Version 0.14, 23 December 2026: adds Group expenses: what we hold about a group, who can see it, how long we keep it, and what someone can do if they were added to a group. Receipt reading now takes photos and other images only, so a PDF is never sent to Anthropic. Removes the line that said we did not know where Anthropic counts a PDF's length.",
    );
    expect(newest13?.textContent).toBe(
      "Version 0.13, 22 December 2026: adds the number of children you get Child Benefit for, which you can choose to save. We never ask for names or ages. Adds news and offers by email, which we send only if you ask. Resend holds that list. Adds receipt reading, which sends a receipt to Anthropic only if you turn it on and ask. Adds that you can also download your data as a spreadsheet.",
    );
    expect(newest12?.textContent).toBe(
      "Version 0.12, 22 December 2026: names the company that runs Flump, Flump Tech Ltd, and its address. Our phone app gives RevenueCat your account reference only when you choose to see the plans or restore purchases, no longer when you open Security in Settings. This replaces version 0.11's line about prices. No longer mentions a lifetime plan, because Flump Plus is now monthly or annual only.",
    );
    expect(newest11?.textContent).toBe(
      "Version 0.11, 21 December 2026: adds counting visits to our website, the Flump app and our phone app with our own tool, which sets no cookie and keeps no internet address, and how to turn it off. Says our phone app gives RevenueCat your account reference when it asks for the prices of Flump Plus to show you. Says we ask RevenueCat to delete its record when you delete your account.",
    );
    // 0.10 applies with terms 0.4 on 5 January 2027 (owner, 21 December 2026); its version line is
    // the signed wording, which names the written date only. 0.9 applied the day it was written.
    expect(newest?.textContent).toBe(
      "Version 0.10, 21 December 2026: adds AI answers, what we send Anthropic to write them, and how long we keep answers and the log of AI questions. Adds Anthropic.",
    );
    expect(previous?.textContent).toMatch(
      /^Version 0\.9, 20 December 2026: adds Flump Plus payments/,
    );
    expect(previous?.textContent).not.toContain("applying from");
    expect(older?.textContent).toMatch(/^Version 0\.8, 11 December 2026: adds the notes you send/);
    expect(pageIn(LEGAL_PAGES, "privacy").history.slice(0, 18)).toEqual([
      { version: "0.26", updated: "26 December 2026", effectiveFrom: "2027-01-12" },
      { version: "0.25", updated: "26 December 2026", effectiveFrom: "2027-01-12" },
      { version: "0.24", updated: "26 December 2026", effectiveFrom: "2027-01-12" },
      { version: "0.23", updated: "26 December 2026", effectiveFrom: "2027-01-12" },
      { version: "0.22", updated: "25 December 2026", effectiveFrom: "2027-01-12" },
      { version: "0.21", updated: "25 December 2026", effectiveFrom: "2027-01-12" },
      { version: "0.20", updated: "24 December 2026", effectiveFrom: "2027-01-12" },
      { version: "0.19", updated: "24 December 2026", effectiveFrom: "2027-01-12" },
      { version: "0.18", updated: "24 December 2026", effectiveFrom: "2027-01-05" },
      { version: "0.17", updated: "24 December 2026", effectiveFrom: "2027-01-05" },
      { version: "0.16", updated: "23 December 2026", effectiveFrom: "2027-01-05" },
      { version: "0.15", updated: "23 December 2026", effectiveFrom: "2027-01-05" },
      { version: "0.14", updated: "23 December 2026", effectiveFrom: "2027-01-05" },
      { version: "0.13", updated: "22 December 2026", effectiveFrom: "2027-01-05" },
      { version: "0.12", updated: "22 December 2026", effectiveFrom: "2027-01-05" },
      { version: "0.11", updated: "21 December 2026", effectiveFrom: "2027-01-05" },
      { version: "0.10", updated: "21 December 2026", effectiveFrom: "2027-01-05" },
      { version: "0.9", updated: "20 December 2026", effectiveFrom: "2026-12-20" },
    ]);
    expect(screen.getByTestId("legal-version").textContent).toBe("Version 0.26, 26 December 2026");
    // Only the version list still says "test phase", as a record of what was true then.
    const main = screen.getByRole("main");
    expect(main.textContent.replace(changes.textContent, "")).not.toMatch(/test phase/i);
  });

  it("says what a household shows the other person, how it ends and what a copy leaves out", () => {
    renderPage();
    const what = sectionText("What we hold and why");
    expect(what).toContain("Joining shares none of your figures.");
    expect(what).toContain("An income line can never be shared.");
    expect(what).toContain(
      "You can stop sharing or leave at any time. We do not tell the other person, but they can notice that something is no longer there.",
    );
    expect(sectionText("Who we share data with")).toContain(
      "The person you share a household with. They see what you choose to share",
    );
    expect(sectionText("How long we keep it")).toContain(
      "Your household: until either of you leaves or deletes their account.",
    );
    expect(sectionText("Your rights")).toContain(
      "It does not have what the other person shares with you. That is their data.",
    );
  });

  it("says what we save about an advert, and why", () => {
    renderPage();
    expect(sectionText("What we hold and why")).toContain(
      'If you come to our website from one of our adverts, its link carries the advert\'s name, such as "meta-budget-jan". Everyone who sees the advert gets the same name. We ask whether a cookie may remember it. If you create an account, we save the name with your account, with the date and whether you pressed "Accept". We save nothing if you pressed "Reject", or if your browser asks sites not to track you. If you did not answer, nothing is kept in your browser, but the name stays in the links you press on our site and we still save it when you create an account. It tells us which adverts are worth paying for. We look at totals for each advert: accounts created, set-ups finished and people paying. It does not change what you see, and we do not share it for advertising. We keep it until you delete your account or remove it in the Flump app\'s Settings, under "Privacy choices". Our phone app does not have that button yet. Lawful basis: your consent if you pressed "Accept". If you did not answer, our legitimate interest in knowing which adverts work.',
    );
  });

  it("says how to withdraw the advert that brought you", () => {
    renderPage();
    expect(sectionText("Your rights")).toContain(
      'In the Flump app\'s Settings, under "Privacy choices", remove the name of the advert that brought you and we delete it at once.',
    );
  });

  it("covers view-only access as the owner approved it, in every part it touches", () => {
    renderPage();
    const what = sectionText("What we hold and why");
    expect(what).toContain(
      "You can let someone, such as your accountant or financial adviser, look at parts of your finances. Each access is for one named person. You type their email address, choose what they can see and choose when it ends: after 1, 3 or 12 months. You give them the link yourself. We do not send it. For each access we hold:",
    );
    expect(what).toContain(
      "the email address you typed, and whether they are an accountant, an adviser or someone else",
    );
    expect(what).toContain("the parts and tax years you chose");
    expect(what).toContain(
      "when you gave access, the day they first looked and the day they last looked, and when it ended",
    );
    expect(what).toContain("a one-way code of the link");
    expect(what).toContain(
      "They sign in to their own Flump account with that email address. They can look at what you chose, as it stands on the day they look. You can choose from your tax records for the tax years you tick, your pay and pension payments, what you own and owe, and your budget. They cannot change anything, and an AI connection of theirs never reads it. They never see notes you write in Flump, your receipt files, your past pay, your household, your group expenses, your Business records, your AI connections, your saved plans, or your sign-in and payment details. What you choose can include other people's names, such as a client's name on a tax record.",
    );
    expect(what).toContain(
      "You can stop it at any time in Settings. Lawful basis: our contract with you, and with the other person once they have an account. For their email address before then, and for the record we keep after access ends, our legitimate interest in checking that the right person opens the link and in letting you see who could look at your figures.",
    );
    const given = sectionText("If someone gave you view-only access");
    expect(given).toContain(
      "Someone who uses Flump can let you look at parts of their finances. This section is for you.",
    );
    expect(given).toContain(
      "What we hold: the email address they typed for you, whether they said you are an accountant, an adviser or someone else, what they let you see, and the first and last day you looked. If you open a Flump account, the rest of this notice covers that too.",
    );
    expect(given).toContain(
      "Why: to check that the right person opens the link, and so that they can see who can look at their figures. We use it for nothing else, and we do not email you about it. It came from the person who gave you access. Lawful basis: our legitimate interest, and theirs, in checking who opens the link and keeping a record of who could look. Once you have an account, our contract with you as well.",
    );
    expect(given).toContain(
      "Who can see it: the person who gave you access. They can see the first and last day you looked, but not the time or which pages.",
    );
    expect(given).toContain(
      "How long we keep it: 13 months after the access ends. If the link was never used, we delete your email address in our daily clean-up once the link stops working, 7 days after it was made. If you delete your Flump account, we remove your email address from the record then.",
    );
    expect(given).toContain(
      "What you do with their figures: if you copy or use them for your work, you are responsible for that under data protection law.",
    );
    expect(given).toContain(
      'Your rights: you have the rights listed under "Your rights", including the right to object. If you do not want us to hold your email address, email us and we will remove it, which also ends the access. If you have opened the link, you can end the access yourself in Flump. You can also complain.',
    );
    expect(sectionText("Details about your clients")).toContain(
      "If you give someone view-only access to your tax records, they can see a client's name where a record has one. They never see your clients' email or postal addresses.",
    );
    expect(sectionText("Who we share data with")).toContain(
      "People you give view-only access. They see the parts you chose, until the end date or until you stop it. We cannot take back what they have already seen or copied. We do not check who they are or whether they are qualified.",
    );
    expect(sectionText("How long we keep it")).toContain(
      "View-only access: a link that is not used stops working after 7 days. Our daily clean-up then deletes it, with the email address you typed. When access ends, we keep the record of who could see what, and when, for 13 months, or until you delete your account if that is sooner. If the other person deletes their account or asks us to remove their email address, the record stays without it. Deleting your financial data ends any access you have given.",
    );
    const rights = sectionText("Your rights");
    expect(rights).toContain(
      "If you have given view-only access, both have the email address, what you chose and the dates. If someone gave you access, both have the dates, and none of that person's figures.",
    );
    expect(rights).toContain(
      "the email address of someone given view-only access, and the record of access that has ended",
    );
  });

  it("says what each person on a plan for two can see, and how long the link between them is kept", () => {
    renderPage();
    const what = sectionText("What we hold and why");
    expect(what).toContain("The plan does not tell either of you who the other is.");
    expect(what).toContain("Lawful basis: our contract with each of you.");
    expect(sectionText("How long we keep it")).toContain(
      "we keep the second person's place for up to 30 days in case the plan starts again",
    );
  });

  it("says when an AI app can read past pay, and that a household never can", () => {
    renderPage();
    expect(sectionText("What we hold and why")).toContain(
      "An AI app you connect can read them only if you share Income and profile details with it. We never show them to someone you share a household with",
    );
  });

  it("says who sees an expense group, that a link shows it to anyone, and that groups outlive a data reset", () => {
    renderPage();
    const what = sectionText("What we hold and why");
    expect(what).toContain(
      "Everyone in the group who has a Flump account can see all of this, and can add, change and delete its costs and payments.",
    );
    expect(what).toContain("They never see your other figures or your email address.");
    expect(what).toContain(
      "If you connect an AI app and share Group expenses with it, it can read the costs, the payments and who owes what. It gets other people's names only if you also turn on Show names and details. It can propose costs and payments, and nothing is saved until you save it in Flump.",
    );
    expect(what).toContain(
      "While the link is on, anyone who has it can see the names, costs and payments without an account. Without an account they cannot change anything, and they do not see the list of who changed what. If they sign in to a Flump account, they can join the group under a name that has no account yet.",
    );
    const howLong = sectionText("How long we keep it");
    expect(howLong).toContain(
      "until the last person in the group who has a Flump account leaves it or deletes their account. Then the whole group is deleted.",
    );
    expect(howLong).toContain('which shows "Former member" in its place, and the costs stay.');
    expect(howLong).toContain("Deleting your financial data does not delete your groups.");
    expect(sectionText("Who we share data with")).toContain(
      "We send it a date and a list of currencies, and nothing about you.",
    );
  });

  it("tells someone added to an expense group what we hold, why, and what they can do", () => {
    renderPage();
    const region = screen.getByRole("region", { name: "If someone added you to an expense group" });
    // The look-only group page links straight here.
    expect(document.getElementById("expense-groups")?.contains(region)).toBe(true);
    const text = region.textContent ?? "";
    expect(text).toContain("Lawful basis: our legitimate interest, and that of the group");
    expect(text).toContain("We do not have your email address or phone number");
    expect(text).toContain("including the right to object");
    expect(text).toContain("under a name that has no account yet, and yours may be one");
    expect(text).toContain(
      "If someone in the group shares it with an AI app, that app can read its costs and payments, and your name if they chose to show names.",
    );
    // Every link to a part of this page has somewhere to go.
    const targets = screen
      .getAllByRole("link")
      .map((a) => a.getAttribute("href") ?? "")
      .filter((href) => href.startsWith("/privacy#"));
    expect(targets).toEqual([
      "/privacy#expense-groups",
      "/privacy#rights",
      "/privacy#complaints",
      "/privacy#complaints",
    ]);
    for (const href of targets) {
      expect(document.getElementById(href.replace("/privacy#", ""))).not.toBeNull();
    }
    expect(sectionText("Your rights")).toContain(
      "the details of people without an account in an expense group",
    );
  });

  it("offers a copy as one file or a spreadsheet, and says what the spreadsheet leaves out", () => {
    renderPage();
    const rights = sectionText("Your rights");
    expect(rights).toContain(
      'You can also choose "Download spreadsheet". It has the same data, apart from your receipt files and any entry too long for one cell. It says where each one was left out. For an expense group, both have your own name, the costs you paid or have a part in and your payments, and no one else\'s name. The list of who changed what is not in it. Ask us.',
    );
    expect(rights).toContain(
      "The download is a JSON file and the spreadsheet is a CSV file. Other software can read both.",
    );
  });

  it("says the number of children is a choice, with no names or ages, and is not a child's data", () => {
    renderPage();
    expect(sectionText("What we hold and why")).toContain(
      "the number of children you get Child Benefit for, if you choose to save it. We never ask for their names or ages",
    );
    expect(sectionText("Other things to know")).toContain(
      "We do not knowingly let a child have an account. The number of children you get Child Benefit for, if you save it, does not name or describe any child.",
    );
  });

  it("says what happens to an address given for news and offers, and how to stop", () => {
    renderPage();
    const what = sectionText("What we hold and why");
    expect(what).toContain(
      "If you ask us to, we email you about new features, releases and offers",
    );
    expect(what).toContain("held on a list at Resend, not in our database");
    expect(what).toContain("We add you only when you confirm.");
    expect(what).toContain(
      "a one-way code made from your address with your record, never the address",
    );
    expect(what).toContain("Lawful basis: your consent. For the one-way code, our legitimate");
    expect(what).toContain("how many confirm emails our website form sends to one email address");
    expect(sectionText("Who we share data with")).toContain(
      "it also holds our list, with your email address and whether you have stopped the emails",
    );
    const howLong = sectionText("How long we keep it");
    for (const promise of [
      "Resend keeps your address, marked as stopped, for 12 months",
      "Without an account, we delete the record of your choice at the same time.",
      "Deleting your account removes the record and your address from the list.",
      "If you ask on our website and do not confirm, you are never added.",
    ]) {
      expect(howLong).toContain(promise);
    }
    const rights = sectionText("Your rights");
    expect(rights).toContain("Turn off news and offers by email in Settings, or use the link");
    expect(rights).toContain(
      "the record of news emails you have stopped, the one-way code for a website sign-up",
    );
  });

  it("mentions AI answers, which users cannot turn on, only in its version history", () => {
    renderPage();
    const changes = screen.getByRole("region", { name: "Changes to this notice" }).textContent;
    const text = screen.getByRole("main").textContent ?? "";
    expect(text.replace(changes ?? "", "")).not.toMatch(/AI answer|AI question/);
  });

  it("says what receipt reading sends Anthropic, what Flump keeps and how to turn it off", () => {
    renderPage();
    const what = sectionText("What we hold and why");
    // apps/backend/src/modules/receipt-reading: the file goes whole, with the kind of expense and
    // nothing else; receipt_reads holds the time, the outcome and the cost.
    for (const fact of [
      'we send the whole receipt to Anthropic, which runs the AI model Claude. We do this only when you press "Fill in from receipt".',
      "This works for photos and other images only. We never send Anthropic a receipt that is a PDF.",
      "What was bought can point to health or other sensitive details.",
      "We do not add your name, your email address or the file's name.",
      "The log does not hold the receipt or anything read from it.",
      "Lawful basis: your consent for sending the receipt to Anthropic. Our legitimate interest in limiting cost and misuse for the log.",
      "Deleting your financial data does not turn it off.",
    ]) {
      expect(what).toContain(fact);
    }
    expect(sectionText("Who we share data with")).toContain(
      "It receives the whole receipt you chose. It does not use it to train its AI models.",
    );
    // receipt_reads: 13 months (retention-policies.ts), kept on a financial reset, deleted on erasure.
    expect(sectionText("How long we keep it")).toContain(
      "The log of receipts read: 13 months, or until you delete your account if that is sooner. Deleting your financial data does not delete it.",
    );
    expect(sectionText("Your rights")).toContain(
      "Turn off receipt reading in Settings and we stop sending receipts.",
    );
  });

  it("gives Anthropic's longer keeping times wherever it says 30 days", () => {
    renderPage();
    const text = screen.getByRole("main").textContent ?? "";
    // Twice, for receipts (Anthropic's retention page, 22 December 2026).
    expect(
      text.split(
        "Anthropic deletes it within 30 days. It can keep it for up to 2 years if its safety checks flag it, or longer if the law requires.",
      ),
    ).toHaveLength(3);
    expect(text.split("Anthropic deletes it within 30 days")).toHaveLength(3);
  });

  it("says what Flump keeps for Flump Plus, that Stripe holds the card, and Stripe's roles", () => {
    renderPage();
    const what = sectionText("What we hold and why");
    // Privacy notice 0.9: billing_customers holds the Stripe customer id; entitlement_grants holds
    // source, plan, provider_ref, status, current_period_end and ended_reason; billing_events holds
    // the event id, type and time with no user id (NON_USER_ENTITIES in user-data-registry.ts).
    expect(what).toContain("We never see or store your full card number.");
    expect(what).toContain("We keep the reference Stripe gives you as its customer.");
    expect(what).toContain("whether it is monthly or annual, and Stripe's reference for it");
    expect(what).toContain("the date it is paid until and why it ended, if it has");
    expect(what).toContain("each message's reference, its type and when it came");
    expect(what).toContain(
      'gives RevenueCat a reference to your Flump account when you choose "See plans" or "Restore purchases", whether or not you buy.',
    );
    expect(what).not.toContain("Flump takes no payments");
    const sharing = sectionText("Who we share data with");
    expect(sharing).toContain(
      "We give Stripe a reference to your Flump account, never your figures.",
    );
    // usePlusPurchase: "See plans" and "Restore purchases" give RevenueCat the Flump user id.
    expect(sharing).toContain(
      "It receives a reference to your Flump account when you choose to see the plans or restore purchases in our phone app, whether or not you buy.",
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
    // AccountDeletionService queues the user id in revenuecat_customer_deletions, and
    // RevenueCatCleanup asks RevenueCat until it answers that the customer is gone.
    expect(kept).toContain(
      "We do not record whether it does. So we ask RevenueCat to delete any record under your account reference, and keep trying until that is done. Until then we keep your account reference so that we can ask.",
    );
    expect(kept).not.toContain("We do not yet delete");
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
