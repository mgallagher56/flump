import {
  DEFAULT_HOME_SECTIONS,
  HOME_SECTION_KEYS,
  HOME_SECTION_ORDER,
  isDefaultSectionOrder,
  isHomeSectionKey,
  moveListedSection,
  orderSections,
  resolveSectionOrder,
  toggleHomeSection,
} from "@flump/api-contract";
import type { HomeSectionKey } from "@flump/api-contract";
import { UNVERIFIED_LEAD } from "@flump/copy/calculators";
import {
  balanceCardWords,
  budgetCardWords,
  debtCardWords,
  HOME_CARD,
  HOME_NO_CARDS,
  HOME_SECTIONS,
  HOME_TAX_NOT_READ,
  taxCardWords,
} from "@flump/copy/homeCards";
import type { HomeCardKey, HomeCardLink, HomeCardWords } from "@flump/copy/homeCards";
import {
  HOME_LINE_BADGE,
  HOME_LINE_PROMPTS,
  homeLineWords,
  withLineNotes,
} from "@flump/copy/homeLines";
import { HERO } from "@flump/copy/selfAssessment";
import type { HomeCardLines, HomeCards } from "@flump/finance-engine/home-cards";
import { useState } from "react";
import { Button } from "../../components/Button/Button";
import { EmptyState } from "../../components/EmptyState/EmptyState";
import { ErrorState } from "../../components/ErrorState/ErrorState";
import { HomeCard } from "../../components/HomeCard/HomeCard";
import type { HomeCardProps } from "../../components/HomeCard/HomeCard";
import { HomeLineGraph } from "../../components/HomeLineGraph/HomeLineGraph";
import { HomeSectionsSheet } from "../../components/HomeSectionsSheet/HomeSectionsSheet";
import { PageGrid } from "../../components/PageGrid/PageGrid";
import { ProjectionNotice } from "../../components/ProjectionNotice/ProjectionNotice";
import { Text } from "../../components/Text/Text";
import { CHECK_IN } from "../../copy/checkIn";
import type { RolloutFeatures } from "../../data/features";
import type { AppProfile } from "../../data/profile";
import type { HomeTaxRecords } from "../../features/home/useHomeCards";
import type { ProfileSaves } from "../../features/settings/useProfileSaves";
import { isPageShown } from "../../navigation/pageSwitches";
import { useAmountsHidden } from "../../theme/hideAmounts";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { HomeCharts } from "./HomeCharts";
import type { HomeChartsProps } from "./HomeCharts";

const CARD_LOOK = {
  debt: { icon: "credit-card", tone: "apricot" },
  mortgage: { icon: "house", tone: "teal" },
  savings: { icon: "piggy-bank", tone: "sage" },
  pension: { icon: "briefcase", tone: "sky" },
  tax: { icon: "receipt", tone: "violet" },
  budget: { icon: "wallet", tone: "rose" },
} as const satisfies Record<HomeCardKey, Pick<HomeCardProps, "icon" | "tone">>;

const PAIR_FROM = 520;

const hasCard = (key: HomeSectionKey): key is HomeCardKey => key in HOME_CARD;

export type OpenHomeCard = (
  key: HomeCardKey,
  to: HomeCardLink,
  taxYear: string | undefined,
) => void;

type CardParts = Pick<HomeCardProps, "figure" | "working" | "estimate"> & HomeCardWords;

function cardParts(key: HomeCardKey, cards: HomeCards, amountsHidden: boolean): CardParts {
  switch (key) {
    case "budget": {
      const { spending, spendingMissing, monthsOfCover, notice, working } = cards.budget;
      const words = budgetCardWords({
        known: spending !== null,
        spendingMissing,
        monthsOfCover,
        notice,
      });
      return { ...words, figure: spending, working };
    }
    case "debt": {
      const { hasData, aprUnknown, debtFreeDate, assumesRevertRate, working } = cards.debt;
      const words = debtCardWords({
        hasDebt: hasData,
        aprUnknown,
        hasDate: debtFreeDate !== null,
        assumesRevertRate,
      });
      return { ...words, figure: aprUnknown ? null : debtFreeDate, working };
    }
    case "tax": {
      const { due, notes, missing, notice, working, hasData } = cards.tax;
      const words = taxCardWords({
        known: due !== null,
        notes: amountsHidden ? [] : notes,
        missing,
        notice,
        hasRecords: hasData,
      });
      return {
        ...words,
        figure: due,
        working,
        estimate: { label: HERO.estimateLabel, sentence: UNVERIFIED_LEAD },
      };
    }
    default: {
      const { balance, working } = cards[key];
      return { ...balanceCardWords(key, balance !== null), figure: balance, working };
    }
  }
}

const drawsLine = (key: HomeCardKey): key is keyof HomeCardLines =>
  key !== "budget" && key !== "tax";

const hasPrompt = (key: HomeCardKey): key is keyof typeof HOME_LINE_PROMPTS =>
  key in HOME_LINE_PROMPTS;

function withGraph(
  key: HomeCardKey,
  parts: CardParts,
  lines: HomeCardLines | null,
): CardParts & Pick<HomeCardProps, "lineBadge" | "children"> {
  if (!lines || parts.figure === null) {
    return parts;
  }
  const line = drawsLine(key) ? lines[key] : null;
  if (!line || !drawsLine(key)) {
    return hasPrompt(key) ? { ...parts, line: HOME_LINE_PROMPTS[key] } : parts;
  }
  const words = homeLineWords(key, line);
  return {
    ...parts,
    working: parts.working ? withLineNotes(parts.working, words.notes) : null,
    ...(words.estimate ? { line: words.estimate, lineBadge: HOME_LINE_BADGE } : null),
    children: (
      <HomeLineGraph
        line={line}
        words={words}
        tone={CARD_LOOK[key].tone}
        testID={`home-card-${key}-graph`}
      />
    ),
  };
}

export interface HomeSectionsProps {
  cards: HomeCards;
  taxRecords: HomeTaxRecords;
  lines: HomeCardLines | null;
  profile: AppProfile;
  saves: ProfileSaves;
  features: RolloutFeatures;
  offline: boolean;
  accountsOpen: boolean;
  /** What the charts under the cards are drawn from. */
  charts: Pick<HomeChartsProps, "rows" | "checkedIn" | "onOpenPlan">;
  onOpenCard: OpenHomeCard;
  onAddAccount: () => void;
  onAddBudget: () => void;
}

export function HomeSections({
  cards,
  taxRecords,
  lines,
  profile,
  saves,
  features,
  offline,
  accountsOpen,
  charts,
  onOpenCard,
  onAddAccount,
  onAddBudget,
}: HomeSectionsProps) {
  const theme = useTheme();
  const [choosing, setChoosing] = useState(false);
  const amountsHidden = useAmountsHidden();
  const order = resolveSectionOrder(
    saves.pending.dashboardWidgetOrder ?? profile.dashboardWidgetOrder,
  );
  const listed = orderSections(
    HOME_SECTION_KEYS.filter((key) =>
      isPageShown(profile.enabledPages, key, { features, country: profile.country }),
    ),
    order,
  );
  const saved = saves.pending.dashboardWidgets ?? profile.dashboardWidgets;
  const chosen = saved ? saved.filter(isHomeSectionKey) : DEFAULT_HOME_SECTIONS;
  const picked = listed.filter((key) => chosen.includes(key));
  const shown = picked.filter(hasCard).filter((key) => cards[key].hasData);
  const unlisted = saved?.filter((key) => !isHomeSectionKey(key)) ?? [];
  const waitsForTax = picked.includes("tax") && taxRecords.status !== "ready";

  const save = (update: Parameters<ProfileSaves["save"]>[1]) =>
    saves.save("home", update, HOME_SECTIONS.saveFailed);
  const saveOrder = (next: ReadonlyArray<HomeSectionKey>) =>
    save({ dashboardWidgetOrder: isDefaultSectionOrder(next) ? [] : [...next] });

  const shownLines = amountsHidden ? null : lines;
  const showsEstimate =
    shown.some((key) => drawsLine(key) && Boolean(shownLines?.[key]?.estimate)) ||
    (shown.includes("tax") && cards.tax.due !== null) ||
    (shown.includes("debt") && cards.debt.debtFreeDate !== null);
  const choose = () => setChoosing(true);

  return (
    <>
      {shown.length > 0 ? (
        <PageGrid pairFrom={PAIR_FROM} testID="home-sections">
          {shown.map((key) => {
            const { link, ...parts } = withGraph(
              key,
              cardParts(key, cards, amountsHidden),
              shownLines,
            );
            return (
              <HomeCard
                key={key}
                {...CARD_LOOK[key]}
                {...HOME_CARD[key]}
                {...parts}
                link={{
                  label: link.label,
                  onPress: () => onOpenCard(key, link.to, cards.rates?.ratesYear),
                }}
                testID={`home-card-${key}`}
              />
            );
          })}
        </PageGrid>
      ) : waitsForTax ? null : (
        <EmptyState
          title={HOME_NO_CARDS.title}
          description={
            picked.length === 0
              ? offline
                ? HOME_NO_CARDS.hiddenOffline
                : HOME_NO_CARDS.hidden
              : accountsOpen
                ? HOME_NO_CARDS.setup
                : HOME_NO_CARDS.setupAccountsClosed
          }
          actions={
            offline || picked.length === 0
              ? []
              : [
                  accountsOpen
                    ? { label: HOME_NO_CARDS.addAccount, onPress: onAddAccount }
                    : { label: HOME_NO_CARDS.addBudget, onPress: onAddBudget },
                ]
          }
          testID="home-no-cards"
        />
      )}
      {waitsForTax && offline ? (
        <Text textStyle="body.sm" color="secondary" testID="home-tax-offline">
          {HOME_TAX_NOT_READ.offline}
        </Text>
      ) : waitsForTax && taxRecords.status === "failed" ? (
        <ErrorState
          heading={HOME_TAX_NOT_READ.failed}
          body={CHECK_IN.loadErrorBody}
          retryLabel={CHECK_IN.tryAgain}
          testID="home-tax-error"
          retryTestID="home-tax-retry"
          onRetry={taxRecords.retry}
        />
      ) : null}
      {offline ? null : (
        <Button
          label={HOME_SECTIONS.choose}
          variant="ghost"
          size="sm"
          style={{ alignSelf: "flex-start", marginLeft: -theme.spacing["4"] }}
          testID="home-choose-sections"
          onPress={choose}
        />
      )}
      {showsEstimate ? <ProjectionNotice testID="home-projection-notice" /> : null}
      <HomeSectionsSheet
        visible={choosing}
        listed={listed}
        chosen={chosen}
        shown={shown}
        orderIsDefault={isDefaultSectionOrder(order)}
        error={saves.errors.home}
        onToggle={(key) =>
          void save({ dashboardWidgets: [...toggleHomeSection(chosen, key), ...unlisted] })
        }
        onMove={(key, offset) => saveOrder(moveListedSection(order, listed, key, offset))}
        onResetOrder={() => saveOrder(HOME_SECTION_ORDER)}
        onClose={() => setChoosing(false)}
      />
      {features?.includes("homeCharts") ? (
        <HomeCharts
          {...charts}
          taxRecords={taxRecords}
          profile={profile}
          saves={saves}
          features={features}
          offline={offline}
          pageHasNotice={showsEstimate}
        />
      ) : null}
    </>
  );
}
