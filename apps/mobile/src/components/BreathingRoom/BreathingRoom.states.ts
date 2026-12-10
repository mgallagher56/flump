import type { BreathingRoomProps } from "./BreathingRoom";

/** The renter persona: £8,200 easy access savings over £1,615 of essentials a month. */
const renter: BreathingRoomProps = {
  figure: { months: 5.08, liquidCash: 8200, monthlyEssentials: 1615 },
  drawOn: [{ id: "savings", name: "Easy access savings", balance: 8200 }],
  spending: [
    {
      id: "rent",
      name: "Rent",
      category: "housing",
      monthly: 950,
      fixedReason: null,
      counted: true,
    },
    {
      id: "eating",
      name: "Eating out",
      category: "expenses",
      monthly: 90,
      fixedReason: null,
      counted: false,
    },
    {
      id: "card",
      name: "Credit card payment",
      category: "debt",
      monthly: 60,
      fixedReason: "debt",
      counted: true,
    },
  ],
  counted: 2,
  onViewSavings: () => undefined,
  onEditEssentials: () => undefined,
};

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const breathingRoomStates = {
  renter,
  notSet: { ...renter, figure: null, drawOn: [], spending: [], counted: 0 },
  offline: { ...renter, onEditEssentials: undefined },
  housingRow: {
    ...renter,
    spending: [
      {
        id: "housing",
        name: "Rent",
        category: "housing",
        monthly: 950,
        fixedReason: "housing",
        counted: true,
      },
    ],
    counted: 1,
  },
} satisfies Record<string, BreathingRoomProps>;
