import {
  BreathingRoomPreview,
  DashboardPreview,
  DebtBorrowingPreview,
  DebtHelpLink,
  MoneyHelperGuidance,
  PreviewFrame,
  SavingsPensionPreview,
} from "@repo/ui";
import type { SampleHouseholdKey } from "@repo/ui";
import { useRef, useState } from "react";
import type { FC } from "react";
import { LateAreaCharts } from "../../components/AreaCharts/LateAreaCharts";
import { AreaPills } from "../../components/AreaPills/AreaPills";
import { Footer } from "../../components/Footer/Footer";
import { GlassOrb } from "../../components/GlassOrb/GlassOrb";
import { Header } from "../../components/Header/Header";
import { JourneySample } from "../../components/JourneySample/JourneySample";
import { MarketingBand } from "../../components/MarketingBand/MarketingBand";
import { MarketingPageShell } from "../../components/MarketingPageShell/MarketingPageShell";
import type { MarketingSectionTone } from "../../components/MarketingSection/MarketingSection";
import { PageHero } from "../../components/PageHero/PageHero";
import { PageMeta } from "../../components/PageMeta/PageMeta";
import { SoftCard } from "../../components/SoftCard/SoftCard";
import { TicketClose } from "../../components/TicketClose/TicketClose";
import { TiltLight } from "../../components/TiltLight/TiltLight";
import { LateTryItSection } from "../../components/TryItSection/LateTryItSection";
import { SAMPLE_MOMENTS } from "../../motion/journey/sampleMoments";
import { arriveMoment, dealInMoment, setPieceMoment } from "../../motion/moments/bandMoments";
import type { BandMoment } from "../../motion/moments/bandMoments";
import { useGsapMoment } from "../../motion/useGsapMoment";
import { hasAreaCharts } from "../../utils/areaCharts";
import { AREA_HERO_TONES } from "../../utils/areaOrbTones";
import { RETIREMENT_SECTION } from "../../utils/areaPageCopy";
import { moneyArea } from "../../utils/featureAreas";
import type { MoneyArea } from "../../utils/featureAreas";
import { hasTryIt } from "../../utils/featureLinks";
import type { MoneyAreaKey } from "../../utils/featureLinks";
import {
  depthCard,
  depthGroups,
  depthGroupTitle,
  depthList,
  depthOrb,
  factCard,
  factFooter,
  facts,
  factsRow,
  factText,
  factTitle,
  mainContent,
  retirement,
  retirementText,
  setPiece,
  split,
  stacked,
} from "./AreaPage.styles";

export interface AreaPageProps {
  area: MoneyAreaKey;
}

const next = (tone: MarketingSectionTone): MarketingSectionTone =>
  tone === "card" ? "canvas" : "card";

/**
 * The working sample for an area (D6). Only the samples where renting or a mortgage changes what
 * they show offer the switch: Home (rent or mortgage card) and Debt and borrowing (owner feedback,
 * 20 Dec 2026: none on Budget or Savings and retirement).
 */
const SAMPLES = {
  dashboard: { title: "Home", Preview: DashboardPreview, switchable: true },
  "breathing-room": { title: "Breathing room", Preview: BreathingRoomPreview, switchable: false },
  "savings-pension": {
    title: "Savings and retirement",
    Preview: SavingsPensionPreview,
    switchable: false,
  },
  "debt-borrowing": {
    title: "Debt and borrowing",
    Preview: DebtBorrowingPreview,
    switchable: true,
  },
} as const;

const factsArrive = arriveMoment("[data-arrive-item]", 16);

/** The set piece plays its journey sample's moment, named by the sample's `data-sample`. */
const samplePlays: BandMoment = (kit, root) => {
  const name = root.querySelector<HTMLElement>("[data-sample]")?.dataset.sample ?? "";
  const moment = SAMPLE_MOMENTS[name];
  if (moment) {
    setPieceMoment(moment)(kit, root);
  }
};

/** "What you see": three short facts (a title and one line each) as cards beside the area's set piece from the journey. */
const WhatYouSee: FC<{ feature: MoneyArea }> = ({ feature }) => {
  const factsRef = useRef<HTMLDivElement>(null);
  const pieceRef = useRef<HTMLDivElement>(null);
  useGsapMoment(factsRef, factsArrive);
  useGsapMoment(pieceRef, samplePlays);
  // Pay puts its set piece above the cards (owner feedback, 20 Dec 2026); the others sit side by side.
  const stack = feature.key === "pay";
  const piece = (
    <div className={setPiece} data-testid="area-set-piece" ref={pieceRef}>
      <JourneySample setPiece stop={feature.key} />
    </div>
  );
  return (
    <MarketingBand bubbles="a" id="what-you-see" title="What you see" tone="card">
      <div className={stack ? stacked : split} data-layout={stack ? "stacked" : "split"}>
        {stack && piece}
        <div ref={factsRef}>
          <ul className={stack ? `${facts} ${factsRow}` : facts}>
            {feature.facts.map((fact) => (
              <TiltLight as="li" data-arrive-item="" key={fact.title}>
                <SoftCard className={factCard} radius="panel">
                  <h3 className={factTitle}>{fact.title}</h3>
                  <p className={factText}>{fact.text}</p>
                </SoftCard>
              </TiltLight>
            ))}
          </ul>
          {feature.key === "savings-and-pension" && (
            <section aria-labelledby="retirement-title" className={retirement} id="retirement">
              <h3 className={factTitle} id="retirement-title">
                {RETIREMENT_SECTION.title}
              </h3>
              {RETIREMENT_SECTION.body.map((paragraph) => (
                <p className={retirementText} key={paragraph}>
                  {paragraph}
                </p>
              ))}
              <MoneyHelperGuidance />
            </section>
          )}
          {feature.key === "debt-and-borrowing" && (
            <div className={factFooter}>
              <DebtHelpLink />
            </div>
          )}
        </div>
        {!stack && piece}
      </div>
    </MarketingBand>
  );
};

/**
 * The household the page's set pieces show (journeySamples builds them from the homeowner). The
 * sample starts on it, so the page shows one example household; a switchable sample can change it.
 */
const SET_PIECE_HOUSEHOLD: SampleHouseholdKey = "homeowner";

/** The interactive sample, still and with no decoration behind it (production's words). */
const SampleBand: FC<{ sample: MoneyArea["sample"] }> = ({ sample }) => {
  const [household, setHousehold] = useState<SampleHouseholdKey>(SET_PIECE_HOUSEHOLD);
  if (sample === "none") {
    return null;
  }
  const { title, Preview, switchable } = SAMPLES[sample];
  return (
    <MarketingBand
      id="see-it"
      subtitle={
        switchable
          ? "Sample figures for an example household. Switch between renting and paying a mortgage."
          : "Sample figures for an example household."
      }
      title="See it with sample figures"
      tone="canvas"
    >
      <PreviewFrame
        household={household}
        id={`feature-frame-${sample}`}
        onHouseholdChange={switchable ? setHousehold : undefined}
        title={title}
        titleAs="p"
      >
        <Preview household={household} id={`feature-${sample}-preview`} />
      </PreviewFrame>
    </MarketingBand>
  );
};

const depthDealt = dealInMoment("[data-deal-item]");

/** One "More detail" list, dealt in as the band arrives. */
const DepthList: FC<{
  feature: MoneyArea;
  items: ReadonlyArray<string>;
  tone: MarketingSectionTone;
}> = ({ feature, items, tone }) => {
  const ref = useRef<HTMLUListElement>(null);
  useGsapMoment(ref, depthDealt);
  return (
    <ul className={depthList} ref={ref}>
      {items.map((item) => (
        <SoftCard
          as="li"
          band={tone === "canvas" ? "canvas" : "card"}
          className={depthCard}
          radius="card"
          data-deal-item=""
          key={item}
        >
          <GlassOrb className={depthOrb} tone={AREA_HERO_TONES[feature.key][0]} />
          <span>{item}</span>
        </SoftCard>
      ))}
    </ul>
  );
};

const MoreDetail: FC<{ feature: MoneyArea; tone: MarketingSectionTone }> = ({ feature, tone }) => (
  // `beside`: without the small upper bubble, which would sit behind the heading.
  <MarketingBand
    bubbleFit="beside"
    bubbles="c"
    id="more-detail"
    title="More detail when you want it"
    tone={tone}
  >
    {feature.depthGroups ? (
      <div className={depthGroups}>
        {feature.depthGroups.map((group) => (
          <section aria-labelledby={`depth-${group.title}`} key={group.title}>
            <h3 className={depthGroupTitle} id={`depth-${group.title}`}>
              {group.title}
            </h3>
            <DepthList feature={feature} items={group.items} tone={tone} />
          </section>
        ))}
      </div>
    ) : (
      <DepthList feature={feature} items={feature.depth} tone={tone} />
    )}
  </MarketingBand>
);

/**
 * One template for the five area pages (OTHER-PAGES-PLAN slice P1, from the approved Pay and Debt
 * and borrowing prototypes at `prototypes/others`), rendered from `utils/featureAreas.ts` so the
 * pages cannot drift apart: the hero with the live orbs (scene level S1); "What you see" as cards
 * beside the area's set piece from the home journey, played once on arrival; the working sample
 * where the area has one, kept still; its charts, which load after the page; "More detail when you
 * want it" dealt in; "Part of one picture" as five tiles; the kept calculators on Pay and Debt and
 * borrowing (D9), still, which load after the page too; and the close with the getting started ticket. Bands alternate after the
 * canvas hero. Savings and retirement and Debt and borrowing carry the app's fixed MoneyHelper and
 * debt help lines word for word (D10). The server render is the finished, still page.
 */
export const AreaPage: FC<AreaPageProps> = ({ area }) => {
  const feature = moneyArea(area);
  const hasSample = feature.sample !== "none";
  const tryItArea = hasTryIt(feature.key) ? feature.key : null;
  // The hero is canvas and "What you see" card; each band after takes the other tone.
  const afterSample: MarketingSectionTone = hasSample ? "canvas" : "card";
  const chartsTone = next(afterSample);
  const moreTone = hasAreaCharts(feature.key) ? next(chartsTone) : chartsTone;
  const pictureTone = next(moreTone);
  // "Try it" is production's canvas band, so the close after it is card.
  const closeTone: MarketingSectionTone = tryItArea ? "card" : next(pictureTone);

  return (
    <MarketingPageShell>
      <PageMeta description={feature.meta.description} title={feature.meta.title} />

      <Header />

      <main
        className={mainContent}
        data-testid={`feature-page-${feature.key}`}
        id="main"
        tabIndex={-1}
      >
        <PageHero
          data-testid="feature-hero"
          lead={feature.lead}
          title={feature.h1}
          titleId={`${feature.key}-title`}
          tones={AREA_HERO_TONES[feature.key]}
        />
        <WhatYouSee feature={feature} />
        <SampleBand sample={feature.sample} />
        <LateAreaCharts area={feature.key} tone={chartsTone} />
        <MoreDetail feature={feature} tone={moreTone} />
        <AreaPills current={feature.key} tone={pictureTone} />
        {tryItArea !== null && <LateTryItSection area={tryItArea} />}
        <TicketClose tone={closeTone} />
      </main>

      <Footer />
    </MarketingPageShell>
  );
};
