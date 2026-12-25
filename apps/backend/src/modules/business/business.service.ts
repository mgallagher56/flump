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
import { personCurrency } from "../../common/person-currency";
import { assertVersion, preconditionFailed, versionAfter } from "../../contract/etag";
import { BusinessCost } from "../../entities/business-cost.entity";
import { BusinessDate } from "../../entities/business-date.entity";
import { BusinessMember } from "../../entities/business-member.entity";
import { BusinessMoneyIn } from "../../entities/business-money-in.entity";
import { BusinessPayment } from "../../entities/business-payment.entity";
import { Business } from "../../entities/business.entity";
import { UserProfile } from "../../entities/user-profile.entity";
import { assertReceiptAllowance, lockReceiptUploads } from "../../receipts/receipt-allowance";
import { ReceiptCleanup } from "../../receipts/receipt-cleanup";
import { readStoredReceipt, storeReceipt } from "../../receipts/receipt-files";
import type { ReceiptFile, ReceiptUpload } from "../../receipts/receipt-files";
import { RECEIPT_OBJECT_STORE } from "../../receipts/receipt-object-store";
import type { ReceiptObjectStore } from "../../receipts/receipt-object-store";
import {
  businessDto,
  businessFor,
  businessPlace,
  conflict,
  lockBusinessPlaces,
  notFound,
} from "./business-access";
import { originalOf } from "./business-changes";
import { businessDateDto, businessMoneyInDto } from "./business-money.service";
import { businessPersonDto } from "./business-people.service";
import {
  createCostIn,
  createPaymentIn,
  deleteCostIn,
  deletePaymentIn,
  lockPayment,
  updateCostIn,
  updatePaymentIn,
} from "./business-writes";

const owedChanged = () => conflict("What the business owes has changed.");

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
  paidByMemberId: row.paidByMemberId,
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
 * A cost or payment belongs to the business. Every method finds the caller's business and what their
 * role may do in it first (`businessFor`), and looks for the row in that business, so another business's cost answers as one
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
    const { manager } = this.dataSource;
    const place = await businessPlace(manager, userId);
    if (!place) {
      return {
        business: null,
        costs: [],
        payments: [],
        dates: [],
        moneyIn: [],
        people: [],
        access: null,
        currency: null,
      };
    }
    const { business, role, memberId } = place;
    const where = { businessId: business.id };
    const costs = await manager
      .getRepository(BusinessCost)
      .find({ where, order: { createdAt: "ASC", id: "ASC" } });
    const payments = await manager
      .getRepository(BusinessPayment)
      .find({ where, order: { paidOn: "DESC", createdAt: "DESC", id: "ASC" } });
    const dates = await manager
      .getRepository(BusinessDate)
      .find({ where, order: { dueOn: "ASC", createdAt: "ASC", id: "ASC" } });
    const moneyIn = await manager
      .getRepository(BusinessMoneyIn)
      .find({ where, order: { receivedOn: "DESC", createdAt: "DESC", id: "ASC" } });
    const people = await manager
      .getRepository(BusinessMember)
      .find({ where, order: { createdAt: "ASC", id: "ASC" } });
    return {
      business: businessDto(business),
      costs: costs.map(costDto),
      payments: payments.map(paymentDto),
      dates: dates.map(businessDateDto),
      moneyIn: moneyIn.map(businessMoneyInDto),
      people: people.map((person) => businessPersonDto(person, role)),
      access: { role, memberId },
      currency: await personCurrency(manager.getRepository(UserProfile), business.userId),
    };
  }

  /** Names the business the first time, and renames it after that. */
  save(
    userId: string,
    { name, ownerName }: SaveBusinessRequest,
    expected: Date | undefined,
  ): Promise<BusinessResponse> {
    return this.dataSource.transaction(async (em) => {
      const repo = em.getRepository(Business);
      // Two first saves at once: the second waits, finds the first one's business and renames it.
      await lockBusinessPlaces(em, [userId]);
      if (!(await businessPlace(em, userId))) {
        if (expected) {
          throw preconditionFailed();
        }
        await repo.save(repo.create({ userId, name, ownerName: ownerName ?? null }));
      }
      const { business: row, role } = await businessFor(
        em,
        userId,
        ownerName === undefined ? "rename" : "people",
        "Business",
        "pessimistic_write",
      );
      if (role !== "owner" && !expected) {
        throw preconditionFailed();
      }
      assertVersion(row.updatedAt, expected);
      const changed = { name, ownerName: ownerName === undefined ? row.ownerName : ownerName };
      if (row.name !== changed.name || row.ownerName !== changed.ownerName) {
        Object.assign(row, changed, { updatedAt: versionAfter(row.updatedAt) });
        await repo.save(row);
      }
      return { business: businessDto(row) };
    });
  }

  addCost(userId: string, body: SaveBusinessCostRequest): Promise<BusinessCostResponse> {
    return this.dataSource.transaction(async (em) => {
      const place = await businessFor(em, userId, "record", "Business", "pessimistic_write");
      return { cost: costDto(await createCostIn(em, place, body)) };
    });
  }

  updateCost(
    userId: string,
    id: string,
    body: SaveBusinessCostRequest,
    expected: Date | undefined,
  ): Promise<BusinessCostResponse> {
    return this.dataSource.transaction(async (em) => {
      const place = await businessFor(em, userId, "record", "Cost", "pessimistic_write");
      return { cost: costDto(await updateCostIn(em, place, id, body, expected)) };
    });
  }

  /** Its payments stay, for no cost. */
  async deleteCost(userId: string, id: string): Promise<BusinessCostRemovedResponse> {
    await this.dataSource.transaction(async (em) => {
      const place = await businessFor(em, userId, "record", "Cost", "pessimistic_write");
      await deleteCostIn(em, place, id);
    });
    return { id };
  }

  addPayment(userId: string, body: SaveBusinessPaymentRequest): Promise<BusinessPaymentResponse> {
    return this.dataSource.transaction(async (em) => {
      const place = await businessFor(em, userId, "record", "Business", "pessimistic_write");
      return { payment: paymentDto(await createPaymentIn(em, place, body)) };
    });
  }

  updatePayment(
    userId: string,
    id: string,
    body: SaveBusinessPaymentRequest,
    expected: Date | undefined,
  ): Promise<BusinessPaymentResponse> {
    return this.dataSource.transaction(async (em) => {
      const place = await businessFor(em, userId, "record", "Payment", "pessimistic_write");
      return { payment: paymentDto(await updatePaymentIn(em, place, id, body, expected)) };
    });
  }

  async deletePayment(userId: string, id: string): Promise<BusinessPaymentRemovedResponse> {
    await this.dataSource.transaction(async (em) => {
      const place = await businessFor(em, userId, "record", "Payment", "pessimistic_write");
      await deletePaymentIn(em, place, id);
    });
    this.receiptCleanup.kick();
    return { id };
  }

  /**
   * Marks payments that people made with their own money as repaid, all of them or none: every one must still be owed, and
   * together they must come to the total the person was shown.
   */
  repayPayments(
    userId: string,
    { paymentIds, total, repaidOn }: RepayBusinessPaymentsRequest,
  ): Promise<RepayBusinessPaymentsResponse> {
    return this.dataSource.transaction(async (em) => {
      const repo = em.getRepository(BusinessPayment);
      const place = await businessPlace(em, userId, "pessimistic_write");
      if (!place) {
        throw owedChanged();
      }
      const rows = await repo.find({
        where: { id: In(paymentIds), businessId: place.business.id },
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
    const { business } = await businessFor(manager, userId, "read", "Receipt");
    const row = await manager.getRepository(BusinessPayment).findOne({
      where: { id, businessId: business.id },
      select: { id: true, receiptFilename: true, receiptKey: true },
    });
    if (!row?.receiptKey) {
      throw notFound("Receipt");
    }
    return readStoredReceipt(this.receiptStore, row.receiptKey, row);
  }

  uploadReceipt(
    userId: string,
    id: string,
    upload: ReceiptUpload,
  ): Promise<BusinessPaymentResponse> {
    const { manager } = this.dataSource;
    const checkRoom = async (em: EntityManager, ownerId: string, size: number) => {
      await assertReceiptAllowance(em, ownerId, id, size);
      await this.planService.assertWithinLimit(ownerId, "receipts_per_tax_year", {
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
          const { business } = await manager.transaction((em) =>
            businessFor(em, userId, "record", "Payment"),
          );
          const where = { id, businessId: business.id };
          if (!(await manager.getRepository(BusinessPayment).exists({ where }))) {
            throw notFound("Payment");
          }
          await checkRoom(manager, business.userId, size);
        },
        save: async (em, receipt) => {
          const { business } = await businessFor(
            em,
            userId,
            "record",
            "Payment",
            "pessimistic_read",
          );
          await lockReceiptUploads(em, business.userId);
          const row = await lockPayment(em, business.id, id);
          assertVersion(row.updatedAt, upload.expected);
          await checkRoom(em, business.userId, receipt.size);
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
              { id, businessId: business.id },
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
      const { business } = await businessFor(em, userId, "record", "Payment");
      const row = await lockPayment(em, business.id, id);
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
      await em.getRepository(BusinessPayment).update({ id, businessId: business.id }, cleared);
      return { payment: paymentDto(Object.assign(row, cleared)) };
    });
    this.receiptCleanup.kick();
    return response;
  }
}
