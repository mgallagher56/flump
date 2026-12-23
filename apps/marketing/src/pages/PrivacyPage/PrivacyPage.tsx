import { BUSINESS_DETAILS } from "@flump/business-details";
import type { FC } from "react";
import {
  ContactEmail,
  ExternalLink,
  LegalLink,
  LegalPage,
  LegalSection,
} from "../../components/LegalPage/LegalPage";
import { versionHistory } from "./PrivacyPage.styles";

const SUBJECT = "Privacy request";

/**
 * Privacy notice (E19 C1). Every statement here was checked against the code and the hosting
 * settings on the page's version date; the evidence and the reviewer's verdict are in
 * docs/legal/legal-pages-review.md. Change the wording and the version in
 * `@flump/business-details` together.
 */
export const PrivacyPage: FC = () => (
  <LegalPage
    description="What personal data Flump holds, why, where it is kept, how long for, and how to get a copy or delete it."
    intro="What Flump holds about you, why, where it is kept and for how long, and what you can do about it."
    page="privacy"
  >
    <LegalSection id="who" title="Who is responsible for your data">
      <p>
        Flump is run by {BUSINESS_DETAILS.legalName.value} (&quot;we&quot;, &quot;us&quot;). We
        decide how and why your personal data is used, which makes us the &quot;controller&quot;
        under UK data protection law.
      </p>
      <ul>
        <li>Address: {BUSINESS_DETAILS.registeredOffice.value}</li>
        <li>
          Email: <ContactEmail subject={SUBJECT} />
        </li>
      </ul>
      <p>
        Flump is in a test phase with a small number of invited people. This notice describes how
        Flump works today.
      </p>
    </LegalSection>

    <LegalSection id="what" title="What we hold and why">
      <p>
        UK GDPR lets us use personal data only with a lawful reason, called a &quot;lawful
        basis&quot;. Each group below names the one we rely on.
      </p>

      <h3>Your sign-in</h3>
      <p>
        Your email address, your name and your password, which is stored in a scrambled form that
        cannot be read back. Our sign-in provider, WorkOS, holds these. We use them to let you in
        and to keep your account yours. Lawful basis: our contract with you (the{" "}
        <LegalLink to="/terms">terms of use</LegalLink>).
      </p>
      <p>
        Flump has its own sign-in page, and our phone app has its own sign-in screen. When you use
        one, we give WorkOS the email address you type, so that it can find your account and email
        you a code. We check the code you type ourselves, and pass a right one to WorkOS to sign you
        in. We also give WorkOS your internet address and a description of your browser or phone, so
        that it can stop sign-ins that look wrong.
      </p>
      <p>
        Cloudflare checks that you are a person and not a program. Its check runs on the sign-in
        page, or in a small web page inside our phone app. It reads your internet address and
        details of your browser and device. We also send Cloudflare your internet address when we
        ask whether the check passed. We do not send Cloudflare your email address or your code.
      </p>
      <p>
        We count requests for codes and tries at codes, so that nobody can guess their way in or
        fill your inbox. The counters are kept under one-way codes of your email address and
        internet address. For each code we keep a one-way code of it and WorkOS&apos;s reference for
        the attempt, not your email address. After you sign in with a code, your browser or phone
        keeps a sealed pass. It holds your email address and signs nobody in. It stops a stranger
        from using up your sign-in tries. Lawful basis for sending and checking the code: our
        contract with you. Lawful basis for the rest: our legitimate interest in keeping accounts
        safe and stopping misuse.
      </p>
      <p>
        You can change the email address you sign in with. WorkOS emails a code to the new address,
        and makes the change when you enter the code. We then send one email to the old address to
        say that it no longer signs in. That email never shows the new address. Our own database
        holds neither address. Lawful basis: our contract with you.
      </p>

      <h3>The figures and details you enter</h3>
      <p>Everything you type into Flump or import from a spreadsheet. That can include:</p>
      <ul>
        <li>your name, country, tax region, birth year and employment type</li>
        <li>
          the number of children you get Child Benefit for, if you choose to save it. We never ask
          for their names or ages
        </li>
        <li>your pay, housing costs, mortgage, pension and savings details</li>
        <li>your accounts and debts, their balances and their monthly history</li>
        <li>the months in which you started or finished a monthly check-in</li>
        <li>budget entries, goals and your retirement plan</li>
        <li>income and cost records by tax year, with any notes and receipt files you add</li>
        <li>
          work logs, invoices and invoicing settings, such as your business name, address, email
          address and VAT number
        </li>
      </ul>
      <p>
        We use these to show your figures and work out estimates from them. Lawful basis: our
        contract with you.
      </p>
      <p>
        Notes are free text. Please leave out health details and anything else sensitive that Flump
        does not need.
      </p>

      <h3>Accounts and costs you share with someone</h3>
      <p>
        You can mark an account, a debt or a budget line as joint. You then set your share of it.
        Flump then counts your share in your figures. We hold that it is joint and your share, as a
        percentage. Flump does not ask who the other person is, and it does not link or invite them.
        The whole balance of a joint account is held on your account only. If you type
        someone&apos;s name into a name or a note, we hold that as part of your figures. Lawful
        basis: our contract with you.
      </p>

      <h3>Group expenses (preview)</h3>
      <p>
        You can keep a list of what a group of people spends, such as on a trip. For each group we
        hold:
      </p>
      <ul>
        <li>its name and currency</li>
        <li>
          a name for each person in it. A first name or nickname is enough. We never ask for their
          email address, phone number or bank details
        </li>
        <li>which of those people have a Flump account, and when each joined</li>
        <li>
          each cost: what it was for, the amount, the date, who paid and each person&apos;s part. If
          it was in another currency, also the amount in that currency and the rate used
        </li>
        <li>the payments people say they have made to each other</li>
        <li>a list of who added, changed or deleted what, and what it was before</li>
      </ul>
      <p>
        Everyone in the group who has a Flump account can see all of this, and can add, change and
        delete its costs and payments. They never see your other figures or your email address.
      </p>
      <p>
        Anyone in the group with an account can turn on a link to it. While the link is on, anyone
        who has it can see the names, costs and payments without an account. Without an account they
        cannot change anything, and they do not see the list of who changed what. If they sign in to
        a Flump account, they can join the group under a name that has no account yet. They are then
        in the group like everyone else. Anyone in the group with an account can turn the link off.
        Someone who joined before them can also end their access.
      </p>
      <p>
        Lawful basis: our contract with you. For the people in a group who have no Flump account,
        our legitimate interest, and that of the people who use Flump, in keeping track of what a
        group has spent. The section{" "}
        <LegalLink to="/privacy#expense-groups">If someone added you to an expense group</LegalLink>{" "}
        is for them.
      </p>

      <h3>The AI connection (preview)</h3>
      <p>
        If you create an AI connection, we hold its name, what it is allowed to read and whether it
        may propose changes. We also hold when it expires and when it was last used. We hold a
        scrambled form of its access token, never the token itself. If it proposes changes, we hold
        them until you save them or they are cleared. When you save changes, we keep what they
        replaced so that you can undo them. We also keep a log of each request your AI app makes:
        which tool, when, whether it worked, and the name the app gives for itself. The log holds no
        amounts and no free text. Lawful basis: our contract with you for the connection and its
        changes, and our legitimate interest in keeping accounts secure for the log.
      </p>

      <h3>AI answers (preview)</h3>
      <p>
        If you turn on AI answers, you can ask Flump&apos;s questions on the Budget page, such as
        &quot;How can I improve my budget?&quot;. An AI model writes the answer from your figures.
      </p>
      <p>
        To write it, we send Anthropic, which runs the AI model Claude, the figures that question
        needs. That is your budget&apos;s totals and some of its categories and lines. Each amount
        is rounded to the nearest £10. Flump&apos;s own labels, such as &quot;Bills 2&quot;, replace
        the names you gave them.
      </p>
      <p>
        We never send your name, your email address, account names or numbers, notes or any words
        you typed. Lines and categories that Flump recognises as debt or mortgage payments are not
        sent on their own.
      </p>
      <p>
        A second Claude model checks each answer before you see it, and so do Flump&apos;s own
        checks. Flump shows no answer that fails a check. The AI model does not write amounts: Flump
        adds them from your own figures.
      </p>
      <p>Answers are general ideas about your budget, not advice. What you change is up to you.</p>
      <p>
        We keep the latest answer to each question so that you can read it again. It is kept as text
        with no amounts. We also keep a log of each question you ask: which question, when, how it
        ended, and its size and cost to us. The log holds no figures and no answer text. It counts
        how many questions you have left this month.
      </p>
      <p>
        Lawful basis: your consent for sending your figures to Anthropic and keeping your answers.
        Our contract with you for counting your questions. Our legitimate interest in limiting cost
        and misuse for the rest of the log.
      </p>
      <p>
        You can turn AI answers off in Settings at any time. Your saved answers are deleted at once.
        We cannot take back what was already sent, but Anthropic deletes it within 30 days. It can
        keep it for up to 2 years if its safety checks flag it, or longer if the law requires.
      </p>

      <h3>Receipt reading (preview)</h3>
      <p>
        If you turn on receipt reading, you can ask Flump to fill in an expense from its receipt.
        You check what it filled in, and nothing is saved until you save it.
      </p>
      <p>
        To read it, we send the whole receipt to Anthropic, which runs the AI model Claude. We do
        this only when you press &quot;Fill in from receipt&quot;. We also say whether the expense
        is for self-employment or a rental property. This works for photos and other images only. We
        never send Anthropic a receipt that is a PDF.
      </p>
      <p>
        A receipt can show names and addresses, yours or other people&apos;s, part of a card number
        and what was bought. What was bought can point to health or other sensitive details. We do
        not hide any of that, so do not send a receipt you want to keep private. We do not add your
        name, your email address or the file&apos;s name.
      </p>
      <p>
        We keep a log of each receipt read: when, how it ended, and its cost to us. The log does not
        hold the receipt or anything read from it. If you save the expense and its receipt, we keep
        them with your other tax records.
      </p>
      <p>
        Lawful basis: your consent for sending the receipt to Anthropic. Our legitimate interest in
        limiting cost and misuse for the log.
      </p>
      <p>
        You can turn receipt reading off in Settings at any time. Deleting your financial data does
        not turn it off. We cannot take back what was already sent, but Anthropic deletes it within
        30 days. It can keep it for up to 2 years if its safety checks flag it, or longer if the law
        requires.
      </p>

      <h3>Security records</h3>
      <p>
        A record of sensitive actions on your account, such as creating or removing an AI
        connection, changing your sign-in email or deleting data. A record of permissions you gave
        and withdrew. The day you last used Flump. Counters that limit how many requests an account
        or an internet address can make, and how many confirm emails our website form sends to one
        email address. For that form, the counters hold one-way codes, not the addresses. Lawful
        basis: our legitimate interest in keeping Flump secure and stopping misuse.
      </p>
      <p>
        Which version of the terms you agreed to, which version of this notice we showed you, and
        when. We keep this until your account is deleted. Lawful basis: our legitimate interest in
        keeping a record of the agreement between us.
      </p>

      <h3>Server logs and error reports</h3>
      <p>
        Our servers log each request: the page or action, the time and whether it worked. Our
        hosting provider&apos;s network logs may also record your internet address. When something
        breaks, an error report goes to our error reporting provider, Sentry. Reports are set up to
        leave out your figures, your name, your email address, cookies and the contents of requests.
        Lawful basis: our legitimate interest in finding and fixing faults.
      </p>

      <h3>Invites</h3>
      <p>
        While Flump is invite-only, we keep the label we gave your invite link, which may be your
        name, and when you used it. Lawful basis: our legitimate interest in running a small test
        phase.
      </p>

      <h3>Messages you send us</h3>
      <p>
        If you email us, we keep your message and address to reply and to keep a record of what we
        did. Lawful basis: our legitimate interest in answering you, or a legal duty where your
        message uses one of your rights.
      </p>

      <h3>Notes you send from the app</h3>
      <p>
        If you use &quot;Send feedback&quot; in Flump, we keep the note you write and whether it is
        a bug, a problem or an idea. We also keep the page or screen you sent it from, the app
        version and whether you used the web, iOS or Android app. The note is linked to your
        account. Nothing else is sent with it: no figures, screenshots or other details from the
        app. We read notes with your sign-in email address so that we can reply to you. Please leave
        out account numbers and amounts unless they help explain it, and leave out health details or
        anything else sensitive. Lawful basis: our legitimate interest in finding and fixing faults
        and improving Flump.
      </p>
      <p>
        We may write our own summary of a note in our list of planned work. We keep that list on
        GitHub (GitHub, Inc., a US company) and may later keep it on a public board. The summary
        does not use your words and leaves out your name, your email address and anything else that
        identifies you.
      </p>

      <h3>Flump Plus and payments</h3>
      <p>
        If you buy Flump Plus on the web, you pay through Stripe Checkout. Stripe collects your card
        details itself. We never see or store your full card number.
      </p>
      <p>
        We keep the reference Stripe gives you as its customer. For each plan you have had, we keep
        whether it is monthly or annual, and Stripe&apos;s reference for it. We also keep whether it
        is on, the date it is paid until and why it ended, if it has. If we give you Flump Plus
        ourselves, we keep that too. We also keep a log of the payment messages Stripe and
        RevenueCat send us: each message&apos;s reference, its type and when it came. The log holds
        no details about you. Lawful basis: our contract with you.
      </p>
      <p>
        If you buy Flump Plus in our phone app, you pay through the App Store or Google Play. We
        hear about the purchase from RevenueCat, a service that checks store purchases for us. Our
        phone app gives RevenueCat a reference to your Flump account when you choose &quot;See
        plans&quot; or &quot;Restore purchases&quot; in Settings, under &quot;Security&quot;,
        whether or not you buy. That lets a purchase be matched to your account. Until then, our
        phone app does not give RevenueCat your account reference. For each purchase we keep the
        same details as for a Stripe plan, with the store&apos;s reference in place of
        Stripe&apos;s. Lawful basis: our contract with you, and the steps you ask us to take before
        you buy.
      </p>
      <p>
        Flump Plus for two lets one person pay for another. If you pay for two, or somebody else
        pays for you, we keep which account pays for which, the date the second person joined and,
        if it has been set, the date their place ends. We also keep whether a plan is for one person
        or two. We do not tell either of you who the other is. The person who pays can see that
        somebody has joined, the date they joined, the date their place ends and whether the place
        is free. The second person can see that somebody else pays, and the date their Flump Plus is
        paid until or ends. If you make a link to your plan, we keep a scrambled copy that cannot be
        turned back into the link, and the date it stops working. Lawful basis: our contract with
        each of you.
      </p>
      <p>
        If a payment is disputed, or Stripe warns us of possible fraud, we add a note of it to the
        record of sensitive actions described below.
      </p>

      <h3>Emails about changes to our terms or this notice</h3>
      <p>
        If our terms of use or this notice change by more than a wording fix, we email your sign-in
        email address. We keep a record of each change we told you about and when, or why we could
        not email you. This stops us sending the same email twice. Lawful basis for emails about our
        terms: our contract with you, which says we will email you. Lawful basis for emails about
        this notice: our legitimate interests in telling you how we use your data.
      </p>

      <h3>News and offers by email</h3>
      <p>
        If you ask us to, we email you about new features, releases and offers from Flump. You can
        ask on our website, when you first sign up, or in Settings. We keep a record of your choice:
        the wording you agreed to, when and where you agreed, and when you stopped. Your email
        address for these emails is held on a list at Resend, not in our database. If you have an
        account, we take the address from your sign-in. If you ask on our website, we first send one
        email to check the address is yours. We add you only when you confirm. We then keep a
        one-way code made from your address with your record, never the address itself. If you have
        an account, we make the same code from your sign-in email address to find a website sign-up
        that is yours. That lets Settings show and stop those emails, stops us emailing an address
        you have stopped on our website, and lets deleting your account remove them. We do not
        record whether you open these emails or select their links. We do not share the list. Lawful
        basis: your consent. For the one-way code, our legitimate interests in applying your choice
        to every sign-up that is yours. After you stop, we keep the record under our legitimate
        interests in showing we had your permission and in not emailing you again.
      </p>

      <h3>Counting visits</h3>
      <p>
        We count visits to our website, to the Flump app and to our phone app, to know which pages
        and parts of Flump are used, so that we can improve them. We use our own copy of a counting
        tool, Umami, which sets no cookie. For each page you open, it records:
      </p>
      <ul>
        <li>the page address, without anything after a question mark</li>
        <li>
          the site you came from, if your browser says, kept only as that site&apos;s address
          without the page
        </li>
        <li>your browser, operating system, type of device, screen size and language</li>
        <li>your country, region and city, worked out from your internet address</li>
        <li>
          a few named actions, such as finishing setup, with the step or page they happened on
        </li>
      </ul>
      <p>
        Our phone app sends less. It sends the name of the screen you open, your phone&apos;s system
        and its main version number, whether it is a phone or a tablet, and your language. It sends
        no screen size and no site you came from. Your country, region and city are worked out in
        the same way. Our phone app counts nothing until you sign in.
      </p>
      <p>
        Your internet address is not kept. A visitor code made from your internet address and
        browser changes every day, so the tool does not link your visits from one day to the next.
        It never records your figures, your name or your email address, and it is not linked to your
        account. Lawful basis: our legitimate interest in knowing which parts of Flump are used, so
        that we can improve them.
      </p>
      <p>
        You can stop your visits being counted at any time, for free. On our website, press
        &quot;Don&apos;t count my visits&quot; on the{" "}
        <LegalLink to="/cookies">cookies page</LegalLink>. In the Flump app, switch off &quot;Count
        my visits&quot; in Settings. Or turn on your browser&apos;s setting that asks sites not to
        track you, which covers our website and the Flump app. In our phone app, switch off
        &quot;Count my visits&quot; in Settings, under &quot;Data&quot;. That choice is kept on your
        phone. If you delete the app and install it again, switch it off again.
      </p>

      <h3>What we do not hold</h3>
      <ul>
        <li>Flump does not connect to your bank and holds no bank login.</li>
        <li>
          Flump never sees or stores your full card number. Stripe, Apple or Google holds your card
          details.
        </li>
        <li>Flump uses no advertising or tracking tools and builds no advertising profile.</li>
        <li>
          Flump makes no decisions about you by automated means that have a legal or similar effect.
        </li>
      </ul>
    </LegalSection>

    <LegalSection id="clients" title="Details about your clients">
      <p>
        If you use invoicing, you can add details about the people or businesses you work for. On an
        invoice this is the client&apos;s name and, if you add them, their email address and postal
        address. On a work log entry it is the client&apos;s name, if you add it.
      </p>
      <p>
        These details are about your clients, not you. You decide what goes in, and we store it for
        you so that you can make invoices and keep track of your work. The{" "}
        <LegalLink to="/terms#client-details">terms of use</LegalLink> set out how we handle it on
        your behalf.
      </p>
      <ul>
        <li>We do not contact your clients and we do not send them invoices.</li>
        <li>We do not use their details for anything else.</li>
        <li>
          The AI connection can read your invoices and work logs, but never your clients&apos; email
          or postal addresses. It reads a client&apos;s name only if you include names.
        </li>
        <li>
          If you let the AI connection propose changes, it can propose client details on a draft
          invoice. Nothing is saved until you save it in Flump.
        </li>
        <li>
          If you add a paid invoice to your tax records, that record&apos;s name includes the
          client&apos;s name. The AI connection can read it only if you include names.
        </li>
        <li>They are in the copy of your data that you can download.</li>
        <li>
          In the app on your phone, your clients&apos; details are shown but not kept on the phone.
          If you share an invoice as a PDF or export a CSV file, the app makes the file, passes it
          to your phone&apos;s share menu and deletes its own copy when the menu closes. Where the
          file goes after that is up to you.
        </li>
        <li>
          They are deleted when you delete a draft invoice or a work log entry, delete your
          financial data or delete your account. Issued and paid invoices cannot be deleted one at a
          time.
        </li>
      </ul>
      <p>
        If you are a client of someone who uses Flump, ask them first, because they decide what is
        stored. If you write to us, we pass your request to them where we can identify them.
      </p>
    </LegalSection>

    <LegalSection id="expense-groups" title="If someone added you to an expense group">
      <p>
        Someone who uses Flump can add you to an expense group by name, even if you do not use Flump
        yourself. This section is for you.
      </p>
      <ul>
        <li>
          <strong>What we hold:</strong> the name they gave you, the costs you paid or have a part
          in, and the payments they say you made or got. It came from the people in the group. We do
          not have your email address or phone number, so we cannot tell you ourselves.
        </li>
        <li>
          <strong>Why:</strong> so that the group can see who owes what. We use it for nothing else.
          Lawful basis: our legitimate interest, and that of the group, in keeping track of what the
          group has spent.
        </li>
        <li>
          <strong>Who can see it:</strong> the people in the group who have a Flump account, and
          anyone who has the group&apos;s link while it is on. Someone with the link and a Flump
          account can join the group under a name that has no account yet, and yours may be one.
          Flump&apos;s servers are run by Railway, as set out below.
        </li>
        <li>
          <strong>How long we keep it:</strong> for as long as the group is kept. &quot;How long we
          keep it&quot; below says when a group is deleted.
        </li>
        <li>
          <strong>To change it:</strong> ask someone in the group who has a Flump account. They can
          change your name, correct a cost or turn the link off. If the wrong person has joined
          under your name, someone who was in the group before them can end their access.
        </li>
        <li>
          <strong>Your rights:</strong> you have the rights listed under{" "}
          <LegalLink to="/privacy#rights">Your rights</LegalLink>, including the right to object.
          Email <ContactEmail subject={SUBJECT} /> and tell us the group&apos;s name and yours, or
          send us its link, so that we can find it. You can also{" "}
          <LegalLink to="/privacy#complaints">complain</LegalLink>.
        </li>
      </ul>
    </LegalSection>

    <LegalSection id="sharing" title="Who we share data with">
      <p>We do not sell personal data, and we do not share it for advertising.</p>
      <p>
        <strong>People in your expense groups.</strong> If you use Group expenses, the other people
        in a group see what is in it, as set out above. So does anyone who has its link while the
        link is on.
      </p>
      <p>These companies process data for us, under a contract with each:</p>
      <ul>
        <li>
          <strong>Railway</strong> (Railway Corporation, a US company) runs our servers and
          database, so it holds everything described above except your password.
        </li>
        <li>
          <strong>WorkOS</strong> (WorkOS, Inc., a US company) runs sign-in, so it holds your email
          address, name, password in scrambled form and sign-in sessions.
        </li>
        <li>
          <strong>Cloudflare</strong> (Cloudflare, Inc., a US company) checks that a person, not a
          program, is signing in on Flump&apos;s own page or screen. It receives your internet
          address and details of your browser and device. We do not send it your email address.
          Cloudflare may also use what its check sees to improve the check. For that it is a
          controller in its own right, under its own privacy notice.
        </li>
        <li>
          <strong>Sentry</strong> (Functional Software, Inc., a US company) receives error reports.
        </li>
        <li>
          <strong>Resend</strong> (Resend, Inc., a US company) sends our emails, so it receives your
          email address and the email we send you. If you ask for news and offers by email, it also
          holds our list, with your email address and whether you have stopped the emails.
        </li>
        <li>
          <strong>RevenueCat</strong> (RevenueCat, Inc., a US company) checks Flump Plus purchases
          made in our phone app. It receives a reference to your Flump account when you choose to
          see the plans or restore purchases in our phone app, whether or not you buy. If you buy,
          it also receives the store&apos;s record of what you bought. It never receives your
          figures.
        </li>
        <li>
          <strong>Anthropic</strong> (Anthropic, PBC, a US company) writes AI answers and reads
          receipts, if you turn them on. For AI answers it receives the rounded figures and labels
          described above, never your name or email address. For receipt reading it receives the
          whole receipt you chose. It does not use either to train its AI models.
        </li>
      </ul>
      <p>
        <strong>Stripe.</strong> If you buy Flump Plus on the web, Stripe handles the payment. We
        give Stripe a reference to your Flump account, never your figures. Stripe collects your card
        details and any contact details it asks for itself. Stripe processes payments for us. For
        some purposes, such as stopping fraud and meeting its own legal duties, it decides how to
        use your details. For those it is a controller in its own right, under its own privacy
        notice.
      </p>
      <p>
        <strong>Apple and Google.</strong> If you buy Flump Plus in our phone app, the App Store or
        Google Play handles the payment. It collects your payment details itself, under its own
        terms and privacy notice, and is a controller in its own right for them.
      </p>
      <p>
        <strong>Exchange rates.</strong> We get the day&apos;s exchange rates from Frankfurter, a
        public service. We send it a date and a list of currencies, and nothing about you.
      </p>
      <p>
        <strong>Your AI app.</strong> If you set up an AI connection, Flump sends answers built from
        your saved figures to the AI app you connected. It does so each time that app asks. You
        choose what the connection can read, and names and labels are left out unless you choose to
        include them. If you switch it on, your AI app can also propose changes to your figures and
        records, including deletes. Nothing is saved until you tick the changes you want and save
        them in Flump. The company behind your AI app handles what it receives under its own terms.
        We cannot take it back once sent. You can remove the connection in Settings at any time.
      </p>
      <p>
        We may also have to share data where the law requires it, such as a court order. If Flump
        were ever transferred to a new owner, we would tell you before your data moved.
      </p>
    </LegalSection>

    <LegalSection id="where" title="Where your data is kept">
      <p>
        Our servers and database are in the EU, in the Netherlands. All seven providers above are
        United States companies. They can handle your data in the United States. Anthropic writes AI
        answers and reads receipts in the United States. Stripe also handles data in the United
        States. So your data leaves the UK.
      </p>
      <p>
        UK law recognises the EU as protecting personal data adequately, so data kept in the
        Netherlands needs no extra safeguard. Data that reaches a United States company does need
        one. For each provider it is one of two things. One is the UK-US data bridge, for providers
        certified under the UK extension to the Data Privacy Framework. The other is the UK addendum
        to the standard contractual clauses, in our contract with that provider. Email us to ask
        which applies to each provider.
      </p>
    </LegalSection>

    <LegalSection id="how-long" title="How long we keep it">
      <ul>
        <li>
          <strong>Your account and figures:</strong> until you delete them. You can delete single
          items, all your financial data, or your whole account.
        </li>
        <li>
          <strong>Expense groups:</strong> until the last person in the group who has a Flump
          account leaves it or deletes their account. Then the whole group is deleted. Until then, a
          cost that someone deletes is kept and marked as deleted, so that it can be put back. A
          deleted payment goes, and the list of who changed what notes it. If you leave a group,
          your name and your costs stay in it for the others. If you delete your account, your name
          is removed from the group, which shows &quot;Former member&quot; in its place, and the
          costs stay. Deleting your financial data does not delete your groups. In our phone app, a
          copy of your groups is kept on the phone for up to 7 days, or until you sign out if that
          is sooner, so that you can add a cost with no signal.
        </li>
        <li>
          <strong>When you delete your account:</strong> your data is removed from our database
          straight away and your sign-in is removed from WorkOS. We keep one record that an account
          was deleted, for 24 months. It holds a one-way code, not your details. If you have a
          customer record at Stripe, we cancel any subscription at once and ask Stripe to delete the
          record. We keep trying until that is done. Stripe may keep its own records of your
          payments, under its own privacy notice. If you have chosen to see the plans or restore
          purchases in our phone app, RevenueCat may hold a record for us with your account
          reference and what you bought. We do not record whether it does. So we ask RevenueCat to
          delete any record under your account reference, and keep trying until that is done. Until
          then we keep your account reference so that we can ask. The store keeps its own records,
          under its own privacy notice. Deleting your account does not cancel a store subscription.
          You cancel it in the store where you bought it.
        </li>
        <li>
          <strong>Flump Plus records:</strong> until you delete your account. Deleting your
          financial data does not delete them or end Flump Plus.
        </li>
        <li>
          <strong>Who shares a Flump Plus for two plan:</strong> until the second person leaves,
          their place ends, either of you deletes your account, or the person who pays changes to a
          plan for one. If a plan for two ends, we keep the second person&apos;s place for up to 30
          days in case the plan starts again. A link that is not used is deleted after it stops
          working.
        </li>
        <li>
          <strong>The record of emails about changes:</strong> until you delete your account.
        </li>
        <li>
          <strong>Emails we send you:</strong> Resend keeps a record of each one, with your email
          address, for the limited period its plan sets. If you change your sign-in email, that
          includes the email to your old address.
        </li>
        <li>
          <strong>News and offers by email:</strong> while you get them, Resend holds your email
          address and we keep the record of your choice. If you stop, Resend keeps your address,
          marked as stopped, for 12 months, so that you are not emailed again. Then we remove it.
          Without an account, we delete the record of your choice at the same time. With an account,
          we keep it until you delete your account. Deleting your account removes the record and
          your address from the list. We keep trying until that is done. The one-way code goes when
          the record goes. If you ask on our website and do not confirm, you are never added. We
          then keep only a one-way code of your address, for up to a day, to limit the emails sent
          to it.
        </li>
        <li>
          <strong>The log of payment messages from Stripe and RevenueCat:</strong> it holds no
          details about you. We have not yet set a period for removing it.
        </li>
        <li>
          <strong>
            AI connection log, removed AI connections and the record of sensitive actions:
          </strong>{" "}
          13 months, or until you delete your account if that is sooner.
        </li>
        <li>
          <strong>AI answers:</strong> the latest answer to each question, until you turn AI answers
          off, delete your financial data or delete your account.
        </li>
        <li>
          <strong>The log of AI questions:</strong> 13 months, or until you delete your account if
          that is sooner. Deleting your financial data does not delete it.
        </li>
        <li>
          <strong>What we send Anthropic for an AI answer:</strong> Anthropic deletes it within 30
          days. It can keep it for up to 2 years if its safety checks flag it, or longer if the law
          requires.
        </li>
        <li>
          <strong>The log of receipts read:</strong> 13 months, or until you delete your account if
          that is sooner. Deleting your financial data does not delete it.
        </li>
        <li>
          <strong>What we send Anthropic to read a receipt:</strong> Anthropic deletes it within 30
          days. It can keep it for up to 2 years if its safety checks flag it, or longer if the law
          requires.
        </li>
        <li>
          <strong>Your record of permissions:</strong> until you delete your account.
        </li>
        <li>
          <strong>Spreadsheet imports:</strong> the uploaded copy is removed 30 days after its last
          change.
        </li>
        <li>
          <strong>Changes an AI connection proposes:</strong> changes you do not save are cleared
          after 7 days. You can undo a saved set of changes for 30 days. The set, with what it
          replaced, is removed 30 days after its last change.
        </li>
        <li>
          <strong>Copies kept so we can undo an update to Flump:</strong> up to 90 days.
        </li>
        <li>
          <strong>Unused accounts:</strong> if you do not use Flump for 24 months, we treat the
          account as unused and may delete it.
        </li>
        <li>
          <strong>Invite records:</strong> for as long as you are in the test phase, then 30 days.
          An unused link is removed 30 days after it is cancelled or expires.
        </li>
        <li>
          <strong>Sign-in codes:</strong> a code works for 10 minutes. Our record of it is removed
          when you use it, when the next code is sent, or by our daily clean-up.
        </li>
        <li>
          <strong>The sign-in pass in your browser or on your phone:</strong> 180 days after you
          last signed in with a code. It is removed sooner if you delete your account there.
        </li>
        <li>
          <strong>What Cloudflare keeps from its check:</strong> for the limited period its terms
          set.
        </li>
        <li>
          <strong>Request counters:</strong> each lasts one day at most and is removed shortly
          after.
        </li>
        <li>
          <strong>Backups:</strong> any backup of the database is kept for a limited period. Deleted
          data can stay in a backup until it expires. We will state the period here once scheduled
          backups are running.
        </li>
        <li>
          <strong>Server logs and error reports:</strong> for the limited period our providers&apos;
          plans keep them.
        </li>
        <li>
          <strong>Counting visits:</strong> 25 months.
        </li>
        <li>
          <strong>Messages you send us:</strong> for as long as we need to deal with them and to
          keep a record of what we did.
        </li>
        <li>
          <strong>Notes you send from the app:</strong> for 12 months after you send them, or less
          if we delete them or you delete your account. Deleting your financial data does not delete
          them. A summary already in our list of planned work stays, as it does not identify you.
        </li>
      </ul>
    </LegalSection>

    <LegalSection id="rights" title="Your rights">
      <p>You have these rights over your personal data. Using them costs nothing.</p>
      <ul>
        <li>
          <strong>Get a copy.</strong> In Flump, open Settings, then &quot;Data and export&quot;,
          then &quot;Download your data&quot;. You get one file with the data in your account. Your
          sign-in details are held by WorkOS and are not in the file, so email us for those. The
          file includes your Flump Plus records. Your card details are held by Stripe, Apple or
          Google and are not in the file. The file includes your saved AI answers, the log of AI
          questions and the log of receipts read. You can also choose &quot;Download
          spreadsheet&quot;. It has the same data, apart from your receipt files and any entry too
          long for one cell. It says where each one was left out. For an expense group, both have
          your own name, the costs you paid or have a part in and your payments, and no one
          else&apos;s name. The list of who changed what is not in it. Ask us.
        </li>
        <li>
          <strong>Correct it.</strong> Change any figure or detail in Flump, or ask us.
        </li>
        <li>
          <strong>Delete it.</strong> In Settings, under &quot;Data and export&quot;, you can delete
          your financial data or your whole account.
        </li>
        <li>
          <strong>Take it elsewhere.</strong> The download is a JSON file and the spreadsheet is a
          CSV file. Other software can read both.
        </li>
        <li>
          <strong>Limit how we use it.</strong> You can ask us to pause using your data while a
          question about it is sorted out.
        </li>
        <li>
          <strong>Withdraw a permission.</strong> Remove an AI connection in Settings and it stops
          working at once. Turn off AI answers in Settings and we stop sending your figures and
          delete your saved answers. Turn off receipt reading in Settings and we stop sending
          receipts. Turn off news and offers by email in Settings, or use the link in any of those
          emails, and they stop at once.
        </li>
      </ul>
      <p>
        <strong>
          You can object to any use that rests on our legitimate interest. That covers security
          records, the sign-in checks, logs, error reports, invite records, notes you send from the
          app, counting visits, the details of people without an account in an expense group, the
          cost part of the log of AI questions, the log of receipts read, emails about this notice,
          the record of news emails you have stopped and the one-way code for a website sign-up.
        </strong>{" "}
        Tell us why it affects you. We will stop unless we have a strong reason to carry on, such as
        keeping other people&apos;s accounts secure.
      </p>
      <p>
        To use a right that Flump has no button for, email <ContactEmail subject={SUBJECT} />. We
        answer within one month. We may ask for something to confirm it is you.
      </p>
    </LegalSection>

    <LegalSection id="complaints" title="Complaints">
      <p>
        If you think we have handled your data wrongly, email{" "}
        <ContactEmail subject="Data protection complaint" />. We will confirm we have your complaint
        within 30 days, look into it and tell you the outcome without undue delay.
      </p>
      <p>
        You can also complain to the UK&apos;s data protection regulator, the ICO, at any time:{" "}
        <ExternalLink href="https://ico.org.uk/make-a-complaint/">
          ico.org.uk/make-a-complaint
        </ExternalLink>
        .
      </p>
    </LegalSection>

    <LegalSection id="other" title="Other things to know">
      <ul>
        <li>
          <strong>Do you have to give us data?</strong> You need an email address to have an
          account. Everything else is your choice, but Flump can only work things out from figures
          you enter.
        </li>
        <li>
          <strong>Age.</strong> Flump is for people aged 18 or over. We do not knowingly let a child
          have an account. The number of children you get Child Benefit for, if you save it, does
          not name or describe any child. An expense group can name a child, such as on a family
          trip. We hold only the name you type and their costs, so a first name or nickname is
          enough.
        </li>
        <li>
          <strong>Security.</strong> See <LegalLink to="/security">Security and privacy</LegalLink>{" "}
          for what Flump can and cannot do with your figures.
        </li>
        <li>
          <strong>Cookies.</strong> See{" "}
          <LegalLink to="/cookies">Cookies and browser storage</LegalLink> for what Flump keeps in
          your browser.
        </li>
      </ul>
    </LegalSection>

    <LegalSection id="changes" title="Changes to this notice">
      <p>
        When this notice changes, we put the new version and its date at the top of this page. If a
        change affects how we use data you have already given us, we will tell you before it takes
        effect.
      </p>
      <ul className={versionHistory()}>
        <li>
          Version 0.16, 23 December 2026: adds changing the email address you sign in with, and the
          email we send to the old address when you do. Adds Flump&apos;s own sign-in page: what we
          give WorkOS, the check by Cloudflare, the counts of sign-in tries and the pass your
          browser or phone keeps. This page can be in use from the day this version is published.
        </li>
        <li>
          Version 0.15, 23 December 2026: adds Flump Plus for two: what we keep when one person pays
          for another, what each of you can see, and how long we keep it.
        </li>
        <li>
          Version 0.14, 23 December 2026: adds Group expenses: what we hold about a group, who can
          see it, how long we keep it, and what someone can do if they were added to a group.
          Receipt reading now takes photos and other images only, so a PDF is never sent to
          Anthropic. Removes the line that said we did not know where Anthropic counts a PDF&apos;s
          length.
        </li>
        <li>
          Version 0.13, 22 December 2026: adds the number of children you get Child Benefit for,
          which you can choose to save. We never ask for names or ages. Adds news and offers by
          email, which we send only if you ask. Resend holds that list. Adds receipt reading, which
          sends a receipt to Anthropic only if you turn it on and ask. Adds that you can also
          download your data as a spreadsheet.
        </li>
        <li>
          Version 0.12, 22 December 2026: names the company that runs Flump, Flump Tech Ltd, and its
          address. Our phone app gives RevenueCat your account reference only when you choose to see
          the plans or restore purchases, no longer when you open Security in Settings. This
          replaces version 0.11&apos;s line about prices. No longer mentions a lifetime plan,
          because Flump Plus is now monthly or annual only.
        </li>
        <li>
          Version 0.11, 21 December 2026: adds counting visits to our website, the Flump app and our
          phone app with our own tool, which sets no cookie and keeps no internet address, and how
          to turn it off. Says our phone app gives RevenueCat your account reference when it asks
          for the prices of Flump Plus to show you. Says we ask RevenueCat to delete its record when
          you delete your account.
        </li>
        <li>
          Version 0.10, 21 December 2026: adds AI answers, what we send Anthropic to write them, and
          how long we keep answers and the log of AI questions. Adds Anthropic.
        </li>
        <li>
          Version 0.9, 20 December 2026: adds Flump Plus payments through Stripe and our phone app,
          what we keep about your plan and how long we keep it. Adds Resend and RevenueCat, and the
          emails we send about changes to our terms or this notice.
        </li>
        <li>
          Version 0.8, 11 December 2026: adds the notes you send from the app with &quot;Send
          feedback&quot;, and how long we keep them.
        </li>
        <li>
          Version 0.7, 11 December 2026: says an AI connection you allow can propose changes for you
          to save, and how long we keep them. It also corrects what the AI connection can read about
          your clients.
        </li>
        <li>
          Version 0.6, 10 December 2026: says how the app on your phone handles your clients&apos;
          details, and the PDF and CSV files you share from it.
        </li>
        <li>
          Version 0.5, 2 December 2026: removed the two optional questions after a check-in. Flump
          no longer asks them and has deleted the answers.
        </li>
        <li>Version 0.4, 26 November 2026: added the two optional questions after a check-in.</li>
        <li>
          Version 0.3, 25 November 2026: request counters are removed shortly after their day.
        </li>
        <li>
          Version 0.2, 25 November 2026: adds the record of which terms you agreed to and which
          version of this notice we showed you.
        </li>
        <li>Version 0.1, 25 November 2026: first version, for the test phase.</li>
      </ul>
    </LegalSection>
  </LegalPage>
);
