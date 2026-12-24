/**
 * The PR description rules of AGENTS.md sections 8, 12, 15 and 17, as one pure check. The CLI is
 * scripts/check-pr-body.ts; CI runs it in .github/workflows/pr-description.yml.
 */

import type { Suppression } from "./suppressions";

const PR_BODY_MAX_CHARS = 1000;

/**
 * Release-please and Renovate write their own bodies; the laws are for agent-written PRs.
 * Renovate is exempt by author ("renovate[bot]" in the event, "app/renovate" in gh). Release PRs
 * are opened with the owner's token, so their author is a person: they are exempt by their head
 * branch, which only release-please writes. A title alone never exempts a PR.
 */
const EXEMPT_AUTHORS = new Set(["renovate[bot]", "app/renovate"]);
const RELEASE_PLEASE_BRANCH = /^release-please--/;

/**
 * Each heading is a line that opens with its name, as `## Tests`, `**Tests**:`, `Tests:` or
 * `- **Tests**`. Literal patterns, not built from strings (Semgrep regex_dos).
 */
const REQUIRED_HEADINGS: Array<{ name: string; pattern: RegExp; law: string }> = [
  {
    name: "Tests",
    pattern: /^[ \t]*(?:[-*][ \t]+)?(?:#{1,6}[ \t]*)?(?:\*\*)?Tests\b/im,
    law: "section 17",
  },
  {
    name: "Guard changes",
    pattern: /^[ \t]*(?:[-*][ \t]+)?(?:#{1,6}[ \t]*)?(?:\*\*)?Guard changes\b/im,
    law: "section 15",
  },
  {
    name: "Review",
    pattern: /^[ \t]*(?:[-*][ \t]+)?(?:#{1,6}[ \t]*)?(?:\*\*)?Review(?:ers?|ed(?:[ \t]+by)?)?\b/im,
    law: "section 12",
  },
];

export interface PrBodyInput {
  title: string;
  body: string;
  author?: string;
  headRef?: string;
  /** The suppressions the PR's diff adds (scripts/lib/suppressions.ts); none when not read. */
  suppressions?: ReadonlyArray<Suppression>;
}

const BULLET = /^[ \t]*[-*][ \t]/;

/**
 * The "Guard changes" text: from its line to the next required heading. A bullet that opens with
 * a heading's word ("- Reviewed by the owner: ...") is an item of the list, unless the headings
 * are bullets themselves.
 */
function guardChangesText(body: string): string {
  const lines = body.split("\n");
  const isHeading = (line: string) => REQUIRED_HEADINGS.some((h) => h.pattern.test(line));
  const guard = REQUIRED_HEADINGS.find((h) => h.name === "Guard changes")?.pattern;
  const start = lines.findIndex((line) => guard?.test(line));
  if (start === -1) {
    return "";
  }
  const bulleted = BULLET.test(lines[start] ?? "");
  const after = lines.slice(start + 1);
  const end = after.findIndex((line) => isHeading(line) && (bulleted || !BULLET.test(line)));
  return [lines[start], ...after.slice(0, end === -1 ? undefined : end)].join("\n");
}

export function isExempt({ author, headRef }: Pick<PrBodyInput, "author" | "headRef">): boolean {
  return (
    (author !== undefined && EXEMPT_AUTHORS.has(author)) ||
    (headRef !== undefined && RELEASE_PLEASE_BRANCH.test(headRef))
  );
}

/** Characters as GitHub counts them: code points, with CRLF line ends counted once. */
export function bodyLength(body: string): number {
  return [...body.replaceAll("\r\n", "\n")].length;
}

/** Every broken rule, each message naming the fix. Empty when the description passes. */
export function checkPrBody(input: PrBodyInput): Array<string> {
  if (isExempt(input)) {
    return [];
  }
  const body = input.body.replaceAll("\r\n", "\n");
  const errors: Array<string> = [];
  const length = bodyLength(body);
  if (length > PR_BODY_MAX_CHARS) {
    errors.push(
      `The description is ${length} characters; the cap is ${PR_BODY_MAX_CHARS} (AGENTS.md section 8). Move detail into the code, tests or plan documents and keep each heading to a line or two.`,
    );
  }
  for (const heading of REQUIRED_HEADINGS) {
    if (!heading.pattern.test(body)) {
      errors.push(
        `No "${heading.name}" line (AGENTS.md ${heading.law}). Start a line with "**${heading.name}**:" or "## ${heading.name}"${heading.name === "Guard changes" ? ', and write "None" when there are none' : ""}.`,
      );
    }
  }
  const guardText = guardChangesText(body).toLowerCase();
  const undeclared = (input.suppressions ?? []).filter(
    (s) => !guardText.includes(s.name.toLowerCase()),
  );
  for (const name of new Set(undeclared.map((s) => s.name))) {
    const where = undeclared.filter((s) => s.name === name).map((s) => `${s.file} (${s.text})`);
    errors.push(
      `This PR adds ${where.length} ${name} suppression(s) that the "Guard changes" line does not name (AGENTS.md section 15): ${where.join(", ")}. Fix the code instead, or write "${name}" and who signed it off on that line.`,
    );
  }
  if (body.includes("—")) {
    errors.push(
      "The description has an em dash (AGENTS.md section 11). Use a colon, a comma or a full stop instead.",
    );
  }
  return errors;
}
