import type { LegalNoticeDocument, SendLegalNoticesResponse } from "@flump/api-contract";
import { Mail, Scale } from "@flump/icons/web";
import { Button, Card, Icon, PageSection, SegmentedControl } from "@repo/ui";
import { useState } from "react";
import type { FC } from "react";
import { statusText } from "~/components/structure/sectionLayout.styles";
import { RECENT_LOGIN_MESSAGE } from "~/features/settings/account";
import { SignInAgainButton } from "~/features/settings/components/SignInAgainButton/SignInAgainButton";
import type { LegalNoticesError } from "~/features/settings/legalNotices";
import { GENERAL_SETTINGS_PATH } from "~/features/sign-in/returnPaths";
import {
  noticeActions,
  noticeCard,
  noticeCount,
  noticeDetails,
  noticeText,
} from "./LegalNoticeSection.styles";

export interface LegalNoticeSectionProps {
  /** The server's last answer (a check or a send), or null before the first. */
  result: SendLegalNoticesResponse | null;
  /** Why the last check or send gave no answer, or null. */
  error: LegalNoticesError | null;
  /** A check or send is on its way. */
  pending: boolean;
  /** Counts who is due the email (sends nothing). */
  onCheck: (document: LegalNoticeDocument) => void;
  /** Sends one batch. */
  onSend: (document: LegalNoticeDocument) => void;
}

const DOCUMENTS: ReadonlyArray<{ value: LegalNoticeDocument; label: string }> = [
  { value: "terms", label: "Terms of use" },
  { value: "privacy", label: "Privacy notice" },
];

const ERRORS: Record<LegalNoticesError, string> = {
  mail_not_configured: "Email is not set up on the server yet. Nothing was sent.",
  not_ready: "This version cannot be sent yet, or a send is already running. Try again shortly.",
  mail_rejected:
    "The email service refused to send, so the batch stopped. Check the API key and the sending domain in Resend.",
  recent_login_required: RECENT_LOGIN_MESSAGE,
  failed: "We could not do that. Try again.",
};

const count = (n: number): string => n.toLocaleString("en-GB");
const people = (n: number): string => `${count(n)} ${n === 1 ? "person" : "people"}`;

/** `2026-12-25` as `25 December 2026`: a calendar day already, so read and shown in UTC. */
const longDate = (isoDay: string): string =>
  new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(`${isoDay}T00:00:00Z`));

/**
 * For an admin: email everyone due it about the newest terms or privacy version (the terms promise
 * an email about any change that is more than a wording fix). Check first, which sends nothing and
 * shows the count; then send, confirming the count. Each send is one batch.
 */
export const LegalNoticeSection: FC<LegalNoticeSectionProps> = ({
  result,
  error,
  pending,
  onCheck,
  onSend,
}) => {
  const [document, setDocument] = useState<LegalNoticeDocument>("terms");
  // The admin closed the confirm step of this check without sending.
  const [cancelled, setCancelled] = useState<SendLegalNoticesResponse | null>(null);
  const shown = result?.document === document ? result : null;
  const canSend =
    shown !== null && shown.mailConfigured && shown.summary !== null && shown.remaining > 0;
  const confirming = shown?.dryRun === true && canSend && cancelled !== shown;

  return (
    <PageSection
      description="Email everyone about a new version of the terms or the privacy notice."
      icon={Scale}
      id="settings-legal-notices"
      title="Legal change emails"
      tone="sky"
    >
      <Card grain="standard" className={noticeCard()}>
        <SegmentedControl
          disabled={pending}
          legend="Which page changed"
          options={DOCUMENTS}
          value={document}
          onValueChange={setDocument}
        />
        <div className={noticeActions()}>
          <Button
            data-testid="legal-notice-check"
            id="legal-notice-check"
            pending={pending && !confirming}
            size="sm"
            type="button"
            variant="outline"
            onClick={() => onCheck(document)}
          >
            <Icon icon={Mail} size="sm" stamp="small" />
            Check who gets it
          </Button>
        </div>

        {shown ? (
          <div
            className={noticeDetails()}
            data-testid="legal-notice-details"
            id="legal-notice-details"
          >
            <p className={noticeText()}>
              Version {shown.version} applies from {longDate(shown.effectiveFrom)}.
            </p>
            <p className={noticeText()}>
              {shown.summary === null
                ? "This version has no change summary, so it cannot be sent. Add one to the page's version list first."
                : `What has changed: ${shown.summary}`}
            </p>
            {shown.mailConfigured ? null : (
              <p className={noticeText()}>
                Email is not set up on the server yet. Add RESEND_API_KEY and MAIL_FROM to send.
              </p>
            )}
            <p
              aria-live="polite"
              className={noticeCount()}
              data-testid="legal-notice-count"
              id="legal-notice-count"
            >
              {shown.dryRun
                ? shown.pending === 0
                  ? "Everyone has had this email."
                  : `${people(shown.pending)} will get this email.`
                : `Sent to ${people(shown.sent)}. ${count(shown.remaining)} left to send.`}
            </p>
            {!shown.dryRun && (shown.skipped > 0 || shown.failed > 0) ? (
              <p className={noticeText()}>
                {`${count(shown.skipped)} skipped (no address, or the account is being deleted). ${count(shown.failed)} could not be sent.`}
              </p>
            ) : null}
          </div>
        ) : null}

        {confirming ? (
          <div className={noticeActions()}>
            <Button
              data-testid="legal-notice-send"
              id="legal-notice-send"
              pending={pending}
              size="sm"
              type="button"
              onClick={() => onSend(document)}
            >
              Send to {people(shown.pending)}
            </Button>
            <Button
              data-testid="legal-notice-cancel"
              disabled={pending}
              id="legal-notice-cancel"
              size="sm"
              type="button"
              variant="outline"
              onClick={() => setCancelled(shown)}
            >
              Cancel
            </Button>
          </div>
        ) : null}

        {shown && !shown.dryRun && canSend ? (
          <div className={noticeActions()}>
            <Button
              data-testid="legal-notice-next"
              id="legal-notice-next"
              pending={pending}
              size="sm"
              type="button"
              onClick={() => onSend(document)}
            >
              Send the next batch
            </Button>
          </div>
        ) : null}

        {error ? (
          <p
            className={statusText({ tone: "danger" })}
            data-testid="legal-notice-error"
            id="legal-notice-error"
            role="alert"
          >
            {ERRORS[error]}
          </p>
        ) : null}
        {error === "recent_login_required" ? (
          <SignInAgainButton returnPath={GENERAL_SETTINGS_PATH} />
        ) : null}
      </Card>
    </PageSection>
  );
};
