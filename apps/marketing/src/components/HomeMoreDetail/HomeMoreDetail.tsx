import { useRef } from "react";
import type { FC } from "react";
import { Link } from "react-router";
import { unstackMoment } from "../../motion/moments/bandMoments";
import { useGsapMoment } from "../../motion/useGsapMoment";
import { MONEY_AREAS } from "../../utils/featureAreas";
import type { MoneyAreaKey } from "../../utils/featureLinks";
import { DepthPicture } from "../DepthPicture/DepthPicture";
import type { DepthPictureKind } from "../DepthPicture/DepthPicture";
import { MarketingBand } from "../MarketingBand/MarketingBand";
import { SoftCard } from "../SoftCard/SoftCard";
import { TiltLight } from "../TiltLight/TiltLight";
import { detailItem, detailLink, detailList, detailText } from "./HomeMoreDetail.styles";

/** "More detail when you want it": one deeper tool from four areas, each linked to its page. */
const HOME_DEPTH: ReadonlyArray<{
  area: MoneyAreaKey;
  picture: DepthPictureKind;
  text: string;
}> = [
  {
    area: "pay",
    picture: "tax-years",
    text: "The Self Assessment page shows your income and costs for each tax year and an estimate of your tax bill.",
  },
  {
    area: "savings-and-pension",
    picture: "retirement",
    text: "A retirement plan compares an estimate of your yearly income with a target you set.",
  },
  {
    area: "debt-and-borrowing",
    picture: "overpayment",
    text: "See an estimate of what an overpayment would do to your mortgage.",
  },
  {
    area: "accounts",
    picture: "joint-share",
    text: "Only your share of a joint account counts towards your net worth.",
  },
];

const areaFor = (key: MoneyAreaKey) => MONEY_AREAS.find((area) => area.key === key);

/**
 * Prototype 10's cascade (owner, 28 Nov 2026): the sheets start as one stack on the first and deal
 * out into the list in turn, once, started by scroll and finished by time (MK2). The card inside
 * each item moves, not the item, whose tilt has a transform transition of its own. Transforms are
 * cleared afterwards, so nothing rests half dealt or overlapping.
 */
export const moreDetailMoment = unstackMoment("[data-deal-item]", ":scope > *");

/**
 * "More detail when you want it" (ROLLOUT-PLAN M1, from prototype 11): beside the questions from
 * 75rem (`pairBands` on the home page), the four deeper tools dealt in, in order, each a sheet with
 * a small picture of the tool and the tilt-and-light hover.
 */
export const HomeMoreDetail: FC = () => {
  const listRef = useRef<HTMLUListElement>(null);
  useGsapMoment(listRef, moreDetailMoment);

  return (
    <MarketingBand
      bubbleFit="beside"
      bubbles="b"
      id="more-detail"
      stop="More detail"
      subtitle="Each area starts simple and has more underneath for when you want it."
      title="More detail when you want it"
      tone="canvas"
    >
      <ul className={detailList} ref={listRef}>
        {HOME_DEPTH.map((item) => {
          const area = areaFor(item.area);
          return (
            <TiltLight as="li" data-deal-item="" key={item.area}>
              <SoftCard className={detailItem} edge="strong" radius="panel">
                <DepthPicture kind={item.picture} />
                <span className={detailText}>{item.text}</span>
                {area && (
                  <Link className={detailLink} to={area.path}>
                    About {area.name.toLowerCase()} in Flump
                  </Link>
                )}
              </SoftCard>
            </TiltLight>
          );
        })}
      </ul>
    </MarketingBand>
  );
};
