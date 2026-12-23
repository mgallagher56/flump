import {
  AI_QUESTIONS_PER_MONTH,
  BUSINESS_DETAILS,
  FREE_PLAN_LIMITS,
  formatPrice,
} from "@flump/business-details";
import { PROJECTION_NOTICE } from "@flump/finance-engine/disclaimers";
import type { FC } from "react";
import {
  ContactEmail,
  LegalLink,
  LegalPage,
  LegalSection,
} from "../../components/LegalPage/LegalPage";
import { versionHistory } from "./TermsPage.styles";

const SUBJECT = "Flump terms";

/** Flump Plus prices from the one home of the figures, which Stripe charges too. */
const PRICE = BUSINESS_DETAILS.price.value;
const PRICE_FOR_TWO = BUSINESS_DETAILS.priceForTwo.value;

/**
 * Terms of use (E19 C2). The "guidance, not advice" line is the canonical `PROJECTION_NOTICE`.
 * Regulatory-status wording is the owner's (E7) and is not on this page. The evidence and the
 * reviewer's verdict are in docs/legal/legal-pages-review.md. Change the wording and the version in
 * `@flump/business-details` together.
 */
export const TermsPage: FC = () => (
  <LegalPage
    description="The terms for using Flump during its test phase: what Flump is, what it is not, what Flump Plus costs, and what each of us is responsible for."
    intro="The agreement between you and Flump while Flump is in its test phase."
    page="terms"
  >
    <LegalSection id="about" title="About these terms">
      <p>
        Flump is run by {BUSINESS_DETAILS.legalName.value} (&quot;we&quot;, &quot;us&quot;), of{" "}
        {BUSINESS_DETAILS.registeredOffice.value}. You can reach us at{" "}
        <ContactEmail subject={SUBJECT} />.
      </p>
      <p>
        These terms apply when you create an account or use Flump. If you do not agree to them,
        please do not use Flump.
      </p>
      <p>Flump is for people aged 18 or over who live in the UK.</p>
    </LegalSection>

    <LegalSection id="test-phase" title="Flump is in a test phase">
      <ul>
        <li>
          You can use Flump without paying. Flump Plus is an optional paid plan, set out in the
          section &quot;Flump Plus&quot;.
        </li>
        <li>
          Flump may change, have faults or be unavailable at times. We may add, change or remove
          features.
        </li>
      </ul>
    </LegalSection>

    <LegalSection id="guidance" title="Guidance, not advice">
      <p>
        <strong>{PROJECTION_NOTICE}</strong>
      </p>
      <ul>
        <li>
          Flump does not know your full circumstances and does not tell you what to do with your
          money.
        </li>
        <li>
          Tax figures are estimates for the tax years and nations shown on the page. They are not a
          tax return and not a calculation from HMRC.
        </li>
        <li>
          Mortgage, pension, savings and debt figures are estimates from your figures and the
          assumptions shown. They are not an offer or a decision from a lender or provider.
        </li>
        <li>
          Before a decision that depends on a figure, check it with the organisation concerned or
          with a qualified adviser.
        </li>
      </ul>
    </LegalSection>

    <LegalSection id="account" title="Your account">
      <ul>
        <li>Your account is for you alone. Keep your sign-in details to yourself.</li>
        <li>The figures you enter are yours to get right. Flump works from what you give it.</li>
        <li>Tell us if you think someone else has used your account.</li>
      </ul>
    </LegalSection>

    <LegalSection id="use" title="Using Flump fairly">
      <p>You agree not to:</p>
      <ul>
        <li>try to get into anyone else&apos;s account or data</li>
        <li>interfere with Flump, overload it, or get round its limits</li>
        <li>copy data out of Flump in bulk with automated tools, other than your own data</li>
        <li>enter details about other people that you have no right to share</li>
        <li>use Flump to break the law</li>
      </ul>
      <p>
        If you find a security problem, please report it as set out on{" "}
        <LegalLink to="/security">Security and privacy</LegalLink>.
      </p>
    </LegalSection>

    <LegalSection id="your-data" title="Your figures stay yours">
      <p>
        What you enter belongs to you. You give us permission to store and process it only to run
        Flump for you. The <LegalLink to="/privacy">privacy notice</LegalLink> says what we hold and
        why.
      </p>
    </LegalSection>

    <LegalSection id="ai" title="The AI connection (preview)">
      <ul>
        <li>
          The AI connection lets an AI app you choose ask Flump for answers built from your saved
          figures.
        </li>
        <li>
          You decide which AI app to connect, what it can read and whether it can propose changes.
          That app is run by another company under its own terms, and we are not responsible for
          what it does with the answers.
        </li>
        <li>
          Answers are calculations from your figures. What the AI app says about them is its own,
          and can be wrong.
        </li>
        <li>
          If you switch it on, your AI app can also propose changes to your figures and records,
          including deletes. It only proposes them and cannot save anything itself.
        </li>
        <li>
          Nothing is saved until you tick the changes you want and save them in Flump. Deletes and
          new business details need you to confirm a warning first.
        </li>
        <li>
          You are responsible for the changes you save, so check each one first. This does not
          change what we are responsible for in the section &quot;What we are responsible for&quot;.
        </li>
        <li>
          You can undo a saved set of changes for 30 days. Anything you have changed since stays as
          it is. A deleted draft invoice may not come back.
        </li>
        <li>You can remove a connection in Settings at any time.</li>
      </ul>
    </LegalSection>

    <LegalSection id="ai-answers" title="AI answers (preview)">
      <ul>
        <li>
          If you turn on AI answers, an AI model writes answers to Flump&apos;s questions from your
          figures.
        </li>
        <li>
          Answers are general ideas, not advice. They can be wrong or leave things out. What you
          change is up to you.
        </li>
        <li>
          Flump checks each answer and shows none that fails a check. Amounts in an answer come from
          your own figures, not from the AI model.
        </li>
        <li>
          The free plan includes {AI_QUESTIONS_PER_MONTH.free} questions a calendar month and Flump
          Plus includes {AI_QUESTIONS_PER_MONTH.plus}. A question we could not answer does not
          count.
        </li>
        <li>We may pause questions for a while, for example when demand is high.</li>
        <li>
          You can turn AI answers off in Settings at any time. The{" "}
          <LegalLink to="/privacy">privacy notice</LegalLink> says what we send and keep.
        </li>
      </ul>
    </LegalSection>

    <LegalSection id="group-expenses" title="Group expenses (preview)">
      <ul>
        <li>
          Group expenses keeps a list of what a group has spent and works out who owes what. It is
          free to use on every plan.
        </li>
        <li>
          It is a record only. Flump never holds or moves money. You pay each other yourselves,
          outside Flump, and marking a payment in Flump does not make one.
        </li>
        <li>
          The list of who pays whom is one way to settle up. How you settle is between the people in
          the group, and we are not part of any debt between you.
        </li>
        <li>
          Everyone in a group who has a Flump account can add, change and delete its costs, and add
          and delete its payments, and can turn its link on or off. Check a figure that matters to
          you.
        </li>
        <li>
          Anyone who has a group&apos;s link can see its names, costs and payments while the link is
          on. With a Flump account they can also join as one of the names, and then change the
          group. Share the link only with people the group trusts with that.
        </li>
        <li>
          Add only the names of people who would expect to be there. A first name or nickname is
          enough. The <LegalLink to="/privacy">privacy notice</LegalLink> says what we do with it.
        </li>
        <li>
          Exchange rates that Flump fills in are the day&apos;s reference rates. Your bank or card
          may have used another, so you can type your own.
        </li>
      </ul>
    </LegalSection>

    <LegalSection id="plus" title="Flump Plus">
      <p>
        Flump is free to use. The free plan lets you issue {FREE_PLAN_LIMITS.invoicesPerMonth}{" "}
        invoices a calendar month and attach {FREE_PLAN_LIMITS.receiptsPerTaxYear} receipts a UK tax
        year.
      </p>
      <ul>
        <li>
          Flump Plus removes those limits, includes the AI connection and gives you{" "}
          {AI_QUESTIONS_PER_MONTH.plus} AI answers a calendar month.
        </li>
        <li>
          Prices include VAT if any applies. Monthly is {formatPrice(PRICE.monthly)} a month and
          annual is {formatPrice(PRICE.annual)} a year. Both renew until you cancel.
        </li>
        <li>
          You buy Flump Plus on the web through Stripe Checkout. Stripe processes your card details.
          We never see or store your full card number.
        </li>
        <li>Before you pay, you tick that you want Flump Plus to start at once.</li>
        <li>
          You can cancel online at any time in Settings, under Manage subscription. Flump Plus then
          stays on until the end of the period you have paid for.
        </li>
        <li>
          You can change your mind within 14 days of your first payment and get a full refund. The
          section &quot;Flump Plus for two&quot; says what happens if you move to that plan later.
          To ask, use Send feedback in the menu.
        </li>
        <li>
          If you dispute a payment with your card provider and we lose the dispute, Flump Plus ends
          and any subscription is cancelled.
        </li>
        <li>
          If we change the price of a subscription, we will tell you at least 30 days before you pay
          the new price. You can cancel before then.
        </li>
        <li>
          If the app on your phone sells Flump Plus through the App Store or Google Play, their
          terms and refund routes apply to what you buy there.
        </li>
      </ul>
    </LegalSection>

    <LegalSection id="plus-for-two" title="Flump Plus for two">
      <p>
        Flump Plus for two is one plan that covers you and one other person. The section &quot;Flump
        Plus&quot; applies to it too.
      </p>
      <ul>
        <li>
          It costs {formatPrice(PRICE_FOR_TWO.monthly)} a month or{" "}
          {formatPrice(PRICE_FOR_TWO.annual)} a year. It renews until you cancel.
        </li>
        <li>
          You are the customer. You pay for both of you, and only you can change or cancel the plan.
        </li>
        <li>
          The other person has their own Flump account and agrees to these terms themselves. They
          pay us nothing.
        </li>
        <li>
          The two accounts share the payment and nothing else. Neither of you can see the
          other&apos;s account or figures, and Flump does not tell either of you who the other is.
          You can see whether somebody has joined and on what date.
        </li>
        <li>
          You make a link in Settings and give it to the other person yourself. It works once and
          for 7 days. Whoever opens it first can take the place, so give it only to the person you
          mean.
        </li>
        <li>
          One other person can have Flump Plus from your plan at a time. You can remove them in
          Settings. They keep Flump Plus for 14 days after that, or until your plan ends if that is
          sooner. You can then give the place to somebody else.
        </li>
        <li>
          The other person can leave at any time. Their Flump Plus from your plan then ends at once.
          What you pay stays the same.
        </li>
        <li>
          Flump Plus ends for the other person when it ends for you, including if you get a refund.
          It also ends for them at once if you delete your account. If you change to a plan for one,
          the change starts at the end of the time you have paid for, and their Flump Plus ends
          then.
        </li>
        <li>
          If you have a plan for one that you bought on the web, you can move to a plan for two. You
          pay for the change on the day you move. Stripe shows you the exact amount before you
          confirm.
        </li>
        <li>
          You can change your mind within 14 days of moving and get a full refund of what you paid
          to move. You then go back to your plan for one, and Flump Plus from your plan ends for the
          other person.
        </li>
        <li>
          If your Flump Plus comes from somebody else&apos;s plan, it stops when theirs does: when
          they stop paying, get a refund, change to a plan for one or delete their account. If they
          remove you, you keep it for 14 days, and your Settings show the date. Your account and
          what you have saved stay, on the free plan. You can buy your own Flump Plus at any time.
        </li>
      </ul>
    </LegalSection>

    <LegalSection id="client-details" title="Client details you add for invoicing">
      <p>
        If you add details about your clients, you are responsible for having a lawful reason to
        store them. For those details you are the &quot;controller&quot; and we are your
        &quot;processor&quot;. This covers client names, email addresses and postal addresses, for
        as long as you keep them in Flump. We agree to:
      </p>
      <ul>
        <li>
          use them only to provide invoicing and work logs to you, as these terms and your actions
          in Flump instruct
        </li>
        <li>
          act only on your instructions, unless the law requires otherwise, and tell you first where
          the law allows
        </li>
        <li>tell you if we think an instruction breaks data protection law</li>
        <li>keep them confidential and protect them with security measures suited to the risk</li>
        <li>
          use only the providers named in the <LegalLink to="/privacy">privacy notice</LegalLink>,
          on terms that protect the details, and update that list before a new provider starts
        </li>
        <li>stay responsible to you for what those providers do with the details</li>
        <li>send them outside the UK only with the safeguards described in the privacy notice</li>
        <li>help you answer a client who uses their data protection rights</li>
        <li>
          help you with security, breach reports and risk assessments that the law asks of you
        </li>
        <li>tell you without undue delay if a security incident affects them</li>
        <li>
          delete them when you delete a draft invoice or an entry, your financial data or your
          account
        </li>
        <li>let you download the details at any time, and answer reasonable checks you ask for</li>
      </ul>
      <p>
        If you object to a new provider, you can delete the details or your account before it
        starts.
      </p>
    </LegalSection>

    <LegalSection id="responsibility" title="What we are responsible for">
      <p>We will provide Flump with reasonable care and skill.</p>
      <p>
        <strong>
          Nothing in these terms limits what we are responsible for if our negligence causes death
          or personal injury. The same goes for fraud, and for anything else the law does not let us
          limit. Nothing in these terms affects your legal rights as a consumer.
        </strong>
      </p>
      <ul>
        <li>
          Flump may damage your device or your other digital content because we did not use
          reasonable care and skill. If so, we will repair the damage or pay you compensation.
        </li>
        <li>
          If we break these terms, we are responsible for loss you suffer that is a foreseeable
          result. Loss is foreseeable if it was clear it would happen, or if we both knew it might.
        </li>
        <li>We are not responsible for loss that was not foreseeable.</li>
        <li>
          We are not responsible for loss caused by events outside our reasonable control, or by
          your breaking these terms.
        </li>
        <li>
          If you use Flump for a business, such as invoicing, we are not responsible for lost
          profit, lost business or business interruption.
        </li>
      </ul>
      <p>
        Flump&apos;s figures are estimates and can be wrong, for example when a figure you entered
        is out of date or a tax rule has changed. This is why the section &quot;Guidance, not
        advice&quot; asks you to check a figure before a decision that depends on it.
      </p>
    </LegalSection>

    <LegalSection id="ending" title="Ending your account">
      <ul>
        <li>
          <strong>You can leave at any time.</strong> Delete your account in Settings, under
          &quot;Data and export&quot;. You can download your data first.
        </li>
        <li>
          If you have Flump Plus, deleting your account ends it. We cancel a subscription bought on
          the web straight away. You cancel one bought in our phone app in the store.
        </li>
        <li>
          If you pay for Flump Plus for two, deleting your account ends Flump Plus from your plan
          for the other person at once. It does not delete their account or anything in it.
        </li>
        <li>
          <strong>We can end or pause your account at once</strong> for a serious reason. That means
          you have broken the section &quot;Using Flump fairly&quot;, or your account puts Flump or
          other people at risk. We will tell you why, unless the law stops us.
        </li>
        <li>
          <strong>For any other reason,</strong> including closing the test phase, we will email you
          at least 30 days before, so that you can download your data.
        </li>
        <li>
          If we end your account for any other reason, or Flump closes, while you have Flump Plus,
          we cancel any subscription. If you paid for a year, we refund the part of that year you
          have not used. A monthly plan runs to the end of the month you paid for.
        </li>
      </ul>
      <p>
        The <LegalLink to="/privacy#how-long">privacy notice</LegalLink> says what happens to your
        data when an account ends.
      </p>
    </LegalSection>

    <LegalSection id="changes" title="Changes to these terms">
      <p>We may change these terms for one of these reasons:</p>
      <ul>
        <li>the law or a regulator&apos;s guidance changes</li>
        <li>we add, change or remove a feature</li>
        <li>we need to fix a security problem or stop misuse</li>
        <li>we can make the wording clearer or fix a mistake</li>
      </ul>
      <p>
        We will put the new version on this page, with its date, at least 14 days before it applies.
        We will also email you about any change that is more than a wording fix. A change needed
        urgently for legal or security reasons may apply sooner. If you do not agree with a change,
        you can delete your account before it applies.
      </p>
      <ul className={versionHistory()}>
        <li>
          Version 0.8, 23 December 2026, applying from 12 January 2027: removes the line that said
          you need an invite to create an account.
        </li>
        <li>
          Version 0.7, 23 December 2026, applying from 12 January 2027: adds Flump Plus for two, one
          plan that covers you and one other person, each with your own account. The two accounts
          share the payment and nothing else.
        </li>
        <li>
          Version 0.6, 23 December 2026, applying from 12 January 2027: adds Group expenses, a
          record of what a group spends, which is free to use on every plan. Flump never holds or
          moves the money.
        </li>
        <li>
          Version 0.5, 22 December 2026, applying from 12 January 2027: names the company that runs
          Flump, Flump Tech Ltd, and its address. Removes the lifetime option from Flump Plus, which
          is now monthly or annual only.
        </li>
        <li>
          Version 0.4, 21 December 2026, applying from 5 January 2027: adds AI answers, which are
          general ideas and not advice, and how many questions each plan includes.
        </li>
        <li>
          Version 0.3, 20 December 2026, applying from 3 January 2027: adds Flump Plus, the paid
          plan. The free plan now has limits on invoices and receipts, and the AI connection becomes
          part of Flump Plus. Removes the line that Flump takes no payment details.
        </li>
        <li>
          Version 0.2, 11 December 2026, applying from 25 December 2026: the AI connection can
          propose changes, and you are responsible for those you save.
        </li>
        <li>Version 0.1, 25 November 2026: first version, for the test phase.</li>
      </ul>
    </LegalSection>

    <LegalSection id="disputes" title="Complaints and disputes">
      <p>
        If something has gone wrong, email <ContactEmail subject="Complaint" /> and we will try to
        put it right.
      </p>
      <p>
        These terms are governed by the law of England and Wales. You can bring a claim in the
        courts of the part of the UK where you live: England and Wales, Scotland or Northern
        Ireland.
      </p>
      <p>
        If a court finds part of these terms cannot be enforced, the rest still applies. If we do
        not enforce a term straight away, we can still do so later.
      </p>
    </LegalSection>
  </LegalPage>
);
