import { AI_DATA_SETS, issuesFromZodError, UpdateAiDataAccessRequest } from "@flump/api-contract";
import type { AiDataAccessResponse, AiDataSet, ValidationIssue } from "@flump/api-contract";
import type { McpDataAccess } from "@flump/mcp";
import { BadRequestException, ConflictException, Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { DataSource, Repository } from "typeorm";
import type { EntityManager } from "typeorm";
import { recordAuditEvent } from "../../audit/audit-events";
import { assertRecentLogin } from "../../auth/recent-login";
import type { AuthenticatedUser } from "../../auth/token-verifier";
import { preconditionFailed } from "../../contract/etag";
import { AiDataAccess } from "../../entities/ai-data-access.entity";

/** 409 for an AI feature turned on, or a token made, while no data set is shared. */
export const aiDataAccessRequiredException = () =>
  new ConflictException({
    code: "ai_data_access_required",
    message: 'Choose at least one set of data AI may use, in Connect AI under "What AI can use".',
  });

/** 409 for a save made against a version that is no longer the latest. */
const staleVersionException = () =>
  new ConflictException({
    code: "conflict",
    message: "Your AI data access choices were changed somewhere else. Reload them and try again.",
  });

/** A stored row's sets, in settings order, keeping only keys this build knows (fail closed). */
function knownSets(stored: ReadonlyArray<string> | null | undefined): Array<AiDataSet> {
  const held = new Set(stored ?? []);
  return AI_DATA_SETS.filter((key) => held.has(key));
}

/** The 400 the contract interceptor gives, also given here so it holds with enforcement off. */
function parseBody(body: unknown): UpdateAiDataAccessRequest {
  const result = UpdateAiDataAccessRequest.safeParse(body);
  if (result.success) {
    return result.data;
  }
  const issues: Array<ValidationIssue> = issuesFromZodError(result.error).map((issue) => ({
    ...issue,
    path: `body.${issue.path}`,
  }));
  throw new BadRequestException({
    code: "validation_failed",
    message: "Request failed validation",
    issues,
  });
}

function toResponse(row: AiDataAccess | null): AiDataAccessResponse {
  if (row === null) {
    return { dataSets: [], showPersonalDetails: false, version: 0, updatedAt: null };
  }
  return {
    dataSets: knownSets(row.dataSets),
    showPersonalDetails: row.showPersonalDetails === true,
    version: row.version,
    updatedAt: row.updatedAt.toISOString(),
  };
}

/**
 * AI data access (owner, 20 Dec 2026): which data sets a person lets AI read, and whether personal
 * details are shown. Nothing is shared and details are hidden until the person chooses. Every read
 * goes to the database (no cache), so a set switched off is off for the very next AI request.
 */
@Injectable()
export class AiDataAccessService {
  constructor(
    @InjectRepository(AiDataAccess) private readonly repo: Repository<AiDataAccess>,
    private readonly dataSource: DataSource,
  ) {}

  /** The person's choices; nothing shared when they have never saved any. */
  async get(userId: string): Promise<AiDataAccessResponse> {
    return toResponse(await this.repo.findOne({ where: { userId } }));
  }

  /** The choices as the MCP server takes them, read fresh for this request. */
  async forMcp(userId: string): Promise<McpDataAccess> {
    const { dataSets, showPersonalDetails } = await this.get(userId);
    return { dataSets, showPersonalDetails };
  }

  /** The data sets the person shares; empty when they have never chosen. */
  async enabledSets(userId: string): Promise<Array<AiDataSet>> {
    return (await this.get(userId)).dataSets;
  }

  /** Refuses with 409 `ai_data_access_required` while no data set is shared. */
  async assertAnyShared(userId: string): Promise<Array<AiDataSet>> {
    const sets = await this.enabledSets(userId);
    if (sets.length === 0) {
      throw aiDataAccessRequiredException();
    }
    return sets;
  }

  /**
   * Saves the whole choice. `version` in the body must be the latest (0 before the first save),
   * else 409 `conflict`; an `If-Match` ETag, when sent, must match too, else 412. Every save is
   * one audit row with the keys and the switch, written in the same transaction.
   */
  async update(
    user: Pick<AuthenticatedUser, "id" | "authTime">,
    body: unknown,
    ifMatch?: Date,
  ): Promise<AiDataAccessResponse> {
    const userId = user.id;
    const input = parseBody(body);
    const saved = await this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(AiDataAccess);
      const current = await repo.findOne({
        where: { userId },
        lock: { mode: "pessimistic_write" },
      });
      if (ifMatch !== undefined && !sameMillisecond(current?.updatedAt, ifMatch)) {
        throw preconditionFailed();
      }
      if ((current?.version ?? 0) !== input.version) {
        throw staleVersionException();
      }
      const held = toResponse(current);
      if (
        input.dataSets.some((set) => !held.dataSets.includes(set)) ||
        (input.showPersonalDetails && !held.showPersonalDetails)
      ) {
        assertRecentLogin(user);
      }
      let row: AiDataAccess;
      if (current === null) {
        row = await this.insertFirst(manager, userId, input);
      } else {
        current.dataSets = [...input.dataSets];
        current.showPersonalDetails = input.showPersonalDetails;
        current.version += 1;
        row = await repo.save(current);
      }
      await recordAuditEvent(manager, {
        userId,
        action: "ai_data_access.changed",
        targetId: row.id,
        metadata: {
          dataSets: [...input.dataSets],
          showPersonalDetails: input.showPersonalDetails,
        },
      });
      return row;
    });
    return toResponse(saved);
  }

  /**
   * The first save. Two first saves at once both read no row (nothing to lock), so the insert
   * skips on the unique user id and the loser is told its version is stale.
   */
  private async insertFirst(
    manager: EntityManager,
    userId: string,
    input: UpdateAiDataAccessRequest,
  ): Promise<AiDataAccess> {
    const result = await manager
      .createQueryBuilder()
      .insert()
      .into(AiDataAccess)
      .values({
        userId,
        dataSets: [...input.dataSets],
        showPersonalDetails: input.showPersonalDetails,
        version: 1,
      })
      .orIgnore()
      .returning("*")
      .execute();
    const raw: unknown = result.raw;
    if (!Array.isArray(raw) || raw.length === 0) {
      throw staleVersionException();
    }
    return manager.getRepository(AiDataAccess).findOneOrFail({ where: { userId } });
  }
}

function sameMillisecond(stored: Date | undefined, expected: Date): boolean {
  return stored !== undefined && stored.getTime() === expected.getTime();
}
