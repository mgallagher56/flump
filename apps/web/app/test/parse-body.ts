import { isDeepStrictEqual } from "node:util";

/** Any api-contract (zod) schema: its parse returns the schema's output type. */
interface ContractParser<Output> {
  parse(value: unknown): Output;
}

/**
 * Reads an HTTP response body (or parsed JSON) through its api-contract schema, so a test gets a
 * real type in place of a cast. The parse must hand back exactly the value it was given: a schema
 * that coerced, defaulted, trimmed or stripped anything would change what the test sees, so any
 * difference between the parsed value and the raw body fails the test.
 */
export function parseBody<Output>(schema: ContractParser<Output>, body: unknown): Output {
  const parsed = schema.parse(body);
  if (!isDeepStrictEqual(parsed, body)) {
    throw new Error(
      `The contract schema changed the body it parsed.\nRaw: ${JSON.stringify(body)}\nParsed: ${JSON.stringify(parsed)}`,
    );
  }
  return parsed;
}

/*
 * Narrowing guards for parsed JSON that has no api-contract schema. Each checks what the test
 * reads and throws if it is missing or of the wrong type, so a test never reads an unchecked field.
 */
function show(value: unknown): string {
  return JSON.stringify(value) ?? String(value);
}

/** A parsed JSON array, or throws. */
export function jsonArray(value: unknown): ReadonlyArray<unknown> {
  if (!Array.isArray(value)) {
    throw new Error(`Expected an array, got ${show(value)}`);
  }
  return value;
}

/** Reads a string field off a parsed JSON object, or throws if it is missing or not a string. */
export function stringField(value: unknown, key: string): string {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error(`Expected an object with "${key}", got ${show(value)}`);
  }
  const found: unknown = Object.getOwnPropertyDescriptor(value, key)?.value;
  if (typeof found !== "string") {
    throw new Error(`Expected "${key}" to be a string, got ${show(found)}`);
  }
  return found;
}

/** A flat i18n file: every key maps to its string. */
export interface LocaleStrings {
  [key: string]: string;
}

/** A parsed JSON object whose every value is a string (a flat i18n file), or throws. */
export function stringRecord(value: unknown): LocaleStrings {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error(`Expected an object of strings, got ${show(value)}`);
  }
  const record: LocaleStrings = {};
  for (const key of Object.keys(value)) {
    record[key] = stringField(value, key);
  }
  return record;
}
