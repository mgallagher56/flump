import type { BillingPlan, PlanPeople } from "@flump/api-contract";
import { BUSINESS_DETAILS, formatPrice } from "@flump/business-details";
import { PRODUCT } from "@flump/product";
import { addDays } from "../../billing/renewal-reminders";
import { serviceEmail } from "../../mail/email-layout";
import { longUkDate } from "../../mail/uk-date-words";

/**
 * The emails about a Flump Plus plan paid for on the website. Each says what the UK subscription
 * rules ask of it (Digital Markets, Competition and Consumers Act 2024). They are service emails:
 * no unsubscribe link and never any promotion, and the words the Act asks for come first.
 * Every day is a London calendar day, "YYYY-MM-DD", and every amount is in pence.
 */

const RENEWAL_CANCEL_DAYS = 14;

const PLUS = PRODUCT.paidPlan.name;
const SUPPORT = BUSINESS_DETAILS.supportEmail.value;

export interface PlusPlan {
  plan: BillingPlan;
  people: PlanPeople;
}

interface PlusEmailInput extends PlusPlan {
  webOrigin: string;
  today: string;
}

const money = (pence: number) => formatPrice(pence / 100);
const planName = ({ plan, people }: PlusPlan) =>
  `${plan} ${PLUS} plan${people === 2 ? " for two" : ""}`;
const yearOf = (day: string) => Number(day.slice(0, 4));
const settingsButton = (webOrigin: string) => ({
  button: { label: "Open Your plan", href: `${webOrigin}/app/settings?tab=plan` },
});

export interface ReminderInput extends PlusEmailInput {
  renewsOn: string;
  amountDue: number;
  laterPrice: number;
  thenOn: string;
  previous: { amount: number; paidOn: string } | null;
}

function rise(amount: number, previous: ReminderInput["previous"]): string {
  return previous && amount > previous.amount
    ? ` That is ${money(amount - previous.amount)} more than your last renewal payment.`
    : "";
}

export function reminderEmail(input: ReminderInput) {
  const { renewsOn, amountDue, laterPrice, thenOn, previous, plan, webOrigin, today } = input;
  const day = longUkDate(renewsOn);
  return serviceEmail({
    subject: `Reminder: your ${PLUS} renews on ${day}`,
    blocks: [
      {
        text: `Your ${planName(input)} renews on ${day}. You will pay ${money(amountDue)} that day, unless you cancel first.${rise(amountDue, previous)}`,
      },
      {
        lead: "To stop this payment:",
        text: `cancel by the end of ${longUkDate(addDays(renewsOn, -1))}. In Settings, open Your plan and choose Manage subscription. ${PLUS} then stays on until ${day}, and you pay nothing more.`,
      },
      settingsButton(webOrigin),
      ...(previous
        ? [
            {
              lead: "Your last renewal payment:",
              text: `${money(previous.amount)} on ${longUkDate(previous.paidOn)}.`,
            },
          ]
        : []),
      {
        lead: "If you do not cancel:",
        text: `after ${day} you pay ${money(laterPrice)} every ${plan === "annual" ? "year" : "month"} until you cancel.${amountDue === laterPrice ? "" : rise(laterPrice, previous)} The next of those payments is due on ${longUkDate(thenOn)}. The least you will pay from ${day} is ${money(amountDue)}.`,
      },
      { text: "If you cannot cancel in Settings, or you need help, email", mailto: SUPPORT },
    ],
    year: yearOf(today),
  });
}

export function renewedEmail(input: PlusEmailInput & { renewedOn: string }) {
  const { renewedOn, today } = input;
  const until = longUkDate(addDays(today > renewedOn ? today : renewedOn, RENEWAL_CANCEL_DAYS));
  return serviceEmail({
    subject: `Your ${PLUS} has renewed: you can cancel until ${until}`,
    blocks: [
      {
        text: `Your ${planName(input)} renewed on ${longUkDate(renewedOn)} and carries on for another year.`,
      },
      {
        lead: "You can change your mind:",
        text: `you have a right to cancel this renewal from ${longUkDate(renewedOn)} to the end of ${until}. You do not have to give a reason. If you cancel, we refund the full amount you paid for the new year, and ${PLUS} ends.`,
      },
      {
        lead: "To cancel and get the refund:",
        text: "use Send feedback in the menu, or email",
        mailto: SUPPORT,
      },
      {
        lead: `After ${until}:`,
        text: `the right to this refund ends. You can still cancel at any time in Settings, under Manage subscription. ${PLUS} then stays on until the end of the year you have paid for.`,
      },
    ],
    year: yearOf(today),
  });
}

export function cancelledEmail(input: PlusEmailInput & { endsOn: string }) {
  const { endsOn, today } = input;
  const day = longUkDate(endsOn);
  const over = endsOn <= today;
  return serviceEmail({
    subject: `You have cancelled ${PLUS}`,
    blocks: [
      {
        text: `You have cancelled your ${planName(input)}. It ${over ? "ended" : "ends"} on ${day}, and you will not pay for it again.`,
      },
      {
        text: `${over ? "" : `${PLUS} stays on until then. `}You keep your account and what you have saved, on the free plan.`,
      },
      {
        text: "If you did not cancel, or you have a question about a refund, email",
        mailto: SUPPORT,
      },
    ],
    year: yearOf(today),
  });
}
