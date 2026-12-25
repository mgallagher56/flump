/** Writes the two native files in src from the authored tokens. Run: bun run generate:tokens */
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { renderNativeAppColours, renderNativeTokens } from "./native-theme.js";

for (const [file, text] of [
  ["native.generated.ts", renderNativeTokens()],
  ["native-app-colours.generated.ts", renderNativeAppColours()],
] as const) {
  const target = fileURLToPath(new URL(`../src/${file}`, import.meta.url));
  writeFileSync(target, text);
  // oxlint-disable-next-line eslint/no-console -- CLI script: reports what it wrote.
  console.log(`wrote ${target}`);
}
