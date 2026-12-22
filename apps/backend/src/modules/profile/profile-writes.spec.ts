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

/** Paid £520 every week, typed as the amount per pay day: £520 x 52 = £27,040. */
const weekly = () =>
  profileWith({ payFrequency: "weekly", payDayAmount: 520, annualSalary: 27_040 });

/** Paid £1,000 twice a month, typed as the amount per pay day: £1,000 x 24 = £24,000. */
const twice = () =>
  profileWith({ payFrequency: "twice-monthly", payDayAmount: 1000, annualSalary: 24_000 });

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

  it("works the salary out from an amount per pay day, whatever salary is sent with it", () => {
    const profile = profileWith({ monthlyTakeHome: 2100, payFrequency: "weekly" });
    applyProfileUpdate(profile, { payDayAmount: 520, annualSalary: 99_999 });
    // £520 x 52 weeks = £27,040.
    expect(profile.annualSalary).toBe(27_040);
    expect(profile.payDayAmount).toBe(520);
    expect(profile.monthlyTakeHome).toBeNull();
  });

  it.each([
    // £2,000 x 12, x 13 and x 26 pay days.
    ["monthly", 24_000],
    ["four-weekly", 26_000],
    ["fortnightly", 52_000],
  ] as const)("counts the pay days of %s pay sent with the amount", (payFrequency, salary) => {
    const profile = profileWith({ payFrequency: "weekly" });
    applyProfileUpdate(profile, { payFrequency, payDayAmount: 2000 });
    expect(profile.annualSalary).toBe(salary);
  });

  it("keeps a typed take-home when the amount gives the salary already saved", () => {
    const profile = profileWith({
      payFrequency: "weekly",
      payDayAmount: 520,
      annualSalary: 27_040,
      monthlyTakeHome: 1900,
    });
    applyProfileUpdate(profile, { payDayAmount: 520 });
    expect(profile.monthlyTakeHome).toBe(1900);
  });

  describe("a saved amount per pay day, and a write that does not name it", () => {
    it("stays through an unrelated save, or the same salary and frequency sent again", () => {
      const profile = weekly();
      applyProfileUpdate(profile, { birthYear: 1990 });
      applyProfileUpdate(profile, { annualSalary: 27_040, payFrequency: "weekly" });
      expect(profile.payDayAmount).toBe(520);
      expect(profile.annualSalary).toBe(27_040);
    });

    it("is cleared by a different salary, which is saved", () => {
      const profile = weekly();
      applyProfileUpdate(profile, { annualSalary: 30_000 });
      expect(profile.payDayAmount).toBeNull();
      expect(profile.annualSalary).toBe(30_000);
    });

    it("is cleared by a different frequency, and the salary stays (an older app)", () => {
      const profile = weekly();
      applyProfileUpdate(profile, { payFrequency: "monthly" });
      expect(profile.payDayAmount).toBeNull();
      expect(profile.annualSalary).toBe(27_040);
    });

    it("is cleared by hourly pay, which sets the salary", () => {
      const profile = weekly();
      applyProfileUpdate(profile, { payBasis: "hourly", hourlyRate: 12.5, usualHoursAWeek: 30 });
      expect(profile.payDayAmount).toBeNull();
      // £12.50 x 30 x 52 = £19,500.
      expect(profile.annualSalary).toBe(19_500);
    });
  });

  describe("pay twice a month", () => {
    it("is saved from monthly with paidTwiceAMonth, or paidTwiceAMonth alone", () => {
      const profile = profileWith({});
      applyProfileUpdate(profile, {
        payFrequency: "monthly",
        paidTwiceAMonth: true,
        payDayAmount: 1100,
      });
      expect(profile.payFrequency).toBe("twice-monthly");
      // £1,100 x 24 = £26,400.
      expect(profile.annualSalary).toBe(26_400);
      const alone = profileWith({ payFrequency: "weekly" });
      applyProfileUpdate(alone, { paidTwiceAMonth: true });
      expect(alone.payFrequency).toBe("twice-monthly");
      expect(alone.annualSalary).toBe(30_000);
    });

    it("stays when an older app sends back the monthly it was shown", () => {
      const profile = twice();
      applyProfileUpdate(profile, { payFrequency: "monthly", annualSalary: 24_000 });
      expect(profile).toMatchObject({
        payFrequency: "twice-monthly",
        payDayAmount: 1000,
        annualSalary: 24_000,
      });
    });

    it("ends when an app that does not know it sends an amount for a monthly pay day", () => {
      const profile = twice();
      applyProfileUpdate(profile, { payFrequency: "monthly", payDayAmount: 2500 });
      // £2,500 x 12 = £30,000, the figure that app showed.
      expect(profile).toMatchObject({ payFrequency: "monthly", annualSalary: 30_000 });
    });

    it("counts a new amount sent alone over 24 pay days", () => {
      const profile = twice();
      applyProfileUpdate(profile, { payDayAmount: 1200 });
      // £1,200 x 24 = £28,800.
      expect(profile).toMatchObject({ payFrequency: "twice-monthly", annualSalary: 28_800 });
    });

    it.each([
      ["paidTwiceAMonth false", { paidTwiceAMonth: false }, "monthly"],
      ["monthly named as such", { payFrequency: "monthly", paidTwiceAMonth: false }, "monthly"],
      ["another frequency", { payFrequency: "weekly" }, "weekly"],
    ] as const)("ends with %s, clearing the amount and keeping the salary", (_, body, after) => {
      const profile = twice();
      applyProfileUpdate(profile, body);
      expect(profile).toMatchObject({
        payFrequency: after,
        payDayAmount: null,
        annualSalary: 24_000,
      });
    });

    it("paidTwiceAMonth false changes nothing for someone paid another way", () => {
      const profile = weekly();
      applyProfileUpdate(profile, { paidTwiceAMonth: false });
      expect(profile).toMatchObject({ payFrequency: "weekly", payDayAmount: 520 });
    });

    it("is refused with a frequency that is not by the month", () => {
      expect(() =>
        applyProfileUpdate(profileWith({}), { payFrequency: "weekly", paidTwiceAMonth: true }),
      ).toThrow(BadRequestException);
    });
  });

  it("goes back to a yearly salary with a null amount, keeping the last salary", () => {
    const profile = profileWith({
      payFrequency: "weekly",
      payDayAmount: 520,
      annualSalary: 27_040,
    });
    applyProfileUpdate(profile, { payBasis: "salary", payDayAmount: null });
    expect(profile.payDayAmount).toBeNull();
    expect(profile.annualSalary).toBe(27_040);
  });

  it("turns hourly pay into a salary when an amount per pay day is typed without a basis", () => {
    const profile = profileWith({
      payBasis: "hourly",
      hourlyRate: 12.5,
      usualHoursAWeek: 30,
      annualSalary: 19_500,
    });
    applyProfileUpdate(profile, { payDayAmount: 1500 });
    expect(profile.payBasis).toBe("salary");
    // Paid monthly: £1,500 x 12 = £18,000.
    expect(profile.annualSalary).toBe(18_000);
    // A null amount says nothing about hourly pay.
    const hourly = profileWith({
      payBasis: "hourly",
      hourlyRate: 12.5,
      usualHoursAWeek: 30,
      annualSalary: 19_500,
    });
    applyProfileUpdate(hourly, { payDayAmount: null });
    expect(hourly.payBasis).toBe("hourly");
  });

  it("refuses an amount with hourly pay, below zero, or over £100,000,000", () => {
    const hourly = { payBasis: "hourly" as const, hourlyRate: 12.5, usualHoursAWeek: 30 };
    for (const body of [
      { ...hourly, payDayAmount: 500 },
      { payDayAmount: -0.01 },
      { payDayAmount: 100_000_000.01 },
    ]) {
      expect(() => applyProfileUpdate(profileWith({}), body)).toThrow(BadRequestException);
    }
    const most = profileWith({ payFrequency: "weekly" });
    applyProfileUpdate(most, { payDayAmount: 100_000_000 });
    // £100,000,000 x 52, inside the 10 billion a saved amount stays below.
    expect(most.annualSalary).toBe(5_200_000_000);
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
