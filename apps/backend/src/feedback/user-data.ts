import { FeedbackReport } from "../entities/feedback-report.entity";
import { GIVEN_ONCE, table } from "../user-data/user-data";

export const FEEDBACK_REPORTS = table({
  entity: FeedbackReport,
  key: "feedbackReports",
  deleteOnErasure: true,
  export: {
    shape: "rows",
    columns: [
      "id",
      "kind",
      "message",
      "source",
      "appVersion",
      "platform",
      "status",
      "githubIssueUrl",
      "trelloCardUrl",
      "createdAt",
      "updatedAt",
    ],
    excluded: { userId: GIVEN_ONCE },
    orderBy: ["id"],
    batchSize: 500,
    holds: "data",
  },
  reset: {
    kind: "keep",
    reason: "a note the person sent about the app, not financial data",
  },
  valueMap: {
    noUserFacts:
      "notes the person sent about the app (Send feedback) and the owner's triage, not a fact about their money",
    columns: [
      "id",
      "userId",
      "kind",
      "message",
      "source",
      "appVersion",
      "platform",
      "status",
      "githubIssueUrl",
      "trelloCardUrl",
      "createdAt",
      "updatedAt",
    ],
  },
});
