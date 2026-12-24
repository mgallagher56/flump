import { MAX_BULK_TAX_RECORDS, TaxRecordListResponse } from "@flump/api-contract";
import { COPY_TAX_YEAR, finishCopying, restNotCopied } from "@flump/copy/taxYearTools";
import { bulkTaxRecordRequests } from "@flump/finance-engine";
import { backendFetch } from "~/services/backend-client.server";
import { BackendError, saveRefusalOf } from "~/services/backend-error";
import { notSavedOf } from "~/services/settled-save.server";
import type { SaveNotDone } from "~/services/settled-save.server";

const listFrom = (posted: FormDataEntryValue | null): Array<unknown> => {
  const list: unknown = posted ? JSON.parse(String(posted)) : [];
  if (!Array.isArray(list)) {
    throw new SyntaxError("records and capPreviousRecordIds must be arrays");
  }
  return list;
};

const savedEarlier = () => notSavedOf({ status: "savedEarlier" }, COPY_TAX_YEAR.savedEarlier);

const keepingTheForm = (failed: SaveNotDone | null): SaveNotDone | null =>
  failed && failed.status < 400 ? { ...failed, status: 502 } : failed;

export async function copyTaxRecords(input: {
  formData: FormData;
  token: string;
}): Promise<SaveNotDone | null> {
  const { formData, token } = input;
  const records = listFrom(formData.get("records"));
  const capPreviousRecordIds = listFrom(formData.get("capPreviousRecordIds"));
  const requestId = formData.get("requestId");
  const sameAsEveryTry = formData.get("sameAsEveryTry") !== null;

  // Sent in order: every record is added before any earlier one is ended.
  const bodies = bulkTaxRecordRequests({ records, capPreviousRecordIds }, MAX_BULK_TAX_RECORDS);
  let created = 0;
  let replayed = 0;
  for (const [part, body] of bodies.entries()) {
    try {
      await backendFetch(`/tax-records/bulk`, {
        schema: TaxRecordListResponse,
        accessToken: token,
        method: "POST",
        body,
        idempotencyKey: requestId ? `${String(requestId)}:${part}` : undefined,
        onReplayed: () => {
          replayed += 1;
        },
      });
    } catch (error) {
      const refusal = saveRefusalOf(error);
      if (refusal === "keyUsed") {
        return savedEarlier();
      }
      if (created === 0 || !(error instanceof BackendError)) {
        return keepingTheForm(notSavedOf({ status: "failed", error }));
      }
      const words = refusal === "invalid" ? restNotCopied : finishCopying;
      return keepingTheForm({
        notSaved: { success: false, error: words(created, records.length) },
        status: error.status ?? 502,
      });
    }
    created += body.records.length;
  }
  return replayed === bodies.length && !sameAsEveryTry ? savedEarlier() : null;
}
