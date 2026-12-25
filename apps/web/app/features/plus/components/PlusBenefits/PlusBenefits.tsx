import { HOME_CHART_NAMES } from "@flump/copy/homeChartNames";
import { TRY_NAME } from "@flump/copy/planNames";
import {
  ArrowUpDown,
  Bot,
  Briefcase,
  CalendarDays,
  ChartPie,
  Coins,
  Layers,
  Pause,
  PiggyBank,
} from "@flump/icons/web";
import { OrbImage } from "@repo/ui";
import type { FC, ReactNode } from "react";
import { HOME_CHART_ICONS } from "~/features/home-charts/homeChartIcons";
import { PLUS_PAGE } from "~/features/plus/plusBenefits";
import type { PlusBenefitsOn } from "~/features/plus/plusBenefits";
import { PlusBenefit } from "../PlusBenefit/PlusBenefit";
import { PlusExampleChart } from "../PlusExampleChart/PlusExampleChart";
import {
  ChatPicture,
  InvoicesPicture,
  NextYearsPicture,
  PicturePair,
  PlansPicture,
  PlusChips,
  ReceiptsPicture,
  WorkToCheckPicture,
} from "../PlusPictures/PlusPictures";
import { orbs, workPictures } from "./PlusBenefits.styles";

const TO_TRY = [
  { name: TRY_NAME.newAmount, icon: ArrowUpDown },
  { name: TRY_NAME.pause, icon: Pause },
  { name: TRY_NAME.setAside, icon: PiggyBank },
  { name: TRY_NAME.moveOneOff, icon: CalendarDays },
  { name: TRY_NAME.extraMoney, icon: Coins },
];

interface BenefitProps {
  on: PlusBenefitsOn;
  canBuy: boolean;
}

const Charts: FC<BenefitProps> = ({ on, canBuy }) => (
  <PlusBenefit
    beside="start"
    canBuy={canBuy}
    icon={ChartPie}
    id="plus-charts"
    picture={<PlusExampleChart type="inAndOut" />}
    text={PLUS_PAGE.charts.words(on.charts.length)}
    tinted
    title={PLUS_PAGE.charts.title}
  >
    <PicturePair>
      <PlusExampleChart type="line" />
      <PlusExampleChart type="goalMarks" />
    </PicturePair>
    <PlusChips
      names={on.charts.map((type) => ({
        name: HOME_CHART_NAMES[type].name,
        icon: HOME_CHART_ICONS[type].icon,
      }))}
      title={PLUS_PAGE.charts.kinds}
    />
  </PlusBenefit>
);

const Plans: FC<BenefitProps> = ({ on, canBuy }) => (
  <PlusBenefit
    beside="start"
    canBuy={canBuy}
    icon={Layers}
    id="plus-plans"
    picture={
      <div className={orbs()}>
        <OrbImage emphasis="still" size={56} tone="rose" />
        <OrbImage emphasis="still" size={140} tone="violet" />
        <OrbImage emphasis="still" size={80} tone="sky" />
      </div>
    }
    text={
      on.goalOrder ? `${PLUS_PAGE.plans.words} ${PLUS_PAGE.plans.goalOrder}` : PLUS_PAGE.plans.words
    }
    title={PLUS_PAGE.plans.title}
  >
    <PicturePair>
      <PlansPicture />
      <NextYearsPicture />
    </PicturePair>
    <PlusChips names={TO_TRY} title={PLUS_PAGE.plans.toTry} />
  </PlusBenefit>
);

const ConnectAi: FC<BenefitProps> = ({ canBuy }) => (
  <PlusBenefit
    beside="end"
    canBuy={canBuy}
    icon={Bot}
    id="plus-connect-ai"
    picture={<ChatPicture />}
    text={PLUS_PAGE.connectAi.words}
    title={PLUS_PAGE.connectAi.title}
  />
);

const Work: FC<BenefitProps> = ({ on, canBuy }) => (
  <PlusBenefit
    beside="start"
    canBuy={canBuy}
    icon={Briefcase}
    id="plus-work"
    picture={
      <div className={workPictures()}>
        {on.invoices ? <InvoicesPicture /> : null}
        {on.receipts ? <ReceiptsPicture /> : null}
        {on.invoices && on.connectAi ? <WorkToCheckPicture /> : null}
      </div>
    }
    text={PLUS_PAGE.work.words(on)}
    tinted
    title={PLUS_PAGE.work.title}
  />
);

export interface PlusBenefitsProps extends BenefitProps {
  /** Puts the part for people who work for themselves first. */
  worksForSelf: boolean;
}

/** What Plus adds, the parts most people can use first. */
export const PlusBenefits: FC<PlusBenefitsProps> = ({ worksForSelf, ...props }) => {
  const { on } = props;
  const work: ReactNode = on.invoices || on.receipts ? <Work {...props} /> : null;
  return (
    <>
      {worksForSelf ? work : null}
      {on.charts.length > 0 ? <Charts {...props} /> : null}
      {on.plans ? <Plans {...props} /> : null}
      {on.connectAi ? <ConnectAi {...props} /> : null}
      {worksForSelf ? null : work}
    </>
  );
};
