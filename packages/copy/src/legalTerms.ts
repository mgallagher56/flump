import { BUSINESS_DETAILS, FREE_PLAN_LIMITS, formatPrice } from "@flump/business-details";
import { PROJECTION_NOTICE } from "@flump/finance-engine/disclaimers";
import { contactEmail, history, list, p } from "./legalDocument.js";
import type { LegalDocument } from "./legalDocument.js";

const SUBJECT = "Flump terms";

/** Flump Plus prices from the one home of the figures, which Stripe charges too. */
const PRICE = BUSINESS_DETAILS.price.value;
const PRICE_FOR_TWO = BUSINESS_DETAILS.priceForTwo.value;

/**
 * Terms of use (E19 C2). The "guidance, not advice" line is the canonical `PROJECTION_NOTICE`.
 * Regulatory-status wording is the owner's (E7) and is not here. The evidence and the reviewer's
 * verdict are in docs/legal/legal-pages-review.md. Change the wording and the version in
 * `@flump/business-details` together.
 */
export const TERMS_DOCUMENT: LegalDocument = {
  description:
    "The terms for using Flump: what Flump is, what it is not, what Flump Plus costs, and what each of us is responsible for.",
  intro: "The agreement between you and Flump.",
  sections: [
    {
      id: "about",
      title: "About these terms",
      blocks: [
        p(
          `Flump is run by ${BUSINESS_DETAILS.legalName.value} ("we", "us"), of ${BUSINESS_DETAILS.registeredOffice.value}. You can reach us at ${contactEmail(SUBJECT)}.`,
        ),
        p(
          "These terms apply when you create an account or use Flump. If you do not agree to them, please do not use Flump.",
        ),
        p("Flump is for people aged 18 or over who live in the UK."),
      ],
    },
    {
      id: "what-to-expect",
      title: "What you can expect from Flump",
      blocks: [
        list(
          `You can use Flump without paying. Flump Plus is an optional paid plan, set out in the section "Flump Plus".`,
          "Flump may change, have faults or be unavailable at times. We may add, change or remove features.",
        ),
      ],
    },
    {
      id: "guidance",
      title: "Guidance, not advice",
      blocks: [
        p(`**${PROJECTION_NOTICE}**`),
        list(
          "Flump does not know your full circumstances and does not tell you what to do with your money.",
          "Tax figures are estimates for the tax years and nations shown on the page. They are not a tax return and not a calculation from HMRC.",
          "Mortgage, pension, savings and debt figures are estimates from your figures and the assumptions shown. They are not an offer or a decision from a lender or provider.",
          "Before a decision that depends on a figure, check it with the organisation concerned or with a qualified adviser.",
        ),
      ],
    },
    {
      id: "account",
      title: "Your account",
      blocks: [
        list(
          "Your account is for you alone. Keep your sign-in details to yourself.",
          "The figures you enter are yours to get right. Flump works from what you give it.",
          "Tell us if you think someone else has used your account.",
        ),
      ],
    },
    {
      id: "use",
      title: "Using Flump fairly",
      blocks: [
        p("You agree not to:"),
        list(
          "try to get into anyone else's account or data",
          "interfere with Flump, overload it, or get round its limits",
          "copy data out of Flump in bulk with automated tools, other than your own data",
          "enter details about other people that you have no right to share",
          "use Flump to break the law",
        ),
        p(
          "If you find a security problem, please report it as set out on [Security and privacy](/security).",
        ),
      ],
    },
    {
      id: "your-data",
      title: "Your figures stay yours",
      blocks: [
        p(
          "What you enter belongs to you. You give us permission to store and process it only to run Flump for you. The [privacy notice](/privacy) says what we hold and why.",
        ),
      ],
    },
    {
      id: "ai",
      title: "The AI connection",
      blocks: [
        list(
          "The AI connection lets an AI app you choose ask Flump for answers built from your saved figures.",
          "You decide which AI apps to approve and what they can read. Each app is run by another company under its own terms, and we are not responsible for what it does with the answers.",
          "Answers are calculations from your figures. What the AI app says about them is its own, and can be wrong.",
          "An AI app you approve can also propose changes to your figures and records, including deletes. It only proposes them and cannot save anything itself.",
          "Nothing is saved until you tick the changes you want and save them in Flump. Deletes and new business details need you to confirm a warning first.",
          `You are responsible for the changes you save, so check each one first. This does not change what we are responsible for in the section "What we are responsible for".`,
          "You can undo a saved set of changes for 30 days. Anything you have changed since stays as it is. A deleted draft invoice may not come back.",
          "You can remove a connection in Settings at any time.",
        ),
      ],
    },
    {
      id: "household",
      title: "Sharing a household",
      blocks: [
        list(
          "Two people, each with their own Flump account, can share a household. Joining shares none of your figures. Each of you chooses what the other can see. The [privacy notice](/privacy) says what that is.",
          "One of you makes a link in Settings and gives it to the other. It works once, for 48 hours. Whoever opens it first can join, so give it only to the person you mean.",
          "What you enter stays yours. The other person can look at what you share, but cannot change or delete it. The one exception is the household's retirement target, which either of you can set or clear.",
          "Either of you can stop sharing or leave at any time, without giving a reason. We do not tell the other person. If they stop or leave, we do not tell you, and what they shared is no longer in your household.",
          "The household ends when either of you leaves or deletes their account. Your own accounts and figures stay as they are.",
          "What the other person shares is for you to see in Flump. Ask them before you pass it on.",
          "Marking an account or a cost as joint in Flump, or setting your share of it, changes nothing outside Flump. What each of you owns or owes stays as it is with the bank, lender or company.",
          "If you have both added the same account and both share it, it appears twice.",
          "If you use different currencies, Flump converts shared amounts at the day's reference rates, so they are approximate.",
        ),
      ],
    },
    {
      id: "view-only-access",
      title: "View-only access",
      blocks: [
        list(
          "You can let someone look at parts of your finances in Flump, such as your accountant or financial adviser. Each access is for one named person. You choose what they can see and when it ends. The [privacy notice](/privacy) says what we hold.",
          "You choose who to give it to. We do not check who they are or whether they are qualified, and we do not recommend anyone. No one pays us to be recommended or chosen.",
          "Give it only to someone you know and trust. No one from Flump will ever ask you for access.",
          "They need their own Flump account, with the email address you typed. They can look and cannot change anything.",
          "You can stop it at any time in Settings. They then see nothing more in Flump, but we cannot take back what they have already seen or copied.",
          "Giving someone access does not make them your agent with HMRC or let them act for you. That is a separate step, outside Flump.",
          "What they tell you is their own advice, under your agreement with them. We are not part of it.",
          "If someone gives you access, use what you see only to help that person, and keep it private, unless the law requires otherwise. The figures are what they entered and Flump's estimates, so check any figure you rely on.",
          "You must not let anyone else use your account to look at another person's figures. If you both agree that a colleague needs to look, that person can give your colleague access of their own.",
        ),
      ],
    },
    {
      id: "group-expenses",
      title: "Group expenses",
      blocks: [
        list(
          "Group expenses keeps a list of what a group has spent and works out who owes what. It is free to use on every plan.",
          "It is a record only. Flump never holds or moves money. You pay each other yourselves, outside Flump, and marking a payment in Flump does not make one.",
          "The list of who pays whom is one way to settle up. How you settle is between the people in the group, and we are not part of any debt between you.",
          "Everyone in a group who has a Flump account can add, change and delete its costs, and add and delete its payments, and can turn its link on or off. Check a figure that matters to you.",
          "Anyone who has a group's link can see its names, costs and payments while the link is on. With a Flump account they can also join as one of the names, and then change the group. Share the link only with people the group trusts with that.",
          "Add only the names of people who would expect to be there. A first name or nickname is enough. The [privacy notice](/privacy) says what we do with it.",
          "Exchange rates that Flump fills in are the day's reference rates. Your bank or card may have used another, so you can type your own.",
        ),
      ],
    },
    {
      id: "plus",
      title: "Flump Plus",
      blocks: [
        p(
          `Flump is free to use. The free plan lets you issue ${FREE_PLAN_LIMITS.invoicesPerMonth} invoices a calendar month and attach ${FREE_PLAN_LIMITS.receiptsPerTaxYear} receipts a UK tax year.`,
        ),
        list(
          "Flump Plus removes those limits and includes the AI connection.",
          `Prices include VAT if any applies. Monthly is ${formatPrice(PRICE.monthly)} a month and annual is ${formatPrice(PRICE.annual)} a year. Both renew until you cancel.`,
          "You buy Flump Plus on the web through Stripe Checkout. Stripe processes your card details. We never see or store your full card number.",
          "Before you pay, you tick that you want Flump Plus to start at once.",
          "If you pay on the web, we email you a reminder before some payments. On a monthly plan, that is about every six months. On an annual plan, it is twice before each renewal.",
          "You can cancel online at any time in Settings, under Manage subscription. Flump Plus then stays on until the end of the period you have paid for.",
          `You can change your mind within 14 days of your first payment and get a full refund. The section "Flump Plus for two" says what happens if you move to that plan later. To ask, use Send feedback in the menu.`,
          "Each time an annual plan renews, you have a new 14 days to change your mind and get a full refund of that payment.",
          "If you dispute a payment with your card provider and we lose the dispute, Flump Plus ends and any subscription is cancelled.",
          "If we change the price of a subscription, we will tell you at least 30 days before you pay the new price. You can cancel before then.",
          "If the app on your phone sells Flump Plus through the App Store or Google Play, their terms and refund routes apply to what you buy there.",
        ),
      ],
    },
    {
      id: "plus-for-two",
      title: "Flump Plus for two",
      blocks: [
        p(
          `Flump Plus for two is one plan that covers you and one other person. The section "Flump Plus" applies to it too.`,
        ),
        list(
          `It costs ${formatPrice(PRICE_FOR_TWO.monthly)} a month or ${formatPrice(PRICE_FOR_TWO.annual)} a year. It renews until you cancel.`,
          "You are the customer. You pay for both of you, and only you can change or cancel the plan.",
          "The other person has their own Flump account and agrees to these terms themselves. They pay us nothing.",
          "The two accounts share the payment and nothing else. The plan does not let either of you see the other's account or figures, and does not tell either of you who the other is. Sharing a household is separate. You can see whether somebody has joined and on what date.",
          "You make a link in Settings and give it to the other person yourself. It works once and for 7 days. Whoever opens it first can take the place, so give it only to the person you mean.",
          "One other person can have Flump Plus from your plan at a time. You can remove them in Settings. They keep Flump Plus for 14 days after that, or until your plan ends if that is sooner. You can then give the place to somebody else.",
          "The other person can leave at any time. Their Flump Plus from your plan then ends at once. What you pay stays the same.",
          "Flump Plus ends for the other person when it ends for you, including if you get a refund. It also ends for them at once if you delete your account. If you change to a plan for one, the change starts at the end of the time you have paid for, and their Flump Plus ends then.",
          "If you have a plan for one that you bought on the web, you can move to a plan for two. You pay for the change on the day you move. Stripe shows you the exact amount before you confirm.",
          "You can change your mind within 14 days of moving and get a full refund of what you paid to move. You then go back to your plan for one, and Flump Plus from your plan ends for the other person.",
          "If your Flump Plus comes from somebody else's plan, it stops when theirs does: when they stop paying, get a refund, change to a plan for one or delete their account. If they remove you, you keep it for 14 days, and your Settings show the date. You keep your account and what you have saved, and you move to the free plan. You can buy your own Flump Plus at any time.",
        ),
      ],
    },
    {
      id: "client-details",
      title: "Client details you add for invoicing",
      blocks: [
        p(
          `If you add details about your clients, you are responsible for having a lawful reason to store them. For those details you are the "controller" and we are your "processor". This covers client names, email addresses and postal addresses, for as long as you keep them in Flump. We agree to:`,
        ),
        list(
          "use them only to provide invoicing and work logs to you, as these terms and your actions in Flump instruct",
          "act only on your instructions, unless the law requires otherwise, and tell you first where the law allows",
          "tell you if we think an instruction breaks data protection law",
          "keep them confidential and protect them with security measures suited to the risk",
          "use only the providers named in the [privacy notice](/privacy), on terms that protect the details, and update that list before a new provider starts",
          "stay responsible to you for what those providers do with the details",
          "send them outside the UK only with the safeguards described in the privacy notice",
          "help you answer a client who uses their data protection rights",
          "help you with security, breach reports and risk assessments that the law asks of you",
          "tell you without undue delay if a security incident affects them",
          "delete them when you delete a draft invoice or an entry, your financial data or your account",
          "let you download the details at any time, and answer reasonable checks you ask for",
        ),
        p(
          "If you object to a new provider, you can delete the details or your account before it starts.",
        ),
      ],
    },
    {
      id: "responsibility",
      title: "What we are responsible for",
      blocks: [
        p("We will provide Flump with reasonable care and skill."),
        p(
          "**Nothing in these terms limits what we are responsible for if our negligence causes death or personal injury. The same goes for fraud, and for anything else the law does not let us limit. Nothing in these terms affects your legal rights as a consumer.**",
        ),
        list(
          "Flump may damage your device or your other digital content because we did not use reasonable care and skill. If so, we will repair the damage or pay you compensation.",
          "If we break these terms, we are responsible for loss you suffer that is a foreseeable result. Loss is foreseeable if it was clear it would happen, or if we both knew it might.",
          "We are not responsible for loss that was not foreseeable.",
          "We are not responsible for loss caused by events outside our reasonable control, or by your breaking these terms.",
          "If you use Flump for a business, such as invoicing, we are not responsible for lost profit, lost business or business interruption.",
        ),
        p(
          `Flump's figures are estimates and can be wrong, for example when a figure you entered is out of date or a tax rule has changed. This is why the section "Guidance, not advice" asks you to check a figure before a decision that depends on it.`,
        ),
      ],
    },
    {
      id: "ending",
      title: "Ending your account",
      blocks: [
        list(
          `**You can leave at any time.** Delete your account in Settings, under "Data and export". You can download your data first.`,
          "If you have Flump Plus, deleting your account ends it. We cancel a subscription bought on the web straight away. You cancel one bought in our phone app in the store.",
          "If you pay for Flump Plus for two, deleting your account ends Flump Plus from your plan for the other person at once. It does not delete their account or anything in it.",
          `**We can end or pause your account at once** for a serious reason. That means you have broken the section "Using Flump fairly", or your account puts Flump or other people at risk. We will tell you why, unless the law stops us.`,
          "**For any other reason,** including closing Flump, we will email you at least 30 days before, so that you can download your data.",
          "If we end your account for any other reason, or Flump closes, while you have Flump Plus, we cancel any subscription. If you paid for a year, we refund the part of that year you have not used. A monthly plan runs to the end of the month you paid for.",
        ),
        p(
          "The [privacy notice](/privacy#how-long) says what happens to your data when an account ends.",
        ),
      ],
    },
    {
      id: "changes",
      title: "Changes to these terms",
      blocks: [
        p("We may change these terms for one of these reasons:"),
        list(
          "the law or a regulator's guidance changes",
          "we add, change or remove a feature",
          "we need to fix a security problem or stop misuse",
          "we can make the wording clearer or fix a mistake",
        ),
        p(
          "We will put the new version on this page, with its date, at least 14 days before it applies. We will also email you about any change that is more than a wording fix. A change needed urgently for legal or security reasons may apply sooner. If you do not agree with a change, you can delete your account before it applies.",
        ),
        history(
          "Version 0.14, 26 December 2026, applying from 12 January 2027: adds the reminders we email before some Flump Plus payments. Adds a new 14 days to change your mind, with a full refund, each time an annual plan renews.",
          'Version 0.13, 26 December 2026, applying from 12 January 2027: removes the lines that said Flump is in a test phase, and the word "preview" from the AI connection and Group expenses. If we close Flump, we will email you at least 30 days before.',
          "Version 0.12, 25 December 2026, applying from 12 January 2027: adds view-only access, where you can let someone such as your accountant look at parts of your finances for a set time, and stop it whenever you like.",
          "Version 0.11, 24 December 2026, applying from 12 January 2027: adds sharing a household with one other person, where each of you chooses what the other can see and either of you can leave at any time.",
          "Version 0.10, 24 December 2026, applying from 12 January 2027: adds that any AI app you approve can propose changes. There is no separate switch for it any more. Nothing is saved until you save it in Flump.",
          "Version 0.9, 24 December 2026, applying from 12 January 2027: removes AI answers, which Flump does not offer. Version 0.4 had added them.",
          "Version 0.8, 23 December 2026, applying from 12 January 2027: removes the line that said you need an invite to create an account.",
          "Version 0.7, 23 December 2026, applying from 12 January 2027: adds Flump Plus for two, one plan that covers you and one other person, each with your own account. The two accounts share the payment and nothing else.",
          "Version 0.6, 23 December 2026, applying from 12 January 2027: adds Group expenses, a record of what a group spends, which is free to use on every plan. Flump never holds or moves the money.",
          "Version 0.5, 22 December 2026, applying from 12 January 2027: names the company that runs Flump, Flump Tech Ltd, and its address. Removes the lifetime option from Flump Plus, which is now monthly or annual only.",
          "Version 0.4, 21 December 2026, applying from 5 January 2027: adds AI answers, which are general ideas and not advice, and how many questions each plan includes.",
          "Version 0.3, 20 December 2026, applying from 3 January 2027: adds Flump Plus, the paid plan. The free plan now has limits on invoices and receipts, and the AI connection becomes part of Flump Plus. Removes the line that Flump takes no payment details.",
          "Version 0.2, 11 December 2026, applying from 25 December 2026: the AI connection can propose changes, and you are responsible for those you save.",
          "Version 0.1, 25 November 2026: first version, for the test phase.",
        ),
      ],
    },
    {
      id: "disputes",
      title: "Complaints and disputes",
      blocks: [
        p(
          `If something has gone wrong, email ${contactEmail("Complaint")} and we will try to put it right.`,
        ),
        p(
          "These terms are governed by the law of England and Wales. You can bring a claim in the courts of the part of the UK where you live: England and Wales, Scotland or Northern Ireland.",
        ),
        p(
          "If a court finds part of these terms cannot be enforced, the rest still applies. If we do not enforce a term straight away, we can still do so later.",
        ),
      ],
    },
  ],
};
