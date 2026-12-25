import type { HomeExtraCard } from "@flump/api-contract";
import type { HomeExtraCardWords } from "@flump/copy/homeExtraCards";

/** A card the person added to Home, worded by the server so its rows and sums stay there. */
export interface HomeExtraCardView extends Omit<HomeExtraCardWords, "link"> {
  /** Its place in the person's order (`HomeLayoutItem.key`). */
  item: string;
  card: HomeExtraCard | "account";
  link: { to: string; label: string };
}

export interface HomeExtraCardsLoad {
  cards: Array<HomeExtraCardView>;
}
