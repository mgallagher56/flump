import type { LegalPageKey } from "./index.js";

/**
 * The change in one line for each terms or privacy version whose change is more than a wording
 * fix, as the page's own version list words it (without the version and dates). The legal change
 * notice email quotes it, so add one here whenever a version is added to a page's `history` in
 * `LEGAL_PAGES`. A separate entry point, not part of `LEGAL_PAGES`, because the marketing site's
 * legal pages load `LEGAL_PAGES` and have no use for these lines (page weight).
 */
const SUMMARIES: Partial<Record<LegalPageKey, Readonly<Record<string, string>>>> = {
  privacy: {
    "0.26":
      "Says that an AI app you connect can read your past pay, or the expense groups you are in, if you share them with it. It gets other people's names only if you also turn on Show names and details.",
    "0.25":
      "Adds the emails we send about a Flump Plus plan you pay for on the web, and the record we keep of them.",
    "0.24":
      "Adds the advert that brought you. If you come from one of our adverts and create an account, we save the advert's name with it, unless you reject that when we ask. You can remove it in Settings.",
    "0.23":
      'Removes the line that said Flump is in a test phase, and the word "preview" from three headings. What we hold and how we use it stay the same.',
    "0.22":
      "Adds view-only access: what we hold when you let someone look at your figures, what they can see, how to stop it, how long we keep it, and a section for the person given access.",
    "0.21":
      "Our phone app can now also give RevenueCat your account reference from the screens for setting up with an AI app, not only from Settings. It still does so only when you choose to see the plans or restore purchases.",
    "0.20":
      "Adds sharing a household with one other person: what we hold, what each of you can see, how to stop, how long we keep it and what a copy of your data leaves out.",
    "0.19":
      "Adds past pay. When your pay changes, we keep the amount you had before and the month the new amount began. We do this so that you can see your pay over time. We keep these from the day this version is published. You can add, correct or remove past amounts.",
    "0.18":
      "Adds that any AI app you approve can propose changes, with no separate switch for it, and that we delete the record of an AI app 90 days after you disconnect it. Adds our registration number with the ICO, the UK's data protection regulator.",
    "0.17":
      "Removes AI answers, which Flump does not offer. Version 0.10 had added them. Anthropic now only reads receipts, if you turn that on.",
    "0.16":
      "Adds changing the email address you sign in with, and the email we send to the old address when you do. Adds Flump's own sign-in page: what we give WorkOS, the check by Cloudflare, the counts of sign-in tries and the pass your browser or phone keeps. This page can be in use from the day this version is published. Removes the part about invites, which Flump no longer uses.",
    "0.15":
      "Adds Flump Plus for two: what we keep when one person pays for another, what each of you can see, and how long we keep it.",
    "0.14":
      "Adds Group expenses: what we hold about a group, who can see it, how long we keep it, and what someone can do if they were added to a group. Receipt reading now takes photos and other images only, so a PDF is never sent to Anthropic. Removes the line that said we did not know where Anthropic counts a PDF's length.",
    "0.13":
      "Adds the number of children you get Child Benefit for, which you can choose to save. We never ask for names or ages. Adds news and offers by email, which we send only if you ask. Adds receipt reading, which sends a receipt to Anthropic only if you turn it on and ask. Adds that you can also download your data as a spreadsheet.",
    "0.12":
      "Names the company that runs Flump, Flump Tech Ltd, and its address. Our phone app gives RevenueCat your account reference only when you choose to see the plans or restore purchases, no longer when you open Security in Settings. This replaces version 0.11's line about prices. No longer mentions a lifetime plan, because Flump Plus is now monthly or annual only.",
    "0.11":
      "Adds counting visits to our website, the Flump app and our phone app with our own tool, which sets no cookie and keeps no internet address, and how to turn it off. Says our phone app gives RevenueCat your account reference when it asks for the prices of Flump Plus to show you. Says we ask RevenueCat to delete its record when you delete your account.",
    "0.10":
      "Adds AI answers, what we send Anthropic to write them, and how long we keep answers and the log of AI questions. Adds Anthropic. Corrects where our servers and database are: the EU (the Netherlands), not the United States.",
    "0.9":
      "Adds Flump Plus payments through Stripe and our phone app, what we keep about your plan and how long we keep it. Adds Resend and RevenueCat, and the emails we send about changes to our terms or this notice.",
  },
  terms: {
    "0.14":
      "Adds the reminders we email before some Flump Plus payments. Adds a new 14 days to change your mind, with a full refund, each time an annual plan renews.",
    "0.13":
      'Removes the lines that said Flump is in a test phase, and the word "preview" from the AI connection and Group expenses. If we close Flump, we will email you at least 30 days before.',
    "0.12":
      "Adds view-only access, where you can let someone such as your accountant look at parts of your finances for a set time, and stop it whenever you like.",
    "0.11":
      "Adds sharing a household with one other person, where each of you chooses what the other can see and either of you can leave at any time.",
    "0.10":
      "Adds that any AI app you approve can propose changes. There is no separate switch for it any more. Nothing is saved until you save it in Flump.",
    "0.9": "Removes AI answers, which Flump does not offer. Version 0.4 had added them.",
    "0.8": "Removes the line that said you need an invite to create an account.",
    "0.7":
      "Adds Flump Plus for two, one plan that covers you and one other person, each with your own account. The two accounts share the payment and nothing else.",
    "0.6":
      "Adds Group expenses, a record of what a group spends, which is free to use on every plan. Flump never holds or moves the money.",
    "0.5":
      "Names the company that runs Flump, Flump Tech Ltd, and its address. Removes the lifetime option from Flump Plus, which is now monthly or annual only.",
    "0.4":
      "Adds AI answers, which are general ideas and not advice, and how many questions each plan includes.",
    "0.3":
      "Adds Flump Plus, the paid plan. The free plan now has limits on invoices and receipts, and the AI connection becomes part of Flump Plus. Removes the line that Flump takes no payment details.",
    "0.2": "The AI connection can propose changes, and you are responsible for those you save.",
  },
};

/** The one-line change summary of a legal page version, or undefined when it has none. */
export function legalChangeSummary(page: LegalPageKey, version: string): string | undefined {
  const forPage = SUMMARIES[page];
  return forPage !== undefined && Object.hasOwn(forPage, version) ? forPage[version] : undefined;
}
