import type {
  BusinessCostDto,
  BusinessCostRemovedResponse,
  BusinessCostResponse,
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
import { Inject, Injectable } from "@nestjs/common";
import { DataSource, In } from "typeorm";
import type { EntityManager } from "typeorm";
import { PlanService } from "../../billing/plan.service";
import { assertVersion, preconditionFailed, versionAfter } from "../../contract/etag";
import { BusinessCost } from "../../entities/business-cost.entity";
import { BusinessDate } from "../../entities/business-date.entity";
import { BusinessMoneyIn } from "../../entities/business-money-in.entity";
import { BusinessPayment } from "../../entities/business-payment.entity";
import { Business } from "../../entities/business.entity";
import { assertReceiptAllowance, lockReceiptUploads } from "../../receipts/receipt-allowance";
import { ReceiptCleanup } from "../../receipts/receipt-cleanup";
import { readStoredReceipt, storeReceipt } from "../../receipts/receipt-files";
import type { ReceiptFile, ReceiptUpload } from "../../receipts/receipt-files";
import { RECEIPT_OBJECT_STORE } from "../../receipts/receipt-object-store";
import type { ReceiptObjectStore } from "../../receipts/receipt-object-store";
import {
  businessDto,
  businessIdOf,
  businessOf,
  conflict,
  lockBusiness,
  notFound,
} from "./business-access";
import { originalOf } from "./business-changes";
import { businessDateDto, businessMoneyInDto } from "./business-money.service";
import {
  createCostIn,
  createPaymentIn,
  deleteCostIn,
  deletePaymentIn,
  lockPayment,
  updateCostIn,
  updatePaymentIn,
} from "./business-writes";

const owedChanged = () => conflict("What the business owes you has changed.");

const costDto = (row: BusinessCost): BusinessCostDto => ({
  id: row.id,
  name: row.name,
  paidTo: row.paidTo,
  amount: row.amount,
  original: originalOf(row),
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
  original: originalOf(row),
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
      return { business: null, costs: [], payments: [], dates: [], moneyIn: [] };
    }
    const costs = await this.dataSource
      .getRepository(BusinessCost)
      .find({ where: { businessId: business.id }, order: { createdAt: "ASC", id: "ASC" } });
    const payments = await this.dataSource.getRepository(BusinessPayment).find({
      where: { businessId: business.id },
      order: { paidOn: "DESC", createdAt: "DESC", id: "ASC" },
    });
    const dates = await this.dataSource.getRepository(BusinessDate).find({
      where: { businessId: business.id },
      order: { dueOn: "ASC", createdAt: "ASC", id: "ASC" },
    });
    const moneyIn = await this.dataSource.getRepository(BusinessMoneyIn).find({
      where: { businessId: business.id },
      order: { receivedOn: "DESC", createdAt: "DESC", id: "ASC" },
    });
    return {
      business: businessDto(business),
      costs: costs.map(costDto),
      payments: payments.map(paymentDto),
      dates: dates.map(businessDateDto),
      moneyIn: moneyIn.map(businessMoneyInDto),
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
    return this.dataSource.transaction(async (em) => ({
      cost: costDto(await createCostIn(em, userId, body)),
    }));
  }

  updateCost(
    userId: string,
    id: string,
    body: SaveBusinessCostRequest,
    expected: Date | undefined,
  ): Promise<BusinessCostResponse> {
    return this.dataSource.transaction(async (em) => ({
      cost: costDto(await updateCostIn(em, userId, id, body, expected)),
    }));
  }

  /** Its payments stay, for no cost. */
  async deleteCost(userId: string, id: string): Promise<BusinessCostRemovedResponse> {
    await this.dataSource.transaction((em) => deleteCostIn(em, userId, id));
    return { id };
  }

  addPayment(userId: string, body: SaveBusinessPaymentRequest): Promise<BusinessPaymentResponse> {
    return this.dataSource.transaction(async (em) => ({
      payment: paymentDto(await createPaymentIn(em, userId, body)),
    }));
  }

  updatePayment(
    userId: string,
    id: string,
    body: SaveBusinessPaymentRequest,
    expected: Date | undefined,
  ): Promise<BusinessPaymentResponse> {
    return this.dataSource.transaction(async (em) => ({
      payment: paymentDto(await updatePaymentIn(em, userId, id, body, expected)),
    }));
  }

  async deletePayment(userId: string, id: string): Promise<BusinessPaymentRemovedResponse> {
    await this.dataSource.transaction((em) => deletePaymentIn(em, userId, id));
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
      const business = await lockBusiness(em, userId);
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
