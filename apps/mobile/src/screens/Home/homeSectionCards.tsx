import { UNVERIFIED_LEAD } from "@flump/copy/calculators";
import {
  balanceCardWords,
  budgetCardWords,
  debtCardWords,
  HOME_CARD,
  taxCardWords,
} from "@flump/copy/homeCards";
import type { HomeCardKey, HomeCardWords } from "@flump/copy/homeCards";
import {
  HOME_LINE_BADGE,
  HOME_LINE_PROMPTS,
  homeLineWords,
  withLineNotes,
} from "@flump/copy/homeLines";
import { HERO } from "@flump/copy/selfAssessment";
import type { HomeCardLines, HomeCards } from "@flump/finance-engine/home-cards";
import type { HomeCardProps } from "../../components/HomeCard/HomeCard";
import { HomeLineGraph } from "../../components/HomeLineGraph/HomeLineGraph";
import { SECTION_CARD_LOOK } from "../../features/home/homeCardLooks";

/** Whether an item is a section with a card. `retirement` is a section with none. */
export const hasCard = (key: string): key is HomeCardKey => key in HOME_CARD;

type CardParts = Pick<HomeCardProps, "figure" | "working" | "estimate"> & HomeCardWords;

export function cardParts(key: HomeCardKey, cards: HomeCards, amountsHidden: boolean): CardParts {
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

export const drawsLine = (key: HomeCardKey): key is keyof HomeCardLines =>
  key !== "budget" && key !== "tax";

const hasPrompt = (key: HomeCardKey): key is keyof typeof HOME_LINE_PROMPTS =>
  key in HOME_LINE_PROMPTS;

export function withGraph(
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
        tone={SECTION_CARD_LOOK[key].tone}
        testID={`home-card-${key}-graph`}
      />
    ),
  };
}
