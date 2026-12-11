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
  reportSender,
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

interface ActionResult {
  success: boolean;
  error?: string;
}

export interface FeedbackReportItemProps {
  report: FeedbackReportDto;
}

/**
 * One note in the owner's inbox: what was sent, who sent it (their sign-in email, so he can reply
 * himself), its status, a prefilled GitHub "new issue" link (kind and message only) and the
 * GitHub issue and Trello card it is linked to. Each change sends the version it read (If-Match).
 */
export const FeedbackReportItem: FC<FeedbackReportItemProps> = ({ report }) => {
  const update = useFetcher<ActionResult>();
  const remove = useFetcher<ActionResult>();
  const [github, setGithub] = useState(report.githubIssueUrl ?? "");
  const [trello, setTrello] = useState(report.trelloCardUrl ?? "");
  const [triedLinks, setTriedLinks] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // A saved change (here or elsewhere) reloads the inbox: show the links as saved. Adjusted
  // while rendering, as React advises for state that follows a prop, not in an effect.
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

  const updateError =
    update.state === "idle" && update.data && !update.data.success
      ? (update.data.error ?? "That did not work. Try again.")
      : null;
  const removeError =
    remove.state === "idle" && remove.data && !remove.data.success
      ? (remove.data.error ?? "That did not work. Try again.")
      : null;
  const saving = update.state !== "idle";
  const kind = FEEDBACK_KIND_LABEL[report.kind];

  const setStatus = (next: string) => {
    const parsed = FeedbackStatus.safeParse(next);
    if (!parsed.success || parsed.data === report.status) {
      return;
    }
    void update.submit(
      { intent: "status", id: report.id, version: report.updatedAt, status: parsed.data },
      { method: "POST", action: FEEDBACK_INBOX_ACTION },
    );
  };

  const saveLinks = (event: FormEvent) => {
    event.preventDefault();
    setTriedLinks(true);
    const githubOk = githubValue === "" || GITHUB_ISSUE_URL_PATTERN.test(githubValue);
    const trelloOk = trelloValue === "" || TRELLO_CARD_URL_PATTERN.test(trelloValue);
    if (!githubOk || !trelloOk || saving) {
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
        <span className={reportMeta()}>
          {`${formatInviteDate(report.createdAt)} · ${report.source} · ${PLATFORM_LABEL[report.platform]} ${report.appVersion}`}
        </span>
      </div>
      <p className={reportSender()}>{report.senderEmail ?? "No email on record"}</p>
      <p className={reportMessage()}>{report.message}</p>

      <div className={reportControls()}>
        <FormField label="Status">
          {(field) => (
            <Select
              {...controlProps(field)}
              disabled={saving}
              options={FEEDBACK_STATUS_OPTIONS}
              value={report.status}
              onChange={(event) => setStatus(event.target.value)}
            />
          )}
        </FormField>
      </div>

      <form className={reportLinksForm()} noValidate onSubmit={saveLinks}>
        <div className={reportControls()}>
          <FormField error={githubError} label="GitHub issue link" optional>
            {(field) => (
              <TextInput
                {...controlProps(field)}
                autoComplete="off"
                inputMode="url"
                placeholder="https://github.com/…/issues/12"
                type="url"
                value={github}
                onChange={(event) => setGithub(event.target.value)}
              />
            )}
          </FormField>
          <FormField error={trelloError} label="Trello card link" optional>
            {(field) => (
              <TextInput
                {...controlProps(field)}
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
            {saving ? "Saving…" : "Save links"}
          </Button>
          <Button asChild size="sm" variant="outline">
            <a
              href={githubIssueLink(report.kind, report.message)}
              rel="noopener noreferrer"
              target="_blank"
            >
              Make GitHub issue
              <VisuallyHidden> (opens in a new tab)</VisuallyHidden>
              <Icon icon={ExternalLink} size="sm" />
            </a>
          </Button>
          <Button size="sm" type="button" variant="dangerSubtle" onClick={() => setDeleting(true)}>
            <Icon icon={Trash2} size="sm" stamp="small" />
            Delete
          </Button>
        </div>
      </form>

      <ConfirmDialog
        confirmLabel="Delete"
        description="It is removed from the inbox for good. A linked GitHub issue or Trello card stays."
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
