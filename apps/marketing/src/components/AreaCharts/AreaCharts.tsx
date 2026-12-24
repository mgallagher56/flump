import { Check } from "lucide-react";
import type { FC, ReactNode } from "react";
import type { ChartsArea } from "../../utils/areaCharts";
import {
  EXAMPLE_ALLOWANCES,
  EXAMPLE_CHILD_BENEFIT,
  EXAMPLE_COUNTED,
  EXAMPLE_FINISH_BY,
  EXAMPLE_GOING_OUT,
  EXAMPLE_MONTHS_AHEAD,
  EXAMPLE_PAY,
  EXAMPLE_PAYOFF,
  EXAMPLE_SPENDING_BY_AGE,
  EXAMPLE_YEAR,
} from "../../utils/areaChartsExample";
import { isAreaOpen } from "../../utils/openAreas";
import { formatGbp, formatGbpPence } from "../../utils/pounds";
import { EXAMPLE_INVOICE } from "../../utils/selfEmployedExample";
import { AmountBars } from "../AmountBars/AmountBars";
import { BarChart } from "../BarChart/BarChart";
import { CountChoices } from "../CountChoices/CountChoices";
import { ExampleCard } from "../ExampleCard/ExampleCard";
import type { ExampleCardProps } from "../ExampleCard/ExampleCard";
import { ExampleInset } from "../ExampleInset/ExampleInset";
import { ExampleLines } from "../ExampleLines/ExampleLines";
import { LineChart } from "../LineChart/LineChart";
import { MarketingBand } from "../MarketingBand/MarketingBand";
import type { MarketingSectionTone } from "../MarketingSection/MarketingSection";
import { RingChart } from "../RingChart/RingChart";
import { SplitBar } from "../SplitBar/SplitBar";
import { UnverifiedLabel } from "../UnverifiedLabel/UnverifiedLabel";
import { answer, answers, cards, estimateLabel, quiet, said } from "./AreaCharts.styles";

export interface AreaChartsProps {
  area: ChartsArea;
  tone: MarketingSectionTone;
}

type CardBand = Pick<ExampleCardProps, "band">;

const YourYear: FC<CardBand> = ({ band }) => {
  const { year, change, points } = EXAMPLE_YEAR;
  return (
    <ExampleCard
      band={band}
      sub="Net worth from your recorded balances"
      title={`Up ${formatGbp(change)} in ${year}`}
    >
      <ExampleInset>
        <LineChart
          label={`Net worth in ${year}: £37,000 in January, £38,620 in July, £37,720 in August and £40,000 in December`}
          lines={[{ id: "net-worth", points, tone: "teal" }]}
          max={40_800}
          min={35_500}
          ticks={["Jan", "Dec"]}
        />
      </ExampleInset>
      <p className={quiet}>The scale does not start at £0.</p>
    </ExampleCard>
  );
};

const WhatCounts: FC<CardBand> = ({ band }) => (
  <ExampleCard band={band} fill title="You choose what counts">
    <CountChoices choices={EXAMPLE_COUNTED} label="What counts in your net worth" />
  </ExampleCard>
);

const GoingOut: FC<CardBand> = ({ band }) => (
  <ExampleCard band={band} fill title="Costs in a month">
    <RingChart parts={EXAMPLE_GOING_OUT} per="a month" totalName="Costs" />
  </ExampleCard>
);

const MonthsAhead: FC<CardBand> = ({ band }) => {
  const { points, starts, ends } = EXAMPLE_MONTHS_AHEAD;
  return (
    <ExampleCard
      band={band}
      sub="What you have left over as costs start and end"
      title="The months ahead"
    >
      <ExampleInset>
        <LineChart
          label="Left over each month: £307 in December 2026, £272 from February 2027 and £300 from May to November 2027"
          lines={[{ id: "left-over", points, tone: "teal", dash: "dotted" }]}
          max={330}
          step
          ticks={["Dec 2026", "Nov 2027"]}
        />
      </ExampleInset>
      <ExampleLines
        rows={[
          {
            id: "starts",
            label: `${starts.name} starts in February`,
            value: `${formatGbp(starts.amount)} a month`,
          },
          {
            id: "ends",
            label: `${ends.name} ends in April`,
            value: `${formatGbp(ends.amount)} a month`,
          },
        ]}
      />
    </ExampleCard>
  );
};

const MonthsPay: FC<CardBand> = ({ band }) => (
  <ExampleCard
    band={band}
    fill
    sub="£35,000 a year, 5% into a pension, 2026/27, England"
    title="Where a month's pay goes"
  >
    <SplitBar format={formatGbp} label="A month's pay" list parts={EXAMPLE_PAY} />
    <UnverifiedLabel className={estimateLabel} />
  </ExampleCard>
);

const ChildBenefitKept: FC<CardBand> = ({ band }) => (
  <ExampleCard
    band={band}
    sub="For two children in 2026/27 as the higher earner's income rises"
    title="Child Benefit kept after the charge"
  >
    <ExampleInset>
      <LineChart
        label="Child Benefit kept in a year: £2,382 up to an income of £60,000, then less for each £200 more, and £0 at £80,000"
        lines={[{ id: "kept", points: EXAMPLE_CHILD_BENEFIT.points, tone: "sage" }]}
        max={2500}
        ticks={["£55,000", "£67,500", "£80,000"]}
      />
    </ExampleInset>
    <p className={quiet}>
      These are estimates for a year. Flump does not check who can get Child Benefit.
    </p>
    <UnverifiedLabel className={estimateLabel} />
  </ExampleCard>
);

const Allowances: FC<CardBand> = ({ band }) => (
  <ExampleCard
    band={band}
    fill
    sub="How much of each your saved figures use in 2026/27"
    title="This tax year's allowances"
  >
    <AmountBars bars={EXAMPLE_ALLOWANCES} format={formatGbp} label="Allowances used" tracks />
    <UnverifiedLabel className={estimateLabel} />
  </ExampleCard>
);

const SpendingByAge: FC<CardBand> = ({ band }) => (
  <ExampleCard
    band={band}
    fill
    sub="One plan in today's prices"
    title="Spending that changes with age"
  >
    <BarChart bars={EXAMPLE_SPENDING_BY_AGE} label="Spending a year by age" tone="sky" />
  </ExampleCard>
);

const PayMore: FC<CardBand> = ({ band }) => {
  const { owed, extra, now, more } = EXAMPLE_PAYOFF;
  return (
    <ExampleCard
      band={band}
      sub={`A card and a loan with ${formatGbp(owed)} owed between them`}
      title={`${formatGbp(extra)} more a month`}
    >
      <ExampleInset>
        <LineChart
          label={`What is owed from November 2026: paid off in ${now.ends} at ${formatGbp(now.monthly)} a month, or in ${more.ends} at ${formatGbp(more.monthly)} a month`}
          lines={[
            { id: "now", points: now.points, tone: "apricot", dash: "dotted" },
            { id: "more", points: more.points, tone: "teal", dash: "dashed" },
          ]}
          max={6300}
          ticks={["Nov 2026", "Jan 2030"]}
        />
      </ExampleInset>
      <ExampleLines
        rows={[
          {
            id: "now",
            label: `${formatGbp(now.monthly)} a month`,
            swatch: "apricot",
            dash: "dotted",
            value: now.ends,
          },
          {
            id: "more",
            label: `${formatGbp(more.monthly)} a month`,
            swatch: "teal",
            dash: "dashed",
            value: more.ends,
          },
        ]}
      />
      <p className={quiet}>
        These are estimates. They assume the rates and payments stay the same.
      </p>
    </ExampleCard>
  );
};

const FinishBy: FC<CardBand> = ({ band }) => {
  const { bars, balance, rate } = EXAMPLE_FINISH_BY;
  return (
    <ExampleCard
      band={band}
      fill
      sub={`What a ${formatGbp(balance)} card at ${rate}% would take each month`}
      title="Pick a month to finish by"
    >
      <BarChart bars={bars} label="What to pay each month to finish by each date" tone="apricot" />
    </ExampleCard>
  );
};

const YouAsk: FC<CardBand> = ({ band }) => (
  <ExampleCard band={band} example={false} title="You ask">
    <ExampleInset>
      <p className={said}>
        &quot;Mark invoice {EXAMPLE_INVOICE.number} as paid on {EXAMPLE_INVOICE.paidOn}.&quot;
      </p>
    </ExampleInset>
    <p className={quiet}>In Claude, ChatGPT or another AI assistant</p>
  </ExampleCard>
);

const ItProposes: FC<CardBand> = ({ band }) => (
  <ExampleCard band={band} title="It proposes">
    <ExampleInset>
      <ExampleLines
        rows={[
          {
            id: "invoice",
            label: `Invoice ${EXAMPLE_INVOICE.number}`,
            value: formatGbpPence(EXAMPLE_INVOICE.total),
          },
          { id: "paid", label: "Mark as paid", value: EXAMPLE_INVOICE.paidOn },
        ]}
      />
    </ExampleInset>
    <p className={quiet}>Nothing is saved yet.</p>
  </ExampleCard>
);

const YouDecide: FC<CardBand> = ({ band }) => (
  <ExampleCard band={band} example={false} title="You decide">
    <ExampleInset>
      <p className={said}>Save this change?</p>
      <div className={answers}>
        <span className={answer({ kind: "save" })}>
          <Check aria-hidden="true" size={16} />
          Save
        </span>
        <span className={answer({ kind: "discard" })}>Discard</span>
      </div>
    </ExampleInset>
    <p className={quiet}>You check it in Flump on your phone or the website.</p>
  </ExampleCard>
);

interface ChartsBand {
  title: string;
  /** Which part of the row the first of two cards takes. */
  pair?: "even" | "firstWider";
  /** The band's cards, less any whose own switch is off. */
  cards: (band: CardBand["band"]) => ReadonlyArray<ReactNode>;
}

const BANDS: Record<ChartsArea, ChartsBand> = {
  accounts: {
    title: "How your net worth adds up",
    pair: "firstWider",
    cards: (band) => [
      isAreaOpen("yourYear") && <YourYear band={band} key="year" />,
      <WhatCounts band={band} key="counts" />,
    ],
  },
  budget: {
    title: "Where your money goes",
    cards: (band) => [
      <GoingOut band={band} key="going-out" />,
      isAreaOpen("budgetDates") && <MonthsAhead band={band} key="ahead" />,
    ],
  },
  pay: {
    title: "What reaches your account",
    cards: (band) => [
      <MonthsPay band={band} key="pay" />,
      <ChildBenefitKept band={band} key="child-benefit" />,
    ],
  },
  "savings-and-pension": {
    title: "This tax year and later years",
    cards: (band) => [
      isAreaOpen("allowances") && <Allowances band={band} key="allowances" />,
      isAreaOpen("retirementSpendingByAge") && <SpendingByAge band={band} key="by-age" />,
    ],
  },
  "debt-and-borrowing": {
    title: "What a change would do",
    pair: "firstWider",
    cards: (band) => [<PayMore band={band} key="more" />, <FinishBy band={band} key="finish-by" />],
  },
  "ai-connection": {
    title: "Nothing changes until you say so",
    cards: (band) => [
      <YouAsk band={band} key="ask" />,
      <ItProposes band={band} key="propose" />,
      <YouDecide band={band} key="decide" />,
    ],
  },
};

/**
 * An area page's band of charts (owner, 24 December 2026: more shown, less read). It loads after
 * the page's first load, through `LateAreaCharts`. Every figure is an example, held to what the app
 * works out by `areaChartsExample.test.ts`.
 */
export const AreaCharts: FC<AreaChartsProps> = ({ area, tone }) => {
  const { title, pair = "even", cards: cardsIn } = BANDS[area];
  const shown = cardsIn(tone === "canvas" ? "canvas" : "card").filter(Boolean);
  if (shown.length === 0) {
    return null;
  }
  const columns = shown.length === 1 ? "one" : shown.length === 2 ? pair : "three";
  return (
    <MarketingBand id="charts" title={title} tone={tone}>
      <div className={cards({ columns })} data-charts={shown.length}>
        {shown}
      </div>
    </MarketingBand>
  );
};
