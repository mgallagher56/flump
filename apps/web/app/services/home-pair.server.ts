import {
  CreateAccountResponse,
  CreateMortgageWithPropertyResponse,
  DeleteHomePairResponse,
  SaveHomePairResponse,
} from "@flump/api-contract";
import type { HomeFormRequest } from "@flump/finance-engine";
import { backendFetch } from "~/services/backend-client.server";

/** The combined home form's two intents (owner, 10 December 2026: "Two rows, one form"). */
type HomeIntent = "saveHome" | "deleteHome";

/** True for the combined home form's intents, which `sendHomeIntent` sends. */
export const isHomeIntent = (intent: unknown): intent is HomeIntent =>
  intent === "saveHome" || intent === "deleteHome";

/** A posted request: nothing to do, or the route to send to and its body. */
export type PostedHomeRequest =
  | { kind: "none" }
  | { kind: Exclude<HomeFormRequest["kind"], "none">; body: object };

const sends = (kind: string): kind is Exclude<HomeFormRequest["kind"], "none"> =>
  kind === "create" || kind === "createWithProperty" || kind === "savePair";

/**
 * The posted request, as the engine built it (`homeFormRequest`), or null when it is not one.
 * The body's fields are the backend's to check against the contract.
 */
export function parseHomeRequest(raw: FormDataEntryValue | null): PostedHomeRequest | null {
  if (typeof raw !== "string") {
    return null;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof parsed !== "object" || parsed === null || !("kind" in parsed)) {
    return null;
  }
  if (parsed.kind === "none") {
    return { kind: "none" };
  }
  if (
    typeof parsed.kind === "string" &&
    sends(parsed.kind) &&
    "body" in parsed &&
    typeof parsed.body === "object" &&
    parsed.body !== null
  ) {
    return { kind: parsed.kind, body: parsed.body };
  }
  return null;
}

/**
 * Sends the combined home form's save or delete. A save goes to one route, so a home and its
 * mortgage are written together or not at all: `POST /accounts` for a home owned outright or a
 * mortgage alone, `POST /accounts/mortgage-with-property` for a new pair, and
 * `POST /accounts/home-pair` for a saved pair (each saved row at its version). A delete removes
 * the rows the form named (a property with every mortgage on it), in one transaction. The backend checks the body against the contract.
 * Returns the ids deleted, or null for a save; throws what the backend answered.
 */
export async function sendHomeIntent(input: {
  intent: string;
  formData: FormData;
  token: string;
}): Promise<{ deleted: Array<string> } | null> {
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
  // One id per opening of the form, so a retry after a timeout that did save replays it.
  const requestId = formData.get("requestId");
  const idempotencyKey =
    typeof requestId === "string" && requestId !== "" ? `${requestId}:home` : undefined;
  if (request.kind === "create") {
    await backendFetch("/accounts", {
      accessToken: token,
      method: "POST",
      schema: CreateAccountResponse,
      body: request.body,
      idempotencyKey,
    });
  } else if (request.kind === "createWithProperty") {
    await backendFetch("/accounts/mortgage-with-property", {
      accessToken: token,
      method: "POST",
      schema: CreateMortgageWithPropertyResponse,
      body: request.body,
      idempotencyKey,
    });
  } else if (request.kind === "savePair") {
    await backendFetch("/accounts/home-pair", {
      accessToken: token,
      method: "POST",
      schema: SaveHomePairResponse,
      body: request.body,
      idempotencyKey,
    });
  }
  return null;
}
