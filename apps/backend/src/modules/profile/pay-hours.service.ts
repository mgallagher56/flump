import type { CreatePayHoursRequest, PayHoursListResponse } from "@flump/api-contract";
import { Injectable } from "@nestjs/common";
import { DataSource } from "typeorm";
import { UserProfile } from "../../entities/user-profile.entity";
import { createPayHoursIn, deletePayHoursIn, listIn } from "./pay-hours-writes";

/**
 * The hours log for hourly pay. Each add or remove runs in one transaction with the profile row
 * locked, works the average out again from the newest stretches (finance-engine
 * `averageLoggedHoursAWeek`) and, for hourly pay, saves the salary it sets, so every page keeps
 * reading the one salary figure. Two adds at once queue on the profile lock, so the overlap check
 * sees the other's row. The rules and writes live in pay-hours-writes.ts, which a change-set
 * commit calls too.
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
    return this.dataSource.transaction(async (em) => {
      await createPayHoursIn(em, userId, body, now);
      return listAfterWrite(em, userId);
    });
  }

  async remove(userId: string, id: string): Promise<PayHoursListResponse> {
    return this.dataSource.transaction(async (em) => {
      await deletePayHoursIn(em, userId, id);
      return listAfterWrite(em, userId);
    });
  }
}

/** The list as the write left it, with the average it saved. */
async function listAfterWrite(
  em: Parameters<typeof listIn>[0],
  userId: string,
): Promise<PayHoursListResponse> {
  const profile = await em.getRepository(UserProfile).findOne({ where: { userId } });
  return listIn(em, userId, profile?.loggedHoursAWeek ?? null);
}
