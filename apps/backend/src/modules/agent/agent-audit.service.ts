import { createHmac } from "node:crypto";
import { PAGE_LIMITS } from "@flump/api-contract";
import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import type { Repository } from "typeorm";
import { keysetPage } from "../../contract/pagination";
import type { KeysetOrder, Page, PageRequest } from "../../contract/pagination";
import { AGENT_AUDIT_OUTCOMES, AgentAuditEvent } from "../../entities/agent-audit-event.entity";
import type { AgentAuditOutcome } from "../../entities/agent-audit-event.entity";

export interface AgentAuditInput {
  userId: string;
  tokenId?: string | null;
  /** The OAuth connection that made the call; null for a PAT. */
  connectionId?: string | null;
  clientName?: string | null;
  toolName: string;
  scopesUsed?: Array<string>;
  outcome: AgentAuditOutcome;
  errorCode?: string | null;
  latencyMs: number;
  responseBytes: number;
  /** The tool arguments. Only their HMAC is stored, never the arguments themselves. */
  args?: unknown;
  /** A fingerprint already made with `fingerprint()` (the MCP handler's hook). Used when `args` is absent. */
  argsFingerprint?: string | null;
}

/** One row of GET /mcp-tokens/:id/activity: identifiers and timings, no fingerprint. */
export interface AgentAuditActivity {
  id: string;
  toolName: string;
  outcome: AgentAuditOutcome;
  errorCode: string | null;
  scopesUsed: Array<string>;
  clientName: string | null;
  latencyMs: number;
  responseBytes: number;
  createdAt: string;
}

const INT_MAX = 2_147_483_647;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TOOL_NAME = /^[a-z][a-z0-9_]{0,63}$/;
const ERROR_CODE = /^[A-Za-z0-9_.-]{1,64}$/;
const SCOPE = /^[a-z][a-z:_-]{0,63}$/;
const HEX64 = /^[0-9a-f]{64}$/;

/** Newest first, with the primary key as tiebreak for rows that share a timestamp. */
const ACTIVITY_ORDER: KeysetOrder = {
  keys: [
    { column: '"e"."created_at"', kind: "timestamp" },
    { column: '"e"."id"', kind: "uuid" },
  ],
  direction: "DESC",
};

/** JSON with object keys sorted at every level, so equal arguments always hash the same. */
function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map((v) => canonicalJson(v ?? null)).join(",")}]`;
  }
  if (value && typeof value === "object") {
    const fields = new Map<string, unknown>(Object.entries(value));
    const entries = [...fields.keys()]
      .filter((k) => fields.get(k) !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonicalJson(fields.get(k))}`);
    return `{${entries.join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

/** Client names are self-reported: keep a short identifier-like token, never free text. */
function safeClientName(raw: unknown): string | null {
  if (typeof raw !== "string") {
    return null;
  }
  const cleaned = raw
    .replaceAll(/[^A-Za-z0-9 ._/-]/g, "")
    .trim()
    .slice(0, 64);
  return cleaned.length > 0 ? cleaned : null;
}

const clampInt = (n: unknown): number =>
  typeof n === "number" && Number.isFinite(n) ? Math.min(INT_MAX, Math.max(0, Math.round(n))) : 0;

/** The transaction manager `record` writes through: the audit row's insert. */
interface AgentAuditManager {
  getRepository(target: typeof AgentAuditEvent): Pick<Repository<AgentAuditEvent>, "insert">;
}

/** What the service uses of its repository: the activity list's query, and the insert's transaction. */
export type AgentAuditRepo = Pick<Repository<AgentAuditEvent>, "createQueryBuilder"> & {
  manager: { transaction<R>(work: (manager: AgentAuditManager) => Promise<R>): Promise<R> };
};

/**
 * The agent audit trail (E17-N17): one row per MCP `tools/call`, identifiers and timings only.
 * McpService feeds it from the in-process MCP handler (E17 re-plan PR D), so a client cannot skip
 * it; GET /mcp-tokens/:id/activity reads it.
 */
@Injectable()
export class AgentAuditService {
  constructor(@InjectRepository(AgentAuditEvent) private readonly events: AgentAuditRepo) {}

  /** HMAC-SHA256 of the canonical JSON of `args` under `MCP_AUDIT_HMAC_KEY`; null when unset. */
  fingerprint(args: unknown, key = process.env.MCP_AUDIT_HMAC_KEY): string | null {
    if (!key || args === undefined) {
      return null;
    }
    return createHmac("sha256", key).update(canonicalJson(args)).digest("hex");
  }

  async record(input: AgentAuditInput): Promise<void> {
    const outcome = (AGENT_AUDIT_OUTCOMES as ReadonlyArray<string>).includes(input.outcome)
      ? input.outcome
      : "error";
    const row = {
      userId: input.userId,
      tokenId: typeof input.tokenId === "string" && UUID.test(input.tokenId) ? input.tokenId : null,
      connectionId:
        typeof input.connectionId === "string" && UUID.test(input.connectionId)
          ? input.connectionId
          : null,
      clientName: safeClientName(input.clientName),
      toolName: TOOL_NAME.test(input.toolName) ? input.toolName : "unknown",
      scopesUsed: (input.scopesUsed ?? []).filter((s) => SCOPE.test(s)),
      outcome,
      errorCode:
        typeof input.errorCode === "string" && ERROR_CODE.test(input.errorCode)
          ? input.errorCode
          : null,
      latencyMs: clampInt(input.latencyMs),
      responseBytes: clampInt(input.responseBytes),
      argsFingerprint:
        input.args !== undefined
          ? this.fingerprint(input.args)
          : typeof input.argsFingerprint === "string" && HEX64.test(input.argsFingerprint)
            ? input.argsFingerprint
            : null,
    };
    // A transaction, so on /mcp (run as the token's user) the insert takes the user-data write fence.
    await this.events.manager.transaction((m) => m.getRepository(AgentAuditEvent).insert(row));
  }

  /**
   * One page of a token's audit rows, newest first (GET /mcp-tokens/:id/activity). The caller
   * must have checked that the token is the user's; the user id is in the filter as well, so a
   * token id alone never reaches another user's rows. Never returns the argument fingerprint.
   *
   * Paged like every other list (BE-16, audit N10): keyset on (created_at, id), read at full
   * (microsecond) precision, so rows that share a timestamp are neither skipped nor repeated
   * across pages.
   */
  async listForToken(
    userId: string,
    tokenId: string,
    page: PageRequest = { limit: PAGE_LIMITS.activity.default },
  ): Promise<Page<AgentAuditActivity>> {
    const qb = this.events
      .createQueryBuilder("e")
      .where("e.userId = :userId", { userId })
      .andWhere("e.tokenId = :tokenId", { tokenId });
    const { items, nextCursor } = await keysetPage(qb, ACTIVITY_ORDER, page);
    return {
      items: items.map((r) => ({
        id: r.id,
        toolName: r.toolName,
        outcome: r.outcome,
        errorCode: r.errorCode,
        scopesUsed: r.scopesUsed.filter(Boolean),
        clientName: r.clientName,
        latencyMs: r.latencyMs,
        responseBytes: r.responseBytes,
        createdAt: r.createdAt.toISOString(),
      })),
      nextCursor,
    };
  }
}
