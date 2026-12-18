import { PAY_HOURS_LIST_LIMIT } from "@flump/api-contract";
import type { CreatePayHoursRequest, PayHoursListResponse } from "@flump/api-contract";
import {
  averageLoggedHoursAWeek,
  getUkCalendarDate,
  HOURS_LOG_WINDOW_DAYS,
  salaryFromHourlyAnswers,
} from "@flump/finance-engine";
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { DataSource, LessThanOrEqual, MoreThanOrEqual } from "typeorm";
import type { EntityManager } from "typeorm";
import { PayHoursEntry } from "../../entities/pay-hours-entry.entity";
import { UserProfile } from "../../entities/user-profile.entity";

const profileNotFound = () =>
  new NotFoundException({
    code: "not_found",
    message: "Save how you are paid before logging hours.",
  });

const entryNotFound = () =>
  new NotFoundException({ code: "not_found", message: "Logged hours not found." });

const overlapConflict = () =>
  new ConflictException({
    code: "conflict",
    message: "These dates overlap hours you already logged.",
  });

const toDto = (row: PayHoursEntry) => ({
  id: row.id,
  periodStart: row.periodStart,
  periodEnd: row.periodEnd,
  hours: Number(row.hours),
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
});

/**
 * The hours log for hourly pay. Each add or remove runs in one transaction with the profile row
 * locked, works the average out again from the newest stretches (finance-engine
 * `averageLoggedHoursAWeek`) and, for hourly pay, saves the salary it sets, so every page keeps
 * reading the one salary figure. Two adds at once queue on the profile lock, so the overlap check
 * sees the other's row.
 */
@Injectable()
export class PayHoursService {
  constructor(private readonly dataSource: DataSource) {}

  async list(userId: string): Promise<PayHoursListResponse> {
    return this.dataSource.transaction(async (em) => {
      const profile = await em.getRepository(UserProfile).findOne({ where: { userId } });
      return listIn(em, userId, profile?.loggedHoursAWeek ?? null);
    });
  }

  async create(
    userId: string,
    body: CreatePayHoursRequest,
    now: Date = new Date(),
  ): Promise<PayHoursListResponse> {
    // Only hours already worked: a stretch still under way (this month on the 18th) or ahead
    // would be averaged over days not yet worked and pull the salary down.
    if (body.periodEnd > getUkCalendarDate(now)) {
      throw new BadRequestException("periodEnd must not be after today (UK)");
    }
    return this.dataSource.transaction(async (em) => {
      const profile = await lockProfile(em, userId);
      const repo = em.getRepository(PayHoursEntry);
      const overlapping = await repo.exists({
        where: {
          userId,
          periodStart: LessThanOrEqual(body.periodEnd),
          periodEnd: MoreThanOrEqual(body.periodStart),
        },
      });
      if (overlapping) {
        throw overlapConflict();
      }
      await repo.insert({
        userId,
        periodStart: body.periodStart,
        periodEnd: body.periodEnd,
        hours: body.hours,
      });
      return recomputeIn(em, profile);
    });
  }

  async remove(userId: string, id: string): Promise<PayHoursListResponse> {
    return this.dataSource.transaction(async (em) => {
      const profile = await lockProfile(em, userId);
      const result = await em.getRepository(PayHoursEntry).delete({ id, userId });
      if (!result.affected) {
        throw entryNotFound();
      }
      return recomputeIn(em, profile);
    });
  }
}

async function lockProfile(em: EntityManager, userId: string): Promise<UserProfile> {
  const profile = await em.getRepository(UserProfile).findOne({
    where: { userId },
    lock: { mode: "pessimistic_write" },
  });
  if (!profile) {
    throw profileNotFound();
  }
  return profile;
}

async function listIn(
  em: EntityManager,
  userId: string,
  loggedHoursAWeek: number | null,
): Promise<PayHoursListResponse> {
  const rows = await em.getRepository(PayHoursEntry).find({
    where: { userId },
    order: { periodStart: "DESC" },
    take: PAY_HOURS_LIST_LIMIT,
  });
  return {
    entries: rows.map(toDto),
    loggedHoursAWeek: loggedHoursAWeek === null ? null : Number(loggedHoursAWeek),
  };
}

/**
 * Works the logged average out again and saves it; for hourly pay also the salary it sets. A
 * salary that moves clears a typed take-home, as a saved salary always does (profile-writes).
 */
async function recomputeIn(em: EntityManager, profile: UserProfile): Promise<PayHoursListResponse> {
  // The window is at most HOURS_LOG_WINDOW_DAYS stretches of one day each, plus the one that
  // crosses the line, so this many newest rows always hold every stretch the average reads.
  const newest = await em.getRepository(PayHoursEntry).find({
    where: { userId: profile.userId },
    order: { periodEnd: "DESC" },
    take: HOURS_LOG_WINDOW_DAYS + 1,
  });
  const logged = averageLoggedHoursAWeek(
    newest.map((row) => ({
      periodStart: row.periodStart,
      periodEnd: row.periodEnd,
      hours: Number(row.hours),
    })),
  );
  profile.loggedHoursAWeek = logged;
  const salary = salaryFromHourlyAnswers({
    payBasis: profile.payBasis,
    hourlyRate: profile.hourlyRate === null ? null : Number(profile.hourlyRate),
    usualHoursAWeek: profile.usualHoursAWeek === null ? null : Number(profile.usualHoursAWeek),
    loggedHoursAWeek: logged,
  });
  if (
    salary !== null &&
    (profile.annualSalary === null || salary !== Number(profile.annualSalary))
  ) {
    profile.annualSalary = salary;
    profile.monthlyTakeHome = null;
  }
  await em.getRepository(UserProfile).save(profile);
  return listIn(em, profile.userId, logged);
}
