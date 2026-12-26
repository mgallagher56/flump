import { describe, expect, it } from "vite-plus/test";
import { legalChangeSummary } from "./legalChangeSummaries.js";
import { legalPage } from "./legalPages.js";

describe("legalChangeSummary", () => {
  it("returns the summary of a version that has one", () => {
    expect(legalChangeSummary("terms", "0.2")).toBe(
      "The AI connection can propose changes, and you are responsible for those you save.",
    );
    expect(legalChangeSummary("terms", "0.3")).toMatch(/^Adds Flump Plus, the paid plan\. /);
    expect(legalChangeSummary("privacy", "0.9")).toMatch(
      /^Adds Flump Plus payments through Stripe/,
    );
    expect(legalChangeSummary("terms", "0.4")).toBe(
      "Adds AI answers, which are general ideas and not advice, and how many questions each plan includes.",
    );
    expect(legalChangeSummary("privacy", "0.17")).toBe(
      "Removes AI answers, which Flump does not offer. Version 0.10 had added them. Anthropic now only reads receipts, if you turn that on.",
    );
    expect(legalChangeSummary("terms", "0.9")).toBe(
      "Removes AI answers, which Flump does not offer. Version 0.4 had added them.",
    );
    expect(legalChangeSummary("privacy", "0.22")).toBe(
      "Adds view-only access: what we hold when you let someone look at your figures, what they can see, how to stop it, how long we keep it, and a section for the person given access.",
    );
    expect(legalChangeSummary("terms", "0.12")).toBe(
      "Adds view-only access, where you can let someone such as your accountant look at parts of your finances for a set time, and stop it whenever you like.",
    );
    expect(legalChangeSummary("privacy", "0.21")).toBe(
      "Our phone app can now also give RevenueCat your account reference from the screens for setting up with an AI app, not only from Settings. It still does so only when you choose to see the plans or restore purchases.",
    );
    expect(legalChangeSummary("privacy", "0.20")).toBe(
      "Adds sharing a household with one other person: what we hold, what each of you can see, how to stop, how long we keep it and what a copy of your data leaves out.",
    );
    expect(legalChangeSummary("terms", "0.11")).toBe(
      "Adds sharing a household with one other person, where each of you chooses what the other can see and either of you can leave at any time.",
    );
    expect(legalChangeSummary("privacy", "0.19")).toBe(
      "Adds past pay. When your pay changes, we keep the amount you had before and the month the new amount began. We do this so that you can see your pay over time. We keep these from the day this version is published. You can add, correct or remove past amounts.",
    );
    expect(legalChangeSummary("privacy", "0.18")).toBe(
      "Adds that any AI app you approve can propose changes, with no separate switch for it, and that we delete the record of an AI app 90 days after you disconnect it. Adds our registration number with the ICO, the UK's data protection regulator.",
    );
    expect(legalChangeSummary("terms", "0.10")).toBe(
      "Adds that any AI app you approve can propose changes. There is no separate switch for it any more. Nothing is saved until you save it in Flump.",
    );
    expect(legalChangeSummary("privacy", "0.16")).toBe(
      "Adds changing the email address you sign in with, and the email we send to the old address when you do. Adds Flump's own sign-in page: what we give WorkOS, the check by Cloudflare, the counts of sign-in tries and the pass your browser or phone keeps. This page can be in use from the day this version is published. Removes the part about invites, which Flump no longer uses.",
    );
    expect(legalChangeSummary("privacy", "0.15")).toBe(
      "Adds Flump Plus for two: what we keep when one person pays for another, what each of you can see, and how long we keep it.",
    );
    expect(legalChangeSummary("terms", "0.8")).toBe(
      "Removes the line that said you need an invite to create an account.",
    );
    expect(legalChangeSummary("terms", "0.7")).toBe(
      "Adds Flump Plus for two, one plan that covers you and one other person, each with your own account. The two accounts share the payment and nothing else.",
    );
    expect(legalChangeSummary("privacy", "0.14")).toBe(
      "Adds Group expenses: what we hold about a group, who can see it, how long we keep it, and what someone can do if they were added to a group. Receipt reading now takes photos and other images only, so a PDF is never sent to Anthropic. Removes the line that said we did not know where Anthropic counts a PDF's length.",
    );
    expect(legalChangeSummary("terms", "0.6")).toBe(
      "Adds Group expenses, a record of what a group spends, which is free to use on every plan. Flump never holds or moves the money.",
    );
    expect(legalChangeSummary("privacy", "0.13")).toBe(
      "Adds the number of children you get Child Benefit for, which you can choose to save. We never ask for names or ages. Adds news and offers by email, which we send only if you ask. Adds receipt reading, which sends a receipt to Anthropic only if you turn it on and ask. Adds that you can also download your data as a spreadsheet.",
    );
    expect(legalChangeSummary("privacy", "0.12")).toBe(
      "Names the company that runs Flump, Flump Tech Ltd, and its address. Our phone app gives RevenueCat your account reference only when you choose to see the plans or restore purchases, no longer when you open Security in Settings. This replaces version 0.11's line about prices. No longer mentions a lifetime plan, because Flump Plus is now monthly or annual only.",
    );
    expect(legalChangeSummary("privacy", "0.11")).toBe(
      "Adds counting visits to our website, the Flump app and our phone app with our own tool, which sets no cookie and keeps no internet address, and how to turn it off. Says our phone app gives RevenueCat your account reference when it asks for the prices of Flump Plus to show you. Says we ask RevenueCat to delete its record when you delete your account.",
    );
    expect(legalChangeSummary("terms", "0.5")).toBe(
      "Names the company that runs Flump, Flump Tech Ltd, and its address. Removes the lifetime option from Flump Plus, which is now monthly or annual only.",
    );
    expect(legalChangeSummary("privacy", "0.10")).toBe(
      "Adds AI answers, what we send Anthropic to write them, and how long we keep answers and the log of AI questions. Adds Anthropic. Corrects where our servers and database are: the EU (the Netherlands), not the United States.",
    );
  });

  it("returns undefined for a version with no summary, an unknown version or another page", () => {
    expect(legalChangeSummary("terms", "0.1")).toBeUndefined();
    expect(legalChangeSummary("privacy", "0.8")).toBeUndefined();
    // "0.1" is not "0.10": no prefix or numeric match.
    expect(legalChangeSummary("privacy", "0.1")).toBeUndefined();
    expect(legalChangeSummary("terms", "9.9")).toBeUndefined();
    expect(legalChangeSummary("cookies", "0.4")).toBeUndefined();
    // Not a version: an inherited object key must not count as one.
    expect(legalChangeSummary("terms", "toString")).toBeUndefined();
  });

  it("summarises exactly the terms and privacy versions that changed more than wording", () => {
    for (const page of ["terms", "privacy"] as const) {
      const versions = legalPage(page).history.map((v) => v.version);
      const summarised = versions.filter((v) => legalChangeSummary(page, v) !== undefined);
      // terms 0.2 to 0.14; privacy 0.9 to 0.26 (counted by hand from the table).
      expect(summarised).toEqual(
        page === "terms"
          ? [
              "0.14",
              "0.13",
              "0.12",
              "0.11",
              "0.10",
              "0.9",
              "0.8",
              "0.7",
              "0.6",
              "0.5",
              "0.4",
              "0.3",
              "0.2",
            ]
          : [
              "0.26",
              "0.25",
              "0.24",
              "0.23",
              "0.22",
              "0.21",
              "0.20",
              "0.19",
              "0.18",
              "0.17",
              "0.16",
              "0.15",
              "0.14",
              "0.13",
              "0.12",
              "0.11",
              "0.10",
              "0.9",
            ],
      );
    }
  });
});
