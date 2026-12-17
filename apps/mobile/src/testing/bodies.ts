/**
 * Reading a fake API request body in tests without a type assertion: `fakeApi` hands every route
 * and every recorded call its body as `unknown`, as it arrived.
 */

type BodyValue = string | number | boolean | null | undefined;

/** One field of a request body, when it is a plain value; `undefined` when absent or not plain. */
export function bodyField(body: unknown, key: string): BodyValue {
  if (typeof body !== "object" || body === null) {
    return undefined;
  }
  const value: unknown = Object.entries(body).find(([name]) => name === key)?.[1];
  return typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean" ||
    value === null
    ? value
    : undefined;
}

/** A list-of-strings field of a request body (`enabledPages`); `undefined` when absent or not one. */
export function bodyList(body: unknown, key: string): Array<string> | undefined {
  if (typeof body !== "object" || body === null) {
    return undefined;
  }
  const value: unknown = Object.entries(body).find(([name]) => name === key)?.[1];
  if (!Array.isArray(value)) {
    return undefined;
  }
  const items: ReadonlyArray<unknown> = value;
  const strings = items.filter((item): item is string => typeof item === "string");
  return strings.length === items.length ? strings : undefined;
}

/** The saved row a fake route answers with: `base`, then the body's fields over it, then `over`. */
export function savedFrom<T extends object>(
  base: T,
  body: unknown,
  over: Readonly<Record<string, BodyValue>> = {},
): T {
  return Object.assign({}, base, typeof body === "object" && body !== null ? body : {}, over);
}
