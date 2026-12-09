import { Eraser } from "@flump/icons/web";
import { Button, Card, ConfirmDialog, PageSection } from "@repo/ui";
import { cx } from "@repo/ui/styled-system/css";
import { useEffect, useRef, useState } from "react";
import type { FC } from "react";
import { useNavigate } from "react-router";
import { RECENT_LOGIN_MESSAGE } from "~/features/settings/account";
import { DataExportSection } from "~/features/settings/components/DataExportSection/DataExportSection";
import { DeleteAccountSection } from "~/features/settings/components/DeleteAccountSection/DeleteAccountSection";
import { PrivacyChoicesSection } from "~/features/settings/components/PrivacyChoicesSection/PrivacyChoicesSection";
import { SignInAgainButton } from "~/features/settings/components/SignInAgainButton/SignInAgainButton";
import { useDeleteAccount } from "~/features/settings/hooks/useDeleteAccount";
import {
  compactCard,
  compactSection,
  sectionCard,
  statusText,
} from "~/features/settings/settings.styles";
import {
  RESET_FINANCIAL_DATA_CONFIRMATION,
  RecentLoginRequiredError,
  useUserProfile,
} from "~/hooks/useUserProfile";
import { clearUserStorage } from "~/utils/userStorage";
import { dataGrid, dialogBody, wipeList } from "./DataTab.styles";

/** How long the success message shows before sending the person back to onboarding. */
const SUCCESS_REDIRECT_MS = 1500;

const RESET_FAILED_MESSAGE =
  "We could not delete your financial data. Nothing has changed. Try again.";

/**
 * Your data: download a copy, delete all financial data, or delete the account. Both deletions are
 * permanent and each sits behind a type-to-confirm dialog. The typed word for the financial data
 * stays `RESET` because the API contract checks it.
 */
export const DataTab: FC = () => {
  const { resetFinancialData } = useUserProfile();
  const { status: deleteStatus, submit: handleDeleteAccount } = useDeleteAccount();

  let navigate: (to: string) => void;
  try {
    // oxlint-disable-next-line react-hooks/rules-of-hooks -- fallback when rendered outside Router in unit tests
    const routerNavigate = useNavigate();
    navigate = (to: string) => {
      void routerNavigate(to);
    };
  } catch {
    navigate = (to: string) => {
      if (typeof window !== "undefined") {
        window.location.href = to;
      }
    };
  }

  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [resettingData, setResettingData] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetNeedsSignIn, setResetNeedsSignIn] = useState(false);
  const [resetSuccess, setResetSuccess] = useState(false);

  // Keep the redirect timer so leaving the page cancels it, and block a second submit while the
  // first reset is in flight (the dialog's pending state is a render behind a fast double click).
  const redirectTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const resetInFlight = useRef(false);
  useEffect(
    () => () => {
      if (redirectTimer.current) {
        clearTimeout(redirectTimer.current);
      }
    },
    [],
  );

  const handleResetFinancialData = async () => {
    if (resetInFlight.current) {
      return;
    }
    resetInFlight.current = true;
    setResettingData(true);
    setResetError(null);
    setResetNeedsSignIn(false);
    try {
      await resetFinancialData();
      // The stored copy of the old figures goes too, as on sign-out (CS-3).
      clearUserStorage();
      setResetSuccess(true);
      redirectTimer.current = setTimeout(() => {
        redirectTimer.current = null;
        setResetModalOpen(false);
        setResetSuccess(false);
        navigate("/app/onboarding");
      }, SUCCESS_REDIRECT_MS);
    } catch (err) {
      resetInFlight.current = false;
      if (err instanceof RecentLoginRequiredError) {
        setResetNeedsSignIn(true);
        setResetError(RECENT_LOGIN_MESSAGE);
        return;
      }
      // Never a raw server message (COPY-AUDIT PR 9): a failed delete leaves everything in place.
      setResetError(RESET_FAILED_MESSAGE);
    } finally {
      setResettingData(false);
    }
  };

  return (
    <div className={dataGrid()} id="settings-data-tab" data-testid="settings-data-tab">
      <DataExportSection compact />

      <PrivacyChoicesSection compact />

      <PageSection
        className={compactSection()}
        description="This deletes your accounts and balances, budget entries and tax records. You then set up Flump again."
        headingId="reset-data-heading"
        icon={Eraser}
        id="settings-reset-data"
        title="Delete your financial data"
        tone="neutral"
      >
        <Card grain="standard" className={cx(sectionCard(), compactCard({ fit: true }))}>
          {/* Subtle danger at rest (owner item 25); the confirmation dialog carries the full danger button. */}
          <div>
            <Button
              data-testid="reset-financial-data-trigger"
              id="reset-financial-data-trigger"
              size="sm"
              type="button"
              variant="dangerSubtle"
              onClick={() => {
                setResetError(null);
                setResetNeedsSignIn(false);
                setResetSuccess(false);
                setResetModalOpen(true);
              }}
            >
              Delete all data
            </Button>
          </div>
        </Card>
      </PageSection>

      <ConfirmDialog
        scope="bulk"
        id="reset-financial-data-dialog"
        open={resetModalOpen}
        onOpenChange={(open) => {
          setResetModalOpen(open);
          if (!open) {
            setResetError(null);
            setResetNeedsSignIn(false);
          }
        }}
        title="Delete all your financial data?"
        description={
          <div className={dialogBody()}>
            <span>This deletes the following for good:</span>
            <ul className={wipeList()}>
              <li>All accounts and their balance history</li>
              <li>All budget entries and recurring rules</li>
              <li>All income and cost records by tax year</li>
              <li>Your property, salary and savings details</li>
            </ul>
            <span>This cannot be undone. Your sign-in stays, and you set up Flump again.</span>
            {resetSuccess ? (
              // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a live region on the existing element; <output> is a form-associated element and would change the markup and accessibility tree.
              <p className={statusText({ tone: "positive" })} role="status">
                All financial data deleted
              </p>
            ) : null}
          </div>
        }
        confirmLabel="Delete all data"
        pendingLabel="Deleting"
        tone="danger"
        requireText={RESET_FINANCIAL_DATA_CONFIRMATION}
        pending={resettingData || resetSuccess}
        error={resetError}
        errorAction={resetNeedsSignIn ? <SignInAgainButton /> : undefined}
        onConfirm={handleResetFinancialData}
      />

      <DeleteAccountSection compact status={deleteStatus} onConfirm={handleDeleteAccount} />
    </div>
  );
};
