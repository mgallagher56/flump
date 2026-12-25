import { useEffect, useState } from "react";
import type { HomeExtraCardsLoad, HomeExtraCardView } from "./homeExtraCards";

const HOME_CARDS_PATH = "/app/home-cards";

const isCardsAnswer = (answer: unknown): answer is HomeExtraCardsLoad =>
  typeof answer === "object" && answer !== null && "cards" in answer && Array.isArray(answer.cards);

const loadCards = async (signal: AbortSignal): Promise<Array<HomeExtraCardView>> => {
  const response = await fetch(HOME_CARDS_PATH, { signal });
  const answer: unknown = response.ok ? await response.json() : null;
  if (!isCardsAnswer(answer)) {
    throw new Error(`Cards answered ${response.status}`);
  }
  return answer.cards;
};

/** Every card the person could add, read when they first change the page. Null until it is here. */
export function useHomeCardOffers(isWanted: boolean) {
  const [cards, setCards] = useState<ReadonlyArray<HomeExtraCardView> | null>(null);
  const [hasFailed, setHasFailed] = useState(false);
  const isNeeded = isWanted && cards === null;
  useEffect(() => {
    if (!isNeeded) {
      return;
    }
    const controller = new AbortController();
    loadCards(controller.signal).then(
      (loaded) => {
        setCards(loaded);
        setHasFailed(false);
      },
      () => {
        if (!controller.signal.aborted) {
          setHasFailed(true);
        }
      },
    );
    return () => controller.abort();
  }, [isNeeded]);
  return { cards, hasFailed: hasFailed && cards === null };
}
