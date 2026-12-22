import { CONTRACT_GROUPS, checkServerResponse, findRoute, parseAgainst } from "@flump/api-contract";
import type { RouteDefinition, ValidationIssue } from "@flump/api-contract";
import { BadRequestException, Inject, Injectable, Logger } from "@nestjs/common";
import type { CallHandler, ExecutionContext, NestInterceptor } from "@nestjs/common";
import { tap } from "rxjs";
import type { Observable } from "rxjs";
import { rejectRateLimited } from "../security/rate-limit.http";
import { RateLimitStore } from "../security/rate-limit.store";

export type ContractMode = "off" | "shadow" | "enforce";

/**
 * Enforce by default (E21 done): invalid requests get a 400 (see `CONTRACT_ENFORCE_GROUPS`).
 * `CONTRACT_MODE=shadow` logs only and `off` disables the check; both are escape hatches for an
 * incident, not a rollout state. An unrecognised value enforces, so a typo never turns it off.
 */
export const resolveContractMode = (env: NodeJS.ProcessEnv = process.env): ContractMode => {
  const mode = env.CONTRACT_MODE?.trim().toLowerCase();
  return mode === "off" ? "off" : mode === "shadow" ? "shadow" : "enforce";
};

/**
 * Groups held back from the default enforce set until web and contract agree. Empty now that the
 * MCP token card no longer offers "never expires" and the tax receipt, leap-day and decimal
 * mismatches are fixed on the web side. Add a group here to hold it back again.
 */
const HELD_BACK_GROUPS: ReadonlySet<string> = new Set<string>([]);

/**
 * Groups enforced when the mode is `enforce`: `CONTRACT_ENFORCE_GROUPS` is a comma-separated list
 * of contract groups (for example `accounts,budget`) so rollout can go one group at a time.
 * `all` enforces every group. Unset enforces every group except HELD_BACK_GROUPS. Unknown names
 * are ignored, so a typo enforces less, not more.
 */
export const resolveEnforcedGroups = (
  env: NodeJS.ProcessEnv = process.env,
): Set<string> | "all" => {
  const raw = env.CONTRACT_ENFORCE_GROUPS?.trim().toLowerCase();
  if (raw === "all") {
    return "all";
  }
  if (!raw) {
    return new Set(CONTRACT_GROUPS.filter((group) => !HELD_BACK_GROUPS.has(group)));
  }
  const known = new Set<string>(CONTRACT_GROUPS);
  return new Set(
    raw
      .split(",")
      .map((name) => name.trim())
      .filter((name) => known.has(name)),
  );
};

const MAX_ISSUES_LOGGED = 20;
const MAX_PATH_CHARS = 80;

/**
 * Whether to check the `n`th response for a route. Outside production every response is checked
 * (the contract and authz suites rely on that). In production the first 20 per route per process
 * and then 1 in 50 are checked, so large bodies (monthly values, the context pack) do not pay a
 * second serialisation and a full parse on every request.
 */
export const shouldCheckResponse = (n: number, env: NodeJS.ProcessEnv = process.env): boolean =>
  env.NODE_ENV !== "production" || n <= 20 || n % 50 === 0;

/** Log the 1st, 2nd and 10th occurrence per route, then every 100th, so a bad client cannot flood the log. */
export const shouldLogOccurrence = (count: number): boolean =>
  count === 1 || count === 2 || count === 10 || (count >= 100 && count % 100 === 0);

export interface ContractViolation {
  /** `contract_response_violation` when the backend's own 2xx body breaks the contract. */
  event: "contract_violation" | "contract_response_violation";
  routeId: string;
  method: string;
  pathTemplate: string;
  part: "params" | "query" | "body" | "response";
  issues: Array<ValidationIssue>;
  /** Violations seen for this route since the process started. */
  count: number;
}

interface RequestLike {
  method?: string;
  /** Set by the AuthGuard, which runs before every interceptor. */
  user?: { id?: unknown };
  route?: { path?: unknown };
  params?: unknown;
  query?: unknown;
  body?: unknown;
}

type RequestPart = "params" | "query" | "body";

/** In the order the parts are checked and put back on the request. */
const REQUEST_PARTS = ["params", "query", "body"] as const satisfies ReadonlyArray<RequestPart>;

interface ParsedParts {
  params?: unknown;
  query?: unknown;
  body?: unknown;
}

interface CheckResult {
  group: string;
  route: RouteDefinition;
  blocking: Array<ValidationIssue>;
  /** The zod-parsed value of each part the route has a schema for. */
  parsed: ParsedParts;
}

/**
 * Puts the parsed value on the request. `req.query` is a getter in Express 5, so it is redefined
 * as an own property rather than assigned.
 */
const replacePart = (req: RequestLike, part: RequestPart, value: unknown): void => {
  if (part === "query") {
    Object.defineProperty(req, "query", {
      value,
      writable: true,
      configurable: true,
      enumerable: true,
    });
    return;
  }
  req[part] = value;
};

const routeOf = (req: RequestLike): RouteDefinition | undefined =>
  typeof req.route?.path === "string" && req.method
    ? findRoute(req.method.toUpperCase(), req.route.path.replace(/^\//, ""))
    : undefined;

/**
 * Requests one person may have refused in a minute, across every route that takes a body (a bad id
 * or query on such a route counts too). The check runs
 * before `UserRateLimitInterceptor` (the root module's interceptors run first), so a request it
 * refuses never reaches that limiter, and a large bad body costs up to a quarter of a second to
 * refuse. Counted on its own: a fault that sends bad requests uses up no allowance, such as the
 * AI questions in an hour, and good requests never count here. Once a person reaches it, their good
 * requests to those routes are held too, until the minute ends: the check is what tells them apart.
 */
export const REFUSED_BODY_LIMIT = { limit: 30, windowMs: 60_000 } as const;

/** The caller's refused-body counter, or null when no one is signed in or the route takes no body. */
const refusedBodyKey = (req: RequestLike): { key: string; userId: string; path: string } | null => {
  const userId = req.user?.id;
  const route = routeOf(req);
  return typeof userId === "string" && userId !== "" && route?.body
    ? { key: `user:${userId}:refusedBody`, userId, path: `/${route.path}` }
    : null;
};

/**
 * Request contract check (E21, BE-09). Validates params, query and body against the route's
 * schemas from `@flump/api-contract`. In enforce mode an invalid request (including any unknown
 * key: request schemas are strict) is a 400 `validation_failed`, and a valid one reaches the
 * handler as the zod-parsed output (trimmed strings, coerced numbers), so handlers never read the
 * raw body. A person who has had too many bodies refused gets a 429 before the check does any work
 * (`REFUSED_BODY_LIMIT`). Shadow mode only logs (paths and codes, never values) and passes the
 * request through.
 */
@Injectable()
export class ContractShadowInterceptor implements NestInterceptor {
  private readonly logger = new Logger("ContractShadow");
  private readonly counts = new Map<string, number>();
  private readonly responsesSeen = new Map<string, number>();

  constructor(@Inject(RateLimitStore) private readonly limits: RateLimitStore) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const mode = resolveContractMode();
    if (mode === "off" || context.getType() !== "http") {
      return next.handle();
    }
    const req = context.switchToHttp().getRequest<RequestLike>();
    const refusals = mode === "enforce" ? refusedBodyKey(req) : null;
    if (refusals) {
      const decision = this.limits.peek(refusals.key, REFUSED_BODY_LIMIT);
      if (!decision.allowed) {
        const template = `${req.method} ${refusals.path}`;
        rejectRateLimited(
          context.switchToHttp().getResponse(),
          decision,
          template,
          refusals.userId,
        );
      }
    }
    let result: CheckResult | null = null;
    let enforced = false;
    try {
      result = this.check(req);
      if (mode === "enforce" && result) {
        const groups = resolveEnforcedGroups();
        enforced = groups === "all" || groups.has(result.group);
      }
    } catch (error) {
      // A bug in the checker must never affect the request.
      this.logger.warn(`contract check failed: ${error instanceof Error ? error.name : "error"}`);
    }
    if (enforced && result && result.blocking.length > 0) {
      const { route, blocking } = result;
      if (refusals) {
        this.limits.hit(refusals.key, [REFUSED_BODY_LIMIT]);
      }
      // Own log line so the 400 rate can be watched. Paths and codes only, never values or
      // messages. Unsampled on purpose (it is the rate meter), and it must never turn the 400
      // into a 500.
      try {
        this.logger.warn(
          JSON.stringify({
            event: "contract_rejected",
            method: route.method,
            pathTemplate: `/${route.path}`,
            routeId: route.id,
            issues: blocking.slice(0, MAX_ISSUES_LOGGED).map(({ path, code }) => ({ path, code })),
          }),
        );
      } catch {
        // logging failure is ignored
      }
      throw new BadRequestException({
        code: "validation_failed",
        message: "Request failed validation",
        issues: blocking.slice(0, MAX_ISSUES_LOGGED),
      });
    }
    if (enforced && result) {
      // M-API3 / M6: the handler reads the parsed contract output, never the raw input.
      for (const part of REQUEST_PARTS) {
        if (part in result.parsed) {
          replacePart(req, part, result.parsed[part]);
        }
      }
    }
    const matched = result?.route;
    const responseSchema = matched?.response;
    if (!matched || !responseSchema) {
      return next.handle();
    }
    const route = matched;
    return next
      .handle()
      .pipe(tap({ next: (body) => this.checkResponse(route, responseSchema, body) }));
  }

  /**
   * Response-shape check (E21): logs `contract_response_violation`, paths and codes only. Never
   * changes or fails the response, whatever the mode: a backend bug must not become a 500 for the
   * user. The real-Postgres contract and authz suites fail on any of these lines instead.
   */
  private checkResponse(route: RouteDefinition, schema: RouteDefinition["params"], body: unknown) {
    try {
      if (!schema || body === undefined) {
        return;
      }
      const seen = (this.responsesSeen.get(route.id) ?? 0) + 1;
      this.responsesSeen.set(route.id, seen);
      if (!shouldCheckResponse(seen)) {
        return;
      }
      // What the client receives: dates become ISO strings, class instances plain objects.
      const wire: unknown = JSON.parse(JSON.stringify(body));
      this.validate(route, "response", schema, wire);
    } catch (error) {
      this.logger.warn(
        `contract response check failed: ${error instanceof Error ? error.name : "error"}`,
      );
    }
  }

  private check(req: RequestLike): CheckResult | null {
    const route = routeOf(req);
    if (!route) {
      return null;
    }
    const blocking: Array<ValidationIssue> = [];
    const parsed: CheckResult["parsed"] = {};
    for (const [part, schema, value] of [
      ["params", route.params, req.params],
      ["query", route.query, req.query],
      ["body", route.body, req.body ?? {}],
    ] as const) {
      if (!schema) {
        continue;
      }
      const outcome = this.validate(route, part, schema, value);
      if (outcome.ok) {
        parsed[part] = outcome.data;
      } else {
        blocking.push(...outcome.issues);
      }
    }
    return { group: route.group, route, blocking, parsed };
  }

  private validate(
    route: RouteDefinition,
    part: ContractViolation["part"],
    schema: NonNullable<RouteDefinition["params"]>,
    value: unknown,
  ): { ok: true; data: unknown } | { ok: false; issues: Array<ValidationIssue> } {
    // A response is also held to sending the fields the contract gives readers a default for.
    const result =
      part === "response" ? checkServerResponse(schema, value) : parseAgainst(schema, value);
    if (result.ok) {
      return { ok: true, data: "data" in result ? result.data : value };
    }
    // Only the first few are ever answered or logged. Without the cut, spreading a very long list in
    // `check` throws, and a check that throws lets the request through.
    const issues = result.issues.slice(0, MAX_ISSUES_LOGGED).map((issue) => ({
      path: `${part}${issue.path === "(root)" ? "" : `.${issue.path}`}`.slice(0, MAX_PATH_CHARS),
      code: issue.code,
      message: issue.message ?? issue.code,
    }));
    const key = part === "response" ? `${route.id}:response` : route.id;
    const count = (this.counts.get(key) ?? 0) + 1;
    this.counts.set(key, count);
    if (!shouldLogOccurrence(count)) {
      return { ok: false, issues };
    }
    const violation: ContractViolation = {
      event: part === "response" ? "contract_response_violation" : "contract_violation",
      routeId: route.id,
      method: route.method,
      pathTemplate: `/${route.path}`,
      part,
      // Paths and codes only in logs: never values, and not the messages either.
      issues: result.issues
        .slice(0, MAX_ISSUES_LOGGED)
        .map((issue) => ({ path: issue.path.slice(0, MAX_PATH_CHARS), code: issue.code })),
      count,
    };
    this.logger.warn(JSON.stringify(violation));
    return { ok: false, issues };
  }
}
