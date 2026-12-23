import type { LegalLinksProps } from "./LegalLinks";

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const legalLinksStates = {
  links: { marketingOrigin: "https://flump.io" },
} satisfies Record<string, LegalLinksProps>;
