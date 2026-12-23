import { Button } from "@repo/ui";
import { useRef } from "react";
import type { FC, ReactNode } from "react";
import { useGsapMoment } from "../../motion/useGsapMoment";
import { SIGN_UP_LABEL, SIGN_UP_LINE, signUpHref } from "../../utils/site";
import { CloseStack } from "../CloseStack/CloseStack";
import { closeMoment } from "../HomeClose/HomeClose";
import { MarketingBand } from "../MarketingBand/MarketingBand";
import type { MarketingSectionTone } from "../MarketingSection/MarketingSection";
import { SoftCard } from "../SoftCard/SoftCard";
import { closeCard, closePicture, closeText, closeTitle } from "./TicketClose.styles";

export interface TicketCloseProps {
  tone: MarketingSectionTone;
  /** The one line under the question. */
  text?: string;
  /** The question's id, which names the band. */
  titleId?: string;
  /** The close's picture; prototype 10's gathered stack unless a page gives another. */
  picture?: ReactNode;
}

/**
 * The close of the area and AI connection pages: the picture (prototype 10's gathered stack of the
 * home hero's pieces, owner, 28 Nov 2026), the question, one line and "Get started" (owner, 23 Dec
 * 2026), in one card. The card rises, then the pieces gather, once, on time.
 */
export const TicketClose: FC<TicketCloseProps> = ({
  tone,
  text = SIGN_UP_LINE,
  titleId = "feature-cta-title",
  picture = <CloseStack />,
}) => {
  const ref = useRef<HTMLDivElement>(null);
  useGsapMoment(ref, closeMoment);
  return (
    <MarketingBand bubbles="b" id="get-started" labelledBy={titleId} tone={tone} width="narrow">
      <div ref={ref}>
        <SoftCard
          band={tone === "canvas" ? "canvas" : "card"}
          className={closeCard}
          radius="showcase"
          data-testid="feature-final-cta"
        >
          <div className={closePicture} data-close-picture="">
            {picture}
          </div>
          <h2 className={closeTitle} id={titleId}>
            Ready to see your own figures?
          </h2>
          <p className={closeText}>{text}</p>
          <Button asChild size="lg" variant="primary">
            <a href={signUpHref()}>{SIGN_UP_LABEL}</a>
          </Button>
        </SoftCard>
      </div>
    </MarketingBand>
  );
};
