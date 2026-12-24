import { TaxRecordResponse } from "@flump/api-contract";
import { RECORD_FORM } from "@flump/copy/selfAssessment";
import { saveOnce, settledOnTop } from "@flump/finance-engine";
import type { SaveAnswer, SettledSave } from "@flump/finance-engine";
import { backendFetch } from "~/services/backend-client.server";
import { saveRefusalOf } from "~/services/backend-error";
import { versionEtag } from "~/services/conflict";
import { jsonOf, notSavedOf } from "~/services/settled-save.server";
import type { SaveNotDone } from "~/services/settled-save.server";
import { roundTo2dp } from "~/utils/roundTo2dp";

type Posted = (name: string) => FormDataEntryValue | null;

/**
 * The account a record describes (slice 7): an id, or null when the posted field is empty. A form
 * that posts no field gives undefined, which the JSON body leaves out, so the saved link stays.
 */
const accountIdFrom = (accountId: FormDataEntryValue | null): string | null | undefined => {
  if (accountId === null) {
    return undefined;
  }
  return typeof accountId === "string" && accountId !== "" ? accountId : null;
};

export const taxRecordBody = (get: Posted) => {
  const amount = get("amount");
  return {
    name: get("name"),
    source: get("source"),
    type: get("type"),
    category: get("category"),
    amount: amount ? roundTo2dp(Number.parseFloat(String(amount))) : 0,
    date: get("date"),
    frequency: get("frequency"),
    endDate: get("endDate") || null,
    notes: get("notes") || null,
    accountId: accountIdFrom(get("accountId")),
  };
};

type TaxRecordBody = ReturnType<typeof taxRecordBody>;

const triesFrom = (formData: FormData): Array<{ body: TaxRecordBody; state: null }> => {
  const tries = jsonOf(formData.get("tries"));
  return Array.isArray(tries)
    ? tries.map((fields: unknown) => {
        const posted = new Map<string, unknown>(Object.entries(fields ?? {}));
        return {
          body: taxRecordBody((name) => {
            const value = posted.get(name);
            return typeof value === "string" ? value : null;
          }),
          state: null,
        };
      })
    : [];
};

export async function addTaxRecord(input: {
  formData: FormData;
  token: string;
}): Promise<{ added: TaxRecordResponse } | SaveNotDone> {
  const { formData, token } = input;
  const requestId = formData.get("requestId");
  const key = typeof requestId === "string" && requestId !== "" ? requestId : undefined;
  const body = taxRecordBody((name) => formData.get(name));
  const send = async (
    sent: TaxRecordBody,
    idempotencyKey: string | undefined,
  ): Promise<SaveAnswer<TaxRecordResponse>> => {
    let replayed = false;
    const saved = await backendFetch("/tax-records", {
      schema: TaxRecordResponse,
      accessToken: token,
      method: "POST",
      body: sent,
      idempotencyKey,
      onReplayed: () => {
        replayed = true;
      },
    });
    added = saved;
    return { saved, replayed };
  };
  let added: TaxRecordResponse | null = null;
  const settle = async (): Promise<SettledSave> => {
    const landed = await saveOnce({
      body,
      tries: triesFrom(formData),
      key,
      send,
      refusalOf: saveRefusalOf,
    });
    if (landed.status !== "landed") {
      return landed;
    }
    try {
      added = await backendFetch(`/tax-records/${encodeURIComponent(landed.saved.id)}`, {
        schema: TaxRecordResponse,
        accessToken: token,
        method: "PATCH",
        ifMatch: versionEtag(landed.saved.updatedAt),
        body,
      });
      return { status: "saved" };
    } catch (error) {
      return settledOnTop({ status: "failed", error }, saveRefusalOf);
    }
  };
  const words = formData.get("calculated") ? RECORD_FORM.alreadyAdded : RECORD_FORM.savedEarlier;
  const notSaved = notSavedOf(await settle(), words);
  if (notSaved) {
    return notSaved;
  }
  if (!added) {
    throw new Error("a saved record has no answer");
  }
  return { added };
}
