import type { z } from "zod";
import type { FeatureKey } from "./domains/features.js";
import type { PageKind } from "./pagination.js";

export type HttpMethod = "GET" | "POST" | "PATCH" | "PUT" | "DELETE";

export type SuccessStatus = 200 | 201 | 204;

/** The success status of a route: its `status`, else 200. */
export const successStatusOf = (route: BaseRoute): SuccessStatus => route.status ?? 200;

/** One route of the API. A product lists its own, each in one of its own groups. */
export interface BaseRoute<Group extends string = string> {
  /** Stable id, `<domain>.<operation>`. Used as the key in logs and tests. */
  readonly id: string;
  readonly method: HttpMethod;
  /** Nest path template without a leading slash, for example `accounts/:id`. */
  readonly path: string;
  /**
   * `user`: WorkOS JWT guard. `public`: no auth. `pat`: the MCP transport's own authentication (a
   * personal access token, or an OAuth access token while OAuth is on).
   */
  readonly auth: "user" | "public" | "pat";
  /** `user`: rows are filtered by the caller's id. `none`: no per-user data. */
  readonly ownership: "user" | "none";
  readonly params?: z.ZodType;
  readonly query?: z.ZodType;
  readonly body?: z.ZodType;
  /**
   * A body of raw bytes instead of JSON (a receipt upload): the content types it takes and the
   * largest size. Never set together with `body`.
   */
  readonly rawBody?: { readonly contentTypes: ReadonlyArray<string>; readonly maxBytes: number };
  /**
   * The 2xx JSON body after serialisation (dates as ISO strings, decimals as numbers). Strict
   * objects, so a field the backend starts returning is a violation until the contract lists it.
   * Absent only for routes whose body is not JSON, which the product lists, and for
   * 204 routes, which have no body.
   */
  readonly response?: z.ZodType;
  /**
   * The success status (BE-09, M-API5). Default 200. Creates are 201; a delete with no body is
   * 204. The controller's `@HttpCode` must match (test/contract/http-status.spec.ts).
   */
  readonly status?: SuccessStatus;
  /**
   * A POST that answers 200 because it saves rows, but adds one when the body names none (the
   * combined home form). It takes an `Idempotency-Key` as a 201 create does, so a retry after a
   * lost answer never adds the row twice.
   */
  readonly mayCreate?: true;
  /** Request-schema group, for promoting groups to enforcement one at a time later. */
  readonly group: Group;
  /** Deprecated alias of another route id (kept for old clients). */
  readonly aliasOf?: string;
  /**
   * A paginated list (BE-09, M-API1): the query takes `limit` and `cursor` sized by
   * `PAGE_LIMITS[page]`, and the response carries the next cursor in `X-Next-Cursor`.
   */
  readonly page?: PageKind;
  /**
   * Resource versioning (BE-09, M7): `read` answers with an `ETag`; `conditional` also accepts
   * `If-Match` and answers 412 `precondition_failed` when the resource has changed since.
   */
  readonly etag?: "read" | "conditional";
  /**
   * The rollout flag this route belongs to. While the area is off for the caller, the backend
   * answers 404 `feature_disabled` before the handler runs.
   */
  readonly feature?: FeatureKey;
}

/** Whether a route accepts `If-Match` and answers 412 when the resource has changed since. */
export const isConditionalRoute = (route: BaseRoute): boolean => route.etag === "conditional";
