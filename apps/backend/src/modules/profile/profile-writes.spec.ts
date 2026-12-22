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
    loggedHoursAWeek: null,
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

  it("uses the hours log average over the usual hours for a new rate", () => {
    const profile = profileWith({
      payBasis: "hourly",
      hourlyRate: 12.5,
      usualHoursAWeek: 30,
      loggedHoursAWeek: 25,
      annualSalary: 16_250,
    });
    applyProfileUpdate(profile, { hourlyRate: 14 });
    // £14 x 25 logged hours x 52 = £18,200 (the usual 30 hours would give £21,840).
    expect(profile.annualSalary).toBe(18_200);
  });

  it("still needs the usual hours for hourly pay when there is a log", () => {
    const profile = profileWith({ loggedHoursAWeek: 25 });
    expect(() => applyProfileUpdate(profile, { payBasis: "hourly", hourlyRate: 14 })).toThrow(
      BadRequestException,
    );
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

  it("works the salary out with an explicit hourly basis whatever salary is sent with it", () => {
    const body = { payBasis: "hourly" as const, hourlyRate: 12.5, usualHoursAWeek: 30 };
    // An undo puts all four back together, and the log may have moved since: the rate and hours
    // as they stand now set it. £12.50 x 30 x 52 = £19,500.
    const profile = profileWith({});
    applyProfileUpdate(profile, { ...body, annualSalary: 25_000 });
    expect(profile.annualSalary).toBe(19_500);
    // With 32 logged hours a week: £12.50 x 32 x 52 = £20,800, not the £19,500 the undo held.
    const logged = profileWith({ loggedHoursAWeek: 32 });
    applyProfileUpdate(logged, { ...body, annualSalary: 19_500 });
    expect(logged.annualSalary).toBe(20_800);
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

/** Runs `run` with OPEN_COUNTRIES set to `open` (unset when undefined), then puts it back. */
function withOpen(open: string | undefined, run: () => void): void {
  const saved = process.env.OPEN_COUNTRIES;
  if (open === undefined) {
    delete process.env.OPEN_COUNTRIES;
  } else {
    process.env.OPEN_COUNTRIES = open;
  }
  try {
    run();
  } finally {
    if (saved === undefined) {
      delete process.env.OPEN_COUNTRIES;
    } else {
      process.env.OPEN_COUNTRIES = saved;
    }
  }
}

describe("applyProfileUpdate: country and currency (one currency per person, 21 Dec 2026)", () => {
  it("refuses a country that is not open, and leaves the profile in the UK", () => {
    withOpen(undefined, () => {
      const profile = profileWith({ country: "GB", currency: "GBP" });
      expect(() => applyProfileUpdate(profile, { country: "IE" })).toThrow(BadRequestException);
      expect(profile).toMatchObject({ country: "GB", currency: "GBP" });
    });
  });

  it("moves to an open country and sets its currency", () => {
    withOpen("IE", () => {
      const profile = profileWith({ country: "GB", currency: "GBP" });
      applyProfileUpdate(profile, { country: "IE" });
      expect(profile).toMatchObject({ country: "IE", currency: "EUR" });
    });
  });

  it("keeps a country that has since closed, and can move back to the UK", () => {
    withOpen(undefined, () => {
      const profile = profileWith({ country: "IE", currency: "EUR" });
      applyProfileUpdate(profile, { country: "IE", employmentType: "employed" });
      expect(profile).toMatchObject({ country: "IE", currency: "EUR" });
      applyProfileUpdate(profile, { country: "GB" });
      expect(profile).toMatchObject({ country: "GB", currency: "GBP" });
    });
  });

  it("refuses a currency that is not the country's, and accepts the matching one", () => {
    withOpen("IE", () => {
      const profile = profileWith({ country: "GB", currency: "GBP" });
      expect(() => applyProfileUpdate(profile, { currency: "EUR" })).toThrow(BadRequestException);
      expect(() => applyProfileUpdate(profile, { country: "IE", currency: "GBP" })).toThrow(
        BadRequestException,
      );
      applyProfileUpdate(profile, { country: "GB", currency: "GBP" });
      expect(profile).toMatchObject({ country: "GB", currency: "GBP" });
    });
  });
});

describe("applyProfileUpdate: a typed take-home and a salary, by country", () => {
  it.each([
    ["GB", null],
    ["IE", 1900],
  ])("a saved salary in %s leaves the take-home at %s", (country, kept) => {
    const profile = profileWith({ country, monthlyTakeHome: 1900 });
    applyProfileUpdate(profile, { annualSalary: 35_000 });
    expect(profile.annualSalary).toBe(35_000);
    expect(profile.monthlyTakeHome).toBe(kept);
  });
});
