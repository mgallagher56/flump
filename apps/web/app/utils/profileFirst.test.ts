// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { salaryProfileFirst, salarySacrificeProfileFirst } from "./profileFirst";

const saved = (fields: Record<string, unknown>) => ({ id: "profile-1", ...fields });

// Audit slice 8: only the saved profile counts; no browser baseline stands in for it.
describe("salaryProfileFirst", () => {
  it("reads the saved salary, numbers or numeric text", () => {
    expect(salaryProfileFirst(saved({ annualSalary: 52_000 }))).toBe(52_000);
    expect(salaryProfileFirst(saved({ annualSalary: "52000.00" }))).toBe(52_000);
  });

  it("keeps a saved 0 as a real value", () => {
    expect(salaryProfileFirst(saved({ annualSalary: 0 }))).toBe(0);
  });

  it("is not known (null) when no salary is saved or there is no profile", () => {
    expect(salaryProfileFirst(saved({ annualSalary: null }))).toBeNull();
    expect(salaryProfileFirst(saved({}))).toBeNull();
    expect(salaryProfileFirst(null)).toBeNull();
    expect(salaryProfileFirst(undefined)).toBeNull();
  });
});

describe("salarySacrificeProfileFirst", () => {
  it("reads the saved method both ways", () => {
    expect(salarySacrificeProfileFirst(saved({ isSalarySacrifice: true }))).toBe(true);
    expect(salarySacrificeProfileFirst(saved({ isSalarySacrifice: false }))).toBe(false);
  });

  it("is not known (null) when not answered, not a boolean, or there is no profile", () => {
    expect(salarySacrificeProfileFirst(saved({ isSalarySacrifice: null }))).toBeNull();
    expect(salarySacrificeProfileFirst(saved({ isSalarySacrifice: "true" }))).toBeNull();
    expect(salarySacrificeProfileFirst(saved({}))).toBeNull();
    expect(salarySacrificeProfileFirst(null)).toBeNull();
    expect(salarySacrificeProfileFirst(undefined)).toBeNull();
    expect(salarySacrificeProfileFirst("profile")).toBeNull();
  });
});
