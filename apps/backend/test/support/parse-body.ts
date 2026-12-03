import { isDeepStrictEqual } from "node:util";
import type { z } from "zod";

/**
 * Reads an HTTP response body (or parsed JSON) through its api-contract schema, so a test gets a
 * real type in place of a cast. The parse must hand back exactly the value it was given: a schema
 * that coerced, defaulted, trimmed or stripped anything would change what the test sees, so any
 * difference between the parsed value and the raw body fails the test.
 */
export function parseBody<Schema extends z.ZodType>(
  schema: Schema,
  body: unknown,
): z.infer<Schema> {
  const parsed = schema.parse(body);
  if (!isDeepStrictEqual(parsed, body)) {
    throw new Error(
      `The contract schema changed the body it parsed.\nRaw: ${JSON.stringify(body)}\nParsed: ${JSON.stringify(parsed)}`,
    );
  }
  return parsed;
}

/**
 * Narrowing guards for parsed JSON that has no api-contract schema (the MCP JSON-RPC envelope, a
 * tool's text payload). Each reads one field the test uses and throws if it is missing or of the
 * wrong type, so a test never reads a field it has not checked.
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

export function booleanField(value: unknown, key: string): boolean {
  const { found } = owned(value, key);
  if (typeof found !== "boolean") {
    throw new Error(`Expected "${key}" to be a boolean, got ${show(found)}`);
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

/** A row id, which is a uuid string or a numeric id depending on the table. */
export function idField(value: unknown): string | number {
  const { found } = owned(value, "id");
  if (typeof found !== "string" && typeof found !== "number") {
    throw new Error(`Expected "id" to be a string or a number, got ${show(found)}`);
  }
  return found;
}

/** True when the value is an object that has the key (whatever its value). */
export function hasField(value: unknown, key: string): boolean {
  return (
    typeof value === "object" &&
    value !== null &&
    Object.getOwnPropertyDescriptor(value, key) !== undefined
  );
}
