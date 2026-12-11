import { FeedbackStatus } from "@flump/api-contract";
import type { FeedbackReportDto } from "@flump/api-contract";
import { controlProps, FormField, Select } from "@repo/ui";
import { useState } from "react";
import type { FC } from "react";
import {
  FEEDBACK_STATUS_OPTIONS,
  FeedbackReportItem,
} from "../FeedbackReportItem/FeedbackReportItem";
import { inboxEmpty, inboxFilter, inboxList, inboxRoot } from "./FeedbackInbox.styles";

const ALL = "all";

const FILTER_OPTIONS = [{ value: ALL, label: "All" }, ...FEEDBACK_STATUS_OPTIONS];

export interface FeedbackInboxProps {
  /** Newest first, as the API sends them. */
  reports: Array<FeedbackReportDto>;
  /** The filter the page opens with. Default: new notes only. */
  initialStatus?: FeedbackStatus | typeof ALL;
}

/** The owner's feedback inbox: a status filter over the list, newest first. */
export const FeedbackInbox: FC<FeedbackInboxProps> = ({ reports, initialStatus = "new" }) => {
  const [status, setStatus] = useState<string>(initialStatus);
  const shown = status === ALL ? reports : reports.filter((report) => report.status === status);
  const label = FILTER_OPTIONS.find((option) => option.value === status)?.label ?? "All";

  return (
    <div className={inboxRoot()}>
      <FormField className={inboxFilter()} label="Show">
        {(field) => (
          <Select
            {...controlProps(field)}
            options={FILTER_OPTIONS}
            value={status}
            onChange={(event) => {
              const next = event.target.value;
              setStatus(next === ALL || FeedbackStatus.safeParse(next).success ? next : ALL);
            }}
          />
        )}
      </FormField>
      {shown.length === 0 ? (
        <p className={inboxEmpty()}>
          {reports.length === 0 ? "No feedback yet." : `No feedback marked ${label.toLowerCase()}.`}
        </p>
      ) : (
        <ul aria-label={`Feedback: ${label.toLowerCase()}`} className={inboxList()}>
          {shown.map((report) => (
            <FeedbackReportItem key={report.id} report={report} />
          ))}
        </ul>
      )}
    </div>
  );
};
