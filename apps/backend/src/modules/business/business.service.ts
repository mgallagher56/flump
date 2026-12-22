import { BUSINESS_COSTS_MAX } from "@flump/api-contract";
import type {
  BusinessCostDto,
  BusinessCostRemovedResponse,
  BusinessCostResponse,
  BusinessDto,
  BusinessOverviewResponse,
  BusinessResponse,
  SaveBusinessCostRequest,
  SaveBusinessRequest,
} from "@flump/api-contract";
import { convertCost } from "@flump/finance-engine/split-costs";
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { DataSource } from "typeorm";
import type { EntityManager } from "typeorm";
import { personCurrency } from "../../common/person-currency";
import { assertVersion, preconditionFailed, versionAfter } from "../../contract/etag";
import { BusinessCost } from "../../entities/business-cost.entity";
import { Business } from "../../entities/business.entity";
import { UserProfile } from "../../entities/user-profile.entity";

const notFound = (what: string) =>
  new NotFoundException({ code: "not_found", message: `${what} not found.` });
const badRequest = (message: string) => new BadRequestException({ code: "bad_request", message });
const conflict = (message: string) => new ConflictException({ code: "conflict", message });

const businessDto = (row: Business): BusinessDto => ({
  id: row.id,
  name: row.name,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
});

const costDto = (row: BusinessCost): BusinessCostDto => ({
  id: row.id,
  name: row.name,
  paidTo: row.paidTo,
  amount: row.amount,
  original:
    row.originalAmount !== null && row.originalCurrency !== null
      ? { amount: row.originalAmount, currency: row.originalCurrency, rate: row.rate }
      : null,
  frequency: row.frequency,
  status: row.status,
  dueDate: row.dueDate,
  sharePercent: row.sharePercent,
  notes: row.notes,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
});

/** The columns a request fills in, once its price in another currency has been checked. */
async function costFields(em: EntityManager, userId: string, body: SaveBusinessCostRequest) {
  const { original, ...typed } = body;
  if (original) {
    if (original.currency === (await personCurrency(em.getRepository(UserProfile), userId))) {
      throw badRequest("The other currency is the same as yours.");
    }
    if (original.rate !== null && convertCost(original.amount, original.rate) !== body.amount) {
      throw badRequest("The amount does not match the exchange rate.");
    }
  }
  return {
    ...typed,
    originalAmount: original?.amount ?? null,
    originalCurrency: original?.currency ?? null,
    rate: original?.rate ?? null,
  };
}

/**
 * What a person's company pays for (owner, 22 Dec 2026). Kept apart from their own money: no other
 * module reads these rows, and this one reads nothing of theirs but their currency.
 *
 * Every query carries the caller's user id, so somebody else's cost answers as one that does not
 * exist.
 */
@Injectable()
export class BusinessService {
  constructor(private readonly dataSource: DataSource) {}

  /** The business first, so a reset landing between the two reads never leaves costs with none. */
  async get(userId: string): Promise<BusinessOverviewResponse> {
    const business = await this.dataSource.getRepository(Business).findOne({ where: { userId } });
    if (!business) {
      return { business: null, costs: [] };
    }
    const costs = await this.dataSource
      .getRepository(BusinessCost)
      .find({ where: { userId }, order: { createdAt: "ASC", id: "ASC" } });
    return { business: businessDto(business), costs: costs.map(costDto) };
  }

  /** Names the business the first time, and renames it after that. */
  save(
    userId: string,
    { name }: SaveBusinessRequest,
    expected: Date | undefined,
  ): Promise<BusinessResponse> {
    return this.dataSource.transaction(async (em) => {
      const repo = em.getRepository(Business);
      if (!expected) {
        // Two first saves at once: the second finds the first one's row and renames it.
        await repo.createQueryBuilder().insert().values({ userId, name }).orIgnore().execute();
      }
      const row = await lockBusiness(em, userId);
      if (!row) {
        throw preconditionFailed();
      }
      assertVersion(row.updatedAt, expected);
      if (row.name !== name) {
        row.name = name;
        row.updatedAt = versionAfter(row.updatedAt);
        await repo.save(row);
      }
      return { business: businessDto(row) };
    });
  }

  addCost(userId: string, body: SaveBusinessCostRequest): Promise<BusinessCostResponse> {
    return this.dataSource.transaction(async (em) => {
      // Locked, so two adds at once cannot both take the last place.
      const business = await lockBusiness(em, userId);
      if (!business) {
        throw notFound("Business");
      }
      const repo = em.getRepository(BusinessCost);
      if ((await repo.count({ where: { userId } })) >= BUSINESS_COSTS_MAX) {
        throw conflict(`You can have up to ${BUSINESS_COSTS_MAX} costs.`);
      }
      const fields = await costFields(em, userId, body);
      const { id } = await repo.save(repo.create({ ...fields, userId, businessId: business.id }));
      return { cost: costDto(await repo.findOneByOrFail({ id, userId })) };
    });
  }

  updateCost(
    userId: string,
    id: string,
    body: SaveBusinessCostRequest,
    expected: Date | undefined,
  ): Promise<BusinessCostResponse> {
    return this.dataSource.transaction(async (em) => {
      const repo = em.getRepository(BusinessCost);
      const row = await repo.findOne({
        where: { id, userId },
        lock: { mode: "pessimistic_write" },
      });
      if (!row) {
        throw notFound("Cost");
      }
      assertVersion(row.updatedAt, expected);
      Object.assign(row, await costFields(em, userId, body), {
        updatedAt: versionAfter(row.updatedAt),
      });
      await repo.save(row);
      return { cost: costDto(row) };
    });
  }

  async deleteCost(userId: string, id: string): Promise<BusinessCostRemovedResponse> {
    const { affected } = await this.dataSource.getRepository(BusinessCost).delete({ id, userId });
    if (!affected) {
      throw notFound("Cost");
    }
    return { id };
  }
}

const lockBusiness = (em: EntityManager, userId: string): Promise<Business | null> =>
  em.getRepository(Business).findOne({ where: { userId }, lock: { mode: "pessimistic_write" } });
