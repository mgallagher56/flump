/**
 * How the terms of use and the privacy notice are written down (`legalTerms.ts`,
 * `legalPrivacy.ts`): one home for their words, which the website's pages draw and the backend
 * sends to the phone app, so both show the same text.
 *
 * Each line is plain text with two marks: `**bold**` and `[words](address)`. An address is a page
 * of the website (`/privacy#rights`), an `https:` page or a `mailto:` link.
 */
import { BUSINESS_DETAILS } from "@flump/business-details";

/** A stretch of text drawn one way. */
export interface LegalRun {
  readonly text: string;
  readonly strong?: true;
  /** Where the words lead: a page of the website, an `https:` page or a `mailto:` link. */
  readonly link?: string;
}

/** `history` is the list of versions: quieter than the text above it, with no bullets. */
export type LegalBlockKind = "heading" | "paragraph" | "list" | "history";

export interface LegalBlock {
  readonly kind: LegalBlockKind;
  /** The marked lines: one for a heading or a paragraph, one an entry for a list. */
  readonly lines: ReadonlyArray<string>;
}

export interface LegalSection {
  /** The anchor other pages link to. */
  readonly id: string;
  readonly title: string;
  readonly blocks: ReadonlyArray<LegalBlock>;
}

export interface LegalDocument {
  /** The website's meta description, one sentence. */
  readonly description: string;
  /** The short paragraph under the title. */
  readonly intro: string;
  readonly sections: ReadonlyArray<LegalSection>;
}

export const heading = (line: string): LegalBlock => ({ kind: "heading", lines: [line] });
export const p = (line: string): LegalBlock => ({ kind: "paragraph", lines: [line] });
export const list = (...lines: ReadonlyArray<string>): LegalBlock => ({ kind: "list", lines });
export const history = (...lines: ReadonlyArray<string>): LegalBlock => ({
  kind: "history",
  lines,
});

/** The contact mailbox as a marked link. A mail subject never carries financial data. */
export function contactEmail(subject: string): string {
  const address = BUSINESS_DETAILS.supportEmail.value;
  return `[${address}](mailto:${address}?subject=${encodeURIComponent(subject)})`;
}

const LINK = /\[([^\]]+)\]\(([^)\s]+)\)/g;

function linkRuns(text: string, strong: boolean): Array<LegalRun> {
  const weight = strong ? ({ strong: true } as const) : {};
  const runs: Array<LegalRun> = [];
  let from = 0;
  for (const match of text.matchAll(LINK)) {
    const [marked, words = "", link] = match;
    runs.push({ text: text.slice(from, match.index), ...weight }, { text: words, ...weight, link });
    from = match.index + marked.length;
  }
  runs.push({ text: text.slice(from), ...weight });
  return runs.filter((run) => run.text !== "");
}

/** A marked line as the stretches to draw. Every second part between `**` marks is bold. */
export function legalRuns(line: string): Array<LegalRun> {
  return line.split("**").flatMap((part, i) => linkRuns(part, i % 2 === 1));
}
