import { BUSINESS_DETAILS } from "@flump/business-details";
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
          `We are registered with the ICO, the UK's data protection regulator. Our registration number is ${BUSINESS_DETAILS.icoRegistration.value}.`,
        ),
        p("This notice describes how Flump works today."),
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
          "your past pay. When your pay changes, we keep the amount you had before. We also keep the month the new amount began. If you do not give a month, we use the month you made the change. If you change your pay again in the same month, or say that a change fixes a mistake, we replace the amount and do not keep the old one. We do this so that you can see your pay over time. You can add, correct or remove past amounts. An AI app you connect can read them only if you share Income and profile details with it. We never show them to someone you share a household with",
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
          "You can mark an account, a debt or a budget line as joint. You then set your share of it. Flump then counts your share in your figures. We hold that it is joint and your share, as a percentage. Marking something as joint does not link or invite the other person, and Flump does not ask who they are. The whole balance of a joint account is held on your account only. If you type someone's name into a name or a note, we hold that as part of your figures. Lawful basis: our contract with you.",
        ),
        heading("Sharing a household"),
        p(
          "Two people who each have a Flump account can share a household. One makes a link in Settings and gives it to the other. We do not send the link or ask who it is for. Joining shares none of your figures. Each of you then chooses what to share. For a household we hold:",
        ),
        list(
          "that your two accounts share a household, and when it began",
          "a one-way code of the link, when it was made and when it stops working",
          "which accounts and budget lines each of you shares, the month you began to share each account, and whether you included its earlier balances",
          "whether each of you shares your retirement estimate, and the household's yearly retirement target if either of you sets one",
          "once you have shared your retirement estimate, a copy of it and when we worked it out. The copy has your age, the age you plan to retire, your estimated yearly income after tax for each year of your plan, and the age and amount of your State Pension",
          "whether each of you compares your income for the Child Benefit charge, which of you had the higher income when Flump last checked, and when that was",
          "if you match a joint account of yours to one the other person shares, that you say they are the same",
        ),
        p(
          "The other person sees your first name, or your display name if you have not saved one. They see your figures only if you share them:",
        ),
        list(
          "**An account.** They see its name, type and whole balance, whether it is joint, and whether it is a child's money. They see its monthly balances from the month you share it, and earlier ones only if you include them. If it is joint and they match it to a joint account of theirs, their check-in offers them the balance you recorded for that month.",
          "**A budget line.** They see its name, category and monthly amount at your share, and whether it is joint. If the line is linked to an account, they see that account's monthly amount, even if you do not share the account. An income line can never be shared.",
          "**Totals.** You both see totals of what the two of you share, and how long your shared savings would cover your shared essential costs. A shared debt counts at its minimum payment. A joint account counts at your share, so they may work out the share you set.",
          "**Your retirement estimate.** They see your retirement age while it is ahead, or that you have retired. They see your State Pension and your estimated yearly income after tax, for up to two different years at a time. We work these out at most once every 30 days, so they can be behind your own Retirement page. One of those years can move when they change their own retirement age, so over time they may see other years too. From these they may be able to work out how old you are, and roughly what income of yours starts and when.",
          "**The Child Benefit comparison.** If you both switch it on, each of you sees who has the higher income, checked at most once every 30 days. No amounts are shown. Over several months, they could narrow your income down by changing their own saved salary.",
        ),
        p(
          "If you and the other person use different currencies, you can both see that, even if you share nothing. It can show which country you live in, or that you have moved.",
        ),
        p(
          "The other person can look at what you share, but cannot change it. An AI connection never reads what the other person shares. You can stop sharing or leave at any time. We do not tell the other person, but they can notice that something is no longer there. Lawful basis: our contract with each of you.",
        ),
        heading("View-only access"),
        p(
          "You can let someone, such as your accountant or financial adviser, look at parts of your finances. Each access is for one named person. You type their email address, choose what they can see and choose when it ends: after 1, 3 or 12 months. You give them the link yourself. We do not send it. For each access we hold:",
        ),
        list(
          "the email address you typed, and whether they are an accountant, an adviser or someone else",
          "the parts and tax years you chose",
          "when you gave access, the day they first looked and the day they last looked, and when it ended",
          "a one-way code of the link",
        ),
        p(
          "They sign in to their own Flump account with that email address. They can look at what you chose, as it stands on the day they look. You can choose from your tax records for the tax years you tick, your pay and pension payments, what you own and owe, and your budget. They cannot change anything, and an AI connection of theirs never reads it. They never see notes you write in Flump, your receipt files, your past pay, your household, your group expenses, your Business records, your AI connections, your saved plans, or your sign-in and payment details. What you choose can include other people's names, such as a client's name on a tax record.",
        ),
        p(
          "You can stop it at any time in Settings. Lawful basis: our contract with you, and with the other person once they have an account. For their email address before then, and for the record we keep after access ends, our legitimate interest in checking that the right person opens the link and in letting you see who could look at your figures.",
        ),
        heading("Group expenses"),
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
          "If you connect an AI app and share Group expenses with it, it can read the costs, the payments and who owes what. It gets other people's names only if you also turn on Show names and details. It can propose costs and payments, and nothing is saved until you save it in Flump.",
        ),
        p(
          "Lawful basis: our contract with you. For the people in a group who have no Flump account, our legitimate interest, and that of the people who use Flump, in keeping track of what a group has spent. The section [If someone added you to an expense group](/privacy#expense-groups) is for them.",
        ),
        heading("The AI connection"),
        p(
          "If you create an AI connection, we hold its name, what it is allowed to read and whether it may propose changes. We also hold when it expires and when it was last used. We hold a scrambled form of its access token, never the token itself. If it proposes changes, we hold them until you save them or they are cleared. When you save changes, we keep what they replaced so that you can undo them. We also keep a log of each request your AI app makes: which tool, when, whether it worked, and the name the app gives for itself. The log holds no amounts and no free text. Lawful basis: our contract with you for the connection and its changes, and our legitimate interest in keeping accounts secure for the log.",
        ),
        heading("Receipt reading"),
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
          "A record of sensitive actions on your account, such as creating or removing an AI connection, changing your sign-in email, joining or leaving a household, or deleting data. A record of permissions you gave and withdrew. The day you last used Flump. Counters that limit how many requests an account or an internet address can make, and how many confirm emails our website form sends to one email address. For that form, the counters hold one-way codes, not the addresses. Lawful basis: our legitimate interest in keeping Flump secure and stopping misuse.",
        ),
        p(
          "We record which version of the terms you agreed to, which version of this notice we showed you, and when. We keep this until your account is deleted. Lawful basis: our legitimate interest in keeping a record of the agreement between us.",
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
          `If you buy Flump Plus in our phone app, you pay through the App Store or Google Play. We hear about the purchase from RevenueCat, a service that checks store purchases for us. Our phone app gives RevenueCat a reference to your Flump account when you choose "See plans" or "Restore purchases", whether or not you buy. That lets a purchase be matched to your account. Until then, our phone app does not give RevenueCat your account reference. For each purchase we keep the same details as for a Stripe plan, with the store's reference in place of Stripe's. Lawful basis: our contract with you and the steps you ask us to take before you buy.`,
        ),
        p(
          "Flump Plus for two lets one person pay for another. If you pay for two, or somebody else pays for you, we keep which account pays for which, the date the second person joined and, if it has been set, the date their place ends. We also keep whether a plan is for one person or two. The plan does not tell either of you who the other is. The person who pays can see that somebody has joined, the date they joined, the date their place ends and whether the place is free. The second person can see that somebody else pays, and the date their Flump Plus is paid until or ends. If you make a link to your plan, we keep a scrambled copy that cannot be turned back into the link, and the date it stops working. Lawful basis: our contract with each of you.",
        ),
        p(
          "If a payment is disputed, or Stripe warns us of possible fraud, we add a note of it to the record of sensitive actions described below.",
        ),
        heading("Emails about changes to our terms or this notice"),
        p(
          "If our terms of use or this notice change by more than a wording fix, we email your sign-in email address. We keep a record of each change we told you about and when, or why we could not email you. This stops us sending the same email twice. Lawful basis for emails about our terms: our contract with you, which says we will email you. Lawful basis for emails about this notice: our legitimate interests in telling you how we use your data.",
        ),
        heading("Emails about your Flump Plus plan"),
        p(
          "If you pay for Flump Plus on the web, we email your sign-in email address before some payments, when an annual plan renews and when you cancel. We keep a record of which email it was, which plan it was about and when it went, or why it did not. This stops us sending the same email twice, and shows that we sent the emails the law asks for. Lawful basis: our legal duty to send you these emails, and our contract with you.",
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
        heading("The advert that brought you"),
        p(
          'If you come to our website from one of our adverts, its link carries the advert\'s name, such as "meta-budget-jan". Everyone who sees the advert gets the same name. We ask whether a cookie may remember it. If you create an account, we save the name with your account, with the date and whether you pressed "Accept". We save nothing if you pressed "Reject", or if your browser asks sites not to track you. If you did not answer, nothing is kept in your browser, but the name stays in the links you press on our site and we still save it when you create an account. It tells us which adverts are worth paying for. We look at totals for each advert: accounts created, set-ups finished and people paying. It does not change what you see, and we do not share it for advertising. We keep it until you delete your account or remove it in the Flump app\'s Settings, under "Privacy choices". Our phone app does not have that button yet. Lawful basis: your consent if you pressed "Accept". If you did not answer, our legitimate interest in knowing which adverts work.',
        ),
        heading("What we do not hold"),
        list(
          "Flump does not connect to your bank and holds no bank login.",
          "Flump never sees or stores your full card number. Stripe, Apple or Google holds your card details.",
          "Flump shows you no adverts, uses no advertising company's tools or trackers and builds no advertising profile. The name of the advert that brought you, described above, is all we keep about our own adverts.",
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
          "The AI connection can propose client details on a draft invoice. Nothing is saved until you save it in Flump.",
          "If you add a paid invoice to your tax records, that record's name includes the client's name. The AI connection can read it only if you include names.",
          "If you give someone view-only access to your tax records, they can see a client's name where a record has one. They never see your clients' email or postal addresses.",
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
          "**Who can see it:** the people in the group who have a Flump account, and anyone who has the group's link while it is on. Someone with the link and a Flump account can join the group under a name that has no account yet, and yours may be one. If someone in the group shares it with an AI app, that app can read its costs and payments, and your name if they chose to show names. Flump's servers are run by Railway, as set out below.",
          `**How long we keep it:** for as long as the group is kept. "How long we keep it" below says when a group is deleted.`,
          "**To change it:** ask someone in the group who has a Flump account. They can change your name, correct a cost or turn the link off. If the wrong person has joined under your name, someone who was in the group before them can end their access.",
          `**Your rights:** you have the rights listed under [Your rights](/privacy#rights), including the right to object. Email ${contactEmail(SUBJECT)} and tell us the group's name and yours, or send us its link, so that we can find it. You can also [complain](/privacy#complaints).`,
        ),
      ],
    },
    {
      id: "given-view-only-access",
      title: "If someone gave you view-only access",
      blocks: [
        p(
          "Someone who uses Flump can let you look at parts of their finances. This section is for you.",
        ),
        list(
          "**What we hold:** the email address they typed for you, whether they said you are an accountant, an adviser or someone else, what they let you see, and the first and last day you looked. If you open a Flump account, the rest of this notice covers that too.",
          "**Why:** to check that the right person opens the link, and so that they can see who can look at their figures. We use it for nothing else, and we do not email you about it. It came from the person who gave you access. Lawful basis: our legitimate interest, and theirs, in checking who opens the link and keeping a record of who could look. Once you have an account, our contract with you as well.",
          "**Who can see it:** the person who gave you access. They can see the first and last day you looked, but not the time or which pages.",
          "**How long we keep it:** 13 months after the access ends. If the link was never used, we delete your email address in our daily clean-up once the link stops working, 7 days after it was made. If you delete your Flump account, we remove your email address from the record then.",
          "**What you do with their figures:** if you copy or use them for your work, you are responsible for that under data protection law.",
          `**Your rights:** you have the rights listed under "Your rights", including the right to object. If you do not want us to hold your email address, email us and we will remove it, which also ends the access. If you have opened the link, you can end the access yourself in Flump. You can also [complain](/privacy#complaints).`,
        ),
      ],
    },
    {
      id: "sharing",
      title: "Who we share data with",
      blocks: [
        p("We do not sell personal data, and we do not share it for advertising."),
        p(
          "**The person you share a household with.** They see what you choose to share, as set out above. When you stop sharing, they no longer see it in Flump. We cannot take back what they have already seen or copied.",
        ),
        p(
          "**People in your expense groups.** If you use Group expenses, the other people in a group see what is in it, as set out above. So does anyone who has its link while the link is on.",
        ),
        p(
          "**People you give view-only access.** They see the parts you chose, until the end date or until you stop it. We cannot take back what they have already seen or copied. We do not check who they are or whether they are qualified.",
        ),
        p("These companies process data for us under a contract we have with each one:"),
        list(
          "**Railway** (Railway Corporation, a US company) runs our servers and database, so it holds everything described above except your password.",
          "**WorkOS** (WorkOS, Inc., a US company) runs sign-in, so it holds your email address, name, password in scrambled form and sign-in sessions.",
          "**Cloudflare** (Cloudflare, Inc., a US company) checks that a person, not a program, is signing in on Flump's own page or screen. It receives your internet address and details of your browser and device. We do not send it your email address. Cloudflare may also use what its check sees to improve the check. For that it is a controller in its own right, under its own privacy notice.",
          "**Sentry** (Functional Software, Inc., a US company) receives error reports.",
          "**Resend** (Resend, Inc., a US company) sends our emails, so it receives your email address and the email we send you. If you ask for news and offers by email, it also holds our list, with your email address and whether you have stopped the emails.",
          "**RevenueCat** (RevenueCat, Inc., a US company) checks Flump Plus purchases made in our phone app. It receives a reference to your Flump account when you choose to see the plans or restore purchases in our phone app, whether or not you buy. If you buy, it also receives the store's record of what you bought. It never receives your figures.",
          "**Anthropic** (Anthropic, PBC, a US company) reads receipts, if you turn that on. It receives the whole receipt you chose. It does not use it to train its AI models.",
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
          "**Your AI app.** If you set up an AI connection, Flump sends answers built from your saved figures to the AI app you connected. It does so each time that app asks. You choose what the connection can read, and names and labels are left out unless you choose to include them. An AI app you approve can also propose changes to your figures and records, including deletes. Nothing is saved until you tick the changes you want and save them in Flump. The company behind your AI app handles what it receives under its own terms. We cannot take it back once sent. You can remove the connection in Settings at any time.",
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
          "Our servers and database are in the EU, in the Netherlands. All seven providers above are United States companies. They can handle your data in the United States. Anthropic reads receipts in the United States. Stripe also handles data in the United States. So your data leaves the UK.",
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
          "**Your household:** until either of you leaves or deletes their account. Then we delete the household, its retirement target, the copy of each retirement estimate, the last Child Benefit comparison and what each of you chose to share. Your own accounts and figures stay as they are. Deleting your financial data stops sharing your accounts and budget lines, but does not end the household. If you stop sharing your retirement estimate, the other person no longer sees it, but we keep the copy until the household ends. Deleting your financial data deletes the copy too, but we keep the date we worked it out. Sharing your retirement estimate and the Child Benefit comparison stay switched on if you had them on. We make a new copy of your retirement estimate only once 30 days have passed since that date, and the other person does not see your estimate until then. A link to join works once, for 48 hours. We delete it when it is used or cancelled, or in our daily clean-up after it stops working.",
          "**View-only access:** a link that is not used stops working after 7 days. Our daily clean-up then deletes it, with the email address you typed. When access ends, we keep the record of who could see what, and when, for 13 months, or until you delete your account if that is sooner. If the other person deletes their account or asks us to remove their email address, the record stays without it. Deleting your financial data ends any access you have given.",
          `**Expense groups:** until the last person in the group who has a Flump account leaves it or deletes their account. Then the whole group is deleted. Until then, a cost that someone deletes is kept and marked as deleted, so that it can be put back. A deleted payment goes, and the list of who changed what notes it. If you leave a group, your name and your costs stay in it for the others. If you delete your account, your name is removed from the group, which shows "Former member" in its place, and the costs stay. Deleting your financial data does not delete your groups. In our phone app, a copy of your groups is kept on the phone for up to 7 days, or until you sign out if that is sooner, so that you can add a cost with no signal.`,
          "**When you delete your account:** your data is removed from our database straight away and your sign-in is removed from WorkOS. We keep one record that an account was deleted, for 24 months. It holds a one-way code, not your details. If you have a customer record at Stripe, we cancel any subscription at once and ask Stripe to delete the record. We keep trying until that is done. Stripe may keep its own records of your payments, under its own privacy notice. If you have chosen to see the plans or restore purchases in our phone app, RevenueCat may hold a record for us with your account reference and what you bought. We do not record whether it does. So we ask RevenueCat to delete any record under your account reference, and keep trying until that is done. Until then we keep your account reference so that we can ask. The store keeps its own records, under its own privacy notice. Deleting your account does not cancel a store subscription. You cancel it in the store where you bought it.",
          "**Flump Plus records:** until you delete your account. Deleting your financial data does not delete them or end Flump Plus.",
          "**Who shares a Flump Plus for two plan:** until the second person leaves, their place ends, either of you deletes your account, or the person who pays changes to a plan for one. If a plan for two ends, we keep the second person's place for up to 30 days in case the plan starts again. A link that is not used is deleted after it stops working.",
          "**The record of emails about changes or your Flump Plus plan:** until you delete your account.",
          "**Emails we send you:** Resend keeps a record of each one, with your email address, for the limited period its plan sets. If you change your sign-in email, that includes the email to your old address.",
          "**News and offers by email:** while you get them, Resend holds your email address and we keep the record of your choice. If you stop, Resend keeps your address, marked as stopped, for 12 months, so that you are not emailed again. Then we remove it. Without an account, we delete the record of your choice at the same time. With an account, we keep it until you delete your account. Deleting your account removes the record and your address from the list. We keep trying until that is done. The one-way code goes when the record goes. If you ask on our website and do not confirm, you are never added. We then keep only a one-way code of your address, for up to a day, to limit the emails sent to it.",
          "**The log of payment messages from Stripe and RevenueCat:** it holds no details about you. We have not yet set a period for removing it.",
          "**AI connection log, access tokens you have disconnected and the record of sensitive actions:** 13 months, or until you delete your account if that is sooner.",
          "**AI apps you connected by signing in:** we delete the app's record 90 days after you disconnect it, or when you delete your account if that is sooner. What the app did stays in the AI connection log for the 13 months.",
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
          `**Get a copy.** In Flump, open Settings, then "Data and export", then "Download your data". You get one file with the data in your account. Your sign-in details are held by WorkOS and are not in the file, so email us for those. The file includes your Flump Plus records. Your card details are held by Stripe, Apple or Google and are not in the file. The file includes the log of receipts read. You can also choose "Download spreadsheet". It has the same data, apart from your receipt files and any entry too long for one cell. It says where each one was left out. For an expense group, both have your own name, the costs you paid or have a part in and your payments, and no one else's name. The list of who changed what is not in it. Ask us. If you share a household, both have when you joined, what you chose to share, the copy of your own retirement estimate, the household's retirement target and the last Child Benefit comparison. If you have given view-only access, both have the email address, what you chose and the dates. If someone gave you access, both have the dates, and none of that person's figures.`,
          "**What a copy leaves out about your household.** It does not have what the other person shares with you. That is their data. It also does not say when we last worked out your retirement estimate or the Child Benefit comparison, because that can show when the other person used Flump. If you ask us, we will not tell you whether there is anything they have not shared, or when they changed something, stopped sharing or left, unless the law requires us to.",
          "**Correct it.** Change any figure or detail in Flump, or ask us.",
          `**Delete it.** In Settings, under "Data and export", you can delete your financial data or your whole account.`,
          "**Take it elsewhere.** The download is a JSON file and the spreadsheet is a CSV file. Other software can read both.",
          "**Limit how we use it.** You can ask us to pause using your data while a question about it is sorted out.",
          '**Withdraw a permission.** Remove an AI connection in Settings and it stops working at once. Turn off receipt reading in Settings and we stop sending receipts. Turn off news and offers by email in Settings, or use the link in any of those emails, and they stop at once. In the Flump app\'s Settings, under "Privacy choices", remove the name of the advert that brought you and we delete it at once.',
        ),
        p(
          "**You can object to any use that rests on our legitimate interest. That covers security records, the sign-in checks, logs, error reports, notes you send from the app, counting visits, the name of the advert that brought you, the details of people without an account in an expense group, the log of receipts read, emails about this notice, the record of news emails you have stopped, the one-way code for a website sign-up, the email address of someone given view-only access, and the record of access that has ended.** Tell us why it affects you. We will stop unless we have a strong reason to carry on, such as keeping other people's accounts secure.",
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
          "Version 0.26, 26 December 2026: says that an AI app you connect can read your past pay, or the expense groups you are in, if you share them with it. It gets other people's names only if you also turn on Show names and details.",
          "Version 0.25, 26 December 2026: adds the emails we send about a Flump Plus plan you pay for on the web, and the record we keep of them.",
          "Version 0.24, 26 December 2026: adds the advert that brought you. If you come from one of our adverts and create an account, we save the advert's name with it, unless you reject that when we ask. You can remove it in Settings.",
          'Version 0.23, 26 December 2026: removes the line that said Flump is in a test phase, and the word "preview" from three headings. What we hold and how we use it stay the same.',
          "Version 0.22, 25 December 2026: adds view-only access: what we hold when you let someone look at your figures, what they can see, how to stop it, how long we keep it, and a section for the person given access.",
          "Version 0.21, 25 December 2026: our phone app can now also give RevenueCat your account reference from the screens for setting up with an AI app, not only from Settings. It still does so only when you choose to see the plans or restore purchases.",
          "Version 0.20, 24 December 2026: adds sharing a household with one other person: what we hold, what each of you can see, how to stop, how long we keep it and what a copy of your data leaves out.",
          "Version 0.19, 24 December 2026: adds past pay. When your pay changes, we keep the amount you had before and the month the new amount began. We do this so that you can see your pay over time. We keep these from the day this version is published. You can add, correct or remove past amounts.",
          "Version 0.18, 24 December 2026: adds that any AI app you approve can propose changes, with no separate switch for it, and that we delete the record of an AI app 90 days after you disconnect it. Adds our registration number with the ICO, the UK's data protection regulator.",
          "Version 0.17, 24 December 2026: removes AI answers, which Flump does not offer. Version 0.10 had added them. Anthropic now only reads receipts, if you turn that on.",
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
