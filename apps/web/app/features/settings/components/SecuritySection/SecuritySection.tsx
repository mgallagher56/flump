import { SECURITY, SETTINGS } from "@flump/copy/settings";
import { KeyRound, ShieldCheck } from "@flump/icons/web";
import { Button, Card, Icon, PageSection, useOptionalToast } from "@repo/ui";
import { useState } from "react";
import type { FC } from "react";
import { actionRow, actionWords, statusText } from "~/components/structure/sectionLayout.styles";
import { StaySignedIn } from "~/features/settings/components/StaySignedIn/StaySignedIn";
import { SECURITY_SECTION_ID } from "~/features/settings/securityPath";
import { useUserProfile } from "~/hooks/useUserProfile";
import { passwordCard } from "./SecuritySection.styles";

export const SecuritySection: FC = () => {
  const { sendPasswordResetEmail } = useUserProfile();
  const toast = useOptionalToast()?.toast;
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);
  const [sendingResetEmail, setSendingResetEmail] = useState(false);

  const handleSendResetEmail = async () => {
    setPasswordError(null);
    setPasswordSuccess(null);
    setSendingResetEmail(true);
    try {
      await sendPasswordResetEmail();
      setPasswordSuccess("We have emailed you a link to choose a new password.");
      toast?.({ title: "Email sent", tone: "positive" });
    } catch {
      setPasswordError("We could not send the email. Your password is unchanged. Try again.");
    } finally {
      setSendingResetEmail(false);
    }
  };

  return (
    <PageSection
      description={SECURITY.webDescription}
      headingId="security-heading"
      icon={ShieldCheck}
      id={SECURITY_SECTION_ID}
      title={SETTINGS.security}
      tone="neutral"
    >
      <Card grain="standard" className={passwordCard()}>
        <div className={actionRow()}>
          <p className={actionWords()}>We will email you a link to choose a new password.</p>
          <Button
            data-testid="change-password-trigger"
            id="change-password-trigger"
            pending={sendingResetEmail}
            size="sm"
            type="button"
            variant="secondary"
            onClick={() => void handleSendResetEmail()}
          >
            <Icon icon={KeyRound} size="sm" stamp="small" />
            {SECURITY.changePassword}
          </Button>
        </div>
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
      <StaySignedIn />
    </PageSection>
  );
};
