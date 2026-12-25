import { isExtraCard } from "@flump/api-contract";
import type { HomeSectionKey } from "@flump/api-contract";
import { HOME_ARRANGE } from "@flump/copy/homeArrange";
import { HOME_SECTION } from "@flump/copy/homeCards";
import { HOME_ACCOUNT_CARDS, HOME_EXTRA_CARD } from "@flump/copy/homeExtraCards";
import { HOME_LINE_BADGE } from "@flump/copy/homeLines";
import { HERO } from "@flump/copy/selfAssessment";
import type { HomeCards } from "@flump/finance-engine/home-cards";
import { AddCardList } from "../../components/AddCardList/AddCardList";
import type { AddableCard, AddCardListProps } from "../../components/AddCardList/AddCardList";
import { NO_AMOUNTS } from "../../components/HomeExtraCard/HomeExtraCard";
import { Skeleton } from "../../components/Skeleton/Skeleton";
import { Text } from "../../components/Text/Text";
import { EXTRA_CARD_LOOK, SECTION_CARD_LOOK } from "../../features/home/homeCardLooks";
import type { HomeChartInputs } from "../../features/home/useHomeChartData";
import { useHomeExtraCards } from "../../features/home/useHomeExtraCards";
import type { HomeExtraCardView } from "../../features/home/useHomeExtraCards";
import { cardParts, hasCard } from "./homeSectionCards";

const badgeOf = ({ badge }: HomeExtraCardView): string | null =>
  badge === "unverified" ? HERO.estimateLabel : badge === "estimate" ? HOME_LINE_BADGE : null;

/** Every card there is for this person, with their own figures, read as the list opens. */
export function AddCards({
  cards,
  sections,
  layout,
  onCard,
  ...inputs
}: Pick<HomeChartInputs, "rows" | "taxRecords" | "features" | "offline"> & {
  cards: HomeCards;
  /** The sections whose page is open to this person. */
  sections: ReadonlyArray<HomeSectionKey>;
  /** The key of everything on Home. */
  layout: ReadonlyArray<string>;
  onCard: AddCardListProps["onCard"];
}) {
  const { taxRecords } = inputs;
  const extras = useHomeExtraCards({ ...inputs, asked: "every" });
  const fromExtra = (view: HomeExtraCardView): AddableCard => ({
    ...EXTRA_CARD_LOOK[view.card],
    key: view.item,
    name: view.title,
    figure: view.figure,
    figureIsAmount: !NO_AMOUNTS.has(view.card),
    badge: badgeOf(view),
    hint: view.label,
    isOnHome: layout.includes(view.item),
  });
  // One on Home with nothing to show yet can still be taken off.
  const waiting = extras.waits
    ? []
    : layout.filter(isExtraCard).filter((key) => !extras.cards.some(({ item }) => item === key));
  const accounts = extras.cards.filter(({ card }) => card === "account");
  return (
    <>
      <AddCardList
        hint={HOME_ARRANGE.addHint}
        cards={[
          ...sections.filter(hasCard).map((key): AddableCard => {
            const { hasData } = cards[key];
            const { figure } = cardParts(key, cards, false);
            return {
              ...SECTION_CARD_LOOK[key],
              key,
              name: HOME_SECTION[key].label,
              figure: hasData ? figure : null,
              figureIsAmount: typeof figure === "number",
              badge: key === "tax" ? HERO.estimateLabel : null,
              hint:
                key === "tax" && taxRecords.status === "failed"
                  ? HOME_ARRANGE.notLoaded
                  : hasData || (key === "tax" && taxRecords.status === "waiting")
                    ? HOME_SECTION[key].description
                    : HOME_ARRANGE.waiting,
              isOnHome: layout.includes(key),
            };
          }),
          ...extras.cards.filter(({ card }) => card !== "account").map(fromExtra),
          ...waiting.map((key): AddableCard => ({
            ...EXTRA_CARD_LOOK[key],
            key,
            name: HOME_EXTRA_CARD[key].title,
            figure: null,
            figureIsAmount: false,
            badge: null,
            hint: extras.failed.includes(key) ? HOME_ARRANGE.notLoaded : HOME_ARRANGE.waiting,
            isOnHome: true,
          })),
        ]}
        onCard={onCard}
      />
      {extras.waits ? (
        <Skeleton label={HOME_ARRANGE.loadingCards} testID="add-cards-loading" />
      ) : extras.failed.length > 0 ? (
        <Text color="secondary" testID="add-cards-not-read">
          {HOME_ARRANGE.cardsNotLoadedApp}
        </Text>
      ) : null}
      {accounts.length > 0 ? (
        <AddCardList
          heading={HOME_ACCOUNT_CARDS.heading}
          hint={HOME_ACCOUNT_CARDS.hint}
          cards={accounts.map(fromExtra)}
          onCard={onCard}
        />
      ) : null}
    </>
  );
}
