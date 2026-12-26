/**
 * The Business area: what a company pays for (owner, 22 December 2026), its deadlines, money in and
 * bank balance (25 December 2026), over the same `/v1` routes
 * the web page uses. `enabled: false` sends nothing. Not in the offline cache.
 *
 * An add carries a key that its page keeps until Flump has answered, so sending it again after a
 * lost answer never adds the cost twice. An edit carries the version its form was opened with, so a
 * change made somewhere else is refused, never overwritten unseen.
 */
import { BackendError, isAreaClosed } from "@flump/api-client";
import type { ApiClient } from "@flump/api-client";
import {
  BusinessAccess,
  BusinessBalance,
  BusinessCostDto,
  BusinessCostRemovedResponse,
  BusinessDateDto,
  BusinessDto,
  BusinessMoneyInDto,
  BusinessOverviewResponse,
  BusinessPaymentDto,
  BusinessPaymentResponse,
  BusinessPersonDto,
  CloseBusinessRequest,
  RepayBusinessPaymentsRequest,
  SaveBusinessBalanceRequest,
  SaveBusinessCostRequest,
  SaveBusinessDateRequest,
  SaveBusinessMoneyInRequest,
  SaveBusinessPaymentRequest,
  SaveBusinessPersonRequest,
  SaveBusinessRequest,
} from "@flump/api-contract";
import { businessRefusedLine } from "@flump/copy/business";
import { RECEIPT } from "@flump/copy/selfAssessment";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { useApi, useReceiptDevice } from "./ApiProvider";
import { ifMatchFor } from "./profile";
import { queryKeys } from "./queryKeys";
import { businessReceiptPath } from "./receiptFiles";
import type { ReceiptChange, ReceiptDevice } from "./receiptFiles";
import { uploadReceiptTo } from "./receiptUpload";
import type { ReceiptUploadProblem } from "./receiptUpload";

/** Unknown fields are dropped, so a newer backend never breaks an older app. */
const Cost = BusinessCostDto.extend({
  original: BusinessCostDto.shape.original.unwrap().strip().nullable(),
}).strip();
const Payment = BusinessPaymentDto.extend({
  original: BusinessPaymentDto.shape.original.unwrap().strip().nullable(),
}).strip();
const Overview = BusinessOverviewResponse.extend({
  business: BusinessDto.extend({ balance: BusinessBalance.strip().nullable().default(null) })
    .strip()
    .nullable(),
  costs: Cost.array(),
  payments: Payment.array(),
  // Empty from a backend that had none yet.
  dates: BusinessDateDto.strip().array().default([]),
  moneyIn: BusinessMoneyInDto.strip().array().default([]),
  people: BusinessPersonDto.strip().array().default([]),
  access: BusinessAccess.strip().nullable().default(null),
}).strip();
const Answer = BusinessCostRemovedResponse.partial().loose();
/** What a payment's receipt is then saved with. */
const PaymentAnswer = BusinessPaymentResponse.extend({
  payment: BusinessPaymentDto.pick({ id: true, updatedAt: true, receiptFilename: true }).strip(),
}).strip();

export function need(api: ApiClient | null): ApiClient {
  if (!api) {
    throw new Error("No API client");
  }
  return api;
}

/** The business, or null before it has a name, with everything it pays for. */
export function useBusiness({ enabled }: { enabled: boolean }) {
  const api = useApi();
  return useQuery({
    queryKey: queryKeys.business(),
    queryFn: ({ signal }): Promise<BusinessOverviewResponse> =>
      need(api).request("/business", { schema: Overview, signal }),
    enabled,
  });
}

/** One change. `version` is the `updatedAt` the form was opened with. */
export type BusinessChange =
  /** A first name has no version. */
  | { intent: "save-business"; body: SaveBusinessRequest; version: string | undefined }
  | { intent: "add-cost"; body: SaveBusinessCostRequest; key: string }
  | { intent: "update-cost"; id: string; body: SaveBusinessCostRequest; version: string }
  | { intent: "delete-cost"; id: string }
  | {
      intent: "add-payment";
      body: SaveBusinessPaymentRequest;
      key: string;
      receipt: ReceiptChange;
    }
  | {
      intent: "update-payment";
      id: string;
      body: SaveBusinessPaymentRequest;
      version: string;
      receipt: ReceiptChange;
    }
  | { intent: "delete-payment"; id: string }
  | { intent: "repay-payments"; body: RepayBusinessPaymentsRequest }
  | { intent: "save-balance"; body: SaveBusinessBalanceRequest; version: string }
  | { intent: "add-date"; body: SaveBusinessDateRequest; key: string }
  | { intent: "update-date"; id: string; body: SaveBusinessDateRequest; version: string }
  | { intent: "delete-date"; id: string }
  | { intent: "add-money-in"; body: SaveBusinessMoneyInRequest; key: string }
  | { intent: "update-money-in"; id: string; body: SaveBusinessMoneyInRequest; version: string }
  | { intent: "delete-money-in"; id: string }
  | { intent: "add-person"; body: SaveBusinessPersonRequest; key: string }
  | { intent: "update-person"; id: string; body: SaveBusinessPersonRequest; version: string }
  | { intent: "delete-person"; id: string }
  | { intent: "hand-over"; id: string }
  | { intent: "leave-business" }
  | { intent: "close-business"; body: CloseBusinessRequest };

/**
 * How a change ended:
 * - `saved`. `receipt`: why a payment's receipt did not save or was not taken off, when the payment
 *   itself did save
 * - `conflict`: changed somewhere else since the form was opened (412)
 * - `refused`: a definite no, with the line that says why. `keyUsed`: an add's key was saved before
 *   with other details, so the next add needs a new one
 * - `sign-in-again`: it needs a sign-in from the last 15 minutes. Nothing was changed
 * - `failed`: no clear answer (no signal, a timeout, the server failing). It may have been saved
 */
export type BusinessOutcome =
  | { status: "saved"; receipt?: ReceiptUploadProblem }
  | { status: "conflict" }
  | { status: "refused"; line: string; keyUsed: boolean }
  | { status: "sign-in-again" }
  | { status: "failed" };

export const isSignInTooOld = ({ status, code }: BackendError): boolean =>
  status === 403 && code === "recent_login_required";

const isRoleChanged = ({ status, code }: BackendError): boolean =>
  status === 403 && code === "forbidden";

/** Refused as it was sent. A 401 or a 429 is not one: nothing about the change is wrong. */
const REFUSED: ReadonlySet<number> = new Set([400, 404, 409, 422]);

function outcomeOf(error: unknown, change: BusinessChange): BusinessOutcome {
  const { intent } = change;
  if (!(error instanceof BackendError)) {
    // The forms check first, so this is a value one of them let through: nothing was sent.
    return { status: "refused", line: businessRefusedLine(intent, 400), keyUsed: false };
  }
  const { status } = error;
  if (status === 412) {
    return { status: "conflict" };
  }
  if (isSignInTooOld(error)) {
    return { status: "sign-in-again" };
  }
  return status !== undefined &&
    (REFUSED.has(status) || isRoleChanged(error)) &&
    !isAreaClosed(error)
    ? {
        status: "refused",
        line: businessRefusedLine(intent, status),
        keyUsed: "key" in change && status === 422,
      }
    : { status: "failed" };
}

/**
 * Saves or takes off the receipt of a payment that has just been saved, for that version of it. The
 * payment is saved whatever happens here, so what goes wrong is said beside a success.
 */
async function saveReceipt(
  api: ApiClient,
  receipts: ReceiptDevice | null,
  payment: Pick<BusinessPaymentDto, "id" | "updatedAt" | "receiptFilename">,
  change: ReceiptChange,
): Promise<ReceiptUploadProblem | undefined> {
  const path = businessReceiptPath(payment.id);
  if (change.kind === "upload") {
    const { file } = change;
    const sent = await uploadReceiptTo(receipts, {
      path,
      file,
      version: payment.updatedAt,
      schema: Answer,
    });
    return sent.kind === "saved" ? undefined : sent;
  }
  if (change.kind === "clear" && payment.receiptFilename !== null) {
    try {
      await api.request(path, { method: "DELETE", schema: Answer });
    } catch {
      return { kind: "error", message: RECEIPT.removeFailed };
    }
  }
  return undefined;
}

export const personPath = (id: string) => `/business/people/${encodeURIComponent(id)}`;

/** Answers with what went wrong with a payment's receipt, if anything did. */
async function send(
  api: ApiClient,
  receipts: ReceiptDevice | null,
  change: BusinessChange,
): Promise<ReceiptUploadProblem | undefined> {
  switch (change.intent) {
    case "save-business": {
      await api.request("/business", {
        method: "PUT",
        body: SaveBusinessRequest.parse(change.body),
        schema: Answer,
        ifMatch: ifMatchFor(change.version),
      });
      return undefined;
    }
    case "add-cost": {
      await api.request("/business/costs", {
        method: "POST",
        body: SaveBusinessCostRequest.parse(change.body),
        schema: Answer,
        idempotencyKey: change.key,
      });
      return undefined;
    }
    case "update-cost": {
      await api.request(`/business/costs/${encodeURIComponent(change.id)}`, {
        method: "PATCH",
        body: SaveBusinessCostRequest.parse(change.body),
        schema: Answer,
        ifMatch: ifMatchFor(change.version),
      });
      return undefined;
    }
    case "delete-cost": {
      await api.request(`/business/costs/${encodeURIComponent(change.id)}`, {
        method: "DELETE",
        schema: Answer,
      });
      return undefined;
    }
    case "add-payment": {
      const added = await api.request("/business/payments", {
        method: "POST",
        body: SaveBusinessPaymentRequest.parse(change.body),
        schema: PaymentAnswer,
        idempotencyKey: change.key,
      });
      return saveReceipt(api, receipts, added.payment, change.receipt);
    }
    case "update-payment": {
      const updated = await api.request(`/business/payments/${encodeURIComponent(change.id)}`, {
        method: "PATCH",
        body: SaveBusinessPaymentRequest.parse(change.body),
        schema: PaymentAnswer,
        ifMatch: ifMatchFor(change.version),
      });
      return saveReceipt(api, receipts, updated.payment, change.receipt);
    }
    case "delete-payment": {
      await api.request(`/business/payments/${encodeURIComponent(change.id)}`, {
        method: "DELETE",
        schema: Answer,
      });
      return undefined;
    }
    case "repay-payments": {
      await api.request("/business/payments/repaid", {
        method: "POST",
        body: RepayBusinessPaymentsRequest.parse(change.body),
        schema: Answer,
      });
      return undefined;
    }
    case "save-balance": {
      await api.request("/business/balance", {
        method: "PUT",
        body: SaveBusinessBalanceRequest.parse(change.body),
        schema: Answer,
        ifMatch: ifMatchFor(change.version),
      });
      return undefined;
    }
    case "add-date": {
      await api.request("/business/dates", {
        method: "POST",
        body: SaveBusinessDateRequest.parse(change.body),
        schema: Answer,
        idempotencyKey: change.key,
      });
      return undefined;
    }
    case "update-date": {
      await api.request(`/business/dates/${encodeURIComponent(change.id)}`, {
        method: "PATCH",
        body: SaveBusinessDateRequest.parse(change.body),
        schema: Answer,
        ifMatch: ifMatchFor(change.version),
      });
      return undefined;
    }
    case "delete-date": {
      await api.request(`/business/dates/${encodeURIComponent(change.id)}`, {
        method: "DELETE",
        schema: Answer,
      });
      return undefined;
    }
    case "add-money-in": {
      await api.request("/business/money-in", {
        method: "POST",
        body: SaveBusinessMoneyInRequest.parse(change.body),
        schema: Answer,
        idempotencyKey: change.key,
      });
      return undefined;
    }
    case "update-money-in": {
      await api.request(`/business/money-in/${encodeURIComponent(change.id)}`, {
        method: "PATCH",
        body: SaveBusinessMoneyInRequest.parse(change.body),
        schema: Answer,
        ifMatch: ifMatchFor(change.version),
      });
      return undefined;
    }
    case "delete-money-in": {
      await api.request(`/business/money-in/${encodeURIComponent(change.id)}`, {
        method: "DELETE",
        schema: Answer,
      });
      return undefined;
    }
    case "add-person": {
      await api.request("/business/people", {
        method: "POST",
        body: SaveBusinessPersonRequest.parse(change.body),
        schema: Answer,
        idempotencyKey: change.key,
      });
      return undefined;
    }
    case "update-person": {
      await api.request(personPath(change.id), {
        method: "PATCH",
        body: SaveBusinessPersonRequest.parse(change.body),
        schema: Answer,
        ifMatch: ifMatchFor(change.version),
      });
      return undefined;
    }
    case "delete-person": {
      await api.request(personPath(change.id), { method: "DELETE", schema: Answer });
      return undefined;
    }
    case "hand-over": {
      await api.request(`${personPath(change.id)}/hand-over`, {
        method: "POST",
        body: {},
        schema: Answer,
      });
      return undefined;
    }
    case "leave-business": {
      await api.request("/business/leave", { method: "POST", body: {}, schema: Answer });
      return undefined;
    }
    case "close-business": {
      await api.request("/business/close", {
        method: "POST",
        body: CloseBusinessRequest.parse(change.body),
        schema: Answer,
      });
      return undefined;
    }
    default:
      change satisfies never;
      return undefined;
  }
}

/**
 * Sends a change, then reads the business again before it answers, so a form closes onto the new
 * figures. `latest` is what is then held.
 */
export function useBusinessChanges(): (
  change: BusinessChange,
) => Promise<{ outcome: BusinessOutcome; latest: BusinessOverviewResponse | undefined }> {
  const api = useApi();
  const receipts = useReceiptDevice();
  const queryClient = useQueryClient();
  return useCallback(
    async (change) => {
      const queryKey = queryKeys.business();
      let outcome: BusinessOutcome;
      try {
        const receipt = await send(need(api), receipts, change);
        outcome = { status: "saved", ...(receipt && { receipt }) };
      } catch (error) {
        outcome = outcomeOf(error, change);
      }
      const reading = queryClient.invalidateQueries({ queryKey });
      if (outcome.status !== "failed") {
        // After a failure Flump may be out of reach: the form is not kept for a second timeout.
        await reading;
      }
      return { outcome, latest: queryClient.getQueryData<BusinessOverviewResponse>(queryKey) };
    },
    [api, receipts, queryClient],
  );
}
