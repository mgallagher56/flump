import { SECURITY } from "@flump/copy/settings";
import { KeyRound, ListChecks, Mail, UserPlus } from "@flump/icons/web";
import { Button, Card, Icon, PageSection, useOptionalToast } from "@repo/ui";
import { cx } from "@repo/ui/styled-system/css";
import { useState } from "react";
import type { FC } from "react";
import { Link, useFetcher } from "react-router";
import { LegalNoticeSection } from "~/features/settings/components/LegalNoticeSection/LegalNoticeSection";
import { LEGAL_NOTICES_INTENT } from "~/features/settings/legalNotices";
import type { LegalNoticesActionData } from "~/features/settings/legalNotices";
import {
  accountEmail,
  accountLabel,
  sectionCard,
  sectionLead,
  statusText,
  tabStack,
} from "~/features/settings/settings.styles";
import { useUserProfile } from "~/hooks/useUserProfile";
import { accountIcon, accountIdentity, accountRow, buttonRow } from "./SecurityTab.styles";

export interface SecurityTabProps {
  /** The sign-in email shown to the person. */
  email?: string | null;
  /** True for a beta admin: sections link to the invites (while the beta is invite-only), feedback
   * and rollout pages. */
  isBetaAdmin?: boolean;
  /** False while anyone may sign up, when there is nothing to invite people to. */
  isInviteOnly?: boolean;
}

/**
 * How you sign in (password reset by email) and, for a beta admin, three sections nobody else sees:
 * invites, the feedback inbox and rollout, and the legal change emails.
 */
export const SecurityTab: FC<SecurityTabProps> = ({
  email,
  isBetaAdmin = false,
  isInviteOnly = true,
}) => {
  const { sendPasswordResetEmail } = useUserProfile();
  // A toast as well as the status line; a no-op when rendered without a ToastProvider.
  const toast = useOptionalToast()?.toast;
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);
  const [sendingResetEmail, setSendingResetEmail] = useState(false);

  const handleSendResetEmail = async () => {
    setPasswordError(null);
    setPasswordSuccess(null);
    setSendingResetEmail(true);
    try {
      // Fixed copy on success too: the server's message is never shown (COPY-AUDIT PR 9).
      await sendPasswordResetEmail();
      setPasswordSuccess("We have emailed you a link to choose a new password.");
      toast?.({ title: "Email sent", tone: "positive" });
    } catch {
      // Never a raw server message (COPY-AUDIT PR 9).
      setPasswordError("We could not send the email. Your password is unchanged. Try again.");
    } finally {
      setSendingResetEmail(false);
    }
  };

  return (
    <div className={tabStack()} id="settings-security-tab" data-testid="settings-security-tab">
      <PageSection
        description={SECURITY.webDescription}
        headingId="sign-in-heading"
        icon={KeyRound}
        id="settings-sign-in"
        title={SECURITY.title}
        tone="neutral"
      >
        <Card grain="standard" className={sectionCard()}>
          <div className={accountRow()}>
            <div className={accountIdentity()}>
              <span aria-hidden="true" className={accountIcon()}>
                <Icon icon={Mail} size="md" />
              </span>
              <div>
                <p className={accountLabel()}>{SECURITY.email}</p>
                <div
                  className={accountEmail()}
                  data-testid="user-email-display"
                  id="user-email-display"
                >
                  {/* No "Verified" badge: nothing here reads the provider's verified flag (ruling 4). */}
                  <span>{email || SECURITY.emailNotSet}</span>
                </div>
              </div>
            </div>
            <Button
              data-testid="change-password-trigger"
              id="change-password-trigger"
              pending={sendingResetEmail}
              size="sm"
              type="button"
              variant="outline"
              onClick={() => void handleSendResetEmail()}
            >
              <Icon icon={KeyRound} size="sm" stamp="small" />
              {SECURITY.changePassword}
            </Button>
          </div>
          <p className={sectionLead()}>We will email you a link to choose a new password.</p>
          {passwordSuccess ? (
            <p
              className={statusText({ tone: "positive" })}
              data-testid="password-reset-status"
              id="password-reset-status"
              // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a live region on the existing element; <output> is a form-associated element and would change the markup and accessibility tree.
              role="status"
            >
              {passwordSuccess}
            </p>
          ) : null}
          {passwordError ? (
            <p
              className={statusText({ tone: "danger" })}
              data-testid="password-reset-error"
              id="password-reset-error"
              role="alert"
            >
              {passwordError}
            </p>
          ) : null}
        </Card>
      </PageSection>

      {isBetaAdmin && isInviteOnly ? (
        <PageSection
          description="Create invite links and choose who can use Flump during the private test."
          icon={UserPlus}
          id="settings-invites"
          title="Invites"
          tone="neutral"
        >
          <Card grain="standard" className={sectionCard()}>
            <div>
              <Button asChild variant="outline">
                <Link to="/app/invites">Manage invites</Link>
              </Button>
            </div>
          </Card>
        </PageSection>
      ) : null}

      {isBetaAdmin ? (
        <PageSection
          description="Only you see this. Read the feedback people send, and switch areas on in stages."
          icon={ListChecks}
          id="settings-feedback-rollout"
          title="Feedback and rollout"
          tone="neutral"
        >
          <Card grain="standard" className={cx(sectionCard(), buttonRow())}>
            <Button asChild variant="outline">
              <Link to="/app/feedback">Open feedback inbox</Link>
            </Button>
            <Button asChild variant="outline">
              <Link to="/app/features">Manage rollout</Link>
            </Button>
          </Card>
        </PageSection>
      ) : null}

      {isBetaAdmin ? <LegalNoticeSettings /> : null}
    </div>
  );
};

/** The legal change emails section, wired to the settings route action. */
const LegalNoticeSettings: FC = () => {
  const fetcher = useFetcher<LegalNoticesActionData>();
  const submit = (document: string, dryRun: boolean) => {
    void fetcher.submit(
      { intent: LEGAL_NOTICES_INTENT, document, dryRun: String(dryRun) },
      { method: "post" },
    );
  };
  const answer = fetcher.state === "idle" ? fetcher.data : undefined;
  return (
    <LegalNoticeSection
      error={answer && "error" in answer ? answer.error : null}
      pending={fetcher.state !== "idle"}
      result={answer && "result" in answer ? answer.result : null}
      onCheck={(document) => submit(document, true)}
      onSend={(document) => submit(document, false)}
    />
  );
};
