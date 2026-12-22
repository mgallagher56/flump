import { mtdNoticeCopy } from "@flump/copy/selfAssessment";
import { mtdIncomeTaxPosition } from "@flump/finance-engine/self-assessment";
import type { MtdNoticeProps } from "./MtdNotice";

const noop = () => undefined;

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const mtdNoticeStates = {
  /** Self-employed with no measured year over the threshold: the general line and one link. */
  general: { copy: mtdNoticeCopy({ kind: "unknown" }), onOpenLink: noop },
  /**
   * £62,000 of self-employed income recorded for 2024/25, over that year's £50,000: the rules may
   * apply from 6 April 2026 (the engine's position, as web's loader works it out).
   */
  over: {
    copy: mtdNoticeCopy(
      mtdIncomeTaxPosition({
        records: [
          {
            id: "r1",
            type: "income",
            source: "self-employed",
            category: "self_employed_income",
            name: "Design work",
            amount: 62_000,
            frequency: "one-off",
            date: "2024-06-01",
            endDate: null,
            notes: null,
          },
        ],
        employmentType: "self-employed",
        asOf: "2026-12-04",
      }),
    ),
    onOpenLink: noop,
  },
  /** Not self-employed and no self-employed or property records: nothing. */
  none: { copy: null, onOpenLink: noop },
} satisfies Record<string, MtdNoticeProps>;
