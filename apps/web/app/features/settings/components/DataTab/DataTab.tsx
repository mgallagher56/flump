import { WEB_RESET } from "@flump/copy/accountData";
import { BUSINESS_HAS_PEOPLE, BUSINESS_HAS_PEOPLE_LINK } from "@flump/copy/businessPeople";
import { Eraser } from "@flump/icons/web";
import { Button, Card, ConfirmDialog, PageSection, PendingReveal, Skeleton } from "@repo/ui";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import type { FC } from "react";
import {
  actionRow,
  actionWords,
  sectionCard,
  statusText,
  tabStack,
} from "~/components/structure/sectionLayout.styles";
import { SignInAgainButton } from "~/components/structure/SignInAgainButton/SignInAgainButton";
import { setupStartRoute } from "~/features/intro/introRoutes";
import { DataExportSection } from "~/features/settings/components/DataExportSection/DataExportSection";
import { DeleteAccountSection } from "~/features/settings/components/DeleteAccountSection/DeleteAccountSection";
import { PrivacyChoicesSection } from "~/features/settings/components/PrivacyChoicesSection/PrivacyChoicesSection";
import { useDeleteAccount } from "~/features/settings/hooks/useDeleteAccount";
import { BUSINESS_PEOPLE_PATH } from "~/features/sign-in/returnPaths";
import type { ViewAccessState } from "~/features/view-access/viewAccess";
import { useNavigateOrLoad } from "~/hooks/useNavigateOrLoad";
import { useRolloutFeatures } from "~/hooks/useRolloutFeatures";
import { useUkRules } from "~/hooks/useUkRules";
import {
  BusinessHasPeopleError,
  RESET_FINANCIAL_DATA_CONFIRMATION,
  RecentLoginRequiredError,
  useUserProfile,
} from "~/hooks/useUserProfile";
import { RECENT_LOGIN_MESSAGE } from "~/utils/recentLogin";
import { clearUserStorage } from "~/utils/userStorage";
import { dialogBody, viewAccessPlaceholder, wipeList } from "./DataTab.styles";

/** How long the success message shows before sending the person back to onboarding. */
const SUCCESS_REDIRECT_MS = 1500;

const RESET_FAILED_MESSAGE = WEB_RESET.failed;

/* Loaded only for somebody it has something for, so Settings keeps its first load inside its weight
   budget (W1 G11). */
const ViewAccessSection = lazy(async () => {
  const module =
    await import("~/features/view-access/components/ViewAccessSection/ViewAccessSection");
  return { default: module.ViewAccessSection };
});

export interface DataTabProps {
  /** Who can look at the person's finances; null when it could not be read, absent when not asked. */
  viewAccess?: ViewAccessState;
  signUpAdvert?: string | null;
}

export const DataTab: FC<DataTabProps> = ({ viewAccess, signUpAdvert = null }) => {
  const { resetFinancialData } = useUserProfile();
  const ukRules = useUkRules();
  const features = useRolloutFeatures();
  // Kept once there was something to show: stopping the last access must still say it has stopped.
  const hasViewAccess =
    viewAccess === null ||
    (viewAccess !== undefined && viewAccess.items.length > 0) ||
    (features?.includes("viewAccess") ?? false);
  const [hadViewAccess, setHadViewAccess] = useState(hasViewAccess);
  if (hasViewAccess && !hadViewAccess) {
    setHadViewAccess(true);
  }
  const { status: deleteStatus, submit: handleDeleteAccount } = useDeleteAccount();

  const navigate = useNavigateOrLoad();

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
        navigate(setupStartRoute(features));
      }, SUCCESS_REDIRECT_MS);
    } catch (error) {
      resetInFlight.current = false;
      if (error instanceof RecentLoginRequiredError) {
        setResetNeedsSignIn(true);
        setResetError(RECENT_LOGIN_MESSAGE);
        return;
      }
      if (error instanceof BusinessHasPeopleError) {
        setResetError(BUSINESS_HAS_PEOPLE);
        return;
      }
      // Never a raw server message (COPY-AUDIT PR 9): a failed delete leaves everything in place.
      setResetError(RESET_FAILED_MESSAGE);
    } finally {
      setResettingData(false);
    }
  };

  return (
    <div className={tabStack()} id="settings-data-tab" data-testid="settings-data-tab">
      {viewAccess !== undefined && hadViewAccess ? (
        <Suspense
          fallback={
            <PendingReveal
              fallback={<Skeleton className={viewAccessPlaceholder()} shape="block" />}
              id="settings-view-access-loading"
              pending
            >
              {null}
            </PendingReveal>
          }
        >
          <ViewAccessSection viewAccess={viewAccess} />
        </Suspense>
      ) : null}

      <DataExportSection />

      <PrivacyChoicesSection signUpAdvert={signUpAdvert} />

      <PageSection
        headingId="reset-data-heading"
        icon={Eraser}
        id="settings-reset-data"
        title={WEB_RESET.heading}
        tone="neutral"
      >
        <Card grain="standard" className={sectionCard()}>
          {/* Subtle danger at rest (owner item 25); the confirmation dialog carries the full danger button. */}
          <div className={actionRow()}>
            <p className={actionWords()}>{WEB_RESET.description(ukRules)}</p>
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
              {WEB_RESET.trigger}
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
        title={WEB_RESET.confirmTitle}
        description={
          <div className={dialogBody()}>
            <span>{WEB_RESET.listIntro}</span>
            <ul className={wipeList()}>
              {WEB_RESET.list(ukRules).map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
            <span>{WEB_RESET.final}</span>
            {resetSuccess ? (
              // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a live region on the existing element; <output> is a form-associated element and would change the markup and accessibility tree.
              <p className={statusText({ tone: "positive" })} role="status">
                {WEB_RESET.success}
              </p>
            ) : null}
          </div>
        }
        confirmLabel={WEB_RESET.confirm}
        pendingLabel={WEB_RESET.pending}
        tone="danger"
        requireText={RESET_FINANCIAL_DATA_CONFIRMATION}
        pending={resettingData || resetSuccess}
        error={resetError}
        errorAction={
          resetNeedsSignIn ? (
            <SignInAgainButton />
          ) : resetError === BUSINESS_HAS_PEOPLE ? (
            <Button asChild size="sm" variant="outline">
              <a href={BUSINESS_PEOPLE_PATH}>{BUSINESS_HAS_PEOPLE_LINK}</a>
            </Button>
          ) : undefined
        }
        onConfirm={handleResetFinancialData}
      />

      <DeleteAccountSection status={deleteStatus} onConfirm={handleDeleteAccount} />
    </div>
  );
};
