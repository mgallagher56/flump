import { Card } from "@repo/ui";
import { useRef } from "react";
import type { FC } from "react";
import { Link } from "react-router-dom";
import { arriveMoment } from "../../motion/moments/bandMoments";
import { useGsapMoment } from "../../motion/useGsapMoment";
import { MOBILE_APP } from "../../utils/mobileApp";
import { JourneySample } from "../JourneySample/JourneySample";
import { MarketingBand } from "../MarketingBand/MarketingBand";
import { PhoneFrame } from "../PhoneFrame/PhoneFrame";
import { StoreBadges } from "../StoreBadges/StoreBadges";
import {
  mobileBody,
  mobileCard,
  mobileLink,
  mobileMore,
  mobilePhone,
  mobileRow,
  mobileText,
  mobileTitle,
} from "./HomeMobileApp.styles";

const partsArrive = arriveMoment("[data-arrive-item]", 14);

/**
 * The mobile app on the home page (feature review, owner, 9 Dec 2026): a glass card like its
 * neighbours, with the finished Home sample in a phone outline beside one sentence, the greyed
 * store badges with "Join the waitlist", and a link to the mobile app page. It claims no store
 * availability until the app is released.
 */
export const HomeMobileApp: FC = () => {
  const ref = useRef<HTMLDivElement>(null);
  useGsapMoment(ref, partsArrive);
  return (
    <MarketingBand
      data-testid="home-mobile-app"
      id="mobile-app"
      labelledBy="mobile-app-title"
      size="compact"
      stop="Mobile app"
      tone="canvas"
    >
      <div ref={ref}>
        <Card className={mobileCard} material="glass" padding="none">
          <div className={mobileRow}>
            <div className={mobileText}>
              <h2 className={mobileTitle} data-arrive-item="" id="mobile-app-title">
                {MOBILE_APP.h1}
              </h2>
              <p className={mobileBody} data-arrive-item="">
                {MOBILE_APP.lead}
              </p>
              <div data-arrive-item="">
                <StoreBadges />
              </div>
              <p className={mobileMore} data-arrive-item="">
                <Link className={mobileLink} to={MOBILE_APP.path}>
                  About the Flump app
                </Link>
              </p>
            </div>
            <div className={mobilePhone} data-arrive-item="">
              <PhoneFrame>
                <JourneySample stop="picture" />
              </PhoneFrame>
            </div>
          </div>
        </Card>
      </div>
    </MarketingBand>
  );
};
