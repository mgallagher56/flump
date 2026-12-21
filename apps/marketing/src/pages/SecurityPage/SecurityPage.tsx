import { DocumentIllustration } from "@repo/ui";
import { useRef } from "react";
import type { FC, ReactNode } from "react";
import { Link } from "react-router-dom";
import { DisclosurePolicySection } from "../../components/DisclosurePolicySection/DisclosurePolicySection";
import { Footer } from "../../components/Footer/Footer";
import { GlassOrb } from "../../components/GlassOrb/GlassOrb";
import type { OrbTone } from "../../components/GlassOrb/GlassOrb";
import { Header } from "../../components/Header/Header";
import { HeroBand } from "../../components/HeroBand/HeroBand";
import { MarketingBand } from "../../components/MarketingBand/MarketingBand";
import { MarketingPageShell } from "../../components/MarketingPageShell/MarketingPageShell";
import { PageMeta } from "../../components/PageMeta/PageMeta";
import { SoftCard } from "../../components/SoftCard/SoftCard";
import { StillHeroOrbs } from "../../components/StillHeroOrbs/StillHeroOrbs";
import type { HeroOrbTones } from "../../components/StillHeroOrbs/StillHeroOrbs";
import { arriveMoment } from "../../motion/moments/bandMoments";
import { useGsapMoment } from "../../motion/useGsapMoment";
import { AI_STAGING_SENTENCE } from "../../utils/aiConnection";
import {
  factCard,
  factLink,
  factList,
  factOrb,
  mainContent,
  protectionList,
  reportingCard,
  split,
  splitPicture,
} from "./SecurityPage.styles";

/** The hero's orbs, biggest first (the approved security prototype). */
const SECURITY_HERO_TONES: HeroOrbTones = ["teal", "violet", "sky", "rose"];

interface SecurityFact {
  id: string;
  tone: OrbTone;
  text: ReactNode;
}

/** Facts that are true today, each said once (E16 PR 12). No promise of a future feature. */
const SECURITY_FACTS: Array<SecurityFact> = [
  {
    // Bank login and payments in one (owner feedback, 20 Dec 2026).
    id: "own-figures",
    tone: "sky",
    text: "You type in your own figures. Flump does not currently connect to your bank, so no bank login is needed, and it has no feature to make payments or move money.",
  },
  {
    id: "ai",
    tone: "violet",
    text: (
      <>
        <Link className={factLink} to="/features/ai-connection">
          Connect AI
        </Link>{" "}
        (preview) answers questions from the figures you have saved. {AI_STAGING_SENTENCE}
      </>
    ),
  },
  {
    id: "download-figures",
    tone: "sky",
    text: "You can download a copy of your saved figures from Settings at any time.",
  },
  {
    id: "delete-account",
    tone: "teal",
    text: "You can delete your account and saved data from Settings.",
  },
  {
    id: "no-email-requests",
    tone: "rose",
    text: "Flump never asks for a password, code or bank login by email.",
  },
];

/**
 * How the data is kept safe (owner feedback, 20 Dec 2026: the database, what an AI assistant is
 * given, WorkOS sign-in and the other measures). Each is built and on today, checked against the
 * code on 21 Dec 2026: WorkOS AuthKit sign-in (apps/backend/src/auth/workos-jwt.verifier.ts),
 * receipt images sealed with AES-256-GCM (docs/security/crypto-inventory.md; production will not
 * start without the key), the AI connection's anonymiser
 * (packages/finance-engine/src/anonymise.ts, packages/mcp/src/auth/scopes.ts), the phone's sealed
 * cache, app lock and Hide amounts (apps/mobile), rate limits, CSRF and security headers, and
 * Sentry with personal data removed. The database connection's encryption rests on DB_SSL
 * (apps/backend/src/config/db.config.ts): production runs with TLS on (its boot log, 21 Dec 2026,
 * shows the no-verify mode, so the link is encrypted but its certificate is not checked). Say no
 * more than "encrypted" until the certificate is verified.
 */
const PROTECTION_FACTS: Array<SecurityFact> = [
  {
    id: "sign-in",
    tone: "teal",
    text: "Sign-in is handled by WorkOS, a specialist sign-in service, so Flump does not see or store your password.",
  },
  {
    id: "stored-data",
    tone: "sky",
    text: "Flump's server connects to its database over an encrypted connection, and receipt images you keep with your records are encrypted before they are stored.",
  },
  {
    id: "ai-labels",
    tone: "violet",
    text: "By default, before an AI assistant reads your figures, Flump gives your accounts simple labels and removes well-known bank names and account numbers. The name and email address on your Flump account are not sent.",
  },
  {
    id: "phone",
    tone: "rose",
    text: "On your phone, saved figures are encrypted, and you can lock the app and hide amounts.",
  },
  {
    id: "web",
    tone: "teal",
    text: "Flump limits repeated attempts at sensitive actions and uses strict browser security settings against common web attacks.",
  },
  {
    id: "no-trackers",
    tone: "sky",
    text: "Flump uses no advertising or tracking tools, and its error reports are set up to leave out personal details.",
  },
];

const factsArrive = arriveMoment("[data-arrive-item]", 14);

/** The ways the data is kept safe, as glass cards under their own heading. */
const Protection: FC = () => {
  const ref = useRef<HTMLUListElement>(null);
  useGsapMoment(ref, factsArrive);
  return (
    <MarketingBand id="protection" title="How your data is kept safe" tone="canvas">
      <ul aria-label="How your data is kept safe" className={protectionList} ref={ref}>
        {PROTECTION_FACTS.map((fact) => (
          <SoftCard
            as="li"
            band="canvas"
            className={factCard}
            data-arrive-item=""
            data-fact={fact.id}
            id={fact.id}
            key={fact.id}
            radius="panel"
          >
            <GlassOrb className={factOrb} tone={fact.tone} />
            <p>{fact.text}</p>
          </SoftCard>
        ))}
      </ul>
    </MarketingBand>
  );
};

/** The facts as glass cards, each marked by a small orb, beside the security document picture. */
const Facts: FC = () => {
  const ref = useRef<HTMLDivElement>(null);
  useGsapMoment(ref, factsArrive);
  return (
    <MarketingBand id="facts" tone="card">
      <div className={split} ref={ref}>
        <ul aria-label="Security facts" className={factList}>
          {SECURITY_FACTS.map((fact) => (
            <SoftCard
              as="li"
              className={factCard}
              data-arrive-item=""
              radius="panel"
              data-fact={fact.id}
              id={fact.id}
              key={fact.id}
            >
              <GlassOrb className={factOrb} tone={fact.tone} />
              <p>{fact.text}</p>
            </SoftCard>
          ))}
        </ul>
        <div className={splitPicture} data-arrive-item="">
          <DocumentIllustration palette="orb" scene="security" size="md" />
        </div>
      </div>
    </MarketingBand>
  );
};

/**
 * Security and privacy (E16 PR 12; the approved security prototype, 27 Nov 2026, OTHER-PAGES-PLAN
 * slice P2): the compact hero with still orbs (scene level S0, no script), the facts that are true
 * today as glass cards beside the security document picture, then "How your data is kept safe"
 * (owner feedback, 20 Dec 2026), then the reporting route in its own card. No bubble field anywhere
 * near the text; the orbs stay in the hero.
 */
export const SecurityPage: FC = () => (
  <MarketingPageShell>
    <PageMeta
      title="Security and privacy | Flump"
      description="What Flump does with your money and your figures today: no bank login, no payments, how your data is kept safe, and how to report a security issue."
    />

    <Header />

    <main className={mainContent} id="main" tabIndex={-1}>
      <HeroBand
        compact
        data-testid="security-hero"
        lead="What Flump can and cannot do with your money and your figures."
        orbs={<StillHeroOrbs tones={SECURITY_HERO_TONES} />}
        title="Security and privacy"
        titleId="security-title"
      />
      <Facts />
      <Protection />
      <MarketingBand id="reporting" tone="card">
        <SoftCard className={reportingCard} radius="showcase">
          <DisclosurePolicySection />
        </SoftCard>
      </MarketingBand>
    </main>

    <Footer />
  </MarketingPageShell>
);
