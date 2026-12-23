import type { LegalReaderSheetProps } from "./LegalReaderSheet";

const base = { marketingOrigin: "https://flump.example", onClose: () => undefined } as const;

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const legalReaderSheetStates = {
  terms: { ...base, document: "terms" },
  privacy: { ...base, document: "privacy" },
} satisfies Record<string, LegalReaderSheetProps>;
