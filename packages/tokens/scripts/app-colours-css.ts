import { appColourNames, appColours, appColourTokens, MINT_SWATCH } from "../src/appColours.js";
import type { AppColourName } from "../src/appColours.js";

/** Panda's name for a semantic colour's CSS variable. */
export const cssVariable = (path: string): string =>
  `--colors-${path
    .replaceAll(".", "-")
    .replaceAll(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}`;

const declarations = (tokens: Readonly<Record<string, string>>, indent: string): string =>
  Object.entries(tokens)
    .map(([path, value]) => `${indent}${cssVariable(path)}: ${value};`)
    .join("\n");

/**
 * Four rules a colour: each theme as the theme script sets it, then as the system asks for it when
 * the script never ran (colorScheme.ts, D30).
 */
const colourRules = (name: AppColourName): string => {
  const root = `:root[data-colour="${name}"]`;
  const { light, dark } = appColourTokens(name);
  return `${root}[data-theme="light"] {
${declarations(light, "  ")}
}

${root}:is(.dark, [data-theme="dark"]) {
${declarations(dark, "  ")}
}

@media (prefers-color-scheme: light) {
  ${root}:not(.dark, [data-theme]) {
${declarations(light, "    ")}
  }
}

@media (prefers-color-scheme: dark) {
  ${root}:not([data-theme]) {
${declarations(dark, "    ")}
  }
}
`;
};

const swatchRule = (name: string, [from, to]: readonly [string, string]): string =>
  `[data-colour-swatch="${name}"] {
  background-image: linear-gradient(135deg, ${from}, ${to});
}
`;

/** The stylesheet only a page that needs it links: somebody's own colour, or the choice of one. */
export function renderAppColours(): string {
  return [
    `/*
 * The colours people on Flump Plus can pick. Generated from packages/tokens/src/appColours.ts by
 * \`bun run --cwd packages/tokens generate:tokens\`: never edit it by hand. It is a file of its own so
 * that nobody on mint downloads it.
 */
`,
    ...appColourNames.map(colourRules),
    swatchRule("mint", MINT_SWATCH),
    ...appColourNames.map((name) => swatchRule(name, appColours[name].swatch)),
  ].join("\n");
}
