import {
  DeleteTaxRecordResponse,
  DRIVE_FILE_ID_PATTERN,
  RECEIPT_DRIVE_FILE_ID_HEADER,
  RECEIPT_ERROR_CODES,
  RECEIPT_FILENAME_HEADER,
  TaxRecordListResponse,
  TaxRecordResponse,
  UpdateAccountResponse,
  UpdateProfileResponse,
} from "@flump/api-contract";
import type { ErrorCode } from "@flump/api-contract";
import { RECEIPT } from "@flump/copy/selfAssessment";
import type { ActionFunctionArgs } from "react-router";
import { data } from "react-router";
import { isPlusRefusal } from "~/features/plus/plusPrompt";
import { isDriveReceiptsOn } from "~/features/tax/driveReceipts";
import { backendFetch } from "~/services/backend-client.server";
import { BackendError } from "~/services/backend-error";
import { ifMatchFromForm, PROFILE_VERSION_FIELD, versionEtag } from "~/services/conflict";
import { loadRootFeatures } from "~/services/root-features.server";
import { actionErrorResponse } from "~/services/route-error.server";
import { getAuthSession, requireAccessToken } from "~/utils/auth.server";
import { roundTo2dp } from "~/utils/roundTo2dp";
import { RATE_PERIODS_INTENT } from "./ratePeriodsIntent";

/*
 * The Self Assessment action, shared by the list page (`/app/self-assessment`) and each income
 * source's page (`/app/self-assessment/:source`), so a fetcher on either page posts to its own
 * route. Intents: update-profile, create-transaction, update-transaction, delete-transaction,
 * delete-tax-year, bulk-create-transactions and update-rate-periods (a mortgage's rate dates).
 */

/**
 * Mirrors the per-request cap on `POST /tax-records/bulk`: the backend `MAX_BULK_TAX_RECORDS` and
 * `BulkCreateTaxRecordsRequest` in packages/api-contract (a literal there, not exported).
 */
const BULK_TAX_RECORDS_CHUNK = 500;

const chunk = <T>(items: Array<T>, size: number): Array<Array<T>> => {
  const out: Array<Array<T>> = [];
  for (let i = 0; i < items.length; i += size) {
    out.push(items.slice(i, i + size));
  }
  return out;
};

/**
 * The account a record describes (slice 7): an id, or null when the posted field is empty. A form
 * that posts no field gives undefined, which the JSON body leaves out, so the saved link stays.
 */
const accountIdFrom = (formData: FormData): string | null | undefined => {
  const accountId = formData.get("accountId");
  if (accountId === null) {
    return undefined;
  }
  return typeof accountId === "string" && accountId !== "" ? accountId : null;
};

/** The receipt file a form sent (a multipart file part), or null when it sent none. */
const receiptFileFrom = (formData: FormData): File | null => {
  const file = formData.get("receiptFile");
  return file instanceof File && file.size > 0 ? file : null;
};

/** A posted Drive file id that is not of a Drive file id's shape, or sent while Drive is off. */
class RefusedDriveFileIdError extends Error {
  constructor() {
    super("receiptDriveFileId is refused");
    this.name = "RefusedDriveFileIdError";
  }
}

/**
 * The Google Drive file a new receipt was copied from (a form field beside the file part), or
 * null when the form sent none. A value not of a Drive file id's shape is refused (400) before
 * anything is saved, as the backend would refuse the header. So is any id while the
 * `driveReceipts` rollout flag is not known to be on for this person (flags unread count as off),
 * because the backend has no gate of its own for it. The flags are read only when an id is sent.
 */
const receiptDriveFileIdFrom = async (
  formData: FormData,
  accessToken: string,
  signal: AbortSignal,
): Promise<string | null> => {
  const id = formData.get("receiptDriveFileId");
  if (id === null || id === "") {
    return null;
  }
  if (typeof id !== "string" || !DRIVE_FILE_ID_PATTERN.test(id)) {
    throw new RefusedDriveFileIdError();
  }
  if (!isDriveReceiptsOn(await loadRootFeatures(accessToken, signal))) {
    throw new RefusedDriveFileIdError();
  }
  return id;
};

/** Why a receipt upload failed, for a record that did save. Never a code or a server message. */
const receiptUploadError = (error: unknown): string => {
  const code = error instanceof BackendError ? error.code : undefined;
  const tooLarge: ErrorCode = "payload_too_large";
  const unreadable: ErrorCode = "unsupported_media_type";
  if (code === RECEIPT_ERROR_CODES.tooLarge || code === tooLarge) {
    return RECEIPT.uploadTooLarge;
  }
  if (code === RECEIPT_ERROR_CODES.allowanceFull) {
    return RECEIPT.uploadAllowanceFull;
  }
  if (code === unreadable) {
    return RECEIPT.uploadUnreadable;
  }
  return RECEIPT.uploadFailed;
};

/**
 * The receipt upload's own headers: the file name, percent-encoded so any name fits in a header,
 * and the Drive file id for a file copied from Google Drive. A plain upload sends no id, which
 * clears any the record had.
 */
const receiptHeaders = (file: File, driveFileId: string | null) => {
  const named = { [RECEIPT_FILENAME_HEADER]: encodeURIComponent(file.name) };
  return driveFileId ? { ...named, [RECEIPT_DRIVE_FILE_ID_HEADER]: driveFileId } : named;
};

/** A receipt of up to 4 MB on a slow connection to the bucket takes longer than a JSON write. */
const RECEIPT_UPLOAD_TIMEOUT_MS = 30_000;

/**
 * Sends a receipt's bytes to the record's receipt route (`PUT /tax-records/:id/receipt`), for the
 * version of the record this action just saved (`If-Match`), so a change made elsewhere since is
 * never overwritten. The record is already saved, so a failure is a success for the record with a
 * `receiptError` and the saved id: the editor closes and says why the receipt alone did not save,
 * and a retry never adds the record twice or sends a stale version.
 */
const uploadReceipt = async (
  accessToken: string,
  saved: { id: string; updatedAt?: unknown },
  file: File,
  driveFileId: string | null,
) => {
  try {
    await backendFetch(`/tax-records/${encodeURIComponent(saved.id)}/receipt`, {
      schema: TaxRecordResponse,
      accessToken,
      method: "PUT",
      upload: {
        bytes: await file.arrayBuffer(),
        contentType: file.type,
        // Percent-encoded, so any file name fits in a header.
        headers: receiptHeaders(file, driveFileId),
      },
      ifMatch: versionEtag(saved.updatedAt),
      timeoutMs: RECEIPT_UPLOAD_TIMEOUT_MS,
    });
    return null;
  } catch (error) {
    // The free plan's receipts this tax year are used up (Flump Plus): the record is saved and
    // the page shows a note, not an error.
    if (isPlusRefusal(error)) {
      return data({ success: true as const, savedId: saved.id, plusPrompt: "receipts" as const });
    }
    return data({
      success: true as const,
      savedId: saved.id,
      receiptError: receiptUploadError(error),
    });
  }
};

export const taxAction = async (args: ActionFunctionArgs) => {
  const { accessToken } = await getAuthSession(args, { ensureSignedIn: true });
  const token = requireAccessToken({ accessToken });
  const formData = await args.request.formData();
  const intent = formData.get("intent");

  try {
    if (intent === "update-profile") {
      // The salary only: the share of a rental property comes from Accounts (owner decision 6).
      const annualSalary = formData.get("annualSalary");
      await backendFetch(`/user-profile`, {
        schema: UpdateProfileResponse,
        accessToken: token,
        method: "PATCH",
        ifMatch: ifMatchFromForm(formData, PROFILE_VERSION_FIELD),
        body: {
          annualSalary: annualSalary ? roundTo2dp(Number.parseFloat(String(annualSalary))) : null,
        },
      });
    } else if (intent === "create-transaction") {
      const name = formData.get("name");
      const source = formData.get("source");
      const type = formData.get("type");
      const category = formData.get("category");
      const amount = formData.get("amount");
      const date = formData.get("date");
      const frequency = formData.get("frequency");
      const endDate = formData.get("endDate") || null;
      const notes = formData.get("notes") || null;
      const receiptFile = receiptFileFrom(formData);
      const receiptDriveFileId = await receiptDriveFileIdFrom(formData, token, args.request.signal);
      const accountId = accountIdFrom(formData);

      const created = await backendFetch(`/tax-records`, {
        schema: TaxRecordResponse,
        accessToken: token,
        method: "POST",
        body: {
          name,
          source,
          type,
          category,
          amount: amount ? roundTo2dp(Number.parseFloat(String(amount))) : 0,
          date,
          frequency,
          endDate,
          notes,
          accountId,
        },
      });
      // The file goes as bytes to its own route once the record exists.
      const receiptFailed =
        receiptFile && (await uploadReceipt(token, created, receiptFile, receiptDriveFileId));
      if (receiptFailed) {
        return receiptFailed;
      }
    } else if (intent === "update-transaction") {
      const id = formData.get("id");
      const name = formData.get("name");
      const source = formData.get("source");
      const type = formData.get("type");
      const category = formData.get("category");
      const amount = formData.get("amount");
      const date = formData.get("date");
      const frequency = formData.get("frequency");
      const endDate = formData.get("endDate") || null;
      const notes = formData.get("notes") || null;
      const receiptFile = receiptFileFrom(formData);
      const receiptDriveFileId = await receiptDriveFileIdFrom(formData, token, args.request.signal);
      const receiptClear = formData.get("receiptClear") === "1";
      const accountId = accountIdFrom(formData);

      const changes = {
        name,
        source,
        type,
        category,
        amount: amount ? roundTo2dp(Number.parseFloat(String(amount))) : 0,
        date,
        frequency,
        endDate,
        notes,
        accountId,
      };
      // Omitting receiptData keeps the stored receipt (E20-N15); null clears it. A new receipt
      // replaces the stored one through the receipt route below, so it never clears first.
      const body = receiptClear && !receiptFile ? { ...changes, receiptData: null } : changes;
      const updated = await backendFetch(`/tax-records/${encodeURIComponent(String(id ?? ""))}`, {
        schema: TaxRecordResponse,
        accessToken: token,
        method: "PATCH",
        ifMatch: ifMatchFromForm(formData),
        body,
      });
      const receiptFailed =
        receiptFile && (await uploadReceipt(token, updated, receiptFile, receiptDriveFileId));
      if (receiptFailed) {
        return receiptFailed;
      }
    } else if (intent === "delete-transaction") {
      const id = formData.get("id");
      await backendFetch(`/tax-records/${encodeURIComponent(String(id ?? ""))}`, {
        schema: DeleteTaxRecordResponse,
        accessToken: token,
        method: "DELETE",
      });
    } else if (intent === "delete-tax-year") {
      const recordIdsJson = formData.get("recordIds");
      if (recordIdsJson) {
        const recordIds: unknown = JSON.parse(String(recordIdsJson));
        if (!Array.isArray(recordIds)) {
          throw new SyntaxError("recordIds must be an array");
        }
        await Promise.all(
          recordIds.map((id) =>
            backendFetch(`/tax-records/${encodeURIComponent(String(id ?? ""))}`, {
              schema: DeleteTaxRecordResponse,
              accessToken: token,
              method: "DELETE",
            }),
          ),
        );
      }
    } else if (intent === RATE_PERIODS_INTENT) {
      // A buy-to-let mortgage's rate dates: the whole list replaces the saved one. The backend
      // checks it by the contract's rule; the dialog checked the same rule before sending.
      const accountId = formData.get("accountId");
      let ratePeriods: unknown;
      try {
        ratePeriods = JSON.parse(String(formData.get("ratePeriods") ?? "[]"));
      } catch {
        return data(
          { success: false, error: "We could not read those rate dates. Nothing was saved." },
          { status: 400 },
        );
      }
      await backendFetch(`/accounts/${encodeURIComponent(String(accountId ?? ""))}`, {
        schema: UpdateAccountResponse,
        accessToken: token,
        method: "PATCH",
        ifMatch: ifMatchFromForm(formData),
        body: { ratePeriods },
      });
    } else if (intent === "bulk-create-transactions") {
      const recordsJson = formData.get("records");
      const capPreviousJson = formData.get("capPreviousRecordIds");

      const records: unknown = recordsJson ? JSON.parse(String(recordsJson)) : [];
      const capPreviousRecordIds: unknown = capPreviousJson
        ? JSON.parse(String(capPreviousJson))
        : [];
      if (!Array.isArray(records) || !Array.isArray(capPreviousRecordIds)) {
        throw new SyntaxError("records and capPreviousRecordIds must be arrays");
      }

      // Requests are sequential and at most BULK_TAX_RECORDS_CHUNK each. A batch that fits goes
      // as one request. Otherwise every record chunk is created first (empty cap list) and the
      // cap-only chunks follow, so a mid-copy failure never leaves previous records capped with
      // no successor.
      type BulkBody = { records: Array<unknown>; capPreviousRecordIds: Array<unknown> };
      const fits =
        records.length <= BULK_TAX_RECORDS_CHUNK &&
        capPreviousRecordIds.length <= BULK_TAX_RECORDS_CHUNK;
      const bodies: Array<BulkBody> = fits
        ? [{ records, capPreviousRecordIds }]
        : [
            ...chunk(records, BULK_TAX_RECORDS_CHUNK).map((r) => ({
              records: r,
              capPreviousRecordIds: [],
            })),
            ...chunk(capPreviousRecordIds, BULK_TAX_RECORDS_CHUNK).map((c) => ({
              records: [],
              capPreviousRecordIds: c,
            })),
          ];
      let created = 0;
      for (const body of bodies) {
        try {
          await backendFetch(`/tax-records/bulk`, {
            schema: TaxRecordListResponse,
            accessToken: token,
            method: "POST",
            body,
          });
        } catch (error) {
          if (created === 0 || !(error instanceof BackendError)) {
            throw error;
          }
          return data(
            {
              success: false as const,
              error: `We copied ${created} of ${records.length} records. Check your records before you try again, so none are added twice.`,
            },
            { status: error.status ?? 502 },
          );
        }
        created += body.records.length;
      }
    }
    return data({ success: true });
  } catch (error) {
    if (error instanceof RefusedDriveFileIdError) {
      return data(
        {
          success: false,
          error: "We could not read the Google Drive file. Nothing was saved. Try again.",
        },
        { status: 400 },
      );
    }
    if (error instanceof SyntaxError) {
      return data(
        {
          success: false,
          error: "We could not read those records. Nothing was copied. Try again.",
        },
        { status: 400 },
      );
    }
    return actionErrorResponse(error);
  }
};
