import type {
  StartWorkTimerRequest,
  StopWorkTimerRequest,
  StopWorkTimerResponse,
  WorkTimerDto,
  WorkTimerResponse,
} from "@flump/api-contract";
import { getUkCalendarDate } from "@flump/finance-engine";
import {
  addWorkLogHours,
  WORK_TIMER_CLOCK_SKEW_MS,
  WORK_TIMER_MAX_BACKDATE_MS,
  workTimerHours,
} from "@flump/finance-engine/invoicing";
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { DataSource } from "typeorm";
import type { EntityManager } from "typeorm";
import { isUniqueViolation } from "../../changes/dry-run";
import { WorkLogEntry } from "../../entities/work-log-entry.entity";
import { WorkTimer } from "../../entities/work-timer.entity";
import { toWorkLogEntryDto } from "./invoicing.service";
import { createWorkLogIn, isWorkLogLocked, updateWorkLogIn } from "./work-log-writes";

const noTimerRunning = () =>
  new NotFoundException({ code: "not_found", message: "No timer is running." });

const timerAlreadyRunning = () =>
  new ConflictException({
    code: "conflict",
    message: "A timer is already running. Stop it before starting another.",
  });

const badRequest = (message: string) => new BadRequestException({ code: "validation", message });

/** The most hours one entry can hold (the contract's HoursWorked limit). */
const MAX_ENTRY_HOURS = 10_000;

/**
 * A time from the body, refused when it is not a date. The contract refuses those first; this
 * holds when contract checks are not enforcing (shadow mode), as the tax writes do.
 */
function bodyTime(value: string, label: string): Date {
  const time = new Date(value);
  if (Number.isNaN(time.getTime())) {
    throw badRequest(`The ${label} time is not a date.`);
  }
  return time;
}

/** When the timer started: minutes back from the server's clock, a recorded time, or now. */
function startTimeFrom(body: StartWorkTimerRequest, now: Date): Date {
  if (body.startedMinutesAgo !== undefined) {
    const minutes = body.startedMinutesAgo;
    if (!Number.isInteger(minutes) || minutes < 0) {
      throw badRequest("Minutes ago must be a whole number of minutes.");
    }
    return new Date(now.getTime() - minutes * 60_000);
  }
  return body.startedAt === undefined ? now : bodyTime(body.startedAt, "start");
}

function toWorkTimerDto(row: WorkTimer): WorkTimerDto {
  return {
    id: row.id,
    startedAt: row.startedAt.toISOString(),
    description: row.description,
    clientName: row.clientName ?? null,
    hourlyRate: Number(row.hourlyRate),
    workLogEntryId: row.workLogEntryId ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/**
 * The work timer (owner, 21 Dec 2026): one running timer per person, held here so it keeps
 * running when the app closes and shows on every device. Stopping it saves the time to the work
 * log in one transaction with the timer row locked, so two stops at once save the time once (the
 * second finds no timer and answers 404).
 */
@Injectable()
export class WorkTimerService {
  constructor(private readonly dataSource: DataSource) {}

  async get(userId: string): Promise<WorkTimerResponse> {
    const row = await this.dataSource.getRepository(WorkTimer).findOne({ where: { userId } });
    return { timer: row ? toWorkTimerDto(row) : null };
  }

  async start(
    userId: string,
    body: StartWorkTimerRequest,
    now: Date = new Date(),
  ): Promise<WorkTimerResponse> {
    const startedAt = startTimeFrom(body, now);
    if (startedAt.getTime() > now.getTime() + WORK_TIMER_CLOCK_SKEW_MS) {
      throw badRequest("The start time cannot be in the future.");
    }
    if (startedAt.getTime() < now.getTime() - WORK_TIMER_MAX_BACKDATE_MS) {
      throw badRequest("The start time can be at most 24 hours ago.");
    }
    try {
      return await this.dataSource.transaction(async (em) => {
        if (await em.getRepository(WorkTimer).exists({ where: { userId } })) {
          throw timerAlreadyRunning();
        }
        const task = await taskFor(em, userId, body);
        const repo = em.getRepository(WorkTimer);
        const row = await repo.save(
          repo.create({ userId, startedAt: clampToNow(startedAt, now), ...task }),
        );
        return { timer: toWorkTimerDto(row) };
      });
    } catch (error) {
      // Two starts at once: the unique index on user_id lets one in.
      if (isUniqueViolation(error)) {
        throw timerAlreadyRunning();
      }
      throw error;
    }
  }

  /**
   * Stops the timer the caller named and saves its time. Locks are taken in the same order as
   * deleting a work log entry (the entry, then the timer row its foreign key clears), so a stop
   * and a delete of the chosen entry at once wait for each other instead of deadlocking.
   */
  async stop(
    userId: string,
    body: StopWorkTimerRequest,
    now: Date = new Date(),
  ): Promise<StopWorkTimerResponse> {
    const stoppedAt = body.stoppedAt === undefined ? now : bodyTime(body.stoppedAt, "stop");
    if (stoppedAt.getTime() > now.getTime() + WORK_TIMER_CLOCK_SKEW_MS) {
      throw badRequest("The stop time cannot be in the future.");
    }
    return this.dataSource.transaction(async (em) => {
      const seen = await em.getRepository(WorkTimer).findOne({ where: { id: body.id, userId } });
      if (!seen) {
        throw noTimerRunning();
      }
      // The entry first (locked), then the timer, read again under its lock: a delete of the
      // entry that won the race has cleared the link by now.
      const chosen = await openEntry(em, userId, seen.workLogEntryId);
      const timer = await em.getRepository(WorkTimer).findOne({
        where: { id: body.id, userId },
        lock: { mode: "pessimistic_write" },
      });
      if (!timer) {
        throw noTimerRunning();
      }
      if (stoppedAt.getTime() < timer.startedAt.getTime()) {
        throw badRequest("The stop time cannot be before the timer started.");
      }
      const hoursAdded = workTimerHours(
        timer.startedAt.getTime(),
        Math.min(stoppedAt.getTime(), now.getTime()),
      );
      if (hoursAdded > MAX_ENTRY_HOURS) {
        throw new ConflictException({
          code: "conflict",
          message: "This timer has run too long to save. Discard it and log the time by hand.",
        });
      }
      const target =
        chosen !== null &&
        chosen.id === timer.workLogEntryId &&
        addWorkLogHours(Number(chosen.hoursWorked), hoursAdded) <= MAX_ENTRY_HOURS
          ? chosen
          : null;
      const entry = target
        ? await updateWorkLogIn(em, userId, target.id, {
            hoursWorked: addWorkLogHours(Number(target.hoursWorked), hoursAdded),
          })
        : await createWorkLogIn(em, userId, {
            date: getUkCalendarDate(timer.startedAt),
            description: timer.description,
            hoursWorked: hoursAdded,
            hourlyRate: Number(timer.hourlyRate),
            clientName: timer.clientName,
          });
      await em.getRepository(WorkTimer).delete({ id: timer.id, userId });
      return {
        entry: toWorkLogEntryDto(entry),
        hoursAdded,
        savedAs: target ? "added" : "created",
      };
    });
  }

  /** Discards the timer the caller named (404 when it is no longer running). */
  async discard(userId: string, id: string): Promise<{ id: string }> {
    return this.dataSource.transaction(async (em) => {
      const timer = await em.getRepository(WorkTimer).findOne({
        where: { id, userId },
        lock: { mode: "pessimistic_write" },
      });
      if (!timer) {
        throw noTimerRunning();
      }
      await em.getRepository(WorkTimer).delete({ id: timer.id, userId });
      return { id: timer.id };
    });
  }
}

/** A start a device's clock put slightly ahead of the server's runs from the server's now. */
function clampToNow(startedAt: Date, now: Date): Date {
  return startedAt.getTime() > now.getTime() ? now : startedAt;
}

/**
 * The task a new timer records: the body's own, or, started from an entry, that entry's
 * description, client and rate. The entry must be the caller's and not on an issued or paid
 * invoice, since its hours could not change.
 */
async function taskFor(
  em: EntityManager,
  userId: string,
  body: StartWorkTimerRequest,
): Promise<Pick<WorkTimer, "description" | "clientName" | "hourlyRate" | "workLogEntryId">> {
  if (body.workLogEntryId === undefined) {
    const description = body.description?.trim() ?? "";
    const rate = body.hourlyRate;
    // The contract requires both; checked again for when contract checks are not enforcing.
    if (description === "" || rate === undefined || !Number.isFinite(rate) || rate < 0) {
      throw badRequest("Send a description and an hourly rate, or a work log entry.");
    }
    return {
      description,
      clientName: body.clientName?.trim() || null,
      hourlyRate: rate,
      workLogEntryId: null,
    };
  }
  // Shared lock, taken before the timer row as stop and an entry delete do: a delete of this entry
  // at the same time waits, or wins first and this answers 404, never a foreign key failure.
  const entry = await em.getRepository(WorkLogEntry).findOne({
    where: { id: body.workLogEntryId, userId },
    lock: { mode: "pessimistic_read" },
  });
  if (!entry) {
    throw new NotFoundException({ code: "not_found", message: "Work log entry not found." });
  }
  if (await isWorkLogLocked(em, userId, entry)) {
    throw new ConflictException({
      code: "conflict",
      message: "This work log entry is attached to an invoice, so time cannot be added to it.",
    });
  }
  return {
    description: entry.description,
    clientName: entry.clientName,
    hourlyRate: Number(entry.hourlyRate),
    workLogEntryId: entry.id,
  };
}

/**
 * The entry a stop adds its time to, locked, or null for a new entry: none was chosen, it was
 * deleted since (the foreign key cleared the link) or it went onto an invoice since. Time is never
 * lost: it goes to a new entry with the timer's task instead.
 */
async function openEntry(
  em: EntityManager,
  userId: string,
  id: string | null,
): Promise<WorkLogEntry | null> {
  if (id === null) {
    return null;
  }
  const entry = await em.getRepository(WorkLogEntry).findOne({
    where: { id, userId },
    lock: { mode: "pessimistic_write" },
  });
  if (!entry || (await isWorkLogLocked(em, userId, entry))) {
    return null;
  }
  return entry;
}
