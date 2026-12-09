import { useRef } from "react";
import type { FC } from "react";
import { Link } from "react-router-dom";
import { Footer } from "../../components/Footer/Footer";
import { GlassOrb } from "../../components/GlassOrb/GlassOrb";
import type { OrbTone } from "../../components/GlassOrb/GlassOrb";
import { Header } from "../../components/Header/Header";
import { HeroBand } from "../../components/HeroBand/HeroBand";
import { JourneySample } from "../../components/JourneySample/JourneySample";
import { MarketingBand } from "../../components/MarketingBand/MarketingBand";
import { MarketingPageShell } from "../../components/MarketingPageShell/MarketingPageShell";
import { PageMeta } from "../../components/PageMeta/PageMeta";
import { PhoneFrame } from "../../components/PhoneFrame/PhoneFrame";
import { SoftCard } from "../../components/SoftCard/SoftCard";
import { StillHeroOrbs } from "../../components/StillHeroOrbs/StillHeroOrbs";
import type { HeroOrbTones } from "../../components/StillHeroOrbs/StillHeroOrbs";
import { StoreBadges } from "../../components/StoreBadges/StoreBadges";
import { arriveMoment } from "../../motion/moments/bandMoments";
import { useGsapMoment } from "../../motion/useGsapMoment";
import { MOBILE_APP } from "../../utils/mobileApp";
import {
  closeCard,
  closeText,
  closeTitle,
  factCard,
  factList,
  factOrb,
  link,
  mainContent,
  split,
  splitPhone,
} from "./MobileAppPage.styles";

/** The hero's orbs, biggest first, as the other still heroes. */
const MOBILE_HERO_TONES: HeroOrbTones = ["violet", "teal", "rose", "sky"];

/** Each fact's small orb, taking the four tones in turn. */
const FACT_TONES: ReadonlyArray<OrbTone> = ["sky", "teal", "violet", "rose"];

const factsArrive = arriveMoment("[data-arrive-item]", 14);

/** What the app does today, as glass cards, beside the finished Home sample in a phone outline. */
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
          <PhoneFrame>
            <JourneySample stop="picture" />
          </PhoneFrame>
        </div>
      </div>
    </MarketingBand>
  );
};

/**
 * The Flump mobile app (feature review, owner, 9 Dec 2026): the still hero with the greyed store
 * badges and "Join the waitlist", what the app does today beside the Home sample in a phone
 * outline, then a close that says the website works on a phone until the app is out. Nothing
 * claims the app is in the stores yet; the badges become links at store release.
 */
export const MobileAppPage: FC = () => (
  <MarketingPageShell>
    <PageMeta description={MOBILE_APP.meta.description} title={MOBILE_APP.meta.title} />

    <Header />

    <main className={mainContent} id="main" tabIndex={-1}>
      <HeroBand
        actions={<StoreBadges data-testid="mobile-app-hero-badges" />}
        data-testid="mobile-app-hero"
        label={MOBILE_APP.navLabel}
        lead={MOBILE_APP.lead}
        orbs={<StillHeroOrbs tones={MOBILE_HERO_TONES} />}
        title={MOBILE_APP.h1}
        titleId="mobile-app-title"
      />
      <Facts />
      <MarketingBand id="until-then" labelledBy="until-then-title" tone="canvas" width="narrow">
        <SoftCard band="canvas" className={closeCard} radius="showcase">
          <h2 className={closeTitle} id="until-then-title">
            Until the app is out
          </h2>
          <p className={closeText}>
            Flump works in your phone&apos;s web browser today, with the same five areas. See it
            with sample figures in the{" "}
            <Link className={link} to="/preview">
              interactive preview
            </Link>
            .
          </p>
        </SoftCard>
      </MarketingBand>
    </main>

    <Footer />
  </MarketingPageShell>
);
