/** Any api-contract (zod) schema: its parse returns the schema's output type. */
interface ContractParser<Output> {
  parse(value: unknown): Output;
}

/**
 * Reads a fixture server response body (or parsed JSON) through its api-contract schema, so a test
 * gets a real type in place of a cast. The parse must hand back exactly the value it was given: a
 * schema that coerced, defaulted, trimmed or stripped anything would change what the test sees,
 * so any difference between the parsed value and the raw body fails the test.
 */
export function parseBody<Output>(schema: ContractParser<Output>, body: unknown): Output {
  const parsed = schema.parse(body);
  if (!sameJson(parsed, body)) {
    throw new Error(
      `The contract schema changed the body it parsed.\nRaw: ${JSON.stringify(body)}\nParsed: ${JSON.stringify(parsed)}`,
    );
  }
  return parsed;
}

/*
 * Narrowing guards for parsed JSON that has no api-contract schema (the WorkOS stand-in's token
 * answers, JWT parts, config files, the fixture's own stats). Each checks what the test reads and
 * throws if it is missing or of the wrong type, so a test never reads an unchecked field.
 */
function show(value: unknown): string {
  return JSON.stringify(value) ?? String(value);
}

/** One field read off an object, before its type is checked. */
interface OwnedField {
  found: unknown;
}

function owned(value: unknown, key: string): OwnedField {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error(`Expected an object with "${key}", got ${show(value)}`);
  }
  return { found: Object.getOwnPropertyDescriptor(value, key)?.value };
}

/**
 * Deep equality of two JSON values: same primitives, same array items in order, same object keys
 * with equal values. Not node's isDeepStrictEqual, which also compares prototypes: under Jest a
 * fetch body's objects come from another realm than the schema's output, so their prototypes
 * differ even when the values are the same.
 */
function sameJson(a: unknown, b: unknown): boolean {
  if (Array.isArray(a) || Array.isArray(b)) {
    return (
      Array.isArray(a) &&
      Array.isArray(b) &&
      a.length === b.length &&
      a.every((item: unknown, index) => sameJson(item, b[index]))
    );
  }
  if (typeof a === "object" && a !== null && typeof b === "object" && b !== null) {
    const keys = Object.keys(a);
    return (
      keys.length === Object.keys(b).length &&
      keys.every((key) => hasField(b, key) && sameJson(owned(a, key).found, owned(b, key).found))
    );
  }
  return Object.is(a, b);
}

/** True when the value is an object that has the key (whatever its value). */
export function hasField(value: unknown, key: string): boolean {
  return (
    typeof value === "object" &&
    value !== null &&
    Object.getOwnPropertyDescriptor(value, key) !== undefined
  );
}

/** The `typeof` of a field, or "undefined" when the object does not have it. */
export function fieldType(value: unknown, key: string): string {
  return typeof owned(value, key).found;
}

export function stringField(value: unknown, key: string): string {
  const { found } = owned(value, key);
  if (typeof found !== "string") {
    throw new Error(`Expected "${key}" to be a string, got ${show(found)}`);
  }
  return found;
}

export function numberField(value: unknown, key: string): number {
  const { found } = owned(value, key);
  if (typeof found !== "number") {
    throw new Error(`Expected "${key}" to be a number, got ${show(found)}`);
  }
  return found;
}

export function objectField(value: unknown, key: string): object {
  const { found } = owned(value, key);
  if (typeof found !== "object" || found === null || Array.isArray(found)) {
    throw new Error(`Expected "${key}" to be an object, got ${show(found)}`);
  }
  return found;
}

export function arrayField(value: unknown, key: string): ReadonlyArray<unknown> {
  const { found } = owned(value, key);
  if (!Array.isArray(found)) {
    throw new Error(`Expected "${key}" to be an array, got ${show(found)}`);
  }
  return found;
}

/** A parsed JSON array, or throws. */
export function jsonArray(value: unknown): ReadonlyArray<unknown> {
  if (!Array.isArray(value)) {
    throw new Error(`Expected an array, got ${show(value)}`);
  }
  return value;
}

/** A parsed JSON object, or throws. */
export function jsonObject(value: unknown): object {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error(`Expected an object, got ${show(value)}`);
  }
  return value;
}

/** The WorkOS stand-in's sign-in answer: the two tokens the tests use, among its other fields. */
export interface TokenPair {
  access_token: string;
  refresh_token: string;
}

function isTokenPair(value: unknown): value is TokenPair {
  return (
    hasField(value, "access_token") &&
    fieldType(value, "access_token") === "string" &&
    hasField(value, "refresh_token") &&
    fieldType(value, "refresh_token") === "string"
  );
}

/** Narrows the sign-in answer, keeping the whole object, or throws. */
export function tokenPair(value: unknown): TokenPair {
  if (!isTokenPair(value)) {
    throw new Error(`Expected access_token and refresh_token strings, got ${show(value)}`);
  }
  return value;
}
