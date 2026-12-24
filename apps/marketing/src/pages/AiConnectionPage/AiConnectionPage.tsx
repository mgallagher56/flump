import type { IconComponent } from "@flump/icons/web";
import { CollapsibleDrawer, DocumentIllustration, IconTile } from "@repo/ui";
import {
  Calculator,
  ClipboardCopy,
  EyeOff,
  Plug,
  ListChecks,
  Lock,
  Unplug,
  SlidersHorizontal,
} from "lucide-react";
import { useRef } from "react";
import type { FC } from "react";
import { Link } from "react-router";
import { LateAreaCharts } from "../../components/AreaCharts/LateAreaCharts";
import { AreaPills } from "../../components/AreaPills/AreaPills";
import { Footer } from "../../components/Footer/Footer";
import { GlassOrb } from "../../components/GlassOrb/GlassOrb";
import type { OrbTone } from "../../components/GlassOrb/GlassOrb";
import { Header } from "../../components/Header/Header";
import { MarketingBand } from "../../components/MarketingBand/MarketingBand";
import { MarketingPageShell } from "../../components/MarketingPageShell/MarketingPageShell";
import { PageHero } from "../../components/PageHero/PageHero";
import { PageMeta } from "../../components/PageMeta/PageMeta";
import { SoftCard } from "../../components/SoftCard/SoftCard";
import { StampList } from "../../components/StampList/StampList";
import type { StampListItem } from "../../components/StampList/StampList";
import { StepRail } from "../../components/StepRail/StepRail";
import { TicketClose } from "../../components/TicketClose/TicketClose";
import { TiltLight } from "../../components/TiltLight/TiltLight";
import { arriveMoment } from "../../motion/moments/bandMoments";
import { useGsapMoment } from "../../motion/useGsapMoment";
import {
  AI_CONNECTION,
  AI_CONNECTION_PLUS_ACCESS,
  AI_SETUP_FIRST,
  AI_SETUP_WAYS,
  AI_TECH_FACTS,
  AI_TRUST_POINTS,
  AI_USES,
} from "../../utils/aiConnection";
import type { AiSetupWayId } from "../../utils/aiConnection";
import { AI_HERO_TONES } from "../../utils/areaOrbTones";
import { isConnectAiOpen, isPlusOpen } from "../../utils/openAreas";
import {
  access,
  card,
  cardBody,
  cardExample,
  cardOrb,
  cardText,
  cardTitle,
  cards,
  first,
  inlineLink,
  outsideAppOnly,
  mainContent,
  noLeftBubble,
  setupSection,
  split,
  splitPicture,
  techCard,
  techFact,
  techGrid,
  techTerm,
  techText,
  trustCard,
  wayCard,
  wayHead,
  wayTitle,
  ways,
} from "./AiConnectionPage.styles";

const WAY_ICONS: Record<AiSetupWayId, IconComponent> = {
  connector: Plug,
  summary: ClipboardCopy,
};

const usesArrive = arriveMoment("[data-arrive-item]", 16);
const trustArrive = arriveMoment("[data-arrive-item]", 12);

/**
 * "What you can do": the three plain uses (owner, 21 December 2026), each a card with a small orb, a
 * short title, what it does and an example of what a person might ask. Never names emails, Slack or
 * other messages as a source (copy guide 5.16).
 */
const Uses: FC = () => {
  const ref = useRef<HTMLUListElement>(null);
  useGsapMoment(ref, usesArrive);
  return (
    <MarketingBand
      bubbles="a"
      className={noLeftBubble}
      id="what-you-can-do"
      title="What you can do"
      tone="card"
    >
      <ul className={cards()} ref={ref}>
        {AI_USES.map((use, i) => (
          <TiltLight as="li" data-arrive-item="" data-testid={`ai-use-${use.id}`} key={use.id}>
            <SoftCard className={card} radius="panel">
              <GlassOrb
                className={cardOrb}
                tone={AI_HERO_TONES[i % AI_HERO_TONES.length] as OrbTone}
              />
              <div className={cardBody}>
                <h3 className={cardTitle}>{use.title}</h3>
                <p className={cardText}>{use.text}</p>
                <p className={cardExample}>{`For example: "${use.example}"`}</p>
              </div>
            </SoftCard>
          </TiltLight>
        ))}
      </ul>
    </MarketingBand>
  );
};

/** Each control point's stamp. */
const TRUST_ICONS: Record<(typeof AI_TRUST_POINTS)[number]["id"], IconComponent> = {
  choose: SlidersHorizontal,
  hidden: EyeOff,
  "never-sent": Lock,
  check: ListChecks,
  "worked-out": Calculator,
  disconnect: Unplug,
};

const TRUST_ITEMS: ReadonlyArray<StampListItem> = AI_TRUST_POINTS.map((point) => ({
  ...point,
  icon: TRUST_ICONS[point.id],
}));

/** "You stay in control": what a person decides, beside one picture (the home tile's question card). */
const Trust: FC = () => {
  const ref = useRef<HTMLDivElement>(null);
  useGsapMoment(ref, trustArrive);
  return (
    <MarketingBand id="your-control" title="You stay in control" tone="canvas">
      <div className={split} ref={ref}>
        <SoftCard band="canvas" className={trustCard} data-arrive-item="" radius="tray">
          <StampList data-testid="ai-trust-points" items={TRUST_ITEMS} />
        </SoftCard>
        <div className={splitPicture} data-arrive-item="">
          <DocumentIllustration palette="orb" scene="feature-ai-connection" size="sm" />
        </div>
      </div>
    </MarketingBand>
  );
};

/** The ways in, each a card of numbered steps. Still: nothing moves near set-up (MK15). */
const SetupWays: FC = () => (
  <ul className={ways} data-testid="mcp-setup-ways">
    {AI_SETUP_WAYS.map((way) => (
      <SoftCard
        as="li"
        band="canvas"
        className={wayCard}
        data-way={way.id}
        key={way.id}
        radius="tray"
      >
        <div className={wayHead}>
          <IconTile colouredIcon icon={WAY_ICONS[way.id]} tone="teal" />
          <h3 className={wayTitle}>{way.title}</h3>
        </div>
        <StepRail steps={way.steps} />
      </SoftCard>
    ))}
  </ul>
);

/** The technical facts, each under the plain word it answers. */
const TechnicalDetails: FC = () => (
  <dl className={techGrid} data-testid="mcp-technical-details">
    {AI_TECH_FACTS.map((fact) => (
      <div className={techFact} key={fact.term}>
        <dt className={techTerm}>{fact.term}</dt>
        <dd className={techText}>{fact.text}</dd>
      </div>
    ))}
  </dl>
);

/**
 * The AI connection page (E42 S2b; rewritten for people, not developers, by the owner's decisions of
 * 21 December 2026): the hero with the live orbs (scene level S1); "What you
 * can do" with the three uses; "You stay in control"; how a change is proposed, checked and saved; "How to get it" as two cards of
 * numbered steps, the last for people without an AI app that connects; a collapsed "Technical details" drawer
 * with no tool list; the five areas; the close. Nothing moves near the setup steps or the technical
 * details (MK15). At `/features/ai-connection` (`/mcp` answers 301 here). It is worded as launched, with
 * no label and no line on access (owner, 24 December 2026); only being part of Flump Plus waits for
 * both to be open. The web app's Settings link lands on "How to get it"
 * (`#setup`). The in-app "Ask about this page" feature is not described here (owner, 21 December).
 */
export const AiConnectionPage: FC = () => {
  // Connect AI is sold as part of Flump Plus only once both are open to everyone.
  const plusWithAi = isPlusOpen() && isConnectAiOpen();
  return (
    <MarketingPageShell>
      <PageMeta description={AI_CONNECTION.meta.description} title={AI_CONNECTION.meta.title} />

      <Header />

      <main
        className={mainContent}
        data-testid="feature-page-ai-connection"
        id="main"
        tabIndex={-1}
      >
        <PageHero
          data-testid="feature-hero"
          lead={AI_CONNECTION.lead}
          note={plusWithAi ? AI_CONNECTION_PLUS_ACCESS : undefined}
          title={AI_CONNECTION.h1}
          titleId="ai-connection-title"
          tones={AI_HERO_TONES}
        />
        <Uses />
        <Trust />
        <LateAreaCharts area="ai-connection" tone="card" />
        <MarketingBand className={setupSection()} id="setup" title="How to get it" tone="canvas">
          {plusWithAi && (
            <p className={access} data-testid="mcp-how-to-get-it">
              Connect AI is part of Flump Plus.
              <span className={outsideAppOnly}>
                {" "}
                <Link className={inlineLink()} to="/pricing">
                  See pricing
                </Link>
                .
              </span>
            </p>
          )}
          <p className={first} data-testid="mcp-setup-first">
            {AI_SETUP_FIRST}
          </p>
          <SetupWays />
        </MarketingBand>
        <MarketingBand id="more-detail" title="More detail when you want it" tone="card">
          <CollapsibleDrawer
            className={techCard}
            closedLabel="Show"
            openLabel="Hide"
            subtitle="Read about the open standard it uses, how apps sign in and the limits."
            title="Technical details"
          >
            <TechnicalDetails />
          </CollapsibleDrawer>
        </MarketingBand>
        <AreaPills tone="canvas" />
        <TicketClose tone="card" />
      </main>

      <Footer />
    </MarketingPageShell>
  );
};
