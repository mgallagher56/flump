import { ExampleTag } from "@repo/ui";
import {
  BellRing,
  CircleCheck,
  FileText,
  ReceiptText,
  Timer,
  TrendingUp,
  Wallet,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { FC, ReactNode } from "react";
import { isAreaOpen } from "../../utils/openAreas";
import {
  EXAMPLE_CHECK_IN,
  EXAMPLE_PAY_RISE,
  EXAMPLE_REMINDER,
  EXAMPLE_TAKE_HOME,
} from "../../utils/phoneExample";
import { formatGbp, formatGbpPence } from "../../utils/pounds";
import { EXAMPLE_INVOICE, EXAMPLE_RECEIPT, EXAMPLE_TIMER } from "../../utils/selfEmployedExample";
import { ExampleInset } from "../ExampleInset/ExampleInset";
import { MarketingBand } from "../MarketingBand/MarketingBand";
import { SoftCard } from "../SoftCard/SoftCard";
import { UnverifiedLabel } from "../UnverifiedLabel/UnverifiedLabel";
import {
  column,
  columns,
  disc,
  estimateLabel,
  figure,
  head,
  list,
  picture,
  quiet,
  row,
  rowTitle,
  tick,
  ticks,
  titleText,
} from "./WaysOfWorking.styles";

interface PhoneFeature {
  name: string;
  text: string;
  icon: LucideIcon;
  picture: ReactNode;
}

const Figure: FC<{ value: string; note: string }> = ({ value, note }) => (
  <>
    <p className={figure}>{value}</p>
    <p className={quiet}>{note}</p>
  </>
);

const TAKE_HOME: PhoneFeature = {
  name: "Take-home pay",
  text: "See an estimate of your pay after tax.",
  icon: Wallet,
  picture: <Figure note="estimated a month" value={formatGbp(EXAMPLE_TAKE_HOME.monthly)} />,
};

const PAY_RISE: PhoneFeature = {
  name: "Pay rises",
  text: `See an estimate of how much of a ${formatGbp(EXAMPLE_PAY_RISE.rise)} pay rise would reach your take-home pay.`,
  icon: TrendingUp,
  picture: <Figure note="estimated a month" value={formatGbp(EXAMPLE_PAY_RISE.keptMonthly)} />,
};

const CHECK_IN: PhoneFeature = {
  name: "Monthly check-in",
  text: "Update your balances once a month.",
  icon: CircleCheck,
  picture: (
    <>
      <span aria-hidden="true" className={ticks}>
        {Array.from({ length: EXAMPLE_CHECK_IN.accounts }, (_, index) => (
          <span className={tick({ done: index < EXAMPLE_CHECK_IN.done })} key={index} />
        ))}
      </span>
      <p className={quiet}>
        {EXAMPLE_CHECK_IN.done} of {EXAMPLE_CHECK_IN.accounts} accounts
      </p>
    </>
  ),
};

const REMINDER: PhoneFeature = {
  name: "Reminders",
  text: "Get a reminder before a fixed rate or 0% deal ends.",
  icon: BellRing,
  picture: <Figure note={EXAMPLE_REMINDER.what} value={EXAMPLE_REMINDER.date} />,
};

const OWN_WORK: ReadonlyArray<PhoneFeature> = [
  {
    name: "Work timer",
    text: "Run it while you work and save the time to your work log.",
    icon: Timer,
    picture: <Figure note="Running" value={EXAMPLE_TIMER.clock} />,
  },
  {
    name: "Receipts",
    text: "Take a photo of a receipt and keep it with the cost.",
    icon: ReceiptText,
    picture: <Figure note={EXAMPLE_RECEIPT.paidTo} value={formatGbpPence(EXAMPLE_RECEIPT.total)} />,
  },
  {
    name: "Invoices",
    text: "Turn logged hours into an invoice and share it as a PDF.",
    icon: FileText,
    picture: (
      <Figure
        note={`Invoice ${EXAMPLE_INVOICE.number}: paid`}
        value={formatGbpPence(EXAMPLE_INVOICE.total)}
      />
    ),
  },
];

const Column: FC<{
  title: string;
  who: string;
  side: "employed" | "own";
  features: ReadonlyArray<PhoneFeature>;
}> = ({ title, who, side, features }) => (
  <SoftCard band="canvas" className={column} radius="showcase">
    <div className={head}>
      <div>
        <h3 className={titleText}>{title}</h3>
        <p className={quiet}>{who}</p>
      </div>
      <ExampleTag variant="paper" />
    </div>
    <ul aria-label={title} className={list}>
      {features.map(({ name, text, icon: Icon, picture: drawn }) => (
        <li className={row} key={name}>
          <span aria-hidden="true" className={disc({ side })}>
            <Icon size={22} />
          </span>
          <div>
            <h4 className={rowTitle}>{name}</h4>
            <p className={quiet}>{text}</p>
          </div>
          <ExampleInset className={picture}>{drawn}</ExampleInset>
        </li>
      ))}
    </ul>
    {side === "employed" && <UnverifiedLabel className={estimateLabel} />}
  </SoftCard>
);

/**
 * What the phone app does for each way of working, in two columns: paid through PAYE, and
 * self-employed, freelance or in business (owner, 24 December 2026). The page shows it once the work
 * log is open to everyone. Reminders have a switch of their own, and the check-in stands in for
 * them while it is off, so both columns always hold three. The take-home figures are tax estimates,
 * so their column carries the "Unverified estimate" label.
 */
export const WaysOfWorking: FC = () => (
  <MarketingBand id="ways-of-working" title="However you are paid" tone="canvas">
    <div className={columns}>
      <Column
        features={[TAKE_HOME, PAY_RISE, isAreaOpen("dateReminders") ? REMINDER : CHECK_IN]}
        side="employed"
        title="If you are employed"
        who="Paid through PAYE"
      />
      <Column
        features={OWN_WORK}
        side="own"
        title="If you work for yourself"
        who="Self-employed, freelance or running a business"
      />
    </div>
  </MarketingBand>
);
