/**
 * A PR is squashed as it merges, so its title becomes the commit on main and its line in the
 * release notes. release-please skips a commit it cannot parse without failing, so a title in any
 * other form would drop the change from the notes and from the version number.
 */
import { isExempt } from "./pr-body";
import type { PrBodyInput } from "./pr-body";

const TITLE = /^([a-z]+)(?:\([^()]+\))?!?: \S/;

/** `types` are the ones release-please-config.json gives a section in the release notes. */
export function checkPrTitle(
  input: Pick<PrBodyInput, "title" | "author" | "headRef">,
  types: ReadonlyArray<string>,
): Array<string> {
  const type = TITLE.exec(input.title)?.[1];
  if (isExempt(input) || (type !== undefined && types.includes(type))) {
    return [];
  }
  return [
    `The title "${input.title}" is not in commit format, so the release notes would leave this change out (.agents/rules/working_rules.md section 5). Write it as "type(scope): description", where type is one of ${types.join(", ")}.`,
  ];
}
