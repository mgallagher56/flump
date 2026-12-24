import { BUSINESS_DETAILS, formatPrice } from "@flump/business-details";
import { contactEmail, heading, history, list, p } from "./legalDocument.js";
import type { LegalDocument } from "./legalDocument.js";

const SUBJECT = "Privacy request";

/**
 * Privacy notice (E19 C1). Every statement here was checked against the code and the hosting
 * settings on the notice's version date; the evidence and the reviewer's verdict are in
 * docs/legal/legal-pages-review.md. Change the wording and the version in
 * `@flump/business-details` together.
 */
export const PRIVACY_DOCUMENT: LegalDocument = {
  description:
    "What personal data Flump holds, why, where it is kept, how long for, and how to get a copy or delete it.",
  intro:
    "What Flump holds about you, why, where it is kept and for how long, and what you can do about it.",
  sections: [
    {
      id: "who",
      title: "Who is responsible for your data",
      blocks: [
        p(
          `Flump is run by ${BUSINESS_DETAILS.legalName.value} ("we", "us"). We decide how and why your personal data is used, which makes us the "controller" under UK data protection law.`,
        ),
        list(
          `Address: ${BUSINESS_DETAILS.registeredOffice.value}`,
          `Email: ${contactEmail(SUBJECT)}`,
        ),
        p("Flump is in a test phase. This notice describes how Flump works today."),
      ],
    },
    {
      id: "what",
      title: "What we hold and why",
      blocks: [
        p(
          `UK GDPR lets us use personal data only with a lawful reason, called a "lawful basis". Each group below names the one we rely on.`,
        ),
        heading("Your sign-in"),
        p(
          "Your email address, your name and your password, which is stored in a scrambled form that cannot be read back. Our sign-in provider, WorkOS, holds these. We use them to let you in and to keep your account yours. Lawful basis: our contract with you (the [terms of use](/terms)).",
        ),
        p(
          "Flump has its own sign-in page, and our phone app has its own sign-in screen. When you use one, we give WorkOS the email address you type, so that it can find your account and email you a code. We check the code you type ourselves, and pass a right one to WorkOS to sign you in. We also give WorkOS your internet address and a description of your browser or phone, so that it can stop sign-ins that look wrong.",
        ),
        p(
          "Cloudflare checks that you are a person and not a program. Its check runs on the sign-in page, or in a small web page inside our phone app. It reads your internet address and details of your browser and device. We also send Cloudflare your internet address when we ask whether the check passed. We do not send Cloudflare your email address or your code.",
        ),
        p(
          "We count requests for codes and tries at codes, so that nobody can guess their way in or fill your inbox. The counters are kept under one-way codes of your email address and internet address. For each code we keep a one-way code of it and WorkOS's reference for the attempt, not your email address. After you sign in with a code, your browser or phone keeps a sealed pass. It holds your email address and signs nobody in. It stops a stranger from using up your sign-in tries. Lawful basis for sending and checking the code: our contract with you. Lawful basis for the rest: our legitimate interest in keeping accounts safe and stopping misuse.",
        ),
        p(
          "You can change the email address you sign in with. WorkOS emails a code to the new address, and makes the change when you enter the code. We then send one email to the old address to say that it no longer signs in. That email never shows the new address. Our own database holds neither address. Lawful basis: our contract with you.",
        ),
        heading("The figures and details you enter"),
        p("Everything you type into Flump or import from a spreadsheet. That can include:"),
        list(
          "your name, country, tax region, birth year and employment type",
          "the number of children you get Child Benefit for, if you choose to save it. We never ask for their names or ages",
          "your pay, housing costs, mortgage, pension and savings details",
          "your accounts and debts, their balances and their monthly history",
          "the months in which you started or finished a monthly check-in",
          "budget entries, goals and your retirement plan",
          "income and cost records by tax year, with any notes and receipt files you add",
          "work logs, invoices and invoicing settings, such as your business name, address, email address and VAT number",
        ),
        p(
          "We use these to show your figures and work out estimates from them. Lawful basis: our contract with you.",
        ),
        p(
          "Notes are free text. Please leave out health details and anything else sensitive that Flump does not need.",
        ),
        heading("Accounts and costs you share with someone"),
        p(
          "You can mark an account, a debt or a budget line as joint. You then set your share of it. Flump then counts your share in your figures. We hold that it is joint and your share, as a percentage. Flump does not ask who the other person is, and it does not link or invite them. The whole balance of a joint account is held on your account only. If you type someone's name into a name or a note, we hold that as part of your figures. Lawful basis: our contract with you.",
        ),
        heading("Group expenses (preview)"),
        p(
          "You can keep a list of what a group of people spends, such as on a trip. For each group we hold:",
        ),
        list(
          "its name and currency",
          "a name for each person in it. A first name or nickname is enough. We never ask for their email address, phone number or bank details",
          "which of those people have a Flump account, and when each joined",
          "each cost: what it was for, the amount, the date, who paid and each person's part. If it was in another currency, also the amount in that currency and the rate used",
          "the payments people say they have made to each other",
          "a list of who added, changed or deleted what, and what it was before",
        ),
        p(
          "Everyone in the group who has a Flump account can see all of this, and can add, change and delete its costs and payments. They never see your other figures or your email address.",
        ),
        p(
          "Anyone in the group with an account can turn on a link to it. While the link is on, anyone who has it can see the names, costs and payments without an account. Without an account they cannot change anything, and they do not see the list of who changed what. If they sign in to a Flump account, they can join the group under a name that has no account yet. They are then in the group like everyone else. Anyone in the group with an account can turn the link off. Someone who joined before them can also end their access.",
        ),
        p(
          "Lawful basis: our contract with you. For the people in a group who have no Flump account, our legitimate interest, and that of the people who use Flump, in keeping track of what a group has spent. The section [If someone added you to an expense group](/privacy#expense-groups) is for them.",
        ),
        heading("The AI connection (preview)"),
        p(
          "If you create an AI connection, we hold its name, what it is allowed to read and whether it may propose changes. We also hold when it expires and when it was last used. We hold a scrambled form of its access token, never the token itself. If it proposes changes, we hold them until you save them or they are cleared. When you save changes, we keep what they replaced so that you can undo them. We also keep a log of each request your AI app makes: which tool, when, whether it worked, and the name the app gives for itself. The log holds no amounts and no free text. Lawful basis: our contract with you for the connection and its changes, and our legitimate interest in keeping accounts secure for the log.",
        ),
        heading("AI answers (preview)"),
        p(
          `If you turn on AI answers, you can ask Flump's questions on the Budget page, such as "How can I improve my budget?". An AI model writes the answer from your figures.`,
        ),
        p(
          `To write it, we send Anthropic, which runs the AI model Claude, the figures that question needs. That is your budget's totals and some of its categories and lines. Each amount is rounded to the nearest ${formatPrice(10)}. Flump's own labels, such as "Bills 2", replace the names you gave them.`,
        ),
        p(
          "We never send your name, your email address, account names or numbers, notes or any words you typed. Lines and categories that Flump recognises as debt or mortgage payments are not sent on their own.",
        ),
        p(
          "A second Claude model checks each answer before you see it, and so do Flump's own checks. Flump shows no answer that fails a check. The AI model does not write amounts: Flump adds them from your own figures.",
        ),
        p("Answers are general ideas about your budget, not advice. What you change is up to you."),
        p(
          "We keep the latest answer to each question so that you can read it again. It is kept as text with no amounts. We also keep a log of each question you ask: which question, when, how it ended, and its size and cost to us. The log holds no figures and no answer text. It counts how many questions you have left this month.",
        ),
        p(
          "Lawful basis: your consent for sending your figures to Anthropic and keeping your answers. Our contract with you for counting your questions. Our legitimate interest in limiting cost and misuse for the rest of the log.",
        ),
        p(
          "You can turn AI answers off in Settings at any time. Your saved answers are deleted at once. We cannot take back what was already sent, but Anthropic deletes it within 30 days. It can keep it for up to 2 years if its safety checks flag it, or longer if the law requires.",
        ),
        heading("Receipt reading (preview)"),
        p(
          "If you turn on receipt reading, you can ask Flump to fill in an expense from its receipt. You check what it filled in, and nothing is saved until you save it.",
        ),
        p(
          `To read it, we send the whole receipt to Anthropic, which runs the AI model Claude. We do this only when you press "Fill in from receipt". We also say whether the expense is for self-employment or a rental property. This works for photos and other images only. We never send Anthropic a receipt that is a PDF.`,
        ),
        p(
          "A receipt can show names and addresses, yours or other people's, part of a card number and what was bought. What was bought can point to health or other sensitive details. We do not hide any of that, so do not send a receipt you want to keep private. We do not add your name, your email address or the file's name.",
        ),
        p(
          "We keep a log of each receipt read: when, how it ended, and its cost to us. The log does not hold the receipt or anything read from it. If you save the expense and its receipt, we keep them with your other tax records.",
        ),
        p(
          "Lawful basis: your consent for sending the receipt to Anthropic. Our legitimate interest in limiting cost and misuse for the log.",
        ),
        p(
          "You can turn receipt reading off in Settings at any time. Deleting your financial data does not turn it off. We cannot take back what was already sent, but Anthropic deletes it within 30 days. It can keep it for up to 2 years if its safety checks flag it, or longer if the law requires.",
        ),
        heading("Security records"),
        p(
          "A record of sensitive actions on your account, such as creating or removing an AI connection, changing your sign-in email or deleting data. A record of permissions you gave and withdrew. The day you last used Flump. Counters that limit how many requests an account or an internet address can make, and how many confirm emails our website form sends to one email address. For that form, the counters hold one-way codes, not the addresses. Lawful basis: our legitimate interest in keeping Flump secure and stopping misuse.",
        ),
        p(
          "Which version of the terms you agreed to, which version of this notice we showed you, and when. We keep this until your account is deleted. Lawful basis: our legitimate interest in keeping a record of the agreement between us.",
        ),
        heading("Server logs and error reports"),
        p(
          "Our servers log each request: the page or action, the time and whether it worked. Our hosting provider's network logs may also record your internet address. When something breaks, an error report goes to our error reporting provider, Sentry. Reports are set up to leave out your figures, your name, your email address, cookies and the contents of requests. Lawful basis: our legitimate interest in finding and fixing faults.",
        ),
        heading("Messages you send us"),
        p(
          "If you email us, we keep your message and address to reply and to keep a record of what we did. Lawful basis: our legitimate interest in answering you, or a legal duty where your message uses one of your rights.",
        ),
        heading("Notes you send from the app"),
        p(
          `If you use "Send feedback" in Flump, we keep the note you write and whether it is a bug, a problem or an idea. We also keep the page or screen you sent it from, the app version and whether you used the web, iOS or Android app. The note is linked to your account. Nothing else is sent with it: no figures, screenshots or other details from the app. We read notes with your sign-in email address so that we can reply to you. Please leave out account numbers and amounts unless they help explain it, and leave out health details or anything else sensitive. Lawful basis: our legitimate interest in finding and fixing faults and improving Flump.`,
        ),
        p(
          "We may write our own summary of a note in our list of planned work. We keep that list on GitHub (GitHub, Inc., a US company) and may later keep it on a public board. The summary does not use your words and leaves out your name, your email address and anything else that identifies you.",
        ),
        heading("Flump Plus and payments"),
        p(
          "If you buy Flump Plus on the web, you pay through Stripe Checkout. Stripe collects your card details itself. We never see or store your full card number.",
        ),
        p(
          "We keep the reference Stripe gives you as its customer. For each plan you have had, we keep whether it is monthly or annual, and Stripe's reference for it. We also keep whether it is on, the date it is paid until and why it ended, if it has. If we give you Flump Plus ourselves, we keep that too. We also keep a log of the payment messages Stripe and RevenueCat send us: each message's reference, its type and when it came. The log holds no details about you. Lawful basis: our contract with you.",
        ),
        p(
          `If you buy Flump Plus in our phone app, you pay through the App Store or Google Play. We hear about the purchase from RevenueCat, a service that checks store purchases for us. Our phone app gives RevenueCat a reference to your Flump account when you choose "See plans" or "Restore purchases" in Settings, under "Security", whether or not you buy. That lets a purchase be matched to your account. Until then, our phone app does not give RevenueCat your account reference. For each purchase we keep the same details as for a Stripe plan, with the store's reference in place of Stripe's. Lawful basis: our contract with you, and the steps you ask us to take before you buy.`,
        ),
        p(
          "Flump Plus for two lets one person pay for another. If you pay for two, or somebody else pays for you, we keep which account pays for which, the date the second person joined and, if it has been set, the date their place ends. We also keep whether a plan is for one person or two. We do not tell either of you who the other is. The person who pays can see that somebody has joined, the date they joined, the date their place ends and whether the place is free. The second person can see that somebody else pays, and the date their Flump Plus is paid until or ends. If you make a link to your plan, we keep a scrambled copy that cannot be turned back into the link, and the date it stops working. Lawful basis: our contract with each of you.",
        ),
        p(
          "If a payment is disputed, or Stripe warns us of possible fraud, we add a note of it to the record of sensitive actions described below.",
        ),
        heading("Emails about changes to our terms or this notice"),
        p(
          "If our terms of use or this notice change by more than a wording fix, we email your sign-in email address. We keep a record of each change we told you about and when, or why we could not email you. This stops us sending the same email twice. Lawful basis for emails about our terms: our contract with you, which says we will email you. Lawful basis for emails about this notice: our legitimate interests in telling you how we use your data.",
        ),
        heading("News and offers by email"),
        p(
          "If you ask us to, we email you about new features, releases and offers from Flump. You can ask on our website, when you first sign up, or in Settings. We keep a record of your choice: the wording you agreed to, when and where you agreed, and when you stopped. Your email address for these emails is held on a list at Resend, not in our database. If you have an account, we take the address from your sign-in. If you ask on our website, we first send one email to check the address is yours. We add you only when you confirm. We then keep a one-way code made from your address with your record, never the address itself. If you have an account, we make the same code from your sign-in email address to find a website sign-up that is yours. That lets Settings show and stop those emails, stops us emailing an address you have stopped on our website, and lets deleting your account remove them. We do not record whether you open these emails or select their links. We do not share the list. Lawful basis: your consent. For the one-way code, our legitimate interests in applying your choice to every sign-up that is yours. After you stop, we keep the record under our legitimate interests in showing we had your permission and in not emailing you again.",
        ),
        heading("Counting visits"),
        p(
          "We count visits to our website, to the Flump app and to our phone app, to know which pages and parts of Flump are used, so that we can improve them. We use our own copy of a counting tool, Umami, which sets no cookie. For each page you open, it records:",
        ),
        list(
          "the page address, without anything after a question mark",
          "the site you came from, if your browser says, kept only as that site's address without the page",
          "your browser, operating system, type of device, screen size and language",
          "your country, region and city, worked out from your internet address",
          "a few named actions, such as finishing setup, with the step or page they happened on",
        ),
        p(
          "Our phone app sends less. It sends the name of the screen you open, your phone's system and its main version number, whether it is a phone or a tablet, and your language. It sends no screen size and no site you came from. Your country, region and city are worked out in the same way. Our phone app counts nothing until you sign in.",
        ),
        p(
          "Your internet address is not kept. A visitor code made from your internet address and browser changes every day, so the tool does not link your visits from one day to the next. It never records your figures, your name or your email address, and it is not linked to your account. Lawful basis: our legitimate interest in knowing which parts of Flump are used, so that we can improve them.",
        ),
        p(
          `You can stop your visits being counted at any time, for free. On our website, press "Don't count my visits" on the [cookies page](/cookies). In the Flump app, switch off "Count my visits" in Settings. Or turn on your browser's setting that asks sites not to track you, which covers our website and the Flump app. In our phone app, switch off "Count my visits" in Settings, under "Data". That choice is kept on your phone. If you delete the app and install it again, switch it off again.`,
        ),
        heading("What we do not hold"),
        list(
          "Flump does not connect to your bank and holds no bank login.",
          "Flump never sees or stores your full card number. Stripe, Apple or Google holds your card details.",
          "Flump uses no advertising or tracking tools and builds no advertising profile.",
          "Flump makes no decisions about you by automated means that have a legal or similar effect.",
        ),
      ],
    },
    {
      id: "clients",
      title: "Details about your clients",
      blocks: [
        p(
          "If you use invoicing, you can add details about the people or businesses you work for. On an invoice this is the client's name and, if you add them, their email address and postal address. On a work log entry it is the client's name, if you add it.",
        ),
        p(
          "These details are about your clients, not you. You decide what goes in, and we store it for you so that you can make invoices and keep track of your work. The [terms of use](/terms#client-details) set out how we handle it on your behalf.",
        ),
        list(
          "We do not contact your clients and we do not send them invoices.",
          "We do not use their details for anything else.",
          "The AI connection can read your invoices and work logs, but never your clients' email or postal addresses. It reads a client's name only if you include names.",
          "If you let the AI connection propose changes, it can propose client details on a draft invoice. Nothing is saved until you save it in Flump.",
          "If you add a paid invoice to your tax records, that record's name includes the client's name. The AI connection can read it only if you include names.",
          "They are in the copy of your data that you can download.",
          "In the app on your phone, your clients' details are shown but not kept on the phone. If you share an invoice as a PDF or export a CSV file, the app makes the file, passes it to your phone's share menu and deletes its own copy when the menu closes. Where the file goes after that is up to you.",
          "They are deleted when you delete a draft invoice or a work log entry, delete your financial data or delete your account. Issued and paid invoices cannot be deleted one at a time.",
        ),
        p(
          "If you are a client of someone who uses Flump, ask them first, because they decide what is stored. If you write to us, we pass your request to them where we can identify them.",
        ),
      ],
    },
    {
      id: "expense-groups",
      title: "If someone added you to an expense group",
      blocks: [
        p(
          "Someone who uses Flump can add you to an expense group by name, even if you do not use Flump yourself. This section is for you.",
        ),
        list(
          "**What we hold:** the name they gave you, the costs you paid or have a part in, and the payments they say you made or got. It came from the people in the group. We do not have your email address or phone number, so we cannot tell you ourselves.",
          "**Why:** so that the group can see who owes what. We use it for nothing else. Lawful basis: our legitimate interest, and that of the group, in keeping track of what the group has spent.",
          "**Who can see it:** the people in the group who have a Flump account, and anyone who has the group's link while it is on. Someone with the link and a Flump account can join the group under a name that has no account yet, and yours may be one. Flump's servers are run by Railway, as set out below.",
          `**How long we keep it:** for as long as the group is kept. "How long we keep it" below says when a group is deleted.`,
          "**To change it:** ask someone in the group who has a Flump account. They can change your name, correct a cost or turn the link off. If the wrong person has joined under your name, someone who was in the group before them can end their access.",
          `**Your rights:** you have the rights listed under [Your rights](/privacy#rights), including the right to object. Email ${contactEmail(SUBJECT)} and tell us the group's name and yours, or send us its link, so that we can find it. You can also [complain](/privacy#complaints).`,
        ),
      ],
    },
    {
      id: "sharing",
      title: "Who we share data with",
      blocks: [
        p("We do not sell personal data, and we do not share it for advertising."),
        p(
          "**People in your expense groups.** If you use Group expenses, the other people in a group see what is in it, as set out above. So does anyone who has its link while the link is on.",
        ),
        p("These companies process data for us, under a contract with each:"),
        list(
          "**Railway** (Railway Corporation, a US company) runs our servers and database, so it holds everything described above except your password.",
          "**WorkOS** (WorkOS, Inc., a US company) runs sign-in, so it holds your email address, name, password in scrambled form and sign-in sessions.",
          "**Cloudflare** (Cloudflare, Inc., a US company) checks that a person, not a program, is signing in on Flump's own page or screen. It receives your internet address and details of your browser and device. We do not send it your email address. Cloudflare may also use what its check sees to improve the check. For that it is a controller in its own right, under its own privacy notice.",
          "**Sentry** (Functional Software, Inc., a US company) receives error reports.",
          "**Resend** (Resend, Inc., a US company) sends our emails, so it receives your email address and the email we send you. If you ask for news and offers by email, it also holds our list, with your email address and whether you have stopped the emails.",
          "**RevenueCat** (RevenueCat, Inc., a US company) checks Flump Plus purchases made in our phone app. It receives a reference to your Flump account when you choose to see the plans or restore purchases in our phone app, whether or not you buy. If you buy, it also receives the store's record of what you bought. It never receives your figures.",
          "**Anthropic** (Anthropic, PBC, a US company) writes AI answers and reads receipts, if you turn them on. For AI answers it receives the rounded figures and labels described above, never your name or email address. For receipt reading it receives the whole receipt you chose. It does not use either to train its AI models.",
        ),
        p(
          "**Stripe.** If you buy Flump Plus on the web, Stripe handles the payment. We give Stripe a reference to your Flump account, never your figures. Stripe collects your card details and any contact details it asks for itself. Stripe processes payments for us. For some purposes, such as stopping fraud and meeting its own legal duties, it decides how to use your details. For those it is a controller in its own right, under its own privacy notice.",
        ),
        p(
          "**Apple and Google.** If you buy Flump Plus in our phone app, the App Store or Google Play handles the payment. It collects your payment details itself, under its own terms and privacy notice, and is a controller in its own right for them.",
        ),
        p(
          "**Exchange rates.** We get the day's exchange rates from Frankfurter, a public service. We send it a date and a list of currencies, and nothing about you.",
        ),
        p(
          "**Your AI app.** If you set up an AI connection, Flump sends answers built from your saved figures to the AI app you connected. It does so each time that app asks. You choose what the connection can read, and names and labels are left out unless you choose to include them. If you switch it on, your AI app can also propose changes to your figures and records, including deletes. Nothing is saved until you tick the changes you want and save them in Flump. The company behind your AI app handles what it receives under its own terms. We cannot take it back once sent. You can remove the connection in Settings at any time.",
        ),
        p(
          "We may also have to share data where the law requires it, such as a court order. If Flump were ever transferred to a new owner, we would tell you before your data moved.",
        ),
      ],
    },
    {
      id: "where",
      title: "Where your data is kept",
      blocks: [
        p(
          "Our servers and database are in the EU, in the Netherlands. All seven providers above are United States companies. They can handle your data in the United States. Anthropic writes AI answers and reads receipts in the United States. Stripe also handles data in the United States. So your data leaves the UK.",
        ),
        p(
          "UK law recognises the EU as protecting personal data adequately, so data kept in the Netherlands needs no extra safeguard. Data that reaches a United States company does need one. For each provider it is one of two things. One is the UK-US data bridge, for providers certified under the UK extension to the Data Privacy Framework. The other is the UK addendum to the standard contractual clauses, in our contract with that provider. Email us to ask which applies to each provider.",
        ),
      ],
    },
    {
      id: "how-long",
      title: "How long we keep it",
      blocks: [
        list(
          "**Your account and figures:** until you delete them. You can delete single items, all your financial data, or your whole account.",
          `**Expense groups:** until the last person in the group who has a Flump account leaves it or deletes their account. Then the whole group is deleted. Until then, a cost that someone deletes is kept and marked as deleted, so that it can be put back. A deleted payment goes, and the list of who changed what notes it. If you leave a group, your name and your costs stay in it for the others. If you delete your account, your name is removed from the group, which shows "Former member" in its place, and the costs stay. Deleting your financial data does not delete your groups. In our phone app, a copy of your groups is kept on the phone for up to 7 days, or until you sign out if that is sooner, so that you can add a cost with no signal.`,
          "**When you delete your account:** your data is removed from our database straight away and your sign-in is removed from WorkOS. We keep one record that an account was deleted, for 24 months. It holds a one-way code, not your details. If you have a customer record at Stripe, we cancel any subscription at once and ask Stripe to delete the record. We keep trying until that is done. Stripe may keep its own records of your payments, under its own privacy notice. If you have chosen to see the plans or restore purchases in our phone app, RevenueCat may hold a record for us with your account reference and what you bought. We do not record whether it does. So we ask RevenueCat to delete any record under your account reference, and keep trying until that is done. Until then we keep your account reference so that we can ask. The store keeps its own records, under its own privacy notice. Deleting your account does not cancel a store subscription. You cancel it in the store where you bought it.",
          "**Flump Plus records:** until you delete your account. Deleting your financial data does not delete them or end Flump Plus.",
          "**Who shares a Flump Plus for two plan:** until the second person leaves, their place ends, either of you deletes your account, or the person who pays changes to a plan for one. If a plan for two ends, we keep the second person's place for up to 30 days in case the plan starts again. A link that is not used is deleted after it stops working.",
          "**The record of emails about changes:** until you delete your account.",
          "**Emails we send you:** Resend keeps a record of each one, with your email address, for the limited period its plan sets. If you change your sign-in email, that includes the email to your old address.",
          "**News and offers by email:** while you get them, Resend holds your email address and we keep the record of your choice. If you stop, Resend keeps your address, marked as stopped, for 12 months, so that you are not emailed again. Then we remove it. Without an account, we delete the record of your choice at the same time. With an account, we keep it until you delete your account. Deleting your account removes the record and your address from the list. We keep trying until that is done. The one-way code goes when the record goes. If you ask on our website and do not confirm, you are never added. We then keep only a one-way code of your address, for up to a day, to limit the emails sent to it.",
          "**The log of payment messages from Stripe and RevenueCat:** it holds no details about you. We have not yet set a period for removing it.",
          "**AI connection log, removed AI connections and the record of sensitive actions:** 13 months, or until you delete your account if that is sooner.",
          "**AI answers:** the latest answer to each question, until you turn AI answers off, delete your financial data or delete your account.",
          "**The log of AI questions:** 13 months, or until you delete your account if that is sooner. Deleting your financial data does not delete it.",
          "**What we send Anthropic for an AI answer:** Anthropic deletes it within 30 days. It can keep it for up to 2 years if its safety checks flag it, or longer if the law requires.",
          "**The log of receipts read:** 13 months, or until you delete your account if that is sooner. Deleting your financial data does not delete it.",
          "**What we send Anthropic to read a receipt:** Anthropic deletes it within 30 days. It can keep it for up to 2 years if its safety checks flag it, or longer if the law requires.",
          "**Your record of permissions:** until you delete your account.",
          "**Spreadsheet imports:** the uploaded copy is removed 30 days after its last change.",
          "**Changes an AI connection proposes:** changes you do not save are cleared after 7 days. You can undo a saved set of changes for 30 days. The set, with what it replaced, is removed 30 days after its last change.",
          "**Copies kept so we can undo an update to Flump:** up to 90 days.",
          "**Unused accounts:** if you do not use Flump for 24 months, we treat the account as unused and may delete it.",
          "**Sign-in codes:** a code works for 10 minutes. Our record of it is removed when you use it, when the next code is sent, or by our daily clean-up.",
          "**The sign-in pass in your browser or on your phone:** 180 days after you last signed in with a code. It is removed sooner if you delete your account there.",
          "**What Cloudflare keeps from its check:** for the limited period its terms set.",
          "**Request counters:** each lasts one day at most and is removed shortly after.",
          "**Backups:** any backup of the database is kept for a limited period. Deleted data can stay in a backup until it expires. We will state the period here once scheduled backups are running.",
          "**Server logs and error reports:** for the limited period our providers' plans keep them.",
          "**Counting visits:** 25 months.",
          "**Messages you send us:** for as long as we need to deal with them and to keep a record of what we did.",
          "**Notes you send from the app:** for 12 months after you send them, or less if we delete them or you delete your account. Deleting your financial data does not delete them. A summary already in our list of planned work stays, as it does not identify you.",
        ),
      ],
    },
    {
      id: "rights",
      title: "Your rights",
      blocks: [
        p("You have these rights over your personal data. Using them costs nothing."),
        list(
          `**Get a copy.** In Flump, open Settings, then "Data and export", then "Download your data". You get one file with the data in your account. Your sign-in details are held by WorkOS and are not in the file, so email us for those. The file includes your Flump Plus records. Your card details are held by Stripe, Apple or Google and are not in the file. The file includes your saved AI answers, the log of AI questions and the log of receipts read. You can also choose "Download spreadsheet". It has the same data, apart from your receipt files and any entry too long for one cell. It says where each one was left out. For an expense group, both have your own name, the costs you paid or have a part in and your payments, and no one else's name. The list of who changed what is not in it. Ask us.`,
          "**Correct it.** Change any figure or detail in Flump, or ask us.",
          `**Delete it.** In Settings, under "Data and export", you can delete your financial data or your whole account.`,
          "**Take it elsewhere.** The download is a JSON file and the spreadsheet is a CSV file. Other software can read both.",
          "**Limit how we use it.** You can ask us to pause using your data while a question about it is sorted out.",
          "**Withdraw a permission.** Remove an AI connection in Settings and it stops working at once. Turn off AI answers in Settings and we stop sending your figures and delete your saved answers. Turn off receipt reading in Settings and we stop sending receipts. Turn off news and offers by email in Settings, or use the link in any of those emails, and they stop at once.",
        ),
        p(
          "**You can object to any use that rests on our legitimate interest. That covers security records, the sign-in checks, logs, error reports, notes you send from the app, counting visits, the details of people without an account in an expense group, the cost part of the log of AI questions, the log of receipts read, emails about this notice, the record of news emails you have stopped and the one-way code for a website sign-up.** Tell us why it affects you. We will stop unless we have a strong reason to carry on, such as keeping other people's accounts secure.",
        ),
        p(
          `To use a right that Flump has no button for, email ${contactEmail(SUBJECT)}. We answer within one month. We may ask for something to confirm it is you.`,
        ),
      ],
    },
    {
      id: "complaints",
      title: "Complaints",
      blocks: [
        p(
          `If you think we have handled your data wrongly, email ${contactEmail("Data protection complaint")}. We will confirm we have your complaint within 30 days, look into it and tell you the outcome without undue delay.`,
        ),
        p(
          "You can also complain to the UK's data protection regulator, the ICO, at any time: [ico.org.uk/make-a-complaint](https://ico.org.uk/make-a-complaint/).",
        ),
      ],
    },
    {
      id: "other",
      title: "Other things to know",
      blocks: [
        list(
          "**Do you have to give us data?** You need an email address to have an account. Everything else is your choice, but Flump can only work things out from figures you enter.",
          "**Age.** Flump is for people aged 18 or over. We do not knowingly let a child have an account. The number of children you get Child Benefit for, if you save it, does not name or describe any child. An expense group can name a child, such as on a family trip. We hold only the name you type and their costs, so a first name or nickname is enough.",
          "**Security.** See [Security and privacy](/security) for what Flump can and cannot do with your figures.",
          "**Cookies.** See [Cookies and browser storage](/cookies) for what Flump keeps in your browser.",
        ),
      ],
    },
    {
      id: "changes",
      title: "Changes to this notice",
      blocks: [
        p(
          "When this notice changes, we put the new version and its date at the top of this page. If a change affects how we use data you have already given us, we will tell you before it takes effect.",
        ),
        history(
          "Version 0.16, 23 December 2026: adds changing the email address you sign in with, and the email we send to the old address when you do. Adds Flump's own sign-in page: what we give WorkOS, the check by Cloudflare, the counts of sign-in tries and the pass your browser or phone keeps. This page can be in use from the day this version is published. Removes the part about invites, which Flump no longer uses. We have deleted the invite records we held.",
          "Version 0.15, 23 December 2026: adds Flump Plus for two: what we keep when one person pays for another, what each of you can see, and how long we keep it.",
          "Version 0.14, 23 December 2026: adds Group expenses: what we hold about a group, who can see it, how long we keep it, and what someone can do if they were added to a group. Receipt reading now takes photos and other images only, so a PDF is never sent to Anthropic. Removes the line that said we did not know where Anthropic counts a PDF's length.",
          "Version 0.13, 22 December 2026: adds the number of children you get Child Benefit for, which you can choose to save. We never ask for names or ages. Adds news and offers by email, which we send only if you ask. Resend holds that list. Adds receipt reading, which sends a receipt to Anthropic only if you turn it on and ask. Adds that you can also download your data as a spreadsheet.",
          "Version 0.12, 22 December 2026: names the company that runs Flump, Flump Tech Ltd, and its address. Our phone app gives RevenueCat your account reference only when you choose to see the plans or restore purchases, no longer when you open Security in Settings. This replaces version 0.11's line about prices. No longer mentions a lifetime plan, because Flump Plus is now monthly or annual only.",
          "Version 0.11, 21 December 2026: adds counting visits to our website, the Flump app and our phone app with our own tool, which sets no cookie and keeps no internet address, and how to turn it off. Says our phone app gives RevenueCat your account reference when it asks for the prices of Flump Plus to show you. Says we ask RevenueCat to delete its record when you delete your account.",
          "Version 0.10, 21 December 2026: adds AI answers, what we send Anthropic to write them, and how long we keep answers and the log of AI questions. Adds Anthropic.",
          "Version 0.9, 20 December 2026: adds Flump Plus payments through Stripe and our phone app, what we keep about your plan and how long we keep it. Adds Resend and RevenueCat, and the emails we send about changes to our terms or this notice.",
          `Version 0.8, 11 December 2026: adds the notes you send from the app with "Send feedback", and how long we keep them.`,
          "Version 0.7, 11 December 2026: says an AI connection you allow can propose changes for you to save, and how long we keep them. It also corrects what the AI connection can read about your clients.",
          "Version 0.6, 10 December 2026: says how the app on your phone handles your clients' details, and the PDF and CSV files you share from it.",
          "Version 0.5, 2 December 2026: removed the two optional questions after a check-in. Flump no longer asks them and has deleted the answers.",
          "Version 0.4, 26 November 2026: added the two optional questions after a check-in.",
          "Version 0.3, 25 November 2026: request counters are removed shortly after their day.",
          "Version 0.2, 25 November 2026: adds the record of which terms you agreed to and which version of this notice we showed you.",
          "Version 0.1, 25 November 2026: first version, for the test phase.",
        ),
      ],
    },
  ],
};
