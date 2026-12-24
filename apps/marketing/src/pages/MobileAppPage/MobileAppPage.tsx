import { SITE_TAGLINE } from "@flump/copy/brand";
import { useRef } from "react";
import type { FC } from "react";
import { AppPhoneTour } from "../../components/AppPhoneTour/AppPhoneTour";
import { Footer } from "../../components/Footer/Footer";
import { GlassOrb } from "../../components/GlassOrb/GlassOrb";
import type { OrbTone } from "../../components/GlassOrb/GlassOrb";
import { Header } from "../../components/Header/Header";
import { HeroBand } from "../../components/HeroBand/HeroBand";
import { LitCtas } from "../../components/LitCtas/LitCtas";
import { MarketingBand } from "../../components/MarketingBand/MarketingBand";
import { MarketingPageShell } from "../../components/MarketingPageShell/MarketingPageShell";
import { PageMeta } from "../../components/PageMeta/PageMeta";
import { SoftCard } from "../../components/SoftCard/SoftCard";
import { StillHeroOrbs } from "../../components/StillHeroOrbs/StillHeroOrbs";
import type { HeroOrbTones } from "../../components/StillHeroOrbs/StillHeroOrbs";
import { StoreBadges } from "../../components/StoreBadges/StoreBadges";
import { WaysOfWorking } from "../../components/WaysOfWorking/WaysOfWorking";
import { arriveMoment } from "../../motion/moments/bandMoments";
import { useGsapMoment } from "../../motion/useGsapMoment";
import { MOBILE_APP } from "../../utils/mobileApp";
import { isAreaOpen } from "../../utils/openAreas";
import { SIGN_UP_LABEL, signUpHref } from "../../utils/site";
import {
  closeCard,
  closeOrb,
  closeText,
  closeTitle,
  factCard,
  factList,
  factOrb,
  mainContent,
  split,
  splitPhone,
} from "./MobileAppPage.styles";

/** The hero's orbs, biggest first, as the other still heroes. */
const MOBILE_HERO_TONES: HeroOrbTones = ["violet", "teal", "rose", "sky"];

/** Each fact's small orb, taking the four tones in turn. */
const FACT_TONES: ReadonlyArray<OrbTone> = ["sky", "teal", "violet", "rose"];

const factsArrive = arriveMoment("[data-arrive-item]", 14);

/** What the app does today, as glass cards, beside the app itself stepping through three screens. */
const Facts: FC = () => {
  const ref = useRef<HTMLDivElement>(null);
  useGsapMoment(ref, factsArrive);
  return (
    <MarketingBand id="what-it-does" title="What the app does" tone="card">
      <div className={split} ref={ref}>
        <ul aria-label="What the app does" className={factList}>
          {MOBILE_APP.facts.map((fact, index) => (
            <SoftCard
              as="li"
              className={factCard}
              data-arrive-item=""
              data-fact={fact.id}
              key={fact.id}
              radius="panel"
            >
              <GlassOrb className={factOrb} tone={FACT_TONES[index % FACT_TONES.length] ?? "sky"} />
              <p>{fact.text}</p>
            </SoftCard>
          ))}
        </ul>
        <div className={splitPhone} data-arrive-item="">
          <AppPhoneTour />
        </div>
      </div>
    </MarketingBand>
  );
};

/**
 * The Flump mobile app (feature review, owner, 9 Dec 2026): the still hero with the greyed store
 * badges and "Get started", what the app does today beside three of its screens in a phone
 * outline, what it does for each way of working once the work log is open to everyone, then a close that says the website works on a phone until the app is out. Nothing
 * claims the app is in the stores yet; the badges become links at store release.
 */
export const MobileAppPage: FC = () => {
  const withWays = isAreaOpen("workLog");
  return (
    <MarketingPageShell>
      <PageMeta description={MOBILE_APP.meta.description} title={MOBILE_APP.meta.title} />

      <Header />

      <main className={mainContent} id="main" tabIndex={-1}>
        {/* The same hero as the area pages (owner, 20 Dec 2026): label, h1, lead, the one call to
          action, then the store badges under it as on the home hero. Still orbs: no three.js here. */}
        <HeroBand
          actions={<LitCtas href={signUpHref()} label={SIGN_UP_LABEL} />}
          data-testid="mobile-app-hero"
          label={MOBILE_APP.navLabel}
          lead={MOBILE_APP.lead}
          note={SITE_TAGLINE}
          orbs={<StillHeroOrbs tones={MOBILE_HERO_TONES} />}
          title={MOBILE_APP.h1}
          titleId="mobile-app-title"
        >
          <StoreBadges align="start" data-testid="mobile-app-hero-badges" size="compact" />
        </HeroBand>
        <Facts />
        {withWays && <WaysOfWorking />}
        <MarketingBand
          bubbles="b"
          id="until-then"
          labelledBy="until-then-title"
          tone={withWays ? "card" : "canvas"}
          width="narrow"
        >
          <SoftCard band={withWays ? "card" : "canvas"} className={closeCard} radius="showcase">
            <GlassOrb className={closeOrb} tone="teal" />
            <h2 className={closeTitle} id="until-then-title">
              Until the app is out
            </h2>
            <p className={closeText}>
              Flump works in your phone&apos;s web browser in the meantime.
            </p>
          </SoftCard>
        </MarketingBand>
      </main>

      <Footer />
    </MarketingPageShell>
  );
};
