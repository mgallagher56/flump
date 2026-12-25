import type { HomeChartPart } from "./types.js";

type LeftOut = ReadonlyArray<string>;

const keysWithin = (part: HomeChartPart): Array<string> =>
  (part.within ?? []).map(({ key }) => key);

/** Whether a chart counts a part: a group counts while any of its accounts does. */
export function isPartCounted(part: HomeChartPart, leftOut: LeftOut): boolean {
  if (leftOut.includes(part.key) || (part.group && leftOut.includes(part.group))) {
    return false;
  }
  const within = keysWithin(part);
  return within.length === 0 || within.some((key) => !leftOut.includes(key));
}

/**
 * What is left out once a part is taken out or put back. Putting one account back out of a group
 * that was left out whole leaves out its other accounts one by one, so only that one returns.
 */
export function togglePart(
  parts: ReadonlyArray<HomeChartPart>,
  leftOut: LeftOut,
  key: string,
): Array<string> {
  const every = parts.flatMap((part) => [part, ...(part.within ?? [])]);
  const part = every.find((p) => p.key === key);
  if (!part) {
    return [...leftOut];
  }
  const within = new Set(keysWithin(part));
  const others = leftOut.filter((out) => out !== key && !within.has(out));
  if (isPartCounted(part, leftOut)) {
    return [...others, key];
  }
  const { group } = part;
  if (!group || !leftOut.includes(group)) {
    return others;
  }
  const siblings = every.flatMap((p) => (p.group === group && p.key !== key ? [p.key] : []));
  return [...new Set([...others.filter((out) => out !== group), ...siblings])];
}
