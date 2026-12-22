import { figureKnown, figureUnknown } from "@flump/finance-engine/mortgage-estimates";
import type { HousingRoom } from "@flump/finance-engine/mortgage-estimates";
import type { HousingRoomDetailsProps } from "./HousingRoomDetails";

const noop = () => {};

/** A renter's room: £300 planned savings, £340 other spending, £950 rent a month. */
const RENTER: HousingRoom = {
  monthly: 1210,
  takeHomeMonthly: 2600,
  essentialsWithoutHousing: 1330,
  debtCommitment: 60,
  plannedSavings: 300,
  otherSpending: 340,
  includeSavings: false,
  includeOtherSpending: false,
  currentHousingMonthly: 950,
  currentHousingKind: "rent",
  currentHousingEstimated: false,
  currentHousingShared: false,
};

const base = {
  housingRoom: figureKnown(RENTER),
  includeSavings: false,
  includeOtherSpending: false,
  onIncludeSavingsChange: noop,
  onIncludeOtherSpendingChange: noop,
  onOpenPay: noop,
  onOpenBudget: noop,
} as const;

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const housingRoomDetailsStates = {
  /** Both switches off, and the rent as a plain fact. */
  renter: base,
  /** Planned savings subtracted. */
  savingsOn: { ...base, includeSavings: true },
  /** A mortgage payment worked out from the saved mortgage: "(estimate)". */
  estimatedMortgage: {
    ...base,
    housingRoom: figureKnown<HousingRoom>({
      ...RENTER,
      currentHousingMonthly: 1250,
      currentHousingKind: "mortgage",
      currentHousingEstimated: true,
      currentHousingShared: false,
    }),
  },
  /** A joint mortgage: the payment is the person's share. */
  sharedMortgage: {
    ...base,
    housingRoom: figureKnown<HousingRoom>({
      ...RENTER,
      currentHousingMonthly: 700,
      currentHousingKind: "mortgage",
      currentHousingShared: true,
    }),
  },
  /** No housing payment saved: no fact row. */
  noHousing: {
    ...base,
    housingRoom: figureKnown<HousingRoom>({
      ...RENTER,
      currentHousingMonthly: null,
      currentHousingKind: null,
    }),
  },
  /** No salary saved: web's sentence with Pay, and its two buttons. */
  missing: { ...base, housingRoom: figureUnknown<HousingRoom>(["annualSalary"], "not-set") },
} satisfies Record<string, HousingRoomDetailsProps>;
