import type { FigureWorking } from "./figure-working.js";
import type { PayPageState } from "./pay-page.js";
import type { PayPartKey } from "./picture/selectors/take-home.js";
import { drawnParts, shareOfTotal } from "./share-of-total.js";

/** The order the bar draws them: what is kept, then what comes off in the order it is taken. */
const BAR_ORDER = [
  "takeHome",
  "incomeTax",
  "nationalInsurance",
  "pension",
  "studentLoan",
] as const satisfies ReadonlyArray<PayPartKey>;

/** One part of a month's pay before tax. */
export interface PayShare {
  part: PayPartKey;
  amount: number;
  /** "77%". */
  share: string;
  /** Where the part starts and ends on the bar, from 0 to 1. */
  start: number;
  end: number;
  /** How the amount is worked out, where one working covers this part alone. */
  working: FigureWorking | null;
}

type WorkedOut = Extract<PayPageState, { kind: "workedOut" }>;

/** The parts that make up a month's pay before tax. A part of £0 is left out. */
export function selectPayShares({ takeHome, strip }: WorkedOut): Array<PayShare> {
  const { monthlyParts, workings } = takeHome;
  const parts = BAR_ORDER.filter((part) => monthlyParts[part] > 0);
  const total = parts.reduce((sum, part) => sum + monthlyParts[part], 0);
  const ends = drawnParts(parts.map((part) => monthlyParts[part]));
  const workingOf = (part: PayPartKey): FigureWorking | null => {
    if (strip.kind === "incomeTaxThenNationalInsurance") {
      return part === "incomeTax"
        ? workings.secondCard
        : part === "nationalInsurance"
          ? workings.thirdCard
          : null;
    }
    return part === strip.thirdCard ? workings.thirdCard : null;
  };
  return parts.map((part, i) => ({
    part,
    amount: monthlyParts[part],
    share: shareOfTotal(monthlyParts[part], total)?.label ?? "",
    start: ends[i - 1] ?? 0,
    end: ends[i] ?? 1,
    working: workingOf(part),
  }));
}
