import { BadRequestException, ConflictException, NotFoundException } from "@nestjs/common";
import { DataSource } from "typeorm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { PayHoursEntry } from "../../entities/pay-hours-entry.entity";
import { UserProfile } from "../../entities/user-profile.entity";
import { deletePayHoursIn } from "./pay-hours-writes";
import { PayHoursService } from "./pay-hours.service";

/** An hourly profile: £15 an hour, 20 usual hours (£15,600 a year), with a typed take-home. */
function hourlyProfile(overrides: Partial<UserProfile> = {}): UserProfile {
  return Object.assign(new UserProfile(), {
    userId: "user-1",
    payBasis: "hourly",
    hourlyRate: 15,
    usualHoursAWeek: 20,
    loggedHoursAWeek: null,
    annualSalary: 15_600,
    monthlyTakeHome: 1100,
    ...overrides,
  });
}

function row(periodStart: string, periodEnd: string, hours: number): PayHoursEntry {
  return Object.assign(new PayHoursEntry(), {
    id: `id-${periodStart}`,
    userId: "user-1",
    periodStart,
    periodEnd,
    hours,
    createdAt: new Date("2026-12-18T00:00:00Z"),
    updatedAt: new Date("2026-12-18T00:00:00Z"),
  });
}

/** A data source whose one transaction runs on fake repositories over an in-memory log. */
function harness(profile: UserProfile | null, logged: Array<PayHoursEntry>, overlaps = false) {
  const rows = [...logged];
  // What each save wrote, field by field (a copy, as the row moves on after).
  const saved: Array<Pick<UserProfile, "loggedHoursAWeek" | "annualSalary" | "monthlyTakeHome">> =
    [];
  const profileRepo = {
    findOne: vi.fn().mockResolvedValue(profile),
    save: vi.fn(async (p: UserProfile) => {
      saved.push({
        loggedHoursAWeek: p.loggedHoursAWeek,
        annualSalary: p.annualSalary,
        monthlyTakeHome: p.monthlyTakeHome,
      });
      return p;
    }),
  };
  const hoursRepo = {
    exists: vi.fn().mockResolvedValue(overlaps),
    insert: vi.fn(async (r: Pick<PayHoursEntry, "periodStart" | "periodEnd" | "hours">) => {
      const added = row(r.periodStart, r.periodEnd, r.hours);
      rows.push(added);
      return { identifiers: [{ id: added.id }], generatedMaps: [{ id: added.id }] };
    }),
    findOne: vi.fn(
      async ({ where }: { where: { id: string; userId: string } }) =>
        rows.find((r) => r.id === where.id && r.userId === where.userId) ?? null,
    ),
    delete: vi.fn(async ({ id, userId }: { id: string; userId: string }) => {
      const at = rows.findIndex((r) => r.id === id && r.userId === userId);
      if (at < 0) {
        return { affected: 0 };
      }
      rows.splice(at, 1);
      return { affected: 1 };
    }),
    find: vi.fn(async () => [...rows].sort((a, b) => b.periodEnd.localeCompare(a.periodEnd))),
  };
  const em = {
    getRepository: (entity: unknown) => (entity === UserProfile ? profileRepo : hoursRepo),
  };
  // A data source never connected, whose one transaction runs on the fakes above.
  const dataSource = Object.assign(new DataSource({ type: "postgres" }), {
    transaction: vi.fn(<R>(work: (m: typeof em) => Promise<R>) => work(em)),
  });
  const service = new PayHoursService(dataSource);
  return { service, saved, profileRepo, hoursRepo, manager: Object.assign(dataSource.manager, em) };
}

describe("PayHoursService", () => {
  // Every stretch below has ended by then (UK time); create refuses one still to come.
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2027-01-31T12:00:00Z"));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("adds a week, saves the average and the salary it sets, and clears a typed take-home", async () => {
    const { service, saved, profileRepo } = harness(hourlyProfile(), [
      row("2026-12-07", "2026-12-13", 30),
    ]);
    const result = await service.create("user-1", {
      periodStart: "2026-12-14",
      periodEnd: "2026-12-20",
      hours: 40,
    });
    // 30 + 40 hours over 14 days x 7 = 35 hours a week; £15 x 35 x 52 = £27,300.
    expect(result.loggedHoursAWeek).toBe(35);
    expect(saved[0]?.loggedHoursAWeek).toBe(35);
    expect(saved[0]?.annualSalary).toBe(27_300);
    expect(saved[0]?.monthlyTakeHome).toBeNull();
    expect(result.entries).toHaveLength(2);
    expect(profileRepo.findOne).toHaveBeenCalledWith({
      where: { userId: "user-1" },
      lock: { mode: "pessimistic_write" },
    });
  });

  it("keeps the typed take-home outside the UK, where nothing is worked out from a salary", async () => {
    const { service, saved } = harness(hourlyProfile({ country: "IE" }), []);
    await service.create("user-1", {
      periodStart: "2026-12-14",
      periodEnd: "2026-12-20",
      hours: 40,
    });
    // £15 x 40 x 52 = £31,200.
    expect(saved[0]?.annualSalary).toBe(31_200);
    expect(saved[0]?.monthlyTakeHome).toBe(1100);
  });

  it("an undo outside the UK never brings back a take-home cleared since", async () => {
    // £15 x 20 usual hours x 52 = £15,600, the salary before the hours were added.
    const { manager, saved } = harness(
      hourlyProfile({ country: "IE", annualSalary: 31_200, monthlyTakeHome: null }),
      [row("2026-12-14", "2026-12-20", 40)],
    );
    const putBack = { annualSalary: 15_600, monthlyTakeHome: 1100 };
    await deletePayHoursIn(manager, "user-1", "id-2026-12-14", { putBack });
    expect(saved[0]?.annualSalary).toBe(15_600);
    expect(saved[0]?.monthlyTakeHome).toBeNull();
  });

  it("keeps a salary-basis salary and take-home, saving only the average", async () => {
    const { service, saved } = harness(
      hourlyProfile({ payBasis: "salary", annualSalary: 30_000 }),
      [],
    );
    await service.create("user-1", {
      periodStart: "2026-12-14",
      periodEnd: "2026-12-20",
      hours: 21,
    });
    // 21 hours over 7 days x 7 = 21.
    expect(saved[0]?.loggedHoursAWeek).toBe(21);
    expect(saved[0]?.annualSalary).toBe(30_000);
    expect(saved[0]?.monthlyTakeHome).toBe(1100);
  });

  it("leaves the take-home when the salary does not move", async () => {
    // 20 hours logged equals the 20 usual hours: £15,600 either way.
    const { service, saved } = harness(hourlyProfile({ loggedHoursAWeek: 20 }), []);
    await service.create("user-1", {
      periodStart: "2026-12-14",
      periodEnd: "2026-12-20",
      hours: 20,
    });
    expect(saved[0]?.annualSalary).toBe(15_600);
    expect(saved[0]?.monthlyTakeHome).toBe(1100);
  });

  it("refuses dates that overlap a logged stretch, writing nothing", async () => {
    const { service, hoursRepo, saved } = harness(hourlyProfile(), [], true);
    await expect(
      service.create("user-1", { periodStart: "2026-12-14", periodEnd: "2026-12-20", hours: 1 }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(hoursRepo.exists).toHaveBeenCalledWith({
      where: expect.objectContaining({ userId: "user-1" }),
    });
    expect(hoursRepo.insert).not.toHaveBeenCalled();
    expect(saved).toHaveLength(0);
  });

  it("refuses a log before there is a profile", async () => {
    const { service } = harness(null, []);
    await expect(
      service.create("user-1", { periodStart: "2026-12-14", periodEnd: "2026-12-20", hours: 1 }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it("removing the last stretch goes back to the usual hours", async () => {
    const { service, saved } = harness(
      hourlyProfile({ loggedHoursAWeek: 35, annualSalary: 27_300, monthlyTakeHome: null }),
      [row("2026-12-07", "2026-12-13", 35)],
    );
    const result = await service.remove("user-1", "id-2026-12-07");
    expect(result).toEqual({ entries: [], loggedHoursAWeek: null });
    // Usual 20 hours: £15 x 20 x 52 = £15,600.
    expect(saved[0]?.loggedHoursAWeek).toBeNull();
    expect(saved[0]?.annualSalary).toBe(15_600);
  });

  it("removing a stretch that is not the person's is a 404 and saves nothing", async () => {
    const theirs = Object.assign(row("2026-12-07", "2026-12-13", 35), { userId: "user-2" });
    const { service, saved, hoursRepo } = harness(hourlyProfile(), [theirs]);
    await expect(service.remove("user-1", theirs.id)).rejects.toBeInstanceOf(NotFoundException);
    // Looked up as the caller's own only, and never deleted.
    expect(hoursRepo.findOne).toHaveBeenCalledWith({ where: { id: theirs.id, userId: "user-1" } });
    expect(hoursRepo.delete).not.toHaveBeenCalled();
    expect(saved).toHaveLength(0);
  });

  it("refuses a stretch that ends after today in the UK, writing nothing", async () => {
    const { service, hoursRepo } = harness(hourlyProfile(), []);
    // 23:30 UTC on 31 January 2027 is still 31 January in London (GMT).
    const now = new Date("2027-01-31T23:30:00Z");
    await expect(
      service.create(
        "user-1",
        { periodStart: "2027-01-26", periodEnd: "2027-02-01", hours: 1 },
        now,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(hoursRepo.insert).not.toHaveBeenCalled();
    // A month that ends today is finished and is taken.
    await service.create(
      "user-1",
      { periodStart: "2027-01-01", periodEnd: "2027-01-31", hours: 80 },
      now,
    );
    expect(hoursRepo.insert).toHaveBeenCalledTimes(1);
  });
});
