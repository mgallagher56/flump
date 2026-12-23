/**
 * "Your year" (owner, 22 December 2026: "Maybe the user can customise what is shown here"): the
 * parts of the page a person can hide. The hidden ones are saved on the profile as
 * `yourYearHidden`, so web and phone show the same parts and a part added later shows until it is
 * hidden. Shared here so the backend, web and phone read one list.
 */
export const YOUR_YEAR_PARTS = ["netWorth", "own", "owe", "accounts", "years"] as const;

export type YourYearPart = (typeof YOUR_YEAR_PARTS)[number];

export function isYourYearPart(value: unknown): value is YourYearPart {
  return typeof value === "string" && (YOUR_YEAR_PARTS as ReadonlyArray<string>).includes(value);
}

/** The parts to show, in page order. Hidden keys this version does not know are ignored. */
export const shownYourYearParts = (
  hidden: ReadonlyArray<string> | null | undefined,
): Array<YourYearPart> => YOUR_YEAR_PARTS.filter((part) => !hidden?.includes(part));

/** The hidden list after showing or hiding one part, in page order. */
export const withYourYearPart = (
  hidden: ReadonlyArray<string> | null | undefined,
  part: YourYearPart,
  shown: boolean,
): Array<YourYearPart> =>
  YOUR_YEAR_PARTS.filter((key) => (key === part ? !shown : hidden?.includes(key)));
