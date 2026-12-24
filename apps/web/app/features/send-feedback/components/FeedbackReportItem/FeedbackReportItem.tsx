import {
  FeedbackStatus,
  GITHUB_ISSUE_URL_PATTERN,
  TRELLO_CARD_URL_PATTERN,
} from "@flump/api-contract";
import type { FeedbackReportDto } from "@flump/api-contract";
import { FEEDBACK_KIND_NAME } from "@flump/copy/feedback";
import { Trash2 } from "@flump/icons/web";
import {
  Button,
  Card,
  ConfirmDialog,
  controlProps,
  FormField,
  Icon,
  InlineAlert,
  Select,
  TextInput,
  VisuallyHidden,
} from "@repo/ui";
import { ExternalLink } from "lucide-react";
import { useState } from "react";
import type { FC, FormEvent } from "react";
import { useFetcher } from "react-router";
import { formatInviteDate } from "~/features/invites/inviteFormat";
import { feedbackPageName } from "../../feedbackPageName";
import { githubIssueLink } from "../../githubIssue";
import {
  reportActions,
  reportControls,
  reportHeader,
  reportItem,
  reportKind,
  reportForm,
  reportMessage,
  reportMeta,
  reportNote,
  reportNoteLabel,
  reportSaved,
  reportSummaryField,
  reportIssueIdle,
  reportSender,
  reportSummaryGrid,
} from "./FeedbackReportItem.styles";

/** The inbox route, whose action sets the status and links and deletes a note. */
export const FEEDBACK_INBOX_ACTION = "/app/feedback";

export const FEEDBACK_STATUS_OPTIONS: ReadonlyArray<{ value: FeedbackStatus; label: string }> = [
  { value: "new", label: "New" },
  { value: "accepted", label: "Accepted" },
  { value: "dismissed", label: "Dismissed" },
];

const PLATFORM_LABEL: Record<FeedbackReportDto["platform"], string> = {
  web: "Web",
  ios: "iPhone",
  android: "Android",
};

export const GITHUB_LINK_ERROR = "Enter a link like https://github.com/owner/repo/issues/12";
export const TRELLO_LINK_ERROR = "Enter a link like https://trello.com/c/AbCd1234";

export const SAVE_ERROR = "We could not save the status and links. Nothing has changed. Try again.";
export const DELETE_ERROR = "We could not delete this feedback. It is still here. Try again.";

export const PUBLIC_SUMMARY_HINT =
  "Write it in your own words. The GitHub issue holds only this and the kind. It never holds the note or who sent it.";

export const DELETE_DESCRIPTION =
  "It is removed from the inbox for good. Notes are also deleted 12 months after they are sent. A linked GitHub issue or Trello card stays.";

interface ActionResult {
  success: boolean;
  error?: string;
}

export interface FeedbackReportItemProps {
  report: FeedbackReportDto;
}

/**
 * One note in the owner's inbox: what was sent, who sent it (their sign-in email, so he can reply
 * himself), its status, a public summary he writes beside the note, a prefilled GitHub "new issue"
 * link (kind and his summary only, never the sender's words: owner, 11 Dec 2026) and the GitHub
 * issue and Trello card it is linked to. The summary is not stored: it lives in this row only.
 * Each change sends the version it read (If-Match).
 * One Save sends the status and both links together, only when pressed, so arrow keys on the
 * closed select cannot send several changes. The kind reads in the sender's own words. Every control's name carries the note's kind and date, as each row has
 * the same controls.
 */
export const FeedbackReportItem: FC<FeedbackReportItemProps> = ({ report }) => {
  // One fetcher per kind of change, keyed by note, so each shows its own error.
  const update = useFetcher<ActionResult>({ key: `feedback-update-${report.id}` });
  const remove = useFetcher<ActionResult>({ key: `feedback-delete-${report.id}` });
  const [status, setStatus] = useState<string>(report.status);
  const [github, setGithub] = useState(report.githubIssueUrl ?? "");
  const [trello, setTrello] = useState(report.trelloCardUrl ?? "");
  const [triedLinks, setTriedLinks] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [summary, setSummary] = useState("");

  // A saved change (here or elsewhere) reloads the inbox: show the status and links as saved. Adjusted
  // while rendering, as React advises for state that follows a prop, not in an effect.
  const [shownStatus, setShownStatus] = useState(report.status);
  if (shownStatus !== report.status) {
    setShownStatus(report.status);
    setStatus(report.status);
  }
  const savedLinks = `${report.githubIssueUrl ?? ""}\n${report.trelloCardUrl ?? ""}`;
  const [shownLinks, setShownLinks] = useState(savedLinks);
  if (shownLinks !== savedLinks) {
    setShownLinks(savedLinks);
    setGithub(report.githubIssueUrl ?? "");
    setTrello(report.trelloCardUrl ?? "");
    setTriedLinks(false);
  }

  const githubValue = github.trim();
  const trelloValue = trello.trim();
  const githubError =
    triedLinks && githubValue !== "" && !GITHUB_ISSUE_URL_PATTERN.test(githubValue)
      ? GITHUB_LINK_ERROR
      : undefined;
  const trelloError =
    triedLinks && trelloValue !== "" && !TRELLO_CARD_URL_PATTERN.test(trelloValue)
      ? TRELLO_LINK_ERROR
      : undefined;

  const failure = (fetcher: { state: string; data?: ActionResult }, fallback: string) =>
    fetcher.state === "idle" && fetcher.data && !fetcher.data.success
      ? (fetcher.data.error ?? fallback)
      : null;
  const updateError = failure(update, SAVE_ERROR);
  const removeError = failure(remove, DELETE_ERROR);
  const saving = update.state !== "idle";
  // Until something is changed again.
  const justSaved =
    !saving &&
    update.data?.success === true &&
    status === report.status &&
    `${githubValue}\n${trelloValue}` === savedLinks;
  const kind = FEEDBACK_KIND_NAME[report.kind];
  const date = formatInviteDate(report.createdAt);
  // Read after each control's own label or text: "Status for “An idea”, 11 Dec 2026".
  const name = `for “${kind}”, ${date}`;
  const nameId = `feedback-${report.id}-name`;
  const named = (labelId: string) => `${labelId} ${nameId}`;
  const statusId = `feedback-${report.id}-status`;
  const githubId = `feedback-${report.id}-github`;
  const trelloId = `feedback-${report.id}-trello`;
  const summaryId = `feedback-${report.id}-summary`;
  const noteLabelId = `feedback-${report.id}-note`;
  const summaryValue = summary.trim();
  const forThisNote = <VisuallyHidden>{` ${name}`}</VisuallyHidden>;

  const save = (event: FormEvent) => {
    event.preventDefault();
    setTriedLinks(true);
    const parsed = FeedbackStatus.safeParse(status);
    const githubOk = githubValue === "" || GITHUB_ISSUE_URL_PATTERN.test(githubValue);
    const trelloOk = trelloValue === "" || TRELLO_CARD_URL_PATTERN.test(trelloValue);
    const unchanged =
      parsed.data === report.status && `${githubValue}\n${trelloValue}` === savedLinks;
    if (!parsed.success || !githubOk || !trelloOk || unchanged || saving) {
      return;
    }
    void update.submit(
      {
        intent: "update",
        id: report.id,
        version: report.updatedAt,
        status: parsed.data,
        githubIssueUrl: githubValue,
        trelloCardUrl: trelloValue,
      },
      { method: "POST", action: FEEDBACK_INBOX_ACTION },
    );
  };

  return (
    <Card as="li" className={reportItem()} grain="standard" padding="md">
      <div className={reportHeader()}>
        <span className={reportKind()}>{kind}</span>
        {/* Hidden: read only as part of the names of this note's controls. */}
        <span hidden id={nameId}>
          {name}
        </span>
        <span className={reportMeta()}>
          {`${date} · ${feedbackPageName(report.source)} · ${PLATFORM_LABEL[report.platform]} ${report.appVersion}`}
        </span>
      </div>
      <p className={reportSender()}>{report.senderEmail ?? "No email on record"}</p>
      <div className={reportSummaryGrid()}>
        <section aria-labelledby={named(noteLabelId)} className={reportNote()}>
          <p className={reportNoteLabel()} id={noteLabelId}>
            Note as sent
          </p>
          <p className={reportMessage()}>{report.message}</p>
        </section>
        <FormField hint={PUBLIC_SUMMARY_HINT} id={summaryId} label="Public summary">
          {(field) => (
            <textarea
              aria-describedby={field.describedBy}
              aria-labelledby={named(`${summaryId}-label`)}
              className={reportSummaryField()}
              id={field.id}
              rows={4}
              value={summary}
              onChange={(event) => setSummary(event.target.value)}
            />
          )}
        </FormField>
      </div>

      <form className={reportForm()} noValidate onSubmit={save}>
        <div className={reportControls()}>
          <FormField id={statusId} label="Status">
            {(field) => (
              <Select
                {...controlProps(field)}
                aria-labelledby={named(`${statusId}-label`)}
                disabled={saving}
                options={FEEDBACK_STATUS_OPTIONS}
                value={status}
                onChange={(event) => setStatus(event.target.value)}
              />
            )}
          </FormField>
          <FormField error={githubError} id={githubId} label="GitHub issue link" optional>
            {(field) => (
              <TextInput
                {...controlProps(field)}
                aria-labelledby={named(`${githubId}-label`)}
                autoComplete="off"
                inputMode="url"
                placeholder="https://github.com/…/issues/12"
                type="url"
                value={github}
                onChange={(event) => setGithub(event.target.value)}
              />
            )}
          </FormField>
          <FormField error={trelloError} id={trelloId} label="Trello card link" optional>
            {(field) => (
              <TextInput
                {...controlProps(field)}
                aria-labelledby={named(`${trelloId}-label`)}
                autoComplete="off"
                inputMode="url"
                placeholder="https://trello.com/c/…"
                type="url"
                value={trello}
                onChange={(event) => setTrello(event.target.value)}
              />
            )}
          </FormField>
        </div>
        {updateError ? <InlineAlert tone="danger">{updateError}</InlineAlert> : null}
        <div className={reportActions()}>
          <Button disabled={saving} size="sm" type="submit" variant="outline">
            {saving ? "Saving…" : "Save"}
            {forThisNote}
          </Button>
          <output className={reportSaved()}>{justSaved ? "Saved" : ""}</output>
          {summaryValue ? (
            <Button asChild size="sm" variant="outline">
              <a
                href={githubIssueLink(report.kind, summaryValue)}
                rel="noopener noreferrer"
                target="_blank"
              >
                Make GitHub issue
                <VisuallyHidden>{` ${name} (opens in a new tab)`}</VisuallyHidden>
                <Icon icon={ExternalLink} size="sm" />
              </a>
            </Button>
          ) : (
            // Off until the owner writes a public summary: the link never carries the note itself.
            // aria-disabled, not disabled: it stays in the tab order so its hint can be reached.
            <Button
              aria-describedby={`${summaryId}-hint`}
              aria-disabled="true"
              className={reportIssueIdle()}
              size="sm"
              type="button"
              variant="outline"
              onClick={(event) => event.preventDefault()}
            >
              Make GitHub issue
              {forThisNote}
              <Icon icon={ExternalLink} size="sm" />
            </Button>
          )}
          <Button size="sm" type="button" variant="dangerSubtle" onClick={() => setDeleting(true)}>
            <Icon icon={Trash2} size="sm" stamp="small" />
            Delete
            {forThisNote}
          </Button>
        </div>
      </form>

      <ConfirmDialog
        confirmLabel="Delete"
        description={DELETE_DESCRIPTION}
        error={removeError}
        id={`delete-feedback-${report.id}`}
        open={deleting}
        pending={remove.state !== "idle"}
        pendingLabel="Deleting…"
        scope="single"
        title="Delete this feedback?"
        tone="danger"
        onConfirm={() => {
          void remove.submit(
            { intent: "delete", id: report.id },
            { method: "POST", action: FEEDBACK_INBOX_ACTION },
          );
        }}
        onOpenChange={setDeleting}
      />
    </Card>
  );
};
