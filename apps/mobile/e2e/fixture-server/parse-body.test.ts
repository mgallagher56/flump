/**
 * @jest-environment node
 *
 * parseBody's check that a schema handed back exactly the value it was given, for the values
 * `Object.keys` does not see into: a Date, a Map and a Set. Before this check, any two of one kind
 * (and an empty plain object) counted as equal, so a schema that moved a date or dropped an entry
 * passed unseen.
 */
import { runInNewContext } from "node:vm";
import { parseBody } from "./parse-body";

/** A stand-in schema whose parse returns `output` whatever it is given. */
const returning = <Output>(output: Output) => ({ parse: (): Output => output });

const CHANGED = "The contract schema changed the body it parsed.";

describe("parseBody with a Date", () => {
  it("passes a date with the same time", () => {
    const body = new Date("2026-12-04T09:00:00.000Z");
    const parsed = new Date("2026-12-04T09:00:00.000Z");
    expect(parseBody(returning(parsed), body)).toBe(parsed);
  });

  it("fails a date one millisecond out", () => {
    const body = new Date("2026-12-04T09:00:00.000Z");
    const parsed = new Date("2026-12-04T09:00:00.001Z");
    expect(() => parseBody(returning(parsed), body)).toThrow(CHANGED);
  });

  it("fails a date where the body had an empty object, and the other way round", () => {
    expect(() => parseBody(returning(new Date(0)), {})).toThrow(CHANGED);
    expect(() => parseBody(returning({}), new Date(0))).toThrow(CHANGED);
  });

  it("passes a date from another realm with the same time", () => {
    const body: unknown = runInNewContext('new Date("2026-12-04T09:00:00.000Z")');
    const parsed = new Date("2026-12-04T09:00:00.000Z");
    expect(parseBody(returning(parsed), body)).toBe(parsed);
  });
});

describe("parseBody with a Map", () => {
  it("passes a map with the same entries", () => {
    const body = new Map<string, unknown>([["pay", { pence: 250_000 }]]);
    const parsed = new Map<string, unknown>([["pay", { pence: 250_000 }]]);
    expect(parseBody(returning(parsed), body)).toBe(parsed);
  });

  it("fails a map with a changed value, a missing key or another key", () => {
    const body = new Map<string, unknown>([["pay", { pence: 250_000 }]]);
    expect(() => parseBody(returning(new Map([["pay", { pence: 250_001 }]])), body)).toThrow(
      CHANGED,
    );
    expect(() => parseBody(returning(new Map()), body)).toThrow(CHANGED);
    expect(() => parseBody(returning(new Map([["rent", { pence: 250_000 }]])), body)).toThrow(
      CHANGED,
    );
  });

  it("fails a map where the body had an empty object", () => {
    expect(() => parseBody(returning(new Map()), {})).toThrow(CHANGED);
  });

  it("passes a map from another realm with the same entries", () => {
    const body: unknown = runInNewContext('new Map([["pay", 250000]])');
    const parsed = new Map([["pay", 250_000]]);
    expect(parseBody(returning(parsed), body)).toBe(parsed);
  });
});

describe("parseBody with a Set", () => {
  it("passes a set with the same items in another order, objects compared by value", () => {
    const body = new Set<unknown>(["a", { id: 1 }, { id: 2 }]);
    const parsed = new Set<unknown>([{ id: 2 }, "a", { id: 1 }]);
    expect(parseBody(returning(parsed), body)).toBe(parsed);
  });

  it("fails a set with a changed item or one item fewer", () => {
    const body = new Set<unknown>(["a", { id: 1 }]);
    expect(() => parseBody(returning(new Set<unknown>(["a", { id: 3 }])), body)).toThrow(CHANGED);
    expect(() => parseBody(returning(new Set<unknown>(["a"])), body)).toThrow(CHANGED);
  });

  it("fails a set whose items match one body item twice over", () => {
    // Each body item is matched once: { id: 1 } twice does not cover { id: 1 } and { id: 2 }.
    const body = new Set<unknown>([{ id: 1 }, { id: 2 }]);
    const parsed = new Set<unknown>([{ id: 1 }, { id: 1 }]);
    expect(() => parseBody(returning(parsed), body)).toThrow(CHANGED);
  });

  it("fails a set where the body had an empty object, or a map", () => {
    expect(() => parseBody(returning(new Set()), {})).toThrow(CHANGED);
    expect(() => parseBody(returning(new Set()), new Map())).toThrow(CHANGED);
  });
});
