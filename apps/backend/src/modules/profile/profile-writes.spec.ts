import { BadRequestException } from "@nestjs/common";
import { describe, expect, it } from "vite-plus/test";
import { UserProfile } from "../../entities/user-profile.entity";
import { applyProfileUpdate } from "./profile-writes";

const profileWith = (fields: Partial<UserProfile>): UserProfile =>
  Object.assign(new UserProfile(), {
    annualSalary: 30_000,
    monthlyTakeHome: null,
    payFrequency: "monthly",
    payBasis: "salary",
    hourlyRate: null,
    usualHoursAWeek: null,
    ...fields,
  });

describe("applyProfileUpdate: how the person is paid", () => {
  it("saves the pay frequency and leaves the salary as it is", () => {
    const profile = profileWith({});
    applyProfileUpdate(profile, { payFrequency: "weekly" });
    expect(profile.payFrequency).toBe("weekly");
    expect(profile.annualSalary).toBe(30_000);
  });

  it("works the salary out from hourly pay and clears a typed take-home", () => {
    const profile = profileWith({ monthlyTakeHome: 1900 });
    applyProfileUpdate(profile, { payBasis: "hourly", hourlyRate: 12.5, usualHoursAWeek: 30 });
    // £12.50 x 30 hours x 52 weeks = £19,500.
    expect(profile.annualSalary).toBe(19_500);
    expect(profile.payBasis).toBe("hourly");
    expect(profile.monthlyTakeHome).toBeNull();
  });

  it("works the salary out again when an hourly person changes their hours", () => {
    const profile = profileWith({
      payBasis: "hourly",
      hourlyRate: 12.5,
      usualHoursAWeek: 30,
      annualSalary: 19_500,
    });
    applyProfileUpdate(profile, { usualHoursAWeek: 20 });
    // £12.50 x 20 x 52 = £13,000.
    expect(profile.annualSalary).toBe(13_000);
    expect(profile.payBasis).toBe("hourly");
  });

  it("leaves a typed take-home alone on a save that does not move the hourly salary", () => {
    const profile = profileWith({
      payBasis: "hourly",
      hourlyRate: 12.5,
      usualHoursAWeek: 30,
      annualSalary: 19_500,
      monthlyTakeHome: 1400,
    });
    applyProfileUpdate(profile, { firstName: "Sam" });
    expect(profile.monthlyTakeHome).toBe(1400);
    applyProfileUpdate(profile, { hourlyRate: 12.5 });
    expect(profile.monthlyTakeHome).toBe(1400);
  });

  it("refuses hourly pay without both the rate and the hours", () => {
    expect(() =>
      applyProfileUpdate(profileWith({}), { payBasis: "hourly", hourlyRate: 12.5 }),
    ).toThrow(BadRequestException);
    expect(() =>
      applyProfileUpdate(profileWith({}), { payBasis: "hourly", usualHoursAWeek: 30 }),
    ).toThrow(BadRequestException);
  });

  it("refuses a salary with an explicit hourly basis unless the rate and hours set it", () => {
    const body = { payBasis: "hourly" as const, hourlyRate: 12.5, usualHoursAWeek: 30 };
    expect(() => applyProfileUpdate(profileWith({}), { ...body, annualSalary: 25_000 })).toThrow(
      BadRequestException,
    );
    // An undo puts all four back together: £12.50 x 30 x 52 = £19,500 matches.
    const profile = profileWith({});
    applyProfileUpdate(profile, { ...body, annualSalary: 19_500 });
    expect(profile.annualSalary).toBe(19_500);
  });

  it("turns hourly pay back into a salary when a different salary is typed without a basis", () => {
    const profile = profileWith({
      payBasis: "hourly",
      hourlyRate: 12.5,
      usualHoursAWeek: 30,
      annualSalary: 19_500,
    });
    applyProfileUpdate(profile, { annualSalary: 24_000 });
    expect(profile.payBasis).toBe("salary");
    expect(profile.annualSalary).toBe(24_000);
    // The hourly answers stay, so switching back finds them.
    expect(profile.hourlyRate).toBe(12.5);
  });

  it("keeps hourly pay when the same salary is sent again", () => {
    const profile = profileWith({
      payBasis: "hourly",
      hourlyRate: 12.5,
      usualHoursAWeek: 30,
      annualSalary: 19_500,
    });
    applyProfileUpdate(profile, { annualSalary: 19_500 });
    expect(profile.payBasis).toBe("hourly");
    expect(profile.annualSalary).toBe(19_500);
  });

  it("keeps the last salary when going back to a yearly salary", () => {
    const profile = profileWith({
      payBasis: "hourly",
      hourlyRate: 12.5,
      usualHoursAWeek: 30,
      annualSalary: 19_500,
    });
    applyProfileUpdate(profile, { payBasis: "salary" });
    expect(profile.payBasis).toBe("salary");
    expect(profile.annualSalary).toBe(19_500);
  });

  it("refuses an hourly rate over £1,000,000 and hours outside a week", () => {
    expect(() => applyProfileUpdate(profileWith({}), { hourlyRate: 1_000_000.01 })).toThrow(
      BadRequestException,
    );
    expect(() => applyProfileUpdate(profileWith({}), { usualHoursAWeek: 168.5 })).toThrow(
      BadRequestException,
    );
    const profile = profileWith({});
    applyProfileUpdate(profile, { usualHoursAWeek: 168, hourlyRate: 1_000_000 });
    expect(profile.usualHoursAWeek).toBe(168);
  });
});
