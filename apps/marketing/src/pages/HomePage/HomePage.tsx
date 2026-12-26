import { SITE_TAGLINE } from "@flump/copy/brand";
import { useRef } from "react";
import type { FC } from "react";
import { Footer } from "../../components/Footer/Footer";
import { Header } from "../../components/Header/Header";
import { HomeClose } from "../../components/HomeClose/HomeClose";
import { HomeFAQ } from "../../components/HomeFAQ/HomeFAQ";
import { HomeFeatures } from "../../components/HomeFeatures/HomeFeatures";
import { HomeHero } from "../../components/HomeHero/HomeHero";
import { HomeJourney } from "../../components/HomeJourney/HomeJourney";
import { HomeMobileApp } from "../../components/HomeMobileApp/HomeMobileApp";
import { LateHomeMoreDetail } from "../../components/HomeMoreDetail/LateHomeMoreDetail";
import { HomeRoughFigures } from "../../components/HomeRoughFigures/HomeRoughFigures";
import { HomeSecurity } from "../../components/HomeSecurity/HomeSecurity";
import { HomeStopControl } from "../../components/HomeStopControl/HomeStopControl";
import { MarketingPageShell } from "../../components/MarketingPageShell/MarketingPageShell";
import { PageMeta } from "../../components/PageMeta/PageMeta";
import { isExampleOpen } from "../../utils/openAreas";
import { mainContent } from "./HomePage.styles";
import { useMeasuredBands } from "./useMeasuredBands";

/**
 * Marketing home, the new design language (ROLLOUT-PLAN slice M1, from prototype 11): the
 * assembling hero; the features carousel with dots; the six-stop journey with the orb; "Start in
 * minutes", four steps whose first two the visitor does on the spot, ballpark figures in and net
 * worth, left over each month and breathing room out, nothing saved or sent ("Try it with ballpark
 * figures" merged into the steps, owner, 16 Dec 2026; it had replaced the pay rise tool on 4 Dec
 * 2026, which the Pay page keeps); the mobile app, coming soon to Android and iOS (feature review,
 * owner, 9 Dec 2026; moved up to here, owner, 11 Dec 2026); security as a card like its
 * neighbours; More detail, four example charts two to a row; the questions; the calm close. Bands alternate `card` and
 * `canvas` with no solid band (UX-GUIDELINES 12.2): features card, journey canvas, Start in minutes
 * card, mobile app canvas, security card, More detail canvas, the questions card, close canvas.
 * More detail and the questions shared one band from 75rem until More detail's charts were redrawn
 * with figures and needed the width (26 Dec 2026). The server render is
 * the finished, still page (MK1): every motion is an enhancement loaded after first paint, and
 * none plays with reduced motion.
 *
 * The hero's call to action takes the visitor to "Start in minutes" (owner, 16 Dec 2026); the
 * journey's last stop, the mobile app band and the close offer Get started (owner, 20 Dec
 * 2026, when the interactive preview was dropped).
 *
 * Fourteen bands and stops are marked `data-home-section` (the hero, the features, the journey's
 * six stops, then each band below), and the section control at the bottom left steps through
 * them. The header's "Reduce motion" stops the ambient motion (MK14).
 */
export const HomePage: FC = () => {
  const mainRef = useRef<HTMLElement>(null);
  useMeasuredBands(mainRef);
  return (
    <MarketingPageShell>
      <PageMeta
        title={SITE_TAGLINE}
        description={`${SITE_TAGLINE}. Keep your accounts, budget, income, savings, pension and debts in one place. Flump works from figures you type in and follows UK rules.`}
      />

      <Header />

      <main
        className={mainContent({ example: isExampleOpen() })}
        id="main"
        ref={mainRef}
        tabIndex={-1}
      >
        <HomeHero />
        <HomeFeatures />
        <HomeJourney />
        <HomeRoughFigures />
        <HomeMobileApp />
        <HomeSecurity />
        <LateHomeMoreDetail />
        <HomeFAQ />
        <HomeClose />
      </main>

      <HomeStopControl />
      <Footer />
    </MarketingPageShell>
  );
};
