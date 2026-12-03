/// <reference types="node" />
// Node only (reads the stylesheet from disk): import it in Vitest files, never from stories.
import { readFileSync } from "node:fs";
import path from "node:path";

/** Whitespace collapsed and trimmed inside brackets, so a search survives the formatter's line breaks. */
const squash = (text: string) =>
  text.replaceAll(/\s+/g, " ").replaceAll("( ", "(").replaceAll(" )", ")").replaceAll(" ,", ",");

const read = (file: string) =>
  readFileSync(path.resolve(__dirname, "../assets/app-look", file), "utf8");

/**
 * The web app's look (`@repo/ui/app-look.css` and the stamp inks it imports first), as text with
 * its whitespace collapsed.
 */
export const APP_LOOK_CSS = squash(`${read("stamp-inks.css")}\n${read("app-look.css")}`);

/**
 * The declarations of the first rule in app-look.css whose selector text contains `selector`,
 * searched from `within` (a media query's text, say) when given, as `{ property: value }`.
 */
export function appLookRule(selector: string, within?: string): Record<string, string> {
  selector = squash(selector);
  within = within === undefined ? undefined : squash(within);
  const start = within ? APP_LOOK_CSS.indexOf(within) : 0;
  if (start < 0) {
    throw new Error(`app-look.css has no ${within}`);
  }
  const at = APP_LOOK_CSS.indexOf(selector, start);
  if (at < 0) {
    throw new Error(`app-look.css has no rule for ${selector}`);
  }
  const open = APP_LOOK_CSS.indexOf("{", at);
  const close = APP_LOOK_CSS.indexOf("}", open);
  const body = APP_LOOK_CSS.slice(open + 1, close);
  return Object.fromEntries(
    body
      .split(";")
      .map((line: string) => line.trim())
      .filter(Boolean)
      .map((line: string) => {
        const colon = line.indexOf(":");
        return [line.slice(0, colon).trim(), line.slice(colon + 1).trim()];
      }),
  );
}
