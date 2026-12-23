import { DeleteHomePairResponse, SaveHomePairResponse } from "@flump/api-contract";
import { ACCOUNT_FORM } from "@flump/copy/accountForms";
import { isHomeFormState, isHomeFormTries, saveHomeForm } from "@flump/finance-engine";
import type { HomePairAnswer } from "@flump/finance-engine";
import { backendFetch } from "~/services/backend-client.server";
import { saveRefusalOf } from "~/services/backend-error";
import { actionErrorResponse } from "~/services/route-error.server";

/** The combined home form's two intents (owner, 10 December 2026: "Two rows, one form"). */
type HomeIntent = "saveHome" | "deleteHome";

/** True for the combined home form's intents, which `sendHomeIntent` sends. */
export const isHomeIntent = (intent: unknown): intent is HomeIntent =>
  intent === "saveHome" || intent === "deleteHome";

/** A posted request: nothing to do, or the body to send. */
export type PostedHomeRequest = { kind: "none" } | { kind: "savePair"; body: object };

/** A posted JSON object or list, or null when there is none or it does not read. */
const jsonOf = (raw: FormDataEntryValue | null): object | null => {
  if (typeof raw !== "string") {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    return typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
};

/**
 * The posted request, as the engine built it (`homeFormRequest`), or null when it is not one.
 * The body's fields are the backend's to check against the contract.
 */
export function parseHomeRequest(raw: FormDataEntryValue | null): PostedHomeRequest | null {
  const parsed = jsonOf(raw);
  if (!parsed || !("kind" in parsed)) {
    return null;
  }
  if (parsed.kind === "none") {
    return { kind: "none" };
  }
  if (
    parsed.kind === "savePair" &&
    "body" in parsed &&
    typeof parsed.body === "object" &&
    parsed.body !== null
  ) {
    return { kind: "savePair", body: parsed.body };
  }
  return null;
}

/**
 * What the form is told when a save did not go through. `landed`: an earlier try had saved, so the
 * form carries on from those rows. `savedEarlier`: one had, and the form cannot carry on.
 */
export interface HomeNotSaved {
  success: false;
  error: string;
  savedEarlier?: true;
}

/**
 * Sends the combined home form's save or delete. Every save goes to `POST /accounts/home-pair`, so
 * a home and its mortgage are written together or not at all, each saved row at its version, and
 * one key covers whatever the form sends (`saveHomeForm`, which also settles an earlier try whose
 * answer was lost). A delete removes the rows the form named (a property with every mortgage on
 * it), in one transaction. The backend checks the body against the contract.
 * Returns the ids deleted, null for a save, or the answer for a save that did not go through.
 */
export async function sendHomeIntent(input: {
  intent: string;
  formData: FormData;
  token: string;
}): Promise<{ deleted: Array<string> } | { notSaved: HomeNotSaved; status: number } | null> {
  const { intent, formData, token } = input;
  if (intent === "deleteHome") {
    const propertyId = String(formData.get("propertyId") ?? "");
    // The mortgages to delete, comma separated: with a property, every one linked to it.
    const mortgageIds = String(formData.get("mortgageIds") ?? "")
      .split(",")
      .filter(Boolean);
    // An id not sent is left out of the JSON body.
    const body = {
      propertyId: propertyId || undefined,
      mortgageIds: mortgageIds.length > 0 ? mortgageIds : undefined,
    };
    await backendFetch("/accounts/home-pair/delete", {
      accessToken: token,
      method: "POST",
      schema: DeleteHomePairResponse,
      body,
    });
    return { deleted: [propertyId, ...mortgageIds].filter(Boolean) };
  }
  const request = parseHomeRequest(formData.get("payload"));
  if (!request) {
    throw new Error("The home form sent nothing to save.");
  }
  if (request.kind === "none") {
    return null;
  }
  const requestId = formData.get("requestId");
  const key = typeof requestId === "string" && requestId !== "" ? `${requestId}:home` : undefined;
  const current = jsonOf(formData.get("current"));
  const tries = jsonOf(formData.get("tries"));
  const send = async (
    body: object,
    idempotencyKey: string | undefined,
  ): Promise<HomePairAnswer> => {
    let replayed = false;
    const saved = await backendFetch("/accounts/home-pair", {
      accessToken: token,
      method: "POST",
      schema: SaveHomePairResponse,
      body,
      idempotencyKey,
      onReplayed: () => {
        replayed = true;
      },
    });
    const pair = { ...saved, property: saved.property ?? null, mortgage: saved.mortgage ?? null };
    return { pair, replayed };
  };
  if (!isHomeFormState(current)) {
    // No form to carry an earlier try on with: this request alone.
    await send(request.body, key);
    return null;
  }
  const saved = await saveHomeForm({
    body: request.body,
    current,
    tries: isHomeFormTries(tries) ? tries : [],
    key,
    send,
    refusalOf: saveRefusalOf,
  });
  if (saved.status === "saved") {
    return null;
  }
  if (saved.status === "savedEarlier") {
    // Answered as a success is, so the page reads the accounts again and shows what was saved.
    return {
      notSaved: { success: false, error: ACCOUNT_FORM.homeSavedEarlier, savedEarlier: true },
      status: 200,
    };
  }
  const { data, init } = actionErrorResponse(saved.error);
  return { notSaved: data, status: init?.status ?? 500 };
}
