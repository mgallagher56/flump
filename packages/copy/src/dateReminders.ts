/**
 * Phone. The words of Date reminders on Preferences, and of the notifications themselves. A
 * notification can show on a locked screen, so it names the date and never an account, a lender, an amount
 * or what a business has to do. Facts only (advice policy R1, R2): nothing says what to do about a date, or whether the
 * person has tax to pay.
 */
import type {
  DateReminderKind,
  DateReminderLead,
  ReminderDate,
} from "@flump/finance-engine/date-reminders";
import { thisDevice } from "./device.js";

const dayFormat = new Intl.DateTimeFormat("en-GB", {
  timeZone: "UTC",
  day: "numeric",
  month: "long",
  year: "numeric",
});

/** "31 March 2027" from "2027-03-31". */
const longDay = (iso: string) => dayFormat.format(new Date(`${iso}T12:00:00Z`));

/** "2025 to 2026" from "2025/26", as a sentence says it. */
const taxYearInWords = (taxYear: string) => {
  const from = Number(taxYear.slice(0, 4));
  return `${from} to ${from + 1}`;
};

export const DATE_REMINDERS = {
  title: "Date reminders",
  get description() {
    return `Choose the dates to be reminded of. Each reminder comes once, at 9am or later, if ${thisDevice()} is switched on at 9am. It names the kind of date and the date, never an account, a lender or an amount, and can show on a locked screen.`;
  },
  channelName: "Date reminders",
} as const;

interface KindWords {
  /** The switch. */
  label: string;
  /** The choice of how long before; the sheet's title too. */
  leadLabel: string;
  /** On, with no date ahead. */
  none: string;
}

export const DATE_REMINDER_WORDS: Readonly<Record<DateReminderKind, KindWords>> = {
  fixedRate: {
    label: "When a fixed mortgage rate ends",
    leadLabel: "Time before the fixed rate ends",
    none: "No end date ahead is saved. You can add one when you edit the mortgage.",
  },
  zeroPercent: {
    label: "When a card's 0% deal ends",
    leadLabel: "Time before the 0% deal ends",
    none: "No end date ahead is saved. You can add one when you edit the card.",
  },
  business: {
    label: "Dates your business has to meet",
    leadLabel: "Time before the date",
    none: "No dates ahead are saved. You can add them on your business's Dates page.",
  },
  selfAssessment: {
    label: "Self Assessment payment dates",
    leadLabel: "Time before a payment date",
    // Never shown: there is always a payment date ahead.
    none: "",
  },
};

/** Under the Self Assessment switch. */
export const SELF_ASSESSMENT_DATES_HINT =
  "Reminders for 31 January and 31 July each year, whether or not you have tax to pay.";

export const DATE_REMINDER_LEAD_LABEL: Readonly<Record<DateReminderLead, string>> = {
  "1w": "1 week before",
  "2w": "2 weeks before",
  "1m": "1 month before",
  "3m": "3 months before",
  "6m": "6 months before",
};

const VERB: Readonly<Record<DateReminderKind, string>> = {
  fixedRate: "Ends",
  zeroPercent: "Ends",
  selfAssessment: "Payment date",
  business: "Due",
};

/** One date under its switch. `isAhead` is false once the reminder's time has gone by. */
export function dateReminderLine(date: ReminderDate, remindOn: string, isAhead: boolean): string {
  const verb = VERB[date.kind];
  const start = `${verb} ${longDay(date.date)}.`;
  return isAhead
    ? `${start} Reminder on ${longDay(remindOn)}.`
    : `${start} The reminder day, ${longDay(remindOn)}, has passed.`;
}

/** The notification for a date. */
export function dateReminderNotification(date: ReminderDate): { title: string; body: string } {
  const day = longDay(date.date);
  if (date.kind === "fixedRate") {
    return {
      title: "Fixed rate end date",
      body: `A fixed mortgage rate you saved in Flump ends on ${day}.`,
    };
  }
  if (date.kind === "zeroPercent") {
    return {
      title: "0% deal end date",
      body: `A 0% deal you saved in Flump ends on ${day}.`,
    };
  }
  if (date.kind === "business") {
    return {
      title: "Business date",
      body: `A date you saved for your business in Flump is ${day}.`,
    };
  }
  return {
    title: "Self Assessment payment date",
    body:
      date.payment === "january"
        ? `Self Assessment tax for the ${taxYearInWords(date.taxYear)} tax year is due by ${day}, if you owe any. So is a first payment on account, if you make them.`
        : `If you make payments on account, the second one is due by ${day}.`,
  };
}
