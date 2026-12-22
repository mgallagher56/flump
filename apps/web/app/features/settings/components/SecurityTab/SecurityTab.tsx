import type { EntitlementsResponse } from "@flump/api-contract";
import { SECURITY } from "@flump/copy/settings";
import { KeyRound, Mail, UserPlus } from "@flump/icons/web";
import { Button, Card, Icon, PageSection, useOptionalToast } from "@repo/ui";
import { useState } from "react";
import type { FC } from "react";
import { Link, useFetcher } from "react-router";
import { ADMIN_PLUS_INTENT } from "~/features/plus/adminPlus";
import type { AdminPlusActionData } from "~/features/plus/adminPlus";
import { PlanSection } from "~/features/plus/components/PlanSection/PlanSection";
import { useBillingSession } from "~/features/plus/useBillingSession";
import { LegalNoticeSection } from "~/features/settings/components/LegalNoticeSection/LegalNoticeSection";
import { LEGAL_NOTICES_INTENT } from "~/features/settings/legalNotices";
import type { LegalNoticesActionData } from "~/features/settings/legalNotices";
import {
  sectionCard,
  sectionLead,
  statusText,
  tabStack,
} from "~/features/settings/settings.styles";
import { useUserProfile } from "~/hooks/useUserProfile";
import {
  accountEmail,
  accountIcon,
  accountIdentity,
  accountLabel,
  accountRow,
} from "./SecurityTab.styles";

export interface SecurityTabProps {
  /** The sign-in email shown to the person. */
  email?: string | null;
  /** True for a beta admin: a section links to the invites, feedback and rollout pages. */
  isBetaAdmin?: boolean;
  /**
   * The Flump Plus entitlement for the plan section: null when it could not be read, absent while
   * the `plus` area is off (no section then).
   */
  plan?: EntitlementsResponse | null;
  /**
   * For a beta admin, whether their own manual Plus grant exists (GET /beta/admin/plus): the
   * switch's state. Null or absent: no switch.
   */
  adminPlusEnabled?: boolean | null;
}

/**
 * How you sign in (password reset by email), your plan (Flump or Flump Plus, while the `plus` area
 * is on) and, for a beta admin, the invites page and the legal change emails.
 */
export const SecurityTab: FC<SecurityTabProps> = ({
  email,
  isBetaAdmin = false,
  plan,
  adminPlusEnabled = null,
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

      {plan === undefined ? null : (
        <PlanSettings adminPlusEnabled={isBetaAdmin ? adminPlusEnabled : null} plan={plan} />
      )}

      {isBetaAdmin ? (
        <PageSection
          description="Create invite links, choose who can use Flump during the private test, read feedback and switch areas on in stages."
          icon={UserPlus}
          id="settings-invites"
          title="Invites"
          tone="neutral"
        >
          <Card grain="standard" className={sectionCard()}>
            <Button asChild variant="outline">
              <Link to="/app/invites">Manage invites</Link>
            </Button>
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

/** The plan section, wired to the billing action that opens Stripe's customer portal. */
const PlanSettings: FC<{ plan: EntitlementsResponse | null; adminPlusEnabled: boolean | null }> = ({
  plan,
  adminPlusEnabled,
}) => {
  const billing = useBillingSession();
  const adminPlusFetcher = useFetcher<AdminPlusActionData>();
  const pendingEnabled = adminPlusFetcher.formData?.get("enabled");
  const adminChecked =
    typeof pendingEnabled === "string" ? pendingEnabled === "true" : adminPlusEnabled === true;
  return (
    <PlanSection
      adminPlus={
        adminPlusEnabled !== null
          ? {
              checked: adminChecked,
              pending: adminPlusFetcher.state !== "idle",
              failed:
                adminPlusFetcher.state === "idle" &&
                adminPlusFetcher.data !== undefined &&
                !adminPlusFetcher.data.ok,
              onToggle: (enabled) => {
                void adminPlusFetcher.submit(
                  { intent: ADMIN_PLUS_INTENT, enabled: String(enabled) },
                  { method: "post" },
                );
              },
            }
          : undefined
      }
      entitlements={plan}
      manageOutcome={billing.outcome}
      managing={billing.pending}
      onManage={() => billing.start("portal")}
    />
  );
};
