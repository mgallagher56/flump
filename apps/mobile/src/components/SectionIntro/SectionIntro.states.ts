import type { SectionIntroProps } from "./SectionIntro";

const noop = () => {};

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const sectionIntroStates = {
  /** Self Assessment switched on, its intro not seen. */
  tax: {
    sections: ["tax"],
    enabledPages: ["budget", "tax"],
    introsSeen: ["tour"],
    onSeen: noop,
    onAction: noop,
  },
  /** Mortgage, with the landlord switch on too: the mortgage intro first, then the landlord's. */
  mortgageThenLandlord: {
    sections: ["mortgage", "landlord"],
    enabledPages: ["budget", "mortgage", "landlord"],
    introsSeen: ["tour"],
    onSeen: noop,
    onAction: noop,
  },
  /** Seen already: nothing shows. */
  seen: {
    sections: ["invoicing"],
    enabledPages: ["invoicing"],
    introsSeen: ["tour", "invoicing"],
    onSeen: noop,
    onAction: noop,
  },
} satisfies Record<string, SectionIntroProps>;
