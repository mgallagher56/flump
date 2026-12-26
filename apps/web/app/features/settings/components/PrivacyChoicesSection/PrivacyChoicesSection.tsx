import { LEGAL_PAGE_LINKS } from "@flump/business-details";
import { FileText } from "@flump/icons/web";
import { Button, Card, Dialog, PageSection } from "@repo/ui";
import { cx } from "@repo/ui/styled-system/css";
import { useState } from "react";
import type { FC } from "react";
import { sectionCard } from "~/features/settings/settings.styles";
import { legalHref, useMarketingOrigin } from "~/utils/legalLinks";
import { AiAnswersSetting } from "../AiAnswersSetting/AiAnswersSetting";
import { ReceiptReadingSetting } from "../ReceiptReadingSetting/ReceiptReadingSetting";
import { SignUpAdvertSetting } from "../SignUpAdvertSetting/SignUpAdvertSetting";
import { VisitCountSetting } from "../VisitCountSetting/VisitCountSetting";
import { choicesButton, choicesCard, legalLink, legalList } from "./PrivacyChoicesSection.styles";

export const PRIVACY_CHOICES = "Privacy choices";

export interface PrivacyChoicesSectionProps {
  /** The advert that brought the person here; null when none is saved. */
  signUpAdvert?: string | null;
}

/**
 * Privacy and browser storage (E19): "Privacy choices", which opens the switch that stops counting
 * visits (the way to object that the privacy notice promises) and, for somebody who came from an
 * advert, its removal; and links to the four legal pages on the marketing site
 * at every width, since the one-line footer has room for two of them from 1024px only.
 */
export const PrivacyChoicesSection: FC<PrivacyChoicesSectionProps> = ({ signUpAdvert = null }) => {
  const marketingOrigin = useMarketingOrigin();
  const [choicesOpen, setChoicesOpen] = useState(false);
  // Kept once there was one: removing it must still say that it has gone.
  const [hadAdvert] = useState(signUpAdvert !== null);
  return (
    <PageSection
      description="See what Flump keeps in this browser and read how your data is used."
      headingId="privacy-choices-heading"
      icon={FileText}
      id="settings-privacy-choices"
      title="Privacy and browser storage"
      tone="accent"
    >
      <Card grain="standard" className={cx(sectionCard(), choicesCard())}>
        <Button
          aria-haspopup="dialog"
          className={choicesButton()}
          onClick={() => setChoicesOpen(true)}
          type="button"
          variant="link"
        >
          {PRIVACY_CHOICES}
        </Button>
        <Dialog onOpenChange={setChoicesOpen} open={choicesOpen} title={PRIVACY_CHOICES}>
          <VisitCountSetting />
          {hadAdvert ? <SignUpAdvertSetting advert={signUpAdvert} /> : null}
        </Dialog>
        <AiAnswersSetting />
        <ReceiptReadingSetting />
        <ul aria-label="Legal pages" className={legalList()}>
          {LEGAL_PAGE_LINKS.map((page) => (
            <li key={page.key}>
              <a className={legalLink()} href={legalHref(page.key, marketingOrigin)}>
                {page.title}
              </a>
            </li>
          ))}
        </ul>
      </Card>
    </PageSection>
  );
};
