import {
  BadRequestException,
  ConflictException,
  NotFoundException,
  PreconditionFailedException,
} from "@nestjs/common";
import { QueryFailedError } from "typeorm";
import { describe, expect, it } from "vite-plus/test";
import { checkInMemory, isIntegrityViolation, refusalOf } from "./dry-run";

const pgError = (code: string) =>
  new QueryFailedError("UPDATE x", [], Object.assign(new Error("pg"), { code }));

describe("refusalOf", () => {
  it("names the field a domain 400 gives, only when the caller sent it", () => {
    const error = new BadRequestException({
      code: "validation_failed",
      issues: [{ path: "body.category", message: "x" }],
    });
    expect(refusalOf(error, ["category"])).toEqual({ field: "category" });
    expect(refusalOf(error, ["amount"])).toEqual({});
    expect(refusalOf(new BadRequestException("plain"), ["amount"])).toEqual({});
  });

  it("maps a 412 to stale_target and a 409 to locked", () => {
    expect(refusalOf(new PreconditionFailedException(), [])).toEqual({ code: "stale_target" });
    expect(refusalOf(new ConflictException(), [])).toEqual({ code: "locked" });
  });

  it("refuses the fields on a 404, an integrity violation or a data exception", () => {
    expect(refusalOf(new NotFoundException(), [])).toEqual({});
    expect(refusalOf(pgError("23505"), [])).toEqual({});
    // 22003: numeric value out of range; 22007: invalid datetime format.
    expect(refusalOf(pgError("22003"), [])).toEqual({});
    expect(refusalOf(pgError("22007"), [])).toEqual({});
  });

  it("is null for an error that is not a refusal, so the caller throws it", () => {
    expect(refusalOf(pgError("40001"), [])).toBeNull();
    expect(refusalOf(pgError("08006"), [])).toBeNull();
    expect(refusalOf(new Error("bug"), [])).toBeNull();
  });
});

describe("isIntegrityViolation", () => {
  it("is true for class 23 only", () => {
    expect(isIntegrityViolation(pgError("23503"))).toBe(true);
    expect(isIntegrityViolation(pgError("22003"))).toBe(false);
    expect(isIntegrityViolation(new Error("23503"))).toBe(false);
  });
});

describe("checkInMemory", () => {
  it("returns null when the rules pass, and the refusal when they refuse", () => {
    expect(checkInMemory(["a"], () => undefined)).toBeNull();
    expect(
      checkInMemory(["a"], () => {
        throw new ConflictException();
      }),
    ).toEqual({ code: "locked" });
  });

  it("throws an error that is not a refusal", () => {
    expect(() =>
      checkInMemory(["a"], () => {
        throw new TypeError("bug");
      }),
    ).toThrow(TypeError);
  });
});
