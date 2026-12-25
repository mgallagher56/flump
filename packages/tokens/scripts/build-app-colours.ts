/**
 * Writes packages/ui/src/assets/app-colours/app-colours.css from the authored colours.
 * Run: bun run --cwd packages/tokens generate:tokens
 */
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { renderAppColours } from "./app-colours-css.js";

const target = fileURLToPath(
  new URL("../../ui/src/assets/app-colours/app-colours.css", import.meta.url),
);
writeFileSync(target, renderAppColours());
// oxlint-disable-next-line eslint/no-console -- CLI script: reports what it wrote.
console.log(`wrote ${target}`);
