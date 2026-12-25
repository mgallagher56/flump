import { appColourNames, appColours, appColourTokens, MINT_SWATCH } from "../src/appColours.js";
import { colourRules } from "../src/colourSheet.js";
import { wheelColour } from "../src/ownColour.js";

const swatchRule = (name: string, [from, to]: readonly [string, string]): string =>
  `[data-colour-swatch="${name}"] {
  background-image: linear-gradient(135deg, ${from}, ${to});
}
`;

/** Every colour, for "Your own". */
const wheelSwatch = `[data-colour-swatch="own"] {
  background-image: conic-gradient(
    ${Array.from({ length: 9 }, (_, at) => wheelColour({ hue: at * 45, strength: 1 })).join(",\n    ")}
  );
}
`;

/** The stylesheet only a page that needs it links: somebody's own colour, or the choice of one. */
export function renderAppColours(): string {
  return [
    `/*
 * The colours people can pick. Generated from packages/tokens/src/appColours.ts by
 * \`bun run --cwd packages/tokens generate:tokens\`: never edit it by hand. It is a file of its own so
 * that nobody on mint downloads it.
 */
`,
    ...appColourNames.map((name) => colourRules(name, appColourTokens(name))),
    swatchRule("mint", MINT_SWATCH),
    ...appColourNames.map((name) => swatchRule(name, appColours[name].swatch)),
    wheelSwatch,
  ].join("\n");
}
