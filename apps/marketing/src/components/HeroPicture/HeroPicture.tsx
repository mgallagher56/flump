import { ExampleTag } from "@repo/ui";
import { cx } from "@repo/ui/styled-system/css";
import type { FC, ReactNode } from "react";
import { chartTone } from "../../utils/chartTone";
import { EXAMPLE_TWO, EXAMPLE_TWO_PARTS } from "../../utils/forTwoExample";
import { EXAMPLE_SPLITS } from "../../utils/groupExpensesExample";
import { formatGbp, formatGbpPence } from "../../utils/pounds";
import { ringStretches } from "../../utils/ring";
import { EXAMPLE_INVOICE, EXAMPLE_TIMER } from "../../utils/selfEmployedExample";
import type { SwitchedPageName } from "../../utils/switchedPages";
import {
  letterhead,
  letterheadLines,
  letterheadMark,
  paper,
  paperHead,
  paperTitle,
  pieceRows,
  pieceRowTotal,
} from "../MoneyPieces/MoneyPieces.styles";
import { PersonMark } from "../PersonMark/PersonMark";
import {
  clock,
  costs,
  dial,
  dialRun,
  dialTrack,
  invoiceSize,
  layer,
  paid,
  place,
  ringPart,
  share,
  shareAmount,
  small,
  stage,
  thread,
  timer,
  together,
  totalText,
} from "./HeroPicture.styles";

const [EQUAL_SPLIT] = EXAMPLE_SPLITS;
const SHARE_PLACES = ["shareOne", "shareTwo", "shareThree"] as const;
/** From the bill's edge to each share, on the threads' 80 by 304 box. */
const THREADS = ["M4 130 C44 130 34 44 72 44", "M4 150 L80 144", "M4 170 C44 170 34 244 72 244"];

/** One bill, and a thread to what each of three people owes for it. */
const SplitBill: FC = () =>
  EQUAL_SPLIT && (
    <>
      <svg aria-hidden="true" className={place({ at: "threads" })} viewBox="0 0 80 304">
        {EQUAL_SPLIT.parts.map(({ id, tone }, index) => (
          <path className={cx(thread, chartTone({ tone }))} d={THREADS[index]} key={id} />
        ))}
      </svg>
      <div className={cx(place({ at: "bill" }), paper({ kind: "receipt" }))}>
        <div className={paperHead}>
          <span className={paperTitle}>{EQUAL_SPLIT.what}</span>
          <ExampleTag />
        </div>
        <dl className={pieceRows}>
          <div>
            <dt>Paid by</dt>
            <dd>Ben</dd>
          </div>
          <div>
            <dt>Shared by</dt>
            <dd>{EQUAL_SPLIT.parts.length}</dd>
          </div>
          <div className={pieceRowTotal}>
            <dt>Total</dt>
            <dd>{formatGbpPence(EQUAL_SPLIT.amount)}</dd>
          </div>
        </dl>
      </div>
      {EQUAL_SPLIT.parts.map(({ id, name, tone, amount }, index) => (
        <div className={cx(place({ at: SHARE_PLACES[index] }), share)} key={id}>
          <PersonMark name={name} tone={tone} />
          <span className={shareAmount}>{formatGbpPence(amount)}</span>
        </div>
      ))}
    </>
  );

const DIAL_RADIUS = 46;
const DIAL_LENGTH = 2 * Math.PI * DIAL_RADIUS;

/** A paid invoice with the work timer in front of it. */
const TimerAndInvoice: FC = () => (
  <>
    <div className={cx(place({ at: "invoice" }), paper({ kind: "statement" }), invoiceSize)}>
      <div className={letterhead}>
        <span className={letterheadMark} />
        <span className={letterheadLines}>
          <i />
          <i />
        </span>
        <ExampleTag />
      </div>
      <span className={paperTitle}>Invoice {EXAMPLE_INVOICE.number}</span>
      <dl className={pieceRows}>
        <div>
          <dt>Hours</dt>
          <dd>{EXAMPLE_INVOICE.hours}</dd>
        </div>
        <div>
          <dt>Rate</dt>
          <dd>{formatGbpPence(EXAMPLE_INVOICE.rate)}</dd>
        </div>
        <div className={pieceRowTotal}>
          <dt>Total</dt>
          <dd>{formatGbpPence(EXAMPLE_INVOICE.total)}</dd>
        </div>
      </dl>
    </div>
    <div className={cx(place({ at: "timer" }), timer)}>
      <svg aria-hidden="true" className={dial} viewBox="0 0 100 100">
        <circle className={dialTrack} cx="50" cy="50" r={DIAL_RADIUS - 3} />
        <circle
          className={dialRun}
          cx="50"
          cy="50"
          r={DIAL_RADIUS - 3}
          strokeDasharray={`${DIAL_LENGTH * EXAMPLE_TIMER.partOfHour} ${DIAL_LENGTH}`}
          transform="rotate(-90 50 50)"
        />
      </svg>
      <div>
        <p className={small}>Timer</p>
        <p className={clock}>{EXAMPLE_TIMER.clock}</p>
      </div>
    </div>
    <span className={cx(place({ at: "paid" }), paid)}>Paid</span>
  </>
);

const RING_RADIUS = 42;
const namesAddedBy = (person: "Alex" | "Sam") =>
  EXAMPLE_TWO.costs.filter(({ addedBy }) => addedBy === person).map(({ name }) => name);

const PersonCosts: FC<{ person: "Alex" | "Sam"; at: "costsBack" | "costsFront" }> = ({
  person,
  at,
}) => (
  <div className={cx(place({ at }), costs({ at }))}>
    <PersonMark name={person} tone={person === "Alex" ? "slate" : "apricot"} />
    {namesAddedBy(person).map((name) => (
      <span key={name}>{name}</span>
    ))}
  </div>
);

const RING = ringStretches(EXAMPLE_TWO_PARTS, RING_RADIUS);

/** Two people's costs, and the one total they make, as a ring of its categories. */
const TwoIntoOne: FC = () => (
  <>
    <PersonCosts at="costsBack" person="Alex" />
    <PersonCosts at="costsFront" person="Sam" />
    <div className={cx(place({ at: "together" }), together)}>
      <svg aria-hidden="true" className={dial} viewBox="0 0 100 100">
        {RING.map(({ id, tone, dash, offset }) => (
          <circle
            className={cx(ringPart, chartTone({ tone }))}
            cx="50"
            cy="50"
            key={id}
            r={RING_RADIUS}
            strokeDasharray={dash}
            strokeDashoffset={offset}
            transform="rotate(-90 50 50)"
          />
        ))}
      </svg>
      <p className={totalText}>{formatGbp(EXAMPLE_TWO.total)}</p>
      <p className={small}>shared a month</p>
      <ExampleTag />
    </div>
  </>
);

/** Each page's picture. The type checker asks for one as soon as a page is added. */
const PICTURES: Record<SwitchedPageName, () => ReactNode> = {
  GroupExpensesPage: () => <SplitBill />,
  SelfEmployedPage: () => <TimerAndInvoice />,
  ForTwoPage: () => <TwoIntoOne />,
};

export interface HeroPictureProps {
  page: SwitchedPageName;
}

/**
 * The picture beside a feature page's title (owner, 24 December 2026): what the feature does, drawn
 * with the page's own example figures. Decoration: the page says the same in words and charts
 * further down, so it is hidden from assistive technology.
 */
export const HeroPicture: FC<HeroPictureProps> = ({ page }) => (
  <div aria-hidden="true" className={stage} data-hero-picture={page}>
    <div className={layer}>{PICTURES[page]()}</div>
  </div>
);
