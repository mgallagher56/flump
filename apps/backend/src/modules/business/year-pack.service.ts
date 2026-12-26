import type { BusinessYearPackQuery } from "@flump/api-contract";
import { businessYear } from "@flump/finance-engine/business-money";
import { Inject, Injectable, Logger } from "@nestjs/common";
import { Zip, ZipDeflate } from "fflate";
import { DataSource } from "typeorm";
import type { EntityManager } from "typeorm";
import { recordAuditEvent } from "../../audit/audit-events";
import { personCurrency } from "../../common/person-currency";
import { DownloadDeadlineError, withDeadline } from "../../common/stream-download";
import type { DownloadWriter } from "../../common/stream-download";
import { BusinessCost } from "../../entities/business-cost.entity";
import { BusinessMember } from "../../entities/business-member.entity";
import { BusinessMoneyIn } from "../../entities/business-money-in.entity";
import { BusinessPayment } from "../../entities/business-payment.entity";
import { UserProfile } from "../../entities/user-profile.entity";
import { RECEIPT_OBJECT_STORE } from "../../receipts/receipt-object-store";
import type { ReceiptObjectStore } from "../../receipts/receipt-object-store";
import { getReceiptObject } from "../../receipts/receipt-objects";
import { sniffReceiptMime } from "../../security/receipt-validation";
import { businessFor } from "./business-access";
import { packedReceiptName, yearPackSheets } from "./year-pack-files";
import type { YearPackRecords } from "./year-pack-files";

const YEAR_PACK_DEADLINE_MS = 10 * 60_000;

function zipTo(write: DownloadWriter<Uint8Array>, now: Date) {
  const ready: Array<Uint8Array> = [];
  const zip = new Zip((error, chunk) => {
    if (error) {
      throw error;
    }
    ready.push(chunk);
  });
  const send = async () => {
    for (const chunk of ready.splice(0)) {
      await write(chunk);
    }
  };
  return {
    async add(name: string, bytes: Uint8Array): Promise<void> {
      const file = new ZipDeflate(name, { level: 0 });
      file.mtime = now;
      zip.add(file);
      file.push(bytes, true);
      await send();
    },
    async end(): Promise<void> {
      zip.end();
      await send();
    },
  };
}

@Injectable()
export class YearPackService {
  private readonly logger = new Logger(YearPackService.name);

  constructor(
    private readonly dataSource: DataSource,
    @Inject(RECEIPT_OBJECT_STORE) private readonly receiptStore: ReceiptObjectStore,
  ) {}

  read(userId: string, period: BusinessYearPackQuery): Promise<YearPackRecords> {
    return this.dataSource.transaction(async (manager) => {
      await recordAuditEvent(manager, {
        userId,
        action: "user.exported",
        metadata: { dataSets: ["business-year-pack"] },
      });
      return this.recordsOf(manager, userId, period);
    });
  }

  private async recordsOf(
    manager: EntityManager,
    userId: string,
    period: BusinessYearPackQuery,
  ): Promise<YearPackRecords> {
    const { business } = await businessFor(manager, userId, "read", "Business", "pessimistic_read");
    const where = { businessId: business.id };
    const costs = await manager.getRepository(BusinessCost).find({ where });
    const payments = await manager
      .getRepository(BusinessPayment)
      .createQueryBuilder("payment")
      .addSelect("payment.receiptKey")
      .where(where)
      .orderBy({ "payment.paidOn": "ASC", "payment.createdAt": "ASC", "payment.id": "ASC" })
      .getMany();
    const moneyIn = await manager
      .getRepository(BusinessMoneyIn)
      .find({ where, order: { receivedOn: "ASC", createdAt: "ASC", id: "ASC" } });
    const people = await manager.getRepository(BusinessMember).find({ where });
    const currency = await personCurrency(manager.getRepository(UserProfile), business.userId);
    return {
      business: business.name,
      currency,
      period,
      year: businessYear({ payments, moneyIn }, period),
      costs: new Map(costs.map((cost) => [cost.id, cost.name])),
      ownerName: business.ownerName,
      people: new Map(people.map((person) => [person.id, person.name])),
    };
  }

  async write(
    records: YearPackRecords,
    rawWrite: DownloadWriter<Uint8Array>,
    now: Date = new Date(),
    deadlineMs: number = YEAR_PACK_DEADLINE_MS,
  ): Promise<void> {
    const deadline = Date.now() + deadlineMs;
    const zip = zipTo(withDeadline(rawWrite, deadlineMs), now);
    const receipts = new Map<string, string | null>();
    for (const [i, payment] of records.year.payments.entries()) {
      if (payment.receiptKey === null) {
        continue;
      }
      if (Date.now() > deadline) {
        throw new DownloadDeadlineError();
      }
      const bytes = await getReceiptObject(this.receiptStore, payment.receiptKey, payment.id);
      const type = bytes ? sniffReceiptMime(bytes) : null;
      if (!bytes || !type) {
        await this.assertStillThere(payment);
        this.logger.warn("year pack: a receipt object was missing or unreadable; named as such");
        receipts.set(payment.id, null);
        continue;
      }
      const name = packedReceiptName(i + 1, payment, type);
      await zip.add(name, bytes);
      receipts.set(payment.id, name);
    }
    for (const { name, text } of yearPackSheets(records, receipts)) {
      await zip.add(name, Buffer.from(text, "utf8"));
    }
    await zip.end();
  }

  private async assertStillThere({ id, receiptKey }: BusinessPayment): Promise<void> {
    const where = { id, receiptKey: receiptKey ?? undefined };
    if (!(await this.dataSource.getRepository(BusinessPayment).exists({ where }))) {
      throw new Error("a receipt changed while the year pack was being written");
    }
  }
}
