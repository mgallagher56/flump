/**
 * Writes packages/ui/src/assets/app-colours/app-colours.css from the authored colours.
 * Run: bun run --cwd packages/tokens generate:tokens
 */
import { writeFileSync } from "node:fs";
import { renderAppColours } from "./app-colours-css.js";

writeFileSync(
  new URL("../../ui/src/assets/app-colours/app-colours.css", import.meta.url),
  renderAppColours(),
);
