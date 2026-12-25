import type { AddCardListProps } from "./AddCardList";

const base = {
  hint: "Each one is drawn from your own figures.",
  cards: [
    {
      key: "leftOver",
      name: "Left over",
      icon: "wallet",
      tone: "rose",
      figure: 815,
      figureIsAmount: true,
      badge: null,
      hint: "Left over each month",
      isOnHome: false,
    },
    {
      key: "nextDates",
      name: "Next dates",
      icon: "calendar-days",
      tone: "teal",
      figure: "9 days",
      figureIsAmount: false,
      badge: null,
      hint: "Until your next date",
      isOnHome: true,
    },
    {
      key: "taxPot",
      name: "Tax pot",
      icon: "receipt",
      tone: "violet",
      figure: null,
      figureIsAmount: true,
      badge: "Estimate",
      hint: "This shows on Home once you add figures for it.",
      isOnHome: true,
    },
  ],
  onCard: () => undefined,
} satisfies AddCardListProps;

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const addCardListStates = {
  first: base,
  withHeading: { ...base, heading: "Follow one account" },
} satisfies Record<string, AddCardListProps>;
