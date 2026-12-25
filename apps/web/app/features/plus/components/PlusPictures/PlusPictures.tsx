import { PLAN_NAMES } from "@flump/copy/planNames";
import {
  EXAMPLE_INVOICES,
  EXAMPLE_LEFT_OVER,
  EXAMPLE_NEXT_DATES,
  EXAMPLE_RECEIPTS,
  PLUS_PICTURES,
  plusExampleChat,
  plusExamplePlans,
} from "@flump/copy/plusExample";
import { formatCurrency } from "@flump/format";
import { CreditCard, House, PiggyBank, Receipt } from "@flump/icons/web";
import type { IconComponent } from "@flump/icons/web";
import { Card, Icon, IconTile, ProgressBar, StatusBadge } from "@repo/ui";
import { Fragment, useId } from "react";
import type { FC, ReactNode } from "react";
import { FREE_INVOICES_PER_MONTH, FREE_RECEIPTS_PER_TAX_YEAR } from "~/features/plus/plusPlans";
import { chips, chipsBlock, picture, receipts, said } from "./PlusPictures.styles";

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
          {plusExamplePlans()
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
              {PLUS_PICTURES.leftOver} <StatusBadge>{PLAN_NAMES.illustration}</StatusBadge>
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

const DATE_ICONS: Readonly<Record<(typeof EXAMPLE_NEXT_DATES)[number]["area"], IconComponent>> = {
  budget: Receipt,
  savings: PiggyBank,
  mortgage: House,
  debt: CreditCard,
};

export const NextYearsPicture: FC = () => {
  const classes = picture();
  return (
    <Card aria-hidden="true" grain="standard">
      <div className={classes.card}>
        <span className={classes.title}>{PLAN_NAMES.nextFewYears}</span>
        {EXAMPLE_NEXT_DATES.map(({ when, what, area, isEstimate }) => (
          <span className={classes.row} key={what}>
            <IconTile domain={area} icon={DATE_ICONS[area]} />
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

export const ChatPicture: FC = () => {
  const classes = picture();
  return (
    <Card aria-hidden="true" grain="standard">
      <div className={classes.card}>
        <span className={classes.note}>{PLUS_PICTURES.aiApp}</span>
        {plusExampleChat().map(({ question, answer: [before, figure, after] }) => (
          <Fragment key={question}>
            <span className={said({ by: "person" })}>{question}</span>
            <span className={said({ by: "app" })}>
              {before}
              <strong>{figure}</strong>
              {after}
            </span>
          </Fragment>
        ))}
      </div>
    </Card>
  );
};

export const InvoicesPicture: FC = () => {
  const classes = picture();
  const month = (title: string, first: number) => (
    <Card grain="standard">
      <div className={classes.card}>
        <span className={classes.name}>{title}</span>
        <span className={classes.stack}>
          {EXAMPLE_INVOICES.slice(first, first + FREE_INVOICES_PER_MONTH).map(
            ([client, amount]) => (
              <span className={picture({ picked: first > 0 }).item} key={client}>
                <span className={classes.note}>{client}</span>
                <span className={classes.name}>{formatCurrency(amount)}</span>
              </span>
            ),
          )}
        </span>
      </div>
    </Card>
  );
  return (
    <div aria-hidden="true" className={classes.pair}>
      {month(PLUS_PICTURES.freeInvoices(FREE_INVOICES_PER_MONTH), 0)}
      {month(PLUS_PICTURES.plusInvoices, FREE_INVOICES_PER_MONTH)}
    </div>
  );
};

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
        <span className={classes.name}>{PLUS_PICTURES.receipts}</span>
        <Receipts count={FREE_RECEIPTS_PER_TAX_YEAR} />
        <span className={classes.note}>
          {PLUS_PICTURES.freeReceipts(FREE_RECEIPTS_PER_TAX_YEAR)}
        </span>
        <Receipts count={EXAMPLE_RECEIPTS - FREE_RECEIPTS_PER_TAX_YEAR} plus />
        <span className={classes.note}>{PLUS_PICTURES.plusReceipts}</span>
      </div>
    </Card>
  );
};

export const WorkToCheckPicture: FC = () => {
  const classes = picture();
  return (
    <Card aria-hidden="true" grain="standard">
      <span className={classes.stack}>
        <span className={classes.name}>{PLUS_PICTURES.toCheck}</span>
        <span className={classes.note}>{PLUS_PICTURES.toCheckHint}</span>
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
