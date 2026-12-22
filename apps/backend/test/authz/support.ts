import "reflect-metadata";
import { AI_DATA_SETS, RECEIPT_FILENAME_HEADER } from "@flump/api-contract";
import type { AiDataSet } from "@flump/api-contract";
import { Logger } from "@nestjs/common";
import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import type { TestingModuleBuilder } from "@nestjs/testing";
import request from "supertest";
import { DataSource } from "typeorm";
import { vi } from "vite-plus/test";
import { AppModule } from "../../src/app.module";
import { DEV_BYPASS_TOKEN, DEV_USER } from "../../src/auth/dev-bypass.verifier";
import { createTestJwks } from "../../src/auth/testing/test-jwks";
import { TOKEN_VERIFIER } from "../../src/auth/token-verifier";
import { WorkOsJwtVerifier } from "../../src/auth/workos-jwt.verifier";
import { validateBootEnv } from "../../src/config/boot-guards";
import { applySecurity } from "../../src/config/security.config";
import { AiDataAccess } from "../../src/entities/ai-data-access.entity";
import { McpService } from "../../src/modules/agent/mcp.service";
import { requestContextMiddleware } from "../../src/observability/request-context.middleware";
import {
  InMemoryReceiptObjectStore,
  RECEIPT_OBJECT_STORE,
} from "../../src/receipts/receipt-object-store";
import { RateLimitStore } from "../../src/security/rate-limit.store";
import { assertSafeTestDatabase } from "../../src/testing/assertSafeTestDatabase";
import { emptyEntityTables } from "../../src/testing/emptyTables";
import { must } from "../../src/testing/must";
import { seedTermsAcceptance } from "../../src/testing/seedTermsAcceptance";

/**
 * Two-user IDOR harness (E20-N22).
 *
 * Boots the real AppModule on TEST_DATABASE_URL with the real WorkOsJwtVerifier (on a throwaway
 * JWKS) in place of the dev bypass, so user_A, user_B and an expired token are real signed JWTs.
 * Pattern copied from test/contract/web-mutations.contract.spec.ts; that file is not edited
 * (E23 owns it). The schema is DROPPED, so the database must be a throwaway:
 *   docker run --rm -d --name flump-pg-test --label flump.purpose=test-db --label flump.worktree="$(git rev-parse --show-toplevel)" -e POSTGRES_PASSWORD=postgres \
 *     -e POSTGRES_DB=flump_authz_test -p 55432:5432 postgres:18-alpine
 *   TEST_DATABASE_URL=postgres://postgres:postgres@localhost:55432/flump_authz_test \
 *     REQUIRE_DB_TESTS=1 bunx vitest run test/authz
 *
 * Each DB spec file must declare, so migrations run on boot:
 *   vi.mock("../../src/config/typeorm.options", async (orig) =>
 *     (await import("./support.js")).withMigrations(await orig()));
 * because vi.mock only hoists inside the file that calls it.
 */
export const USER_A = "user_A";
export const USER_B = "user_B";

/**
 * The users the harness signs in. Each has agreed to the newest terms after boot and after every
 * truncateAll, so the AuthGuard's terms check lets the matrix through; a test about terms
 * acceptance deletes a user's row first.
 */
const HARNESS_USERS = [USER_A, USER_B, DEV_USER.id] as const;

/** A well-formed uuid that no row has, for the "real not-found" baseline. */
export const MISSING_ID = "00000000-0000-4000-8000-000000000000";

/**
 * Wraps typeOrmOptionsFromEnv so migrations are passed as classes and run on boot: the glob in the
 * real builder uses native import, which cannot parse .ts under vitest.
 */
export async function withMigrations<T extends { typeOrmOptionsFromEnv: (env: never) => object }>(
  actual: T,
): Promise<T> {
  const { discoverMigrations } = await import("../../src/testing/discoverMigrations.js");
  const migrations = await discoverMigrations();
  return {
    ...actual,
    typeOrmOptionsFromEnv: (env: never) => ({
      ...actual.typeOrmOptionsFromEnv(env),
      migrations,
      migrationsRun: true,
    }),
  };
}

export type HttpMethod = "get" | "post" | "put" | "patch" | "delete";

export interface AuthzHarness {
  app: INestApplication;
  dataSource: DataSource;
  /** `stale`: user B, signed in an hour ago (fails the recent-login check). */
  tokens: { a: string; b: string; stale: string; expired: string; dev: string };
  /**
   * A freshly signed token for any user id, signed in now. For a user outside HARNESS_USERS, who
   * has not agreed to the terms (terms acceptance tests).
   */
  tokenFor(userId: string): Promise<string>;
  call(method: HttpMethod, path: string, token?: string, body?: object): request.Test;
  /** Sends raw bytes (a receipt; PUT unless told) with their type and, when given, a file name. */
  upload(
    path: string,
    token: string | undefined,
    bytes: Buffer,
    contentType: string,
    filename?: string,
    method?: "put" | "post",
  ): request.Test;
  /**
   * A fresh signed token for any user id (a third person, say), signed in now. `extraClaims` adds
   * claims such as a WorkOS session id (`sid`).
   */
  signIn(userId: string, extraClaims?: { sid?: string }): Promise<string>;
  /** The receipt objects the app wrote (in memory). */
  receiptStore: InMemoryReceiptObjectStore;
  /** Per-user and per-IP limits (tokenMint 5/h, destructive 10/h) would otherwise 429 the matrix. */
  resetRateLimits(): Promise<void>;
  close(): Promise<void>;
}

/** Fields an attacker adds to a write body to try to take over or re-parent a row. */
export const probeBody = (victimRowId: string) => ({ id: victimRowId, userId: USER_A });

/**
 * `env`: applied after the harness defaults (undefined deletes the variable), restored by close().
 * `likeMain`: boot as main.ts does: validateBootEnv first (schema and boot guards), the request
 * context middleware, then applySecurity with the same three variables main.ts passes.
 */
interface HarnessOptions {
  env?: Record<string, string | undefined>;
  likeMain?: boolean;
  overrides?: (builder: TestingModuleBuilder) => TestingModuleBuilder;
}

export async function bootAuthzHarness(options: HarnessOptions = {}): Promise<AuthzHarness> {
  const databaseUrl = must(process.env.TEST_DATABASE_URL, "TEST_DATABASE_URL");
  // Before any connection or schema drop.
  assertSafeTestDatabase(databaseUrl, process.env);

  const savedEnv = { ...process.env };
  // Real "workos" auth mode (no dev bypass anywhere, including /mcp); the verifier is then
  // replaced by one on a throwaway JWKS. The client id is a placeholder, never contacted.
  process.env.NODE_ENV = "test";
  delete process.env.AUTH_DEV_BYPASS;
  delete process.env.RAILWAY_ENVIRONMENT;
  delete process.env.WORKOS_API_KEY;
  process.env.WORKOS_CLIENT_ID = "client_test";
  // The closed-beta allowlist would 403 both users.
  delete process.env.BETA_ALLOWED_EMAILS;
  delete process.env.BETA_ALLOWED_USER_IDS;
  // An open beta outside production (nothing set), so the matrix reaches every route.
  // close() restores the caller's environment.
  delete process.env.BETA_OPEN;
  process.env.DATABASE_URL = databaseUrl;
  process.env.DB_SSL = "false";
  process.env.DB_SYNCHRONIZE = "false";
  for (const [name, value] of Object.entries(options.env ?? {})) {
    if (value === undefined) {
      delete process.env[name];
    } else {
      process.env[name] = value;
    }
  }
  if (options.likeMain) {
    validateBootEnv(process.env);
  }

  const target = new URL(databaseUrl);
  const reset = new DataSource({
    type: "postgres",
    host: target.hostname.replaceAll(/^\[|\]$/g, ""),
    port: target.port ? Number(target.port) : 5432,
    username: decodeURIComponent(target.username),
    password: decodeURIComponent(target.password),
    database: decodeURIComponent(target.pathname.replace(/^\//, "")),
  });
  await reset.initialize();
  await reset.query("DROP SCHEMA public CASCADE");
  await reset.query("CREATE SCHEMA public");
  await reset.query('CREATE EXTENSION IF NOT EXISTS "uuid-ossp"');
  await reset.destroy();

  // The verifier logs every rejected token; keep the matrix output readable. Contract response
  // violations (E21) are collected instead: every 2xx body the matrix sees must match the contract.
  const responseViolations = new Set<string>();
  const warnSpy = vi.spyOn(Logger.prototype, "warn").mockImplementation((message) => {
    const violation = parseResponseViolation(message);
    for (const line of violation) {
      responseViolations.add(line);
    }
  });

  const jwt = await createTestJwks();
  const verifier = new WorkOsJwtVerifier({ jwks: jwt.jwks, issuer: jwt.issuer });
  // Receipt files go to memory: the bucket client needs the Bun runtime, and vitest runs on Node.
  const receiptStore = new InMemoryReceiptObjectStore();
  const baseBuilder = Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(TOKEN_VERIFIER)
    .useValue(verifier)
    .overrideProvider(RECEIPT_OBJECT_STORE)
    .useValue(receiptStore);
  const moduleRef = await (
    options.overrides ? options.overrides(baseBuilder) : baseBuilder
  ).compile();
  // As main.ts: bodyParser off, then the real security setup (which mounts the /v1 alias).
  const app = moduleRef.createNestApplication({ bodyParser: false });
  if (options.likeMain) {
    app.use(requestContextMiddleware);
    applySecurity(app, {
      NODE_ENV: process.env.NODE_ENV,
      CORS_ALLOWED_ORIGINS: process.env.CORS_ALLOWED_ORIGINS,
      TRUST_PROXY_HOPS: process.env.TRUST_PROXY_HOPS,
    });
  } else {
    applySecurity(app, { NODE_ENV: process.env.NODE_ENV });
  }
  await app.init();
  await seedTermsAcceptance(app.get(DataSource), HARNESS_USERS);
  // The harness is only meaningful if the real verifier is in front of every route.
  if (!(app.get(TOKEN_VERIFIER) instanceof WorkOsJwtVerifier)) {
    throw new Error("authz harness: TOKEN_VERIFIER is not WorkOsJwtVerifier");
  }

  const rateLimitStore = app.get(RateLimitStore);
  // A /mcp tool call starts its audit write and answers without waiting for it (fire and forget,
  // packages/mcp fireAudit). Track each write so truncateAll can wait for it: a write still running
  // holds locks the TRUNCATE needs, in the opposite order, and the two deadlock.
  const mcp = app.get(McpService);
  const recordAudit = mcp.recordAudit.bind(mcp);
  mcp.recordAudit = (caller, event) => {
    const write = recordAudit(caller, event);
    pendingAuditWrites.add(write);
    void write.finally(() => pendingAuditWrites.delete(write));
    return write;
  };
  const mcpHandler = mcp.getHttpHandler() as unknown as {
    failedAuthLimiter: { fallback: { buckets: Map<string, unknown> } };
  };

  // auth_time = now: a fresh sign-in, so the recent-login check on destructive routes passes.
  const authTime = Math.floor(Date.now() / 1000);
  const tokens = {
    a: await jwt.sign({ sub: USER_A, auth_time: authTime }),
    b: await jwt.sign({ sub: USER_B, auth_time: authTime }),
    stale: await jwt.sign({ sub: USER_B, auth_time: authTime - 3600 }),
    expired: await jwt.sign({ sub: USER_A }, { expiresIn: "-1h" }),
    dev: DEV_BYPASS_TOKEN,
  };

  const agent = () => request(app.getHttpServer());
  return {
    app,
    dataSource: app.get(DataSource),
    tokens,
    receiptStore,
    tokenFor: (userId) => jwt.sign({ sub: userId, auth_time: Math.floor(Date.now() / 1000) }),
    call(method, path, token, body) {
      let req = agent()[method](path);
      if (token) {
        req = req.set("Authorization", `Bearer ${token}`);
      }
      return body ? req.send(body) : req;
    },
    upload(path, token, bytes, contentType, filename, method = "put") {
      let req = agent()[method](path).set("Content-Type", contentType);
      if (token) {
        req = req.set("Authorization", `Bearer ${token}`);
      }
      if (filename) {
        req = req.set(RECEIPT_FILENAME_HEADER, encodeURIComponent(filename));
      }
      return req.send(bytes);
    },
    signIn: (userId, extraClaims = {}) =>
      jwt.sign({ ...extraClaims, sub: userId, auth_time: Math.floor(Date.now() / 1000) }),
    async resetRateLimits() {
      (rateLimitStore as unknown as { buckets: Map<string, unknown> }).buckets.clear();
      // The sensitive buckets and the /mcp failed-auth limiter (10 failures a minute per IP,
      // cleared at most once per window) live in the shared Postgres store (BE-07), so a test that
      // expects several 401s starts from an empty table, and from an empty in-memory fallback.
      await app.get(DataSource).query(`DELETE FROM "rate_limit_buckets"`);
      mcpHandler.failedAuthLimiter.fallback.buckets.clear();
    },
    async close() {
      // The last test's /mcp audit write may still run: closing the pool under it fails it.
      await Promise.all(pendingAuditWrites);
      await app.close();
      warnSpy.mockRestore();
      for (const key of Object.keys(process.env)) {
        if (!(key in savedEnv)) {
          delete process.env[key];
        }
      }
      Object.assign(process.env, savedEnv);
      if (responseViolations.size > 0) {
        throw new Error(
          `contract response violations (E21):\n${[...responseViolations].sort().join("\n")}`,
        );
      }
    },
  };
}

/**
 * `routeId path code` lines from a `contract_response_violation` log line (E21), else none. Shared
 * by the authz and contract suites so both fail on a 2xx body that breaks the contract.
 */
export function parseResponseViolation(message: unknown): Array<string> {
  // A crash inside the checker means the body was never checked: fail on it too.
  if (String(message).startsWith("contract response check failed")) {
    return [String(message)];
  }
  try {
    const entry: unknown = JSON.parse(String(message));
    if (
      typeof entry !== "object" ||
      entry === null ||
      !("event" in entry) ||
      entry.event !== "contract_response_violation"
    ) {
      return [];
    }
    const routeId: unknown = "routeId" in entry ? entry.routeId : undefined;
    // A missing or malformed issue list made the old `.map` throw into the catch below: none.
    if (!("issues" in entry) || !Array.isArray(entry.issues)) {
      return [];
    }
    const issues: Array<unknown> = entry.issues;
    const lines: Array<string> = [];
    for (const issue of issues) {
      // The old `issue.path` threw on null (none for the whole list) and read undefined off
      // any other primitive.
      if (issue === null) {
        return [];
      }
      if (typeof issue !== "object") {
        lines.push(`${String(routeId)} undefined undefined`);
        continue;
      }
      const path: unknown = "path" in issue ? issue.path : undefined;
      const code: unknown = "code" in issue ? issue.code : undefined;
      lines.push(`${String(routeId)} ${String(path)} ${String(code)}`);
    }
    return lines;
  } catch {
    return [];
  }
}

/**
 * Lets AI read `dataSets` (all of them by default) for each user, as the AI data access settings
 * would. Minting an MCP token, the context pack and Ask all need at least one set (20 Dec 2026).
 */
export async function shareWithAi(
  dataSource: DataSource,
  userIds: ReadonlyArray<string>,
  dataSets: ReadonlyArray<AiDataSet> = AI_DATA_SETS,
): Promise<void> {
  await dataSource.getRepository(AiDataAccess).upsert(
    userIds.map((userId) => ({ userId, dataSets: [...dataSets] })),
    ["userId"],
  );
}

/** Empties every entity table (derived from the entity metadata, so a new entity is included). */
export async function truncateAll(dataSource: DataSource): Promise<void> {
  // A /mcp audit row can still be on its way when the previous test ends. Its transaction takes the
  // write fence (reads the tombstone table) and then inserts, while the TRUNCATE locks every table
  // in its own order, so the two would deadlock. recordAudit never rejects (it logs a failure).
  await Promise.all(pendingAuditWrites);
  // audit_events refuses TRUNCATE (SEC-F); the helper deletes its rows the allowed way.
  await emptyEntityTables(dataSource);
  await seedTermsAcceptance(dataSource, HARNESS_USERS);
}

/** /mcp audit writes started and not yet finished, across every harness in this process. */
const pendingAuditWrites = new Set<Promise<void>>();

/**
 * An error body without its `requestId` (BE-09): every response has its own id, so "identical to
 * not-found" compares everything else. Asserts the id is there, so the envelope is checked too.
 */
export function sansRequestId(body: unknown): unknown {
  if (body === null || typeof body !== "object" || Array.isArray(body)) {
    return body;
  }
  const requestId: unknown = "requestId" in body ? body.requestId : undefined;
  if (typeof requestId !== "string" || requestId.length === 0) {
    throw new Error(`error body has no requestId: ${JSON.stringify(body)}`);
  }
  return Object.fromEntries(Object.entries(body).filter(([key]) => key !== "requestId"));
}

/**
 * Since BE-09 request bodies are strict: a body carrying `id` or `userId` (probeBody) is a 400
 * `validation_failed` naming both keys, before any handler or database work.
 */
export function expectProbeRejected(res: { status: number; body: unknown }, prefix = "body"): void {
  const body = res.body;
  const fields = typeof body === "object" && body !== null ? body : {};
  const code: unknown = "code" in fields ? fields.code : undefined;
  const issues: Array<unknown> =
    "issues" in fields && Array.isArray(fields.issues) ? fields.issues : [];
  if (res.status !== 400 || code !== "validation_failed") {
    throw new Error(`expected a 400 validation_failed, got ${res.status} ${JSON.stringify(body)}`);
  }
  for (const key of ["id", "userId"]) {
    const path = `${prefix}.${key}`;
    const named = issues.some(
      (i) =>
        typeof i === "object" &&
        i !== null &&
        "path" in i &&
        i.path === path &&
        "code" in i &&
        i.code === "unrecognized_keys",
    );
    if (!named) {
      throw new Error(`expected an unrecognized_keys issue at ${path}: ${JSON.stringify(body)}`);
    }
  }
}
