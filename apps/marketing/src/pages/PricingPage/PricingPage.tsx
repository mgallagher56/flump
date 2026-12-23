import { Button, Icon, marketingMs } from "@repo/ui";
import { Check } from "lucide-react";
import { useRef } from "react";
import type { FC } from "react";
import { Footer } from "../../components/Footer/Footer";
import { Header } from "../../components/Header/Header";
import { HeroBand } from "../../components/HeroBand/HeroBand";
import { InviteSignIn } from "../../components/InviteSignIn/InviteSignIn";
import { MarketingBand } from "../../components/MarketingBand/MarketingBand";
import { MarketingPageShell } from "../../components/MarketingPageShell/MarketingPageShell";
import { PageMeta } from "../../components/PageMeta/PageMeta";
import { SoftCard } from "../../components/SoftCard/SoftCard";
import { StillHeroOrbs } from "../../components/StillHeroOrbs/StillHeroOrbs";
import type { HeroOrbTones } from "../../components/StillHeroOrbs/StillHeroOrbs";
import type { GsapKit } from "../../motion/loadGsapKit";
import { useGsapMoment } from "../../motion/useGsapMoment";
import {
  isComingSoon,
  isGroupExpensesOpen,
  isPlusForTwoOpen,
  isPlusOpen,
} from "../../utils/openAreas";
import {
  FREE_PLAN_LIMITS_PHRASE,
  PLUS_FOR_TWO_PRICE_OPTIONS,
  PLUS_PRICE_OPTIONS,
  plusPricesSentence,
} from "../../utils/pricing";
import { WAITLIST_LABEL, waitlistHref } from "../../utils/site";
import {
  featureIcon,
  featureItem,
  featureList,
  mainContent,
  planActions,
  planBand,
  planCard,
  planHeading,
  planName,
  planNote,
  planPrice,
  plans,
  priceList,
  pricePeriod,
  priceRow,
} from "./PricingPage.styles";

/** The plans' names, as the web app says them (apps/web plusCopy.ts). */
const FREE_PLAN_NAME = "Flump";
const PLUS_PLAN_NAME = "Flump Plus";

/**
 * The intro before Flump Plus opens. "Free during the beta" is said once, in the plan card (R2-10);
 * the home FAQ says the same in its own words.
 */
export const BETA_STATEMENT = "One plan you can use today.";

/** What the beta includes: the five areas, as the app names them, and how figures get in (E42 S6). */
export const BETA_FEATURES = [
  "All five areas of the Flump app: accounts, budget, income, savings and retirement, and debt and borrowing",
  "Your own figures, typed in. No bank login is needed",
] as const;

/** Free on every plan, for good (owner, 22 December 2026). Named only once everyone can use it. */
const GROUP_EXPENSES_FEATURE =
  "Group expenses: keep track of what a group spends and who owes what. Always free to use";

/** The hero's orbs, biggest first (the approved pricing prototype). */
const PRICING_HERO_TONES: HeroOrbTones = ["sky", "violet", "teal", "rose"];

/**
 * The plans arrive once, then their ticks in turn (the approved prototype's `planMoment`): on time,
 * never tied to scroll, and nothing counts (MK2). Cleared at rest (MK3).
 */
function planMoment({ gsap }: GsapKit, root: HTMLElement): undefined {
  const stagger = marketingMs("stagger") / 1000;
  const cards = root.querySelectorAll("[data-plan]");
  const first = cards[0];
  if (!first) {
    return;
  }
  gsap
    .timeline({
      scrollTrigger: { trigger: first, start: "top 88%", once: true },
      defaults: {
        ease: "calm",
        duration: marketingMs("entry") / 1000,
        clearProps: "transform,opacity",
      },
    })
    .from(cards, { y: 16, opacity: 0, stagger: stagger * 2 }, 0)
    .from(root.querySelectorAll("[data-plan] li"), { y: 8, opacity: 0, stagger }, stagger * 2);
}

/** The intro once Flump Plus is open to everyone. */
export const PLUS_STATEMENT = "Flump is free to use. Flump Plus adds more.";

/** What Flump Plus adds. Connect AI is named only while its own area is open to everyone. */
function plusFeatures(connectAiOpen: boolean): ReadonlyArray<string> {
  return [
    "Everything in Flump",
    ...(connectAiOpen
      ? ["Connect AI: ask an AI assistant such as Claude Desktop about the figures you have saved"]
      : []),
    "No limit on invoices or receipts",
  ];
}

/** The terms in brief under the prices, in the words of the signed key terms on the Plus page. */
export const PLUS_TERMS_NOTE =
  "Monthly and annual renew until you cancel, and you can cancel online at any time. You can change your mind within 14 days of your first payment and get a full refund.";

/** Added to the terms in brief while the plan for two is on sale. */
const PLUS_FOR_TWO_TERMS_NOTE =
  "If you move from a plan for one to a plan for two, you can change your mind within 14 days of moving and get a full refund of what you paid to move.";

/** Where Plus is bought. */
export const PLUS_WHERE_NOTE = "You can upgrade in the Flump web app, in Settings under Your plan.";

export interface PricingPageProps {
  /** Whether Flump Plus is on for everyone; read from the build (`isPlusOpen`) when not given. */
  plusOpen?: boolean;
}

/**
 * Pricing (E16 PR 12, D10 b; the approved pricing prototype, 27 Nov 2026, OTHER-PAGES-PLAN slice
 * P2): the compact hero with still orbs (scene level S0, no script), then the plans as glass cards.
 * Until Flump Plus is open to everyone there is one plan, free during the beta, and no price is
 * named. Once it is open (owner prices, 11 December 2026) the free plan, Flump, comes first and Flump
 * Plus follows with its two prices. By the rules for prices: no picture beside them, no tilt, no
 * counting, nothing scroll-driven, and the bubbles stay at the band's far edges (none under 64rem,
 * where they would sit behind the cards).
 */
export const PricingPage: FC<PricingPageProps> = ({ plusOpen = isPlusOpen() }) => {
  const ref = useRef<HTMLDivElement>(null);
  useGsapMoment(ref, planMoment);
  const forTwoOpen = isPlusForTwoOpen();
  const connectAiOpen = !isComingSoon("ai-connection");
  const freeFeatures = [
    ...BETA_FEATURES,
    ...(isGroupExpensesOpen() ? [GROUP_EXPENSES_FEATURE] : []),
    ...(plusOpen ? [`Up to ${FREE_PLAN_LIMITS_PHRASE}`] : []),
  ];

  return (
    <MarketingPageShell>
      <PageMeta
        title="Pricing | Flump"
        description={
          plusOpen
            ? `Flump is free to use. Flump Plus costs ${plusPricesSentence()}.`
            : "Flump is free during the beta and nothing is charged."
        }
      />

      <Header />

      <main className={mainContent} id="main" tabIndex={-1}>
        <HeroBand
          compact
          data-testid="pricing-hero"
          lead={plusOpen ? PLUS_STATEMENT : BETA_STATEMENT}
          orbs={<StillHeroOrbs tones={PRICING_HERO_TONES} />}
          title="Pricing"
          titleId="pricing-title"
        />
        <MarketingBand
          bubbles="c"
          className={planBand}
          id="plans"
          tone="card"
          width={plusOpen ? "wide" : "narrow"}
        >
          <div className={plans({ pair: plusOpen })} ref={ref}>
            <SoftCard
              aria-labelledby="plan-free"
              as="section"
              className={planCard}
              data-plan="free"
              radius="showcase"
            >
              <div className={planHeading}>
                <h2 className={planName} id="plan-free">
                  {plusOpen ? FREE_PLAN_NAME : "Free during the beta"}
                </h2>
                {plusOpen && <p className={planPrice}>Free</p>}
              </div>
              {renderFeatures(freeFeatures)}
              <div className={planActions}>
                <Button asChild size="lg" variant="primary">
                  <a href={waitlistHref()}>{WAITLIST_LABEL}</a>
                </Button>
                <InviteSignIn />
              </div>
            </SoftCard>

            {plusOpen && (
              <SoftCard
                aria-labelledby="plan-plus"
                as="section"
                className={planCard}
                data-plan="plus"
                radius="showcase"
              >
                <div className={planHeading}>
                  <h2 className={planName} id="plan-plus">
                    {PLUS_PLAN_NAME}
                  </h2>
                  {PLUS_PRICE_OPTIONS.length > 0 && (
                    <dl className={priceList}>
                      {PLUS_PRICE_OPTIONS.map((option) => {
                        const [amount, ...period] = option.price.split(" ");
                        return (
                          <div className={priceRow} key={option.label}>
                            <dt>{option.label}</dt>
                            <dd className={planPrice}>
                              {amount} <span className={pricePeriod}>{period.join(" ")}</span>
                            </dd>
                          </div>
                        );
                      })}
                    </dl>
                  )}
                  {forTwoOpen && (
                    <p className={planNote}>
                      <strong>For two people:</strong>{" "}
                      {plusPricesSentence(PLUS_FOR_TWO_PRICE_OPTIONS)}. One person pays. Each has
                      their own account, and neither sees the other&apos;s.
                    </p>
                  )}
                </div>
                {renderFeatures(plusFeatures(connectAiOpen))}
                <p className={planNote}>
                  {forTwoOpen ? `${PLUS_TERMS_NOTE} ${PLUS_FOR_TWO_TERMS_NOTE}` : PLUS_TERMS_NOTE}
                </p>
                <p className={planNote}>{PLUS_WHERE_NOTE}</p>
              </SoftCard>
            )}
          </div>
        </MarketingBand>
      </main>

      <Footer />
    </MarketingPageShell>
  );
};

/** A plan's ticked list. */
function renderFeatures(features: ReadonlyArray<string>) {
  return (
    <ul className={featureList}>
      {features.map((feature) => (
        <li className={featureItem} key={feature}>
          <span aria-hidden="true" className={featureIcon}>
            <Icon icon={Check} size="sm" />
          </span>
          <span>{feature}</span>
        </li>
      ))}
    </ul>
  );
}
