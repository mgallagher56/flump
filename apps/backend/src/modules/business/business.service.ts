import { BUSINESS_COSTS_MAX, BUSINESS_PAYMENTS_MAX } from "@flump/api-contract";
import type {
  BusinessCostDto,
  BusinessCostRemovedResponse,
  BusinessCostResponse,
  BusinessDto,
  BusinessOverviewResponse,
  BusinessPaymentDto,
  BusinessPaymentRemovedResponse,
  BusinessPaymentResponse,
  BusinessResponse,
  RepayBusinessPaymentsRequest,
  RepayBusinessPaymentsResponse,
  SaveBusinessCostRequest,
  SaveBusinessPaymentRequest,
  SaveBusinessRequest,
} from "@flump/api-contract";
import { businessPaymentTotals, isOwedBack } from "@flump/finance-engine/business-costs";
import { convertCost } from "@flump/finance-engine/split-costs";
import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { DataSource, In } from "typeorm";
import type { EntityManager } from "typeorm";
import { PlanService } from "../../billing/plan.service";
import { personCurrency } from "../../common/person-currency";
import { assertVersion, preconditionFailed, versionAfter } from "../../contract/etag";
import { BusinessCost } from "../../entities/business-cost.entity";
import { BusinessPayment } from "../../entities/business-payment.entity";
import { Business } from "../../entities/business.entity";
import { UserProfile } from "../../entities/user-profile.entity";
import { assertReceiptAllowance, lockReceiptUploads } from "../../receipts/receipt-allowance";
import { ReceiptCleanup } from "../../receipts/receipt-cleanup";
import { readStoredReceipt, storeReceipt } from "../../receipts/receipt-files";
import type { ReceiptFile, ReceiptUpload } from "../../receipts/receipt-files";
import { RECEIPT_OBJECT_STORE } from "../../receipts/receipt-object-store";
import type { ReceiptObjectStore } from "../../receipts/receipt-object-store";

const notFound = (what: string) =>
  new NotFoundException({ code: "not_found", message: `${what} not found.` });
const badRequest = (message: string) => new BadRequestException({ code: "bad_request", message });
const conflict = (message: string) => new ConflictException({ code: "conflict", message });
const owedChanged = () => conflict("What the business owes you has changed.");

const businessDto = (row: Business): BusinessDto => ({
  id: row.id,
  name: row.name,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
});

const originalDto = (row: BusinessCost | BusinessPayment): BusinessCostDto["original"] =>
  row.originalAmount !== null && row.originalCurrency !== null
    ? { amount: row.originalAmount, currency: row.originalCurrency, rate: row.rate }
    : null;

const costDto = (row: BusinessCost): BusinessCostDto => ({
  id: row.id,
  name: row.name,
  paidTo: row.paidTo,
  amount: row.amount,
  original: originalDto(row),
  frequency: row.frequency,
  status: row.status,
  dueDate: row.dueDate,
  sharePercent: row.sharePercent,
  notes: row.notes,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
});

/** A payment as the API sends it: never its receipt's key or size. */
const paymentDto = (row: BusinessPayment): BusinessPaymentDto => ({
  id: row.id,
  costId: row.costId,
  name: row.name,
  paidTo: row.paidTo,
  amount: row.amount,
  original: originalDto(row),
  paidOn: row.paidOn,
  paidBy: row.paidBy,
  sharePercent: row.sharePercent,
  repaidOn: row.repaidOn,
  notes: row.notes,
  receiptFilename: row.receiptFilename,
  receiptMimeType: row.receiptMimeType,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
});

/** The columns a request fills in, once its price in another currency has been checked. */
async function storedFields<Body extends SaveBusinessCostRequest | SaveBusinessPaymentRequest>(
  em: EntityManager,
  userId: string,
  body: Body,
) {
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

/** The columns of a payment, whose cost, if it names one, must be the same business's. */
async function paymentFields(
  em: EntityManager,
  userId: string,
  businessId: string,
  body: SaveBusinessPaymentRequest,
) {
  const { costId } = body;
  // Locked against a delete at the same moment, which would leave the payment naming no cost.
  if (
    costId !== null &&
    !(await em.getRepository(BusinessCost).findOne({
      where: { id: costId, businessId },
      lock: { mode: "pessimistic_read" },
    }))
  ) {
    throw notFound("Cost");
  }
  return storedFields(em, userId, body);
}

/**
 * What a person's company pays for, and what was paid (owner, 22 Dec 2026). Kept apart from their own money: no other
 * module reads these rows, and this one reads nothing of theirs but their currency.
 *
 * A cost or payment belongs to the business. Every method finds the caller's business first
 * (`businessOf`) and looks for the row in that business, so another business's cost answers as one
 * that does not exist.
 */
@Injectable()
export class BusinessService {
  constructor(
    private readonly dataSource: DataSource,
    @Inject(RECEIPT_OBJECT_STORE) private readonly receiptStore: ReceiptObjectStore,
    private readonly receiptCleanup: ReceiptCleanup,
    @Inject(PlanService) private readonly planService: Pick<PlanService, "assertWithinLimit">,
  ) {}

  /** The business first, so a reset landing between the reads never leaves rows with none. */
  async get(userId: string): Promise<BusinessOverviewResponse> {
    const business = await businessOf(this.dataSource.manager, userId);
    if (!business) {
      return { business: null, costs: [], payments: [] };
    }
    const costs = await this.dataSource
      .getRepository(BusinessCost)
      .find({ where: { businessId: business.id }, order: { createdAt: "ASC", id: "ASC" } });
    const payments = await this.dataSource.getRepository(BusinessPayment).find({
      where: { businessId: business.id },
      order: { paidOn: "DESC", createdAt: "DESC", id: "ASC" },
    });
    return {
      business: businessDto(business),
      costs: costs.map(costDto),
      payments: payments.map(paymentDto),
    };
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
      const businessId = (await lockBusiness(em, userId))?.id;
      if (!businessId) {
        throw notFound("Business");
      }
      const repo = em.getRepository(BusinessCost);
      if ((await repo.count({ where: { businessId } })) >= BUSINESS_COSTS_MAX) {
        throw conflict(`You can have up to ${BUSINESS_COSTS_MAX} costs.`);
      }
      const fields = await storedFields(em, userId, body);
      const { id } = await repo.save(repo.create({ ...fields, businessId }));
      return { cost: costDto(await repo.findOneByOrFail({ id })) };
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
      const businessId = await businessIdOf(em, userId, "Cost");
      const row = await repo.findOne({
        where: { id, businessId },
        lock: { mode: "pessimistic_write" },
      });
      if (!row) {
        throw notFound("Cost");
      }
      assertVersion(row.updatedAt, expected);
      Object.assign(row, await storedFields(em, userId, body), {
        updatedAt: versionAfter(row.updatedAt),
      });
      await repo.save(row);
      return { cost: costDto(row) };
    });
  }

  /** Its payments stay, for no cost: the foreign key clears `cost_id` on each. */
  deleteCost(userId: string, id: string): Promise<BusinessCostRemovedResponse> {
    return this.dataSource.transaction(async (em) => {
      const costs = em.getRepository(BusinessCost);
      const where = { id, businessId: await businessIdOf(em, userId, "Cost") };
      if (!(await costs.findOne({ where, lock: { mode: "pessimistic_write" } }))) {
        throw notFound("Cost");
      }
      // Locked in id order, as `repayPayments` locks them: the delete itself would write them in
      // any order, and the two could each hold a payment the other waits for.
      await em.getRepository(BusinessPayment).find({
        where: { costId: id },
        select: { id: true },
        order: { id: "ASC" },
        lock: { mode: "pessimistic_write" },
      });
      await costs.delete(where);
      return { id };
    });
  }

  addPayment(userId: string, body: SaveBusinessPaymentRequest): Promise<BusinessPaymentResponse> {
    return this.dataSource.transaction(async (em) => {
      // Locked, so two adds at once cannot both take the last place.
      const businessId = (await lockBusiness(em, userId))?.id;
      if (!businessId) {
        throw notFound("Business");
      }
      const repo = em.getRepository(BusinessPayment);
      if ((await repo.count({ where: { businessId } })) >= BUSINESS_PAYMENTS_MAX) {
        throw conflict(`You can have up to ${BUSINESS_PAYMENTS_MAX} payments.`);
      }
      const fields = await paymentFields(em, userId, businessId, body);
      const { id } = await repo.save(repo.create({ ...fields, businessId }));
      return { payment: paymentDto(await repo.findOneByOrFail({ id })) };
    });
  }

  updatePayment(
    userId: string,
    id: string,
    body: SaveBusinessPaymentRequest,
    expected: Date | undefined,
  ): Promise<BusinessPaymentResponse> {
    return this.dataSource.transaction(async (em) => {
      // The cost is locked before the payment, as deleting the cost locks them, so the two never
      // hold one each and wait on the other.
      const businessId = await businessIdOf(em, userId, "Payment");
      const fields = await paymentFields(em, userId, businessId, body);
      const row = await lockPayment(em, businessId, id);
      assertVersion(row.updatedAt, expected);
      Object.assign(row, fields, {
        updatedAt: versionAfter(row.updatedAt),
      });
      await em.getRepository(BusinessPayment).save(row);
      return { payment: paymentDto(row) };
    });
  }

  /** The trigger on business_payments queues the receipt's object in the same statement. */
  async deletePayment(userId: string, id: string): Promise<BusinessPaymentRemovedResponse> {
    const { manager } = this.dataSource;
    const businessId = await businessIdOf(manager, userId, "Payment");
    const { affected } = await manager.getRepository(BusinessPayment).delete({ id, businessId });
    if (!affected) {
      throw notFound("Payment");
    }
    this.receiptCleanup.kick();
    return { id };
  }

  /**
   * Marks payments the owner made as repaid, all of them or none: every one must still be owed, and
   * together they must come to the total the person was shown.
   */
  repayPayments(
    userId: string,
    { paymentIds, total, repaidOn }: RepayBusinessPaymentsRequest,
  ): Promise<RepayBusinessPaymentsResponse> {
    return this.dataSource.transaction(async (em) => {
      const repo = em.getRepository(BusinessPayment);
      // In id order, as `deleteCost` does, so two at once wait for each other rather than deadlock.
      const business = await businessOf(em, userId);
      if (!business) {
        throw owedChanged();
      }
      const rows = await repo.find({
        where: { id: In(paymentIds), businessId: business.id },
        order: { id: "ASC" },
        lock: { mode: "pessimistic_write" },
      });
      if (
        rows.length !== paymentIds.length ||
        !rows.every(isOwedBack) ||
        businessPaymentTotals(rows).owedBack !== total
      ) {
        throw owedChanged();
      }
      for (const row of rows) {
        row.repaidOn = repaidOn;
        row.updatedAt = versionAfter(row.updatedAt);
      }
      await repo.save(rows);
      return { payments: rows.map(paymentDto) };
    });
  }

  /** The receipt file of one of the business's payments. */
  async readReceipt(userId: string, id: string): Promise<ReceiptFile> {
    const { manager } = this.dataSource;
    const businessId = await businessIdOf(manager, userId, "Receipt");
    const row = await manager.getRepository(BusinessPayment).findOne({
      where: { id, businessId },
      select: { id: true, receiptFilename: true, receiptKey: true },
    });
    if (!row?.receiptKey) {
      throw notFound("Receipt");
    }
    return readStoredReceipt(this.receiptStore, row.receiptKey, row);
  }

  /**
   * Stores an uploaded receipt on a payment, in place of any it had. The payment, the allowance and
   * the plan limit are checked before any upload, and again as it is saved.
   */
  uploadReceipt(
    userId: string,
    id: string,
    upload: ReceiptUpload,
  ): Promise<BusinessPaymentResponse> {
    const { manager } = this.dataSource;
    const checkRoom = async (em: EntityManager, size: number) => {
      await assertReceiptAllowance(em, userId, id, size);
      await this.planService.assertWithinLimit(userId, "receipts_per_tax_year", {
        manager: em,
        receiptOn: id,
      });
    };
    return storeReceipt(
      { manager, store: this.receiptStore, cleanup: this.receiptCleanup },
      id,
      upload,
      {
        check: async (size) => {
          const businessId = await businessIdOf(manager, userId, "Payment");
          if (
            !(await manager.getRepository(BusinessPayment).exists({ where: { id, businessId } }))
          ) {
            throw notFound("Payment");
          }
          await checkRoom(manager, size);
        },
        save: async (em, receipt) => {
          await lockReceiptUploads(em, userId);
          const businessId = await businessIdOf(em, userId, "Payment");
          const row = await lockPayment(em, businessId, id);
          assertVersion(row.updatedAt, upload.expected);
          await checkRoom(em, receipt.size);
          const replaced = row.receiptFilename !== null;
          const saved = {
            receiptKey: receipt.key,
            receiptSize: receipt.size,
            receiptMimeType: receipt.mimeType,
            receiptFilename: receipt.filename,
            updatedAt: versionAfter(row.updatedAt),
          };
          await em
            .getRepository(BusinessPayment)
            .update(
              { id, businessId },
              replaced ? saved : { ...saved, receiptAttachedAt: new Date() },
            );
          return { row: { payment: paymentDto(Object.assign(row, saved)) }, replaced };
        },
      },
    );
  }

  /** Takes the receipt off a payment. The trigger queues its object for deletion. */
  async deleteReceipt(userId: string, id: string): Promise<BusinessPaymentResponse> {
    const response = await this.dataSource.transaction(async (em) => {
      const businessId = await businessIdOf(em, userId, "Payment");
      const row = await lockPayment(em, businessId, id);
      if (row.receiptFilename === null) {
        throw notFound("Receipt");
      }
      const cleared = {
        receiptKey: null,
        receiptSize: null,
        receiptMimeType: null,
        receiptFilename: null,
        receiptAttachedAt: null,
        updatedAt: versionAfter(row.updatedAt),
      };
      await em.getRepository(BusinessPayment).update({ id, businessId }, cleared);
      return { payment: paymentDto(Object.assign(row, cleared)) };
    });
    this.receiptCleanup.kick();
    return response;
  }
}

/** The business's payment, locked for the transaction, else a 404. */
async function lockPayment(
  em: EntityManager,
  businessId: string,
  id: string,
): Promise<BusinessPayment> {
  const row = await em.getRepository(BusinessPayment).findOne({
    where: { id, businessId },
    lock: { mode: "pessimistic_write" },
  });
  if (!row) {
    throw notFound("Payment");
  }
  return row;
}

/** The business a person may use. The one place that decides it: for now, the one they own. */
const businessOf = (
  em: EntityManager,
  userId: string,
  lock?: { mode: "pessimistic_write" },
): Promise<Business | null> => em.getRepository(Business).findOne({ where: { userId }, lock });

/** Its id, else a 404 for the thing asked for, which cannot exist without a business. */
async function businessIdOf(em: EntityManager, userId: string, what: string): Promise<string> {
  const business = await businessOf(em, userId);
  if (!business) {
    throw notFound(what);
  }
  return business.id;
}

/** The same business, locked for the transaction. */
const lockBusiness = (em: EntityManager, userId: string): Promise<Business | null> =>
  businessOf(em, userId, { mode: "pessimistic_write" });
