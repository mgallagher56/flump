import { BUSINESS_DATES_MAX, BUSINESS_MONEY_IN_MAX } from "@flump/api-contract";
import type {
  BusinessDateDto,
  BusinessDateRemovedResponse,
  BusinessDateResponse,
  BusinessMoneyInDto,
  BusinessMoneyInRemovedResponse,
  BusinessMoneyInResponse,
  BusinessResponse,
  SaveBusinessBalanceRequest,
  SaveBusinessDateRequest,
  SaveBusinessMoneyInRequest,
} from "@flump/api-contract";
import { Injectable } from "@nestjs/common";
import { DataSource } from "typeorm";
import { assertVersion, versionAfter } from "../../contract/etag";
import { BusinessDate } from "../../entities/business-date.entity";
import { BusinessMoneyIn } from "../../entities/business-money-in.entity";
import { Business } from "../../entities/business.entity";
import { businessDto, businessFor, conflict, notFound } from "./business-access";

export const businessDateDto = (row: BusinessDate): BusinessDateDto => ({
  id: row.id,
  name: row.name,
  dueOn: row.dueOn,
  repeats: row.repeats,
  doneOn: row.doneOn,
  notes: row.notes,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
});

export const businessMoneyInDto = (row: BusinessMoneyIn): BusinessMoneyInDto => ({
  id: row.id,
  name: row.name,
  amount: row.amount,
  receivedOn: row.receivedOn,
  kind: row.kind,
  notes: row.notes,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
});

/**
 * A business's deadlines, the money it received and its bank balance (owner, 25 Dec 2026), all as
 * typed. As in `BusinessService`, every method finds the caller's business first and looks for the
 * row in that business, and no other module reads these rows.
 */
@Injectable()
export class BusinessMoneyService {
  constructor(private readonly dataSource: DataSource) {}

  /** The balance is part of the business, so it shares the business's version with its name. */
  saveBalance(
    userId: string,
    { balance }: SaveBusinessBalanceRequest,
    expected: Date | undefined,
  ): Promise<BusinessResponse> {
    return this.dataSource.transaction(async (em) => {
      const { business: row } = await businessFor(
        em,
        userId,
        "record",
        "Business",
        "pessimistic_write",
      );
      assertVersion(row.updatedAt, expected);
      row.balanceAmount = balance?.amount ?? null;
      row.balanceDate = balance?.date ?? null;
      row.updatedAt = versionAfter(row.updatedAt);
      await em.getRepository(Business).save(row);
      return { business: businessDto(row) };
    });
  }

  addDate(userId: string, body: SaveBusinessDateRequest): Promise<BusinessDateResponse> {
    return this.dataSource.transaction(async (em) => {
      // Locked, so two adds at once cannot both take the last place.
      const { id: businessId } = (
        await businessFor(em, userId, "record", "Business", "pessimistic_write")
      ).business;
      const repo = em.getRepository(BusinessDate);
      if ((await repo.count({ where: { businessId } })) >= BUSINESS_DATES_MAX) {
        throw conflict(`You can have up to ${BUSINESS_DATES_MAX} dates.`);
      }
      const { id } = await repo.save(repo.create({ ...body, businessId }));
      return { date: businessDateDto(await repo.findOneByOrFail({ id })) };
    });
  }

  updateDate(
    userId: string,
    id: string,
    body: SaveBusinessDateRequest,
    expected: Date | undefined,
  ): Promise<BusinessDateResponse> {
    return this.dataSource.transaction(async (em) => {
      const repo = em.getRepository(BusinessDate);
      const row = await repo.findOne({
        where: { id, businessId: (await businessFor(em, userId, "record", "Date")).business.id },
        lock: { mode: "pessimistic_write" },
      });
      if (!row) {
        throw notFound("Date");
      }
      assertVersion(row.updatedAt, expected);
      Object.assign(row, body, { updatedAt: versionAfter(row.updatedAt) });
      await repo.save(row);
      return { date: businessDateDto(row) };
    });
  }

  deleteDate(userId: string, id: string): Promise<BusinessDateRemovedResponse> {
    return this.dataSource.transaction(async (em) => {
      const businessId = (await businessFor(em, userId, "record", "Date")).business.id;
      if (!(await em.getRepository(BusinessDate).delete({ id, businessId })).affected) {
        throw notFound("Date");
      }
      return { id };
    });
  }

  addMoneyIn(userId: string, body: SaveBusinessMoneyInRequest): Promise<BusinessMoneyInResponse> {
    return this.dataSource.transaction(async (em) => {
      const { id: businessId } = (
        await businessFor(em, userId, "record", "Business", "pessimistic_write")
      ).business;
      const repo = em.getRepository(BusinessMoneyIn);
      if ((await repo.count({ where: { businessId } })) >= BUSINESS_MONEY_IN_MAX) {
        throw conflict(`You can record money in up to ${BUSINESS_MONEY_IN_MAX} times.`);
      }
      const { id } = await repo.save(repo.create({ ...body, businessId }));
      return { moneyIn: businessMoneyInDto(await repo.findOneByOrFail({ id })) };
    });
  }

  updateMoneyIn(
    userId: string,
    id: string,
    body: SaveBusinessMoneyInRequest,
    expected: Date | undefined,
  ): Promise<BusinessMoneyInResponse> {
    return this.dataSource.transaction(async (em) => {
      const repo = em.getRepository(BusinessMoneyIn);
      const row = await repo.findOne({
        where: {
          id,
          businessId: (await businessFor(em, userId, "record", "Money in")).business.id,
        },
        lock: { mode: "pessimistic_write" },
      });
      if (!row) {
        throw notFound("Money in");
      }
      assertVersion(row.updatedAt, expected);
      Object.assign(row, body, { updatedAt: versionAfter(row.updatedAt) });
      await repo.save(row);
      return { moneyIn: businessMoneyInDto(row) };
    });
  }

  deleteMoneyIn(userId: string, id: string): Promise<BusinessMoneyInRemovedResponse> {
    return this.dataSource.transaction(async (em) => {
      const businessId = (await businessFor(em, userId, "record", "Money in")).business.id;
      if (!(await em.getRepository(BusinessMoneyIn).delete({ id, businessId })).affected) {
        throw notFound("Money in");
      }
      return { id };
    });
  }
}
