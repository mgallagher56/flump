import {
  FeedbackStatus,
  GITHUB_ISSUE_URL_PATTERN,
  TRELLO_CARD_URL_PATTERN,
} from "@flump/api-contract";
import type { FeedbackReportDto } from "@flump/api-contract";
import { Trash2 } from "@flump/icons/web";
import {
  Button,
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
import { FEEDBACK_KIND_LABEL, githubIssueLink } from "../../githubIssue";
import {
  reportActions,
  reportControls,
  reportHeader,
  reportItem,
  reportKind,
  reportLinksForm,
  reportMessage,
  reportMeta,
  reportNote,
  reportNoteLabel,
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

export const STATUS_SAVE_ERROR = "We could not save the status. Nothing has changed. Try again.";
export const LINKS_SAVE_ERROR = "We could not save the links. Nothing has changed. Try again.";
export const DELETE_ERROR = "We could not delete this feedback. It is still here. Try again.";

export const PUBLIC_SUMMARY_HINT =
  "Write it in your own words. Make GitHub issue uses only this and the kind, never the note or who sent it.";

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
 * The status is sent only when Save status is pressed, so arrow keys on the closed select cannot
 * send several changes. Every control's name carries the note's kind and date, as each row has
 * the same controls.
 */
export const FeedbackReportItem: FC<FeedbackReportItemProps> = ({ report }) => {
  // One fetcher per kind of change, keyed by note, so each shows its own error.
  const statusUpdate = useFetcher<ActionResult>({ key: `feedback-status-${report.id}` });
  const update = useFetcher<ActionResult>({ key: `feedback-links-${report.id}` });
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
  const statusError = failure(statusUpdate, STATUS_SAVE_ERROR);
  const updateError = failure(update, LINKS_SAVE_ERROR);
  const removeError = failure(remove, DELETE_ERROR);
  const savingStatus = statusUpdate.state !== "idle";
  const saving = update.state !== "idle";
  // Both changes send the version they read, so one waits for the other to land.
  const busy = savingStatus || saving;
  const kind = FEEDBACK_KIND_LABEL[report.kind];
  const date = formatInviteDate(report.createdAt);
  // Read after each control's own label or text: "Status Bug note, 11 Dec 2026".
  const nameId = `feedback-${report.id}-name`;
  const named = (labelId: string) => `${labelId} ${nameId}`;
  const statusId = `feedback-${report.id}-status`;
  const githubId = `feedback-${report.id}-github`;
  const trelloId = `feedback-${report.id}-trello`;
  const summaryId = `feedback-${report.id}-summary`;
  const noteLabelId = `feedback-${report.id}-note`;
  const summaryValue = summary.trim();
  const forThisNote = <VisuallyHidden>{` ${kind} note, ${date}`}</VisuallyHidden>;

  const saveStatus = (event: FormEvent) => {
    event.preventDefault();
    const parsed = FeedbackStatus.safeParse(status);
    if (!parsed.success || parsed.data === report.status || busy) {
      return;
    }
    void statusUpdate.submit(
      { intent: "status", id: report.id, version: report.updatedAt, status: parsed.data },
      { method: "POST", action: FEEDBACK_INBOX_ACTION },
    );
  };

  const saveLinks = (event: FormEvent) => {
    event.preventDefault();
    setTriedLinks(true);
    const githubOk = githubValue === "" || GITHUB_ISSUE_URL_PATTERN.test(githubValue);
    const trelloOk = trelloValue === "" || TRELLO_CARD_URL_PATTERN.test(trelloValue);
    if (!githubOk || !trelloOk || busy) {
      return;
    }
    void update.submit(
      {
        intent: "links",
        id: report.id,
        version: report.updatedAt,
        githubIssueUrl: githubValue,
        trelloCardUrl: trelloValue,
      },
      { method: "POST", action: FEEDBACK_INBOX_ACTION },
    );
  };

  return (
    <li className={reportItem()}>
      <div className={reportHeader()}>
        <span className={reportKind()}>{kind}</span>
        {/* Hidden: read only as part of the names of this note's controls. */}
        <span hidden id={nameId}>{`${kind} note, ${date}`}</span>
        <span className={reportMeta()}>
          {`${date} · ${report.source} · ${PLATFORM_LABEL[report.platform]} ${report.appVersion}`}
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

      <form className={reportLinksForm()} noValidate onSubmit={saveStatus}>
        <div className={reportControls()}>
          <FormField id={statusId} label="Status">
            {(field) => (
              <Select
                {...controlProps(field)}
                aria-labelledby={named(`${statusId}-label`)}
                disabled={savingStatus}
                options={FEEDBACK_STATUS_OPTIONS}
                value={status}
                onChange={(event) => setStatus(event.target.value)}
              />
            )}
          </FormField>
        </div>
        {statusError ? <InlineAlert tone="danger">{statusError}</InlineAlert> : null}
        <div className={reportActions()}>
          <Button disabled={busy} size="sm" type="submit" variant="outline">
            {savingStatus ? "Saving…" : "Save status"}
            {forThisNote}
          </Button>
        </div>
      </form>

      <form className={reportLinksForm()} noValidate onSubmit={saveLinks}>
        <div className={reportControls()}>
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
          <Button disabled={busy} size="sm" type="submit" variant="outline">
            {saving ? "Saving…" : "Save links"}
            {forThisNote}
          </Button>
          {summaryValue ? (
            <Button asChild size="sm" variant="outline">
              <a
                href={githubIssueLink(report.kind, summaryValue)}
                rel="noopener noreferrer"
                target="_blank"
              >
                Make GitHub issue
                <VisuallyHidden>{` ${kind} note, ${date} (opens in a new tab)`}</VisuallyHidden>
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
    </li>
  );
};
