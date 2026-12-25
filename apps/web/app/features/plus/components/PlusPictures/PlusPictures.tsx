import { PLAN_NAMES } from "@flump/copy/planNames";
import { formatCurrency } from "@flump/format";
import { CreditCard, House, PiggyBank, Receipt } from "@flump/icons/web";
import type { IconComponent } from "@flump/icons/web";
import { Card, Icon, IconTile, ProgressBar, StatusBadge } from "@repo/ui";
import type { IconTileDomain } from "@repo/ui";
import { useId } from "react";
import type { FC, ReactNode } from "react";
import { FREE_INVOICES_PER_MONTH, FREE_RECEIPTS_PER_TAX_YEAR } from "~/features/plus/plusPlans";
import { chips, chipsBlock, picture, receipts, said } from "./PlusPictures.styles";

const examplePlans = () =>
  [
    ["New job", "Pay goes up in January"],
    ["Higher energy bills", `Energy costs ${formatCurrency(40)} more a month`],
    ["Moving home", `The move costs ${formatCurrency(2400)} in June`],
  ] as const;

/** Left over in 12 months, by the example household's figures and with the first plan. */
export const EXAMPLE_LEFT_OVER = { yours: 3684, withPlan: 6555 } as const;

/** A few saved plans; `isSmall` leaves out what the first one does. */
export const PlansPicture: FC<{ isSmall?: boolean; className?: string }> = ({
  isSmall = false,
  className,
}) => {
  const classes = picture();
  const { yours, withPlan } = EXAMPLE_LEFT_OVER;
  return (
    <Card aria-hidden="true" grain="standard" className={className}>
      <div className={classes.card}>
        <span className={classes.title}>{PLAN_NAMES.yourPlans}</span>
        <div className={classes.stack}>
          {examplePlans()
            .slice(0, isSmall ? 2 : 3)
            .map(([name, change], place) => (
              <span className={picture({ picked: place === 0 }).item} key={name}>
                <span className={classes.name}>{name}</span>
                <span className={classes.note}>{change}</span>
              </span>
            ))}
        </div>
        {isSmall ? null : (
          <div className={classes.stack}>
            <span className={classes.note}>
              New job, left over in the next 12 months{" "}
              <StatusBadge>{PLAN_NAMES.illustration}</StatusBadge>
            </span>
            {(
              [
                [PLAN_NAMES.yours, yours],
                [PLAN_NAMES.withPlan, withPlan],
              ] as const
            ).map(([name, amount]) => (
              <ProgressBar
                key={name}
                label={name}
                max={withPlan}
                size="lg"
                value={amount}
                valueDisplay={formatCurrency(amount)}
              />
            ))}
          </div>
        )}
      </div>
    </Card>
  );
};

const NEXT_DATES: ReadonlyArray<{
  when: string;
  what: string;
  icon: IconComponent;
  domain: IconTileDomain;
  isEstimate?: boolean;
}> = [
  { when: "June 2027", what: "Phone contract ends.", icon: Receipt, domain: "budget" },
  {
    when: "April 2028",
    what: "House deposit could be reached.",
    icon: PiggyBank,
    domain: "savings",
    isEstimate: true,
  },
  { when: "June 2028", what: "The fixed rate on Mortgage ends.", icon: House, domain: "mortgage" },
  {
    when: "August 2029",
    what: "Car loan could be paid off.",
    icon: CreditCard,
    domain: "debt",
    isEstimate: true,
  },
];

export const NextYearsPicture: FC = () => {
  const classes = picture();
  return (
    <Card aria-hidden="true" grain="standard">
      <div className={classes.card}>
        <span className={classes.title}>{PLAN_NAMES.nextFewYears}</span>
        {NEXT_DATES.map(({ when, what, icon, domain, isEstimate }) => (
          <span className={classes.row} key={what}>
            <IconTile domain={domain} icon={icon} />
            <span>
              <span className={classes.name}>{what}</span>
              <br />
              <span className={classes.note}>
                {when} {isEstimate ? <StatusBadge>{PLAN_NAMES.estimate}</StatusBadge> : null}
              </span>
            </span>
          </span>
        ))}
      </div>
    </Card>
  );
};

/** A question about the example household's own pay and housing, and one with a made-up date. */
export const ChatPicture: FC = () => {
  const classes = picture();
  return (
    <Card aria-hidden="true" grain="standard">
      <div className={classes.card}>
        <span className={classes.note}>Your AI app</span>
        <span className={said({ by: "person" })}>How much of my pay goes on housing?</span>
        <span className={said({ by: "app" })}>
          Your housing costs are <strong>{formatCurrency(812)} a month</strong>. That is 33% of the{" "}
          {formatCurrency(2469)} you take home.
        </span>
        <span className={said({ by: "person" })}>When could I pay off the car loan?</span>
        <span className={said({ by: "app" })}>
          Flump’s estimate is <strong>August 2029</strong>, if you keep paying what you pay now.
        </span>
      </div>
    </Card>
  );
};

const INVOICES = [
  ["Hartley Studio", 640],
  ["Oak and Ash", 180],
  ["Elm Bakery", 95],
  ["Fern Cafe", 310],
  ["Hartley Studio", 720],
  ["Oak and Ash", 260],
] as const;

export const InvoicesPicture: FC = () => {
  const classes = picture();
  const month = (title: string, first: number) => (
    <Card grain="standard">
      <div className={classes.card}>
        <span className={classes.name}>{title}</span>
        <span className={classes.stack}>
          {INVOICES.slice(first, first + FREE_INVOICES_PER_MONTH).map(([client, amount]) => (
            <span className={picture({ picked: first > 0 }).item} key={client}>
              <span className={classes.note}>{client}</span>
              <span className={classes.name}>{formatCurrency(amount)}</span>
            </span>
          ))}
        </span>
      </div>
    </Card>
  );
  return (
    <div aria-hidden="true" className={classes.pair}>
      {month(`${FREE_INVOICES_PER_MONTH} a month on the free plan`, 0)}
      {month("No limit with Plus", FREE_INVOICES_PER_MONTH)}
    </div>
  );
};

/** More receipts than the free plan holds. */
const EXAMPLE_RECEIPTS = 31;

const Receipts: FC<{ count: number; plus?: boolean }> = ({ count, plus = false }) => (
  <span className={receipts({ plus })}>
    {Array.from({ length: count }, (_, place) => (
      <Icon icon={Receipt} key={place} size="md" />
    ))}
  </span>
);

export const ReceiptsPicture: FC = () => {
  const classes = picture();
  return (
    <Card aria-hidden="true" grain="standard">
      <div className={classes.card}>
        <span className={classes.name}>{EXAMPLE_RECEIPTS} receipts this tax year</span>
        <Receipts count={FREE_RECEIPTS_PER_TAX_YEAR} />
        <span className={classes.note}>The free plan holds {FREE_RECEIPTS_PER_TAX_YEAR}.</span>
        <Receipts count={EXAMPLE_RECEIPTS - FREE_RECEIPTS_PER_TAX_YEAR} plus />
        <span className={classes.note}>Plus has no limit.</span>
      </div>
    </Card>
  );
};

export const WorkToCheckPicture: FC = () => {
  const classes = picture();
  return (
    <Card aria-hidden="true" grain="standard">
      <span className={classes.stack}>
        <span className={classes.name}>2 work log entries to check</span>
        <span className={classes.note}>
          Your AI assistant sent these. Nothing is saved until you check it.
        </span>
      </span>
    </Card>
  );
};

/** Two pictures beside each other from md. */
export const PicturePair: FC<{ children: ReactNode }> = ({ children }) => (
  <div className={picture().pair}>{children}</div>
);

export interface PlusChipsProps {
  title: string;
  names: ReadonlyArray<{ name: string; icon: IconComponent }>;
}

/** The names of what else Plus adds. */
export const PlusChips: FC<PlusChipsProps> = ({ title, names }) => {
  const id = useId();
  return (
    <div className={chipsBlock()}>
      <span id={id}>{title}</span>
      <ul aria-labelledby={id} className={chips()}>
        {names.map(({ name, icon }) => (
          <li key={name}>
            <StatusBadge icon={<Icon icon={icon} size="sm" />} size="md">
              {name}
            </StatusBadge>
          </li>
        ))}
      </ul>
    </div>
  );
};
