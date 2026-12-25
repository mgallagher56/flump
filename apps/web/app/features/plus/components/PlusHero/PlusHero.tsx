import type { EntitlementsResponse } from "@flump/api-contract";
import { planStatusLine } from "@flump/copy/plan";
import { Button, OrbImage } from "@repo/ui";
import type { OrbTone } from "@repo/ui";
import type { FC } from "react";
import { PLUS_PAGE, plusLead } from "~/features/plus/plusBenefits";
import type { PlusBenefitsOn } from "~/features/plus/plusBenefits";
import { PLAN_SETTINGS_PATH } from "~/features/plus/plusCopy";
import { formatPlusPrice } from "~/features/plus/plusPlans";
import { PLUS_ORDER_ID } from "../PlusBuyBar/PlusBuyBar";
import { PlusExampleChart } from "../PlusExampleChart/PlusExampleChart";
import { PlansPicture } from "../PlusPictures/PlusPictures";
import { mintOrb, mintPanel, plusHero } from "./PlusHero.styles";

export const MintOrbs: FC<{ tone: OrbTone }> = ({ tone }) => (
  <>
    <OrbImage className={mintOrb({ at: "phone" })} emphasis="still" size={88} tone={tone} />
    <OrbImage className={mintOrb({ at: "corner" })} emphasis="still" size={200} tone={tone} />
  </>
);

export interface PlusHeroProps {
  on: PlusBenefitsOn;
  entitlements: EntitlementsResponse;
  canBuy: boolean;
}

/** The page's opening: what Plus is, what it costs and the first way to buy, or the plan held. */
export const PlusHero: FC<PlusHeroProps> = ({ on, entitlements, canBuy }) => {
  const classes = plusHero();
  const hasPictures = on.charts.length > 0 || on.plans;
  const lead = plusLead(on);
  return (
    <div className={mintPanel()} data-testid="plus-hero" id="plus-hero">
      <MintOrbs tone="sky" />
      <OrbImage className={mintOrb({ at: "middle" })} emphasis="still" size={96} tone="violet" />
      <div className={classes.top}>
        <div className={classes.words}>
          <h1 className={classes.title}>Flump Plus</h1>
          {lead ? <p className={classes.lead}>{lead}</p> : null}
          {entitlements.plus ? (
            <div className={classes.words} data-testid="plus-current" id="plus-current">
              <h2 className={classes.price}>You have Flump Plus</h2>
              <p
                className={classes.prices}
                data-testid="plus-current-status"
                id="plus-current-status"
              >
                {planStatusLine(entitlements)}
              </p>
              <Button asChild>
                <a href={PLAN_SETTINGS_PATH}>Your plan in Settings</a>
              </Button>
            </div>
          ) : null}
          {canBuy ? (
            <>
              <p className={classes.prices}>
                <strong className={classes.price}>{formatPlusPrice("monthly")}</strong> a month or{" "}
                <strong className={classes.price}>{formatPlusPrice("annual")}</strong> a year
              </p>
              <Button asChild>
                <a href={`#${PLUS_ORDER_ID}`}>{PLUS_PAGE.get}</a>
              </Button>
              <p className={classes.note}>{PLUS_PAGE.refund}</p>
            </>
          ) : null}
          {lead ? <p className={classes.note}>{PLUS_PAGE.example}</p> : null}
        </div>
        {hasPictures ? (
          <div className={classes.pictures}>
            {on.plans ? <PlansPicture className={classes.plans} isSmall /> : null}
            {on.charts.length > 0 ? <PlusExampleChart headingLevel="h2" type="ownAndOwe" /> : null}
          </div>
        ) : null}
      </div>
    </div>
  );
};
