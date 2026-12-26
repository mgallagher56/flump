import { BUSINESS_DETAILS } from "@flump/business-details";
import { LEGAL_PAGES, pageIn } from "@flump/business-details/legal-pages";
import { PROJECTION_NOTICE } from "@flump/finance-engine";
import { expectPageRules } from "@repo/ui/testing";
import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vite-plus/test";
import { TermsPage } from "./TermsPage";

const renderPage = () =>
  render(
    <MemoryRouter>
      <TermsPage />
    </MemoryRouter>,
  );

const sectionText = (name: string) => screen.getByRole("region", { name }).textContent ?? "";

describe("TermsPage", () => {
  it("has every section of the terms, in order", () => {
    renderPage();
    const main = screen.getByRole("main");
    expect(screen.getByRole("heading", { level: 1, name: "Terms of use" })).toBeDefined();
    expect(
      within(main)
        .getAllByRole("heading", { level: 2 })
        .map((h) => h.textContent),
    ).toEqual([
      "About these terms",
      "What you can expect from Flump",
      "Guidance, not advice",
      "Your account",
      "Using Flump fairly",
      "Your figures stay yours",
      "The AI connection",
      "Sharing a household",
      "View-only access",
      "Group expenses",
      "Flump Plus",
      "Flump Plus for two",
      "Client details you add for invoicing",
      "What we are responsible for",
      "Ending your account",
      "Changes to these terms",
      "Complaints and disputes",
      "Related pages",
    ]);
    expectPageRules(main, { projectionNotices: 0 });
  });

  it("names who runs Flump from the business details", () => {
    renderPage();
    const about = sectionText("About these terms");
    expect(about).toContain(BUSINESS_DETAILS.legalName.value);
    expect(about).toContain(BUSINESS_DETAILS.registeredOffice.value);
    expect(about).toContain("aged 18 or over who live in the UK");
  });

  it("carries the canonical guidance notice word for word", () => {
    renderPage();
    const guidance = screen.getByRole("region", { name: "Guidance, not advice" });
    expect(guidance.querySelector("strong")?.textContent).toBe(PROJECTION_NOTICE);
  });

  it("says Group expenses is free, a record only, and seen by the group and its link", () => {
    renderPage();
    const group = sectionText("Group expenses");
    expect(group).toContain("It is free to use on every plan.");
    expect(group).toContain("Flump never holds or moves money.");
    expect(group).toContain("add, change and delete its costs, and add and delete its payments");
    expect(group).toContain("With a Flump account they can also join as one of the names");
    expect(group).toContain("Anyone who has a group's link can see its names, costs and payments");
  });

  it("says who pays for Flump Plus for two, what the accounts share, and when it stops for the other person", () => {
    renderPage();
    const forTwo = sectionText("Flump Plus for two");
    expect(forTwo).toContain(
      "It costs £7.49 a month or £64.99 a year. It renews until you cancel.",
    );
    expect(forTwo).toContain("The two accounts share the payment and nothing else.");
    expect(forTwo).toContain("They keep Flump Plus for 14 days after that");
    expect(forTwo).toContain(
      "You can change your mind within 14 days of moving and get a full refund of what you paid to move.",
    );
    expect(sectionText("Flump Plus")).toContain(
      'The section "Flump Plus for two" says what happens if you move to that plan later.',
    );
    expect(sectionText("Ending your account")).toContain(
      "It does not delete their account or anything in it.",
    );
  });

  it('drops the no-payment promise, the invite and "test phase", and keeps faults', () => {
    renderPage();
    const whatToExpect = sectionText("What you can expect from Flump");
    // Terms 0.3: Flump Plus is paid, so the 0.2 promises about not charging went.
    expect(whatToExpect).not.toContain("we take no payment details");
    expect(whatToExpect).not.toContain("If we start charging");
    expect(whatToExpect).not.toContain("invite");
    expect(whatToExpect).toContain("Flump may change, have faults or be unavailable at times.");
    expect(whatToExpect).toContain("Flump Plus is an optional paid plan");
    expect(sectionText("Ending your account")).toContain(
      "For any other reason, including closing Flump, we will email you at least 30 days before",
    );
    // Terms 0.13: only the version list still says it, as a record of what was true then.
    const main = screen.getByRole("main");
    const changes = within(main).getByRole("region", { name: "Changes to these terms" });
    expect(main.textContent.replace(changes.textContent, "")).not.toMatch(/test phase|preview/i);
  });

  it("states the Flump Plus prices, limits and terms the owner set", () => {
    renderPage();
    const plus = sectionText("Flump Plus");
    // Figures written out by hand from the owner's decision (11 December 2026), not read from
    // BUSINESS_DETAILS, so a changed figure there fails here until the terms are changed too.
    expect(plus).toContain("The free plan lets you issue 3 invoices a calendar month");
    expect(plus).toContain("attach 20 receipts a UK tax year");
    expect(plus).toContain("Flump Plus removes those limits and includes the AI connection.");
    expect(plus).toContain("Prices include VAT if any applies.");
    expect(plus).toContain("Monthly is £4.99 a month and annual is £44.99 a year.");
    expect(plus).toContain("Both renew until you cancel.");
    // No lifetime option (owner, 22 December 2026).
    expect(plus).not.toMatch(/lifetime/i);
    expect(plus).toContain("We never see or store your full card number.");
    expect(plus).toContain("you tick that you want Flump Plus to start at once");
    expect(plus).toContain("in Settings, under Manage subscription");
    expect(plus).toContain("stays on until the end of the period you have paid for");
    expect(plus).toContain("within 14 days of your first payment and get a full refund.");
    expect(plus).toContain("use Send feedback in the menu");
    expect(plus).toContain(
      "we lose the dispute, Flump Plus ends and any subscription is cancelled.",
    );
    expect(plus).toContain("at least 30 days before you pay the new price");
    expect(plus).toContain("If the app on your phone sells Flump Plus");
    // Bank connections are not promised (owner, 20 December 2026).
    expect(plus).not.toMatch(/bank/i);
  });

  it("says deleting the account ends Flump Plus, as the Stripe clean-up does", () => {
    renderPage();
    expect(sectionText("Ending your account")).toContain(
      "deleting your account ends it. We cancel a subscription bought on the web straight away. You cancel one bought in our phone app in the store.",
    );
  });

  it("dates versions 0.14, 0.13, 0.12, 0.11, 0.10, 0.9, 0.8, 0.7, 0.6 and 0.5 from 12 January 2027 and 0.4 from 5 January, each at least 14 days after it was written", () => {
    renderPage();
    const changes = screen.getByRole("region", { name: "Changes to these terms" });
    const [
      plusEmails,
      noTestPhase,
      viewOnly,
      household,
      approvedApps,
      noAnswers,
      noInvite,
      forTwo,
      groups,
      latest,
      newest,
      previous,
    ] = within(changes).getAllByRole("listitem").slice(-14);
    expect(plusEmails?.textContent).toBe(
      "Version 0.14, 26 December 2026, applying from 12 January 2027: adds the reminders we email before some Flump Plus payments. Adds a new 14 days to change your mind, with a full refund, each time an annual plan renews.",
    );
    expect(noTestPhase?.textContent).toBe(
      'Version 0.13, 26 December 2026, applying from 12 January 2027: removes the lines that said Flump is in a test phase, and the word "preview" from the AI connection and Group expenses. If we close Flump, we will email you at least 30 days before.',
    );
    expect(viewOnly?.textContent).toBe(
      "Version 0.12, 25 December 2026, applying from 12 January 2027: adds view-only access, where you can let someone such as your accountant look at parts of your finances for a set time, and stop it whenever you like.",
    );
    expect(household?.textContent).toBe(
      "Version 0.11, 24 December 2026, applying from 12 January 2027: adds sharing a household with one other person, where each of you chooses what the other can see and either of you can leave at any time.",
    );
    expect(approvedApps?.textContent).toBe(
      "Version 0.10, 24 December 2026, applying from 12 January 2027: adds that any AI app you approve can propose changes. There is no separate switch for it any more. Nothing is saved until you save it in Flump.",
    );
    expect(noAnswers?.textContent).toBe(
      "Version 0.9, 24 December 2026, applying from 12 January 2027: removes AI answers, which Flump does not offer. Version 0.4 had added them.",
    );
    expect(noInvite?.textContent).toBe(
      "Version 0.8, 23 December 2026, applying from 12 January 2027: removes the line that said you need an invite to create an account.",
    );
    expect(forTwo?.textContent).toBe(
      "Version 0.7, 23 December 2026, applying from 12 January 2027: adds Flump Plus for two, one plan that covers you and one other person, each with your own account. The two accounts share the payment and nothing else.",
    );
    expect(groups?.textContent).toBe(
      "Version 0.6, 23 December 2026, applying from 12 January 2027: adds Group expenses, a record of what a group spends, which is free to use on every plan. Flump never holds or moves the money.",
    );
    expect(latest?.textContent).toBe(
      "Version 0.5, 22 December 2026, applying from 12 January 2027: names the company that runs Flump, Flump Tech Ltd, and its address. Removes the lifetime option from Flump Plus, which is now monthly or annual only.",
    );
    expect(newest?.textContent).toBe(
      "Version 0.4, 21 December 2026, applying from 5 January 2027: adds AI answers, which are general ideas and not advice, and how many questions each plan includes.",
    );
    expect(previous?.textContent).toMatch(
      /^Version 0\.3, 20 December 2026, applying from 3 January 2027: adds Flump Plus/,
    );
    // 25 December 2026 + 14 days = 8 January 2027, the earliest for 0.12; it applies with 0.5.
    // 24 December 2026 + 14 days = 7 January 2027, the earliest for 0.9 to 0.11; they apply with 0.5.
    // 23 December 2026 + 14 days = 6 January 2027, the earliest for 0.6 to 0.8; they apply with 0.5.
    // 22 December 2026 + 14 days = 5 January 2027, the earliest for 0.5; 12 January leaves a week to release it.
    // 21 December 2026 + 14 days = 4 January 2027, the earliest; the owner chose 5 January.
    // 20 December 2026 + 14 days = 3 January 2027 for 0.3.
    expect(pageIn(LEGAL_PAGES, "terms").history.slice(0, 12)).toEqual([
      { version: "0.14", updated: "26 December 2026", effectiveFrom: "2027-01-12" },
      { version: "0.13", updated: "26 December 2026", effectiveFrom: "2027-01-12" },
      { version: "0.12", updated: "25 December 2026", effectiveFrom: "2027-01-12" },
      { version: "0.11", updated: "24 December 2026", effectiveFrom: "2027-01-12" },
      { version: "0.10", updated: "24 December 2026", effectiveFrom: "2027-01-12" },
      { version: "0.9", updated: "24 December 2026", effectiveFrom: "2027-01-12" },
      { version: "0.8", updated: "23 December 2026", effectiveFrom: "2027-01-12" },
      { version: "0.7", updated: "23 December 2026", effectiveFrom: "2027-01-12" },
      { version: "0.6", updated: "23 December 2026", effectiveFrom: "2027-01-12" },
      { version: "0.5", updated: "22 December 2026", effectiveFrom: "2027-01-12" },
      { version: "0.4", updated: "21 December 2026", effectiveFrom: "2027-01-05" },
      { version: "0.3", updated: "20 December 2026", effectiveFrom: "2027-01-03" },
    ]);
  });

  it("sets out view-only access as the owner approved it", () => {
    renderPage();
    const access = screen.getByRole("region", { name: "View-only access" });
    expect(
      within(access)
        .getAllByRole("listitem")
        .map((line) => line.textContent),
    ).toEqual([
      "You can let someone look at parts of your finances in Flump, such as your accountant or financial adviser. Each access is for one named person. You choose what they can see and when it ends. The privacy notice says what we hold.",
      "You choose who to give it to. We do not check who they are or whether they are qualified, and we do not recommend anyone. No one pays us to be recommended or chosen.",
      "Give it only to someone you know and trust. No one from Flump will ever ask you for access.",
      "They need their own Flump account, with the email address you typed. They can look and cannot change anything.",
      "You can stop it at any time in Settings. They then see nothing more in Flump, but we cannot take back what they have already seen or copied.",
      "Giving someone access does not make them your agent with HMRC or let them act for you. That is a separate step, outside Flump.",
      "What they tell you is their own advice, under your agreement with them. We are not part of it.",
      "If someone gives you access, use what you see only to help that person, and keep it private, unless the law requires otherwise. The figures are what they entered and Flump's estimates, so check any figure you rely on.",
      "You must not let anyone else use your account to look at another person's figures. If you both agree that a colleague needs to look, that person can give your colleague access of their own.",
    ]);
  });

  it("mentions AI answers, which users cannot turn on, only in its version history", () => {
    renderPage();
    const text = screen.getByRole("main").textContent ?? "";
    // 0.9 removes them ("AI answers") and 0.4 added them.
    expect(text.split("AI answers")).toHaveLength(3);
  });

  it("keeps the responsibility that the law does not let a trader limit", () => {
    renderPage();
    const responsibility = screen.getByRole("region", { name: "What we are responsible for" });
    expect(responsibility.textContent).toContain(
      "We will provide Flump with reasonable care and skill.",
    );
    expect(responsibility.querySelector("p > strong")?.textContent).toBe(
      "Nothing in these terms limits what we are responsible for if our negligence causes death or personal injury. The same goes for fraud, and for anything else the law does not let us limit. Nothing in these terms affects your legal rights as a consumer.",
    );
    expect(responsibility.textContent).toContain(
      "we will repair the damage or pay you compensation",
    );
  });

  it("sets out the processor terms for client details at the anchor the privacy notice links", () => {
    const { container } = renderPage();
    const clients = container.querySelector("#client-details");
    expect(clients?.textContent).toContain('you are the "controller" and we are your "processor"');
    expect(clients?.querySelectorAll("li")).toHaveLength(12);
    expect(clients?.textContent).toContain("stay responsible to you for what those providers do");
    expect(clients?.textContent).toContain(
      "tell you if we think an instruction breaks data protection law",
    );
  });

  it("says an AI connection only proposes changes and the user is responsible for those they save", () => {
    renderPage();
    const ai = sectionText("The AI connection");
    expect(ai).not.toContain("send figures for you to import");
    expect(ai).toContain("It only proposes them and cannot save anything itself.");
    expect(ai).toContain(
      "Nothing is saved until you tick the changes you want and save them in Flump. Deletes and new business details need you to confirm a warning first.",
    );
    expect(ai).toContain(
      'You are responsible for the changes you save, so check each one first. This does not change what we are responsible for in the section "What we are responsible for".',
    );
    expect(ai).toContain("You can undo a saved set of changes for 30 days.");
  });

  it("gives notice periods for ending an account and changing the terms", () => {
    renderPage();
    expect(sectionText("Ending your account")).toContain("at least 30 days before");
    expect(sectionText("Changes to these terms")).toContain("at least 14 days before it applies");
  });

  it("refunds only the unused part of an annual payment if Flump ends an account without fault or closes (owner, 20 December 2026)", () => {
    renderPage();
    const ending = sectionText("Ending your account");
    expect(ending).toContain(
      "If you paid for a year, we refund the part of that year you have not used.",
    );
    expect(ending).toContain("A monthly plan runs to the end of the month you paid for.");
    expect(ending).not.toMatch(/lifetime/i);
  });

  it("leaves a consumer free to use the courts where they live", () => {
    renderPage();
    expect(sectionText("Complaints and disputes")).toContain(
      "England and Wales, Scotland or Northern Ireland",
    );
  });
});
