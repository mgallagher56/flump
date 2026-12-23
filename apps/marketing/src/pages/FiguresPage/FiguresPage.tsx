import { DELTA_PANEL_COPY, IconTile, ProjectionNotice } from "@repo/ui";
import { ListChecks, Mail } from "lucide-react";
import { useRef } from "react";
import type { FC, ReactNode } from "react";
import { Footer } from "../../components/Footer/Footer";
import { GlassOrb } from "../../components/GlassOrb/GlassOrb";
import type { OrbTone } from "../../components/GlassOrb/GlassOrb";
import { Header } from "../../components/Header/Header";
import { HeroBand } from "../../components/HeroBand/HeroBand";
import { MarketingBand } from "../../components/MarketingBand/MarketingBand";
import { MarketingPageShell } from "../../components/MarketingPageShell/MarketingPageShell";
import { PageMeta } from "../../components/PageMeta/PageMeta";
import { SoftCard } from "../../components/SoftCard/SoftCard";
import { StepNumber } from "../../components/StepRail/StepRail";
import { StillHeroOrbs } from "../../components/StillHeroOrbs/StillHeroOrbs";
import type { HeroOrbTones } from "../../components/StillHeroOrbs/StillHeroOrbs";
import { WorkedExamples } from "../../components/WorkedExamples/WorkedExamples";
import { arriveMoment } from "../../motion/moments/bandMoments";
import { useGsapMoment } from "../../motion/useGsapMoment";
import { FIGURES_PAGE } from "../../utils/figuresPage";
import { mailto, SUPPORT_EMAIL } from "../../utils/site";
import {
  bandLead,
  card,
  cardHeading,
  cardLink,
  cardOrb,
  cardText,
  correctionsCard,
  correctionsPart,
  factGrid,
  mainContent,
  notice,
  stepGrid,
} from "./FiguresPage.styles";

/** The hero's orbs, biggest first. */
const FIGURES_HERO_TONES: HeroOrbTones = ["teal", "sky", "violet", "rose"];

/** The mail subject carries no figure: money never goes in a subject line. */
const REPORT_SUBJECT = "A figure that looks wrong";

interface FigureFact {
  id: string;
  tone: OrbTone;
  title: string;
  body: ReactNode;
}

/** How a rule becomes a figure, in order. */
const STEPS: ReadonlyArray<FigureFact> = [
  {
    id: "find-the-rule",
    tone: "teal",
    title: "Find the rule",
    body: "We start from official sources, such as GOV.UK, the Scottish Parliament and the law itself. We keep a link to the source with the rule.",
  },
  {
    id: "work-out-the-answer",
    tone: "sky",
    title: "Work out the answer",
    body: "We take example people and work out each answer step by step from the published rates.",
  },
  {
    id: "test-every-change",
    tone: "violet",
    title: "Test every change",
    body: "Flump has to give the same answers, to the penny. The tests run again on every change to how it works out a figure.",
  },
];

const external = (label: string, href: string) => (
  <a className={cardLink} href={href} rel="noopener noreferrer" target="_blank">
    {label} (opens in a new tab)
  </a>
);

/** What the figures cover and where they stop. */
const FACTS: ReadonlyArray<FigureFact> = [
  {
    id: "compare",
    tone: "teal",
    title: "Compare with GOV.UK",
    body: (
      <>
        <p>
          You can put the same pay into the GOV.UK calculators. Small differences can happen. One
          reason is that payroll works out tax through the year and Flump works on the whole year.
        </p>
        <p>{external("Estimate your Income Tax", "https://www.gov.uk/estimate-income-tax")}</p>
        <p>
          {external(
            "Child Benefit tax calculator",
            "https://www.gov.uk/child-benefit-tax-calculator",
          )}
        </p>
      </>
    ),
  },
  {
    id: "tax-years",
    tone: "sky",
    title: "Tax years",
    body: (
      <>
        <p>
          Flump has rates for each tax year from April 2020 to April 2027. For the years before 2026
          to 2027, some rates are not yet confirmed against an official page for that year.
        </p>
        <p>
          National Insurance rates changed part way through the 2022 to 2023 and 2023 to 2024 tax
          years. Flump uses one rate for each whole year, so its figure can differ from payslips.
        </p>
        <p>
          For the 2027 to 2028 tax year it uses rates that have been announced but may still change.
          It has no Scottish Income Tax rates for that year yet.
        </p>
      </>
    ),
  },
  {
    id: "left-out",
    tone: "violet",
    title: "What tax figures leave out",
    body: "Flump does not work out some things, such as Marriage Allowance, Blind Person's Allowance, Capital Gains Tax or changes to your tax code. If one of these applies to you, your tax can differ from Flump's estimate.",
  },
  {
    id: "assumptions",
    tone: "rose",
    title: "Assumptions about the future",
    body: "Growth, interest and inflation in later years are assumptions, not rules. Flump shows the ones it used with the estimate.",
  },
  {
    id: "unverified",
    tone: "teal",
    title: `Why tax figures say “${DELTA_PANEL_COPY.unverifiedBadge}”`,
    body: "Our tests compare Flump with the published rates. No accountant or tax adviser has checked or signed off the tax figures yet, so they carry this label.",
  },
];

const cardsArrive = arriveMoment("[data-arrive-item]", 14);

const FactCard: FC<{ fact: FigureFact; band: "card" | "canvas"; number?: number }> = ({
  fact,
  band,
  number,
}) => (
  <SoftCard
    as="li"
    band={band}
    className={card}
    data-arrive-item=""
    data-fact={fact.id}
    radius="panel"
  >
    {number === undefined ? (
      <GlassOrb className={cardOrb} tone={fact.tone} />
    ) : (
      <StepNumber value={number} />
    )}
    <h3 className={cardHeading}>{fact.title}</h3>
    <div className={cardText}>{typeof fact.body === "string" ? <p>{fact.body}</p> : fact.body}</div>
  </SoftCard>
);

const Steps: FC = () => {
  const ref = useRef<HTMLOListElement>(null);
  useGsapMoment(ref, cardsArrive);
  return (
    <MarketingBand id="from-rule-to-figure" title="From the rule to your figure" tone="card">
      <ol className={stepGrid} ref={ref}>
        {STEPS.map((step, index) => (
          <FactCard band="card" fact={step} key={step.id} number={index + 1} />
        ))}
      </ol>
    </MarketingBand>
  );
};

const Examples: FC = () => {
  const ref = useRef<HTMLDivElement>(null);
  useGsapMoment(ref, cardsArrive);
  return (
    <MarketingBand id="worked-examples" title="Six worked examples" tone="canvas">
      <p className={bandLead}>
        These people are invented. Their figures use the rates for the 2026 to 2027 tax year. Our
        tests check that Flump gives the same figures. Flump does not check whether anyone qualifies
        for Child Benefit.
      </p>
      <div ref={ref}>
        <WorkedExamples />
      </div>
      <ProjectionNotice className={notice} lead={DELTA_PANEL_COPY.unverifiedBanner} />
    </MarketingBand>
  );
};

const Facts: FC = () => {
  const ref = useRef<HTMLUListElement>(null);
  useGsapMoment(ref, cardsArrive);
  return (
    <MarketingBand id="cover" title="What the figures cover" tone="card">
      <ul aria-label="What the figures cover" className={factGrid} ref={ref}>
        {FACTS.map((fact) => (
          <FactCard band="card" fact={fact} key={fact.id} />
        ))}
      </ul>
    </MarketingBand>
  );
};

/**
 * How we check our figures (owner, 22 December 2026): where the rules come from, six worked examples
 * whose figures the finance engine's own tests hold to what Flump works out, what the figures cover
 * and leave out, and the corrections list. It says nothing of how Flump is built (his ruling) and
 * never claims that a person has signed the figures off. The security page's form: the compact hero
 * with still orbs, then glass cards.
 */
export const FiguresPage: FC = () => (
  <MarketingPageShell>
    <PageMeta
      title={`${FIGURES_PAGE.name} | Flump`}
      description="Where Flump's rules come from, how its figures are tested, and six worked examples for pay, tax, Child Benefit and retirement."
    />

    <Header />

    <main className={mainContent} id="main" tabIndex={-1}>
      <HeroBand
        compact
        data-testid="figures-hero"
        lead="Flump's tax and pay figures come from fixed rules, researched from official sources and tested on every change."
        orbs={<StillHeroOrbs tones={FIGURES_HERO_TONES} />}
        title={FIGURES_PAGE.name}
        titleId="figures-title"
      />
      <Steps />
      <Examples />
      <Facts />
      <MarketingBand id="corrections" title="Corrections" tone="canvas">
        <SoftCard band="canvas" className={correctionsCard} radius="showcase">
          <div className={correctionsPart}>
            <IconTile colouredIcon icon={ListChecks} tone="teal" />
            <p>
              If we find a mistake in how Flump works out a figure, we fix it and list it here with
              the date. This list started on 22 December 2026. Nothing is on it yet.
            </p>
          </div>
          <div className={correctionsPart}>
            <IconTile colouredIcon icon={Mail} tone="teal" />
            <p>
              If a figure looks wrong, tell us which page it is on and what you expected. Please
              leave out account numbers and balances.
            </p>
            <p>
              <a className={cardLink} href={mailto(SUPPORT_EMAIL, REPORT_SUBJECT)}>
                Email us about a figure
              </a>
            </p>
          </div>
        </SoftCard>
      </MarketingBand>
    </main>

    <Footer />
  </MarketingPageShell>
);
