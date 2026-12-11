import {
  CreateFeedbackRequest,
  FEEDBACK_ADMIN_LIST_MAX,
  FeedbackListQuery,
  issuesFromZodError,
  UpdateFeedbackReportRequest,
} from "@flump/api-contract";
import type {
  BetaAdminDeleteResponse,
  CreateFeedbackResponse,
  FeedbackReportDto,
  FeedbackReportListResponse,
  ValidationIssue,
} from "@flump/api-contract";
import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from "@nestjs/common";
import { DataSource } from "typeorm";
import type { Repository } from "typeorm";
import type { z } from "zod";
import { BetaPeopleService } from "../beta/beta-people.service";
import { withVersionClaim } from "../contract/etag";
import { FeedbackReport } from "../entities/feedback-report.entity";

const feedbackNotFound = () => new NotFoundException("Feedback not found.");

/** The 400 the contract interceptor gives, also given here so it holds with enforcement off. */
function parseOrThrow<S extends z.ZodType>(schema: S, value: unknown, part: string): z.output<S> {
  // Request schemas are strict, so an unknown key is an issue here too.
  const result = schema.safeParse(value);
  if (result.success) {
    return result.data;
  }
  // Paths and codes only: the schema messages name the rule, never the value sent.
  const issues: Array<ValidationIssue> = issuesFromZodError(result.error).map((issue) => ({
    ...issue,
    path: `${part}.${issue.path}`,
  }));
  throw new BadRequestException({
    code: "validation_failed",
    message: "Request failed validation",
    issues,
  });
}

function toDto(row: FeedbackReport, senderEmail: string | null): FeedbackReportDto {
  return {
    id: row.id,
    kind: row.kind,
    message: row.message,
    source: row.source,
    appVersion: row.appVersion,
    platform: row.platform,
    status: row.status,
    githubIssueUrl: row.githubIssueUrl,
    trelloCardUrl: row.trelloCardUrl,
    senderEmail,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/**
 * "Send feedback": a signed-in person's note, and the owner's inbox (list, triage, links, delete).
 * Logs carry ids, kinds and counts only, never the message, a link or an email address.
 */
@Injectable()
export class FeedbackService {
  private readonly logger = new Logger(FeedbackService.name);

  /**
   * `people` reads the senders' sign-in emails for the admin list; without it (unit tests that
   * only check the rows) they are null.
   */
  constructor(
    private readonly dataSource: DataSource,
    @Optional() private readonly people?: BetaPeopleService,
  ) {}

  private get repo(): Repository<FeedbackReport> {
    return this.dataSource.getRepository(FeedbackReport);
  }

  /** Stores the caller's note. Only the five contract fields are read from the body. */
  async create(userId: string, body: unknown): Promise<CreateFeedbackResponse> {
    const input = parseOrThrow(CreateFeedbackRequest, body, "body");
    // A transaction, so the insert takes the user-data write fence (an erasure cannot miss it).
    const saved = await this.dataSource.transaction((m) =>
      m.getRepository(FeedbackReport).save(
        m.getRepository(FeedbackReport).create({
          userId,
          kind: input.kind,
          message: input.message,
          source: input.source,
          appVersion: input.appVersion,
          platform: input.platform,
        }),
      ),
    );
    this.logger.log(
      `feedback_received feedbackId=${saved.id} kind=${input.kind} platform=${input.platform}`,
    );
    return { id: saved.id };
  }

  /** The inbox, newest first, at most FEEDBACK_ADMIN_LIST_MAX, with each sender's sign-in email. */
  async list(query: unknown): Promise<FeedbackReportListResponse> {
    const { status } = parseOrThrow(FeedbackListQuery, query ?? {}, "query");
    const rows = await this.repo.find({
      where: status ? { status } : {},
      order: { createdAt: "DESC", id: "DESC" },
      take: FEEDBACK_ADMIN_LIST_MAX,
    });
    const ids = [...new Set(rows.map((r) => r.userId))];
    const contacts = this.people && ids.length > 0 ? await this.people.contactsFor(ids) : null;
    return {
      reports: rows.map((r) => toDto(r, contacts?.get(r.userId)?.email ?? null)),
    };
  }

  /**
   * Sets the status and the GitHub issue and Trello card links (null removes one). With
   * `expected` (the `If-Match` version) the change is made only if the report has not changed
   * since: 412 otherwise. Unknown id: 404.
   */
  async update(id: string, body: unknown, expected: Date | undefined): Promise<FeedbackReportDto> {
    const input = parseOrThrow(UpdateFeedbackReportRequest, body, "body");
    const patch: Partial<Pick<FeedbackReport, "status" | "githubIssueUrl" | "trelloCardUrl">> = {};
    if (input.status !== undefined) {
      patch.status = input.status;
    }
    if (input.githubIssueUrl !== undefined) {
      patch.githubIssueUrl = input.githubIssueUrl;
    }
    if (input.trelloCardUrl !== undefined) {
      patch.trelloCardUrl = input.trelloCardUrl;
    }
    const row = await withVersionClaim(
      this.repo,
      { id },
      expected,
      feedbackNotFound,
      async (repo) => {
        const result = await repo.update({ id }, patch);
        if ((result.affected ?? 0) === 0) {
          throw feedbackNotFound();
        }
        return repo.findOneByOrFail({ id });
      },
    );
    this.logger.log(
      `feedback_updated feedbackId=${id} fields=${Object.keys(patch).sort().join(",")}`,
    );
    const contacts = this.people ? await this.people.contactsFor([row.userId]) : null;
    return toDto(row, contacts?.get(row.userId)?.email ?? null);
  }

  /** Deletes a report for good. Unknown id: 404. */
  async remove(id: string): Promise<BetaAdminDeleteResponse> {
    const result = await this.repo.delete({ id });
    if ((result.affected ?? 0) === 0) {
      throw feedbackNotFound();
    }
    this.logger.log(`feedback_deleted feedbackId=${id}`);
    return { success: true };
  }
}
