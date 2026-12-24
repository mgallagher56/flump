import type {
  CreatePayHistoryRequest,
  PayHistoryListResponse,
  UpdatePayHistoryRequest,
} from "@flump/api-contract";
import { Injectable } from "@nestjs/common";
import { DataSource } from "typeorm";
import {
  createPayHistoryIn,
  deletePayHistoryIn,
  hasPayLineIn,
  listPayHistoryIn,
  updatePayHistoryIn,
} from "./pay-history-writes";

/**
 * What a person was paid over time. A profile save that changes their pay keeps the history itself
 * (pay-history-writes.ts `recordPayChangeIn`); here they read it, add pay from before Flump, and
 * put a row right. Every change answers with the whole history as it then stands.
 */
@Injectable()
export class PayHistoryService {
  constructor(private readonly dataSource: DataSource) {}

  async list(userId: string): Promise<PayHistoryListResponse> {
    return this.dataSource.transaction((em) => listPayHistoryIn(em, userId));
  }

  async hasLine(userId: string, profile: Parameters<typeof hasPayLineIn>[2]): Promise<boolean> {
    return hasPayLineIn(this.dataSource.manager, userId, profile);
  }

  async create(
    userId: string,
    body: CreatePayHistoryRequest,
    now: Date = new Date(),
  ): Promise<PayHistoryListResponse> {
    return this.dataSource.transaction(async (em) => {
      await createPayHistoryIn(em, userId, body, now);
      return listPayHistoryIn(em, userId);
    });
  }

  async update(
    userId: string,
    id: string,
    body: UpdatePayHistoryRequest,
    expected?: Date,
    now: Date = new Date(),
  ): Promise<PayHistoryListResponse> {
    return this.dataSource.transaction(async (em) => {
      await updatePayHistoryIn(em, userId, id, body, now, expected);
      return listPayHistoryIn(em, userId);
    });
  }

  async remove(userId: string, id: string): Promise<PayHistoryListResponse> {
    return this.dataSource.transaction(async (em) => {
      await deletePayHistoryIn(em, userId, id);
      return listPayHistoryIn(em, userId);
    });
  }
}
