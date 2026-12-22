import {
  issuesFromZodError,
  ReadReceiptQuery,
  ReceiptReadingConsentRequest,
} from "@flump/api-contract";
import type {
  ReadReceiptResponse,
  ReceiptReadingStatusResponse,
  ReceiptUnreadReason,
} from "@flump/api-contract";
import { getUkCalendarDate } from "@flump/finance-engine";
import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
} from "@nestjs/common";
import type { z } from "zod";
import { londonDayStart } from "../../billing/plan-windows";
import { receiptReadingDailySpendCapMicroUsd } from "../../config/receipt-reading.config";
import { featureDisabledException } from "../../features/feature-gate.interceptor";
import { FeatureStatesService } from "../../features/feature-states.service";
import { receiptBytes, validateReceiptUpload } from "../../security/receipt-validation";
import { receiptReadingOf } from "./receipt-read";
import {
  RECEIPT_READ_SOURCE,
  ReceiptReadNotBilledError,
  receiptReadMaxCostMicroUsd,
} from "./receipt-read.client";
import type { ReceiptModel, ReceiptReadSource } from "./receipt-read.client";
import { RECEIPT_READ_STORAGE } from "./receipt-read.store";
import type { ReceiptReadStorage } from "./receipt-read.store";

/**
 * The model that reads people's receipts. Chosen by the accuracy trial of 22 Dec 2026 (40 made-up
 * receipts): it passed every limit at about a twentieth of the other model's cost.
 */
const RECEIPT_READING_MODEL: ReceiptModel = "claude-haiku-5-5";

/** Receipts one person may have read in a London day, whatever the outcome. */
export const RECEIPT_READS_A_DAY = 40;

/** Receipts one person may have being read at once. */
const RECEIPT_READS_AT_ONCE = 3;

const consentRequiredException = () =>
  new ForbiddenException({
    code: "receipt_reading_consent_required",
    message: "Turn on receipt reading first.",
  });

const unread = (reason: ReceiptUnreadReason): ReadReceiptResponse => ({
  status: "unread",
  reason,
});

/** The 400 the contract interceptor gives, also given here so it holds with enforcement off. */
function parseOrThrow<S extends z.ZodType>(
  schema: S,
  value: unknown,
  where: "body" | "query",
): z.output<S> {
  const result = schema.safeParse(value);
  if (result.success) {
    return result.data;
  }
  throw new BadRequestException({
    code: "validation_failed",
    message: "Request failed validation",
    issues: issuesFromZodError(result.error).map((issue) => ({
      ...issue,
      path: `${where}.${issue.path}`,
    })),
  });
}

const errorName = (error: unknown) => (error instanceof Error ? error.name : "error");

/**
 * Reads one receipt into an expense draft. The file is held in memory for the read only: it is not
 * stored, and neither is what was read. Saving the expense, and attaching the file to it, are the
 * person's own steps on the routes that already do them.
 */
@Injectable()
export class ReceiptReadService {
  private readonly logger = new Logger(ReceiptReadService.name);

  constructor(
    @Inject(RECEIPT_READ_STORAGE) private readonly store: ReceiptReadStorage,
    @Inject(RECEIPT_READ_SOURCE) private readonly readers: ReceiptReadSource,
    @Inject(FeatureStatesService)
    private readonly features: Pick<FeatureStatesService, "isEnabled">,
  ) {}

  async status(userId: string): Promise<ReceiptReadingStatusResponse> {
    const [enabled, optedIn] = await Promise.all([this.isOn(userId), this.store.isOptedIn(userId)]);
    return { enabled, optedIn };
  }

  /** Turning on needs the area on; turning off always works. */
  async setConsent(userId: string, body: unknown): Promise<ReceiptReadingStatusResponse> {
    const { enabled } = parseOrThrow(ReceiptReadingConsentRequest, body, "body");
    if (enabled && !(await this.isOn(userId))) {
      throw featureDisabledException();
    }
    await this.store.setOptedIn(userId, enabled);
    return this.status(userId);
  }

  async read(
    userId: string,
    upload: { query: unknown; body: unknown; contentType: string | undefined },
    now: Date = new Date(),
  ): Promise<ReadReceiptResponse> {
    const { source } = parseOrThrow(ReadReceiptQuery, upload.query, "query");
    if (!(await this.isOn(userId))) {
      throw featureDisabledException();
    }
    if (!(await this.store.isOptedIn(userId))) {
      throw consentRequiredException();
    }
    const bytes = receiptBytes(upload.body);
    const mimeType = validateReceiptUpload(bytes, upload.contentType);

    const reader = this.readers.current();
    if (!reader) {
      // The key was removed since the switch was checked.
      return unread("error");
    }
    const holdMicroUsd = receiptReadMaxCostMicroUsd(RECEIPT_READING_MODEL);
    const reservation = await this.store.reserve(userId, londonDayStart(now), {
      daily: RECEIPT_READS_A_DAY,
      atOnce: RECEIPT_READS_AT_ONCE,
      spendMicroUsd: receiptReadingDailySpendCapMicroUsd(process.env),
      holdMicroUsd,
    });
    if (reservation.kind !== "reserved") {
      return unread(reservation.kind === "daily_limit" ? "limit" : "busy");
    }

    try {
      const call = await reader.read(RECEIPT_READING_MODEL, { bytes, mimeType, source }, () =>
        this.store.isOptedIn(userId),
      );
      const result =
        call.outcome === "answered"
          ? receiptReadingOf(call.answer, source, getUkCalendarDate(now))
          : null;
      if (result === null) {
        await this.settle(reservation.id, "failed", call.costMicroUsd);
        // A code only: never what the receipt says.
        this.logger.log(`receipt not read: ${call.outcome}`);
        return unread(call.outcome === "too_long" ? "too_long" : "error");
      }
      await this.settle(
        reservation.id,
        result === "not_receipt" ? "not_receipt" : "read",
        call.costMicroUsd,
      );
      return result === "not_receipt"
        ? { status: "not_receipt" }
        : { status: "read", reading: result };
    } catch (error) {
      // A failure that may have been billed keeps its hold.
      const notBilled = error instanceof ReceiptReadNotBilledError ? error : null;
      await this.settle(reservation.id, "failed", notBilled ? 0 : holdMicroUsd);
      this.logger.warn(`receipt not read: ${errorName(error)}`);
      return unread(notBilled?.reason ?? "error");
    }
  }

  /** Receipt reading serves the expense forms, so it is on only while Self Assessment is too. */
  private async isOn(userId: string): Promise<boolean> {
    const [reading, records] = await Promise.all([
      this.features.isEnabled("receiptReading", userId),
      this.features.isEnabled("selfAssessment", userId),
    ]);
    return reading && records;
  }

  /**
   * Writes how a read ended. A failure here loses no answer: the row stays `pending` at its hold
   * until the retention run settles it.
   */
  private async settle(
    id: string,
    outcome: "read" | "not_receipt" | "failed",
    costMicroUsd: number,
  ): Promise<void> {
    await this.store.finish(id, outcome, costMicroUsd).catch((error: unknown) => {
      this.logger.warn(`receipt read left pending: ${errorName(error)}`);
    });
  }
}
