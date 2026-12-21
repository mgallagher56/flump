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

const badTime = (message: string) => new BadRequestException({ code: "validation", message });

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
    const startedAt = body.startedAt === undefined ? now : new Date(body.startedAt);
    if (startedAt.getTime() > now.getTime() + WORK_TIMER_CLOCK_SKEW_MS) {
      throw badTime("The start time cannot be in the future.");
    }
    if (startedAt.getTime() < now.getTime() - WORK_TIMER_MAX_BACKDATE_MS) {
      throw badTime("The start time can be at most 24 hours ago.");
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

  async stop(
    userId: string,
    body: StopWorkTimerRequest,
    now: Date = new Date(),
  ): Promise<StopWorkTimerResponse> {
    return this.dataSource.transaction(async (em) => {
      const timer = await em.getRepository(WorkTimer).findOne({
        where: { userId },
        lock: { mode: "pessimistic_write" },
      });
      if (!timer) {
        throw noTimerRunning();
      }
      const stoppedAt = body.stoppedAt === undefined ? now : new Date(body.stoppedAt);
      if (stoppedAt.getTime() > now.getTime() + WORK_TIMER_CLOCK_SKEW_MS) {
        throw badTime("The stop time cannot be in the future.");
      }
      if (stoppedAt.getTime() < timer.startedAt.getTime()) {
        throw badTime("The stop time cannot be before the timer started.");
      }
      const hoursAdded = workTimerHours(
        timer.startedAt.getTime(),
        Math.min(stoppedAt.getTime(), now.getTime()),
      );
      const target = await openEntry(em, userId, timer.workLogEntryId);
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

  async discard(userId: string): Promise<{ id: string }> {
    return this.dataSource.transaction(async (em) => {
      const timer = await em.getRepository(WorkTimer).findOne({
        where: { userId },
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
    return {
      description: (body.description ?? "").trim(),
      clientName: body.clientName?.trim() || null,
      hourlyRate: body.hourlyRate ?? 0,
      workLogEntryId: null,
    };
  }
  const entry = await em
    .getRepository(WorkLogEntry)
    .findOne({ where: { id: body.workLogEntryId, userId } });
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
