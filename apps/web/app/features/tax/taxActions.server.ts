import {
  DeleteTaxRecordResponse,
  TaxRecordListResponse,
  TaxRecordResponse,
  UpdateProfileResponse,
} from "@flump/api-contract";
import type { ActionFunctionArgs } from "react-router";
import { data } from "react-router";
import { backendFetch } from "~/services/backend-client.server";
import { BackendError } from "~/services/backend-error";
import { ifMatchFromForm, PROFILE_VERSION_FIELD } from "~/services/conflict";
import { actionErrorResponse } from "~/services/route-error.server";
import { getAuthSession, requireAccessToken } from "~/utils/auth.server";
import { roundTo2dp } from "~/utils/roundTo2dp";

/*
 * The Self Assessment action, shared by the list page (`/app/self-assessment`) and each income
 * source's page (`/app/self-assessment/:source`), so a fetcher on either page posts to its own
 * route. Intents: update-profile, create-transaction, update-transaction, delete-transaction,
 * delete-tax-year and bulk-create-transactions.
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
      const receiptFilename = formData.get("receiptFilename") || null;
      const receiptMimeType = formData.get("receiptMimeType") || null;
      const receiptData = formData.get("receiptData") || null;
      const accountId = accountIdFrom(formData);

      await backendFetch(`/tax-records`, {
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
          receiptFilename,
          receiptMimeType,
          receiptData,
          accountId,
        },
      });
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
      const receiptFilename = formData.get("receiptFilename") || null;
      const receiptMimeType = formData.get("receiptMimeType") || null;
      const receiptData = formData.get("receiptData") || null;
      const receiptClear = formData.get("receiptClear") === "1";
      const accountId = accountIdFrom(formData);

      await backendFetch(`/tax-records/${encodeURIComponent(String(id ?? ""))}`, {
        schema: TaxRecordResponse,
        accessToken: token,
        method: "PATCH",
        ifMatch: ifMatchFromForm(formData),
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
          receiptFilename,
          receiptMimeType,
          // Omitting receiptData keeps the stored receipt (E20-N15); null clears it.
          ...(receiptData ? { receiptData } : receiptClear ? { receiptData: null } : {}),
          accountId,
        },
      });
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
