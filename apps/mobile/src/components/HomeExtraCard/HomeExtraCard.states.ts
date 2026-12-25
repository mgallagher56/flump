import type { HomeExtraCardProps } from "./HomeExtraCard";

const base: Pick<HomeExtraCardProps["view"], "id" | "rows" | "drawing" | "badge"> = {
  id: "",
  rows: [],
  drawing: null,
  badge: null,
};
const onOpen = () => undefined;

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const homeExtraCardStates = {
  rows: {
    onOpen,
    view: {
      ...base,
      item: "billsAhead",
      card: "billsAhead",
      title: "Bills ahead",
      label: "Due in the next 30 days",
      figure: "£1,120",
      line: "3 payments",
      rows: [
        { label: "Rent", value: "£950" },
        { label: "Council tax", value: "£170" },
      ],
      link: { label: "Open budget", page: "budget" },
    },
  },
  progress: {
    onOpen,
    view: {
      ...base,
      item: "goals",
      card: "goals",
      title: "Savings goals",
      label: "Saved towards your goals",
      figure: "£2,500",
      line: "£7,500 to go",
      drawing: { kind: "progress", value: 0.25 },
      link: { label: "Open savings", page: "savings" },
    },
  },
  time: {
    onOpen,
    view: {
      ...base,
      item: "breathingRoom",
      card: "breathingRoom",
      title: "Breathing room",
      label: "Your savings would cover",
      figure: "4 months",
      line: "At what you spend now",
      link: { label: "Open budget", page: "budget" },
    },
  },
} satisfies Record<string, HomeExtraCardProps>;
