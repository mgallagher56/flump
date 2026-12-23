import type { TermsStatusResponse } from "@flump/api-contract";
import { legalPage } from "@flump/business-details";
import {
  TERMS_BUTTON,
  TERMS_ERRORS,
  TERMS_PHONE,
  TERMS_WAY_OUT,
  termsAsk,
  termsHeading,
  termsLines,
} from "@flump/copy/terms";
import { useEffect, useRef } from "react";
import { Linking } from "react-native";
import type { Edge } from "react-native-safe-area-context";
import { Button } from "../../components/Button/Button";
import { Card } from "../../components/Card/Card";
import { DocumentPicture } from "../../components/DocumentPicture/DocumentPicture";
import { InlineAlert } from "../../components/InlineAlert/InlineAlert";
import { Text } from "../../components/Text/Text";
import type { TextRef } from "../../components/Text/Text";
import { SIGN_OUT, TRY_AGAIN } from "../../copy/auth";
import { useAnnounceOnIos } from "../../device/announceOnIos";
import { focusScreenReader } from "../../device/focusScreenReader";
import { sitePage } from "../../navigation/sitePage";
import { AccountDataActions } from "../AccountDataActions/AccountDataActions";
import { StatusMessage } from "../StatusMessage/StatusMessage";
import { styles } from "./TermsRequired.styles";
import { useTermsAcceptance } from "./useTermsAcceptance";

export interface TermsRequiredProps {
  /** The website, which holds the terms and the privacy notice. */
  marketingOrigin: string;
  /** Carries on, once the person has agreed: the refused read or check is sent again. */
  onRetry: () => void;
  /** Left out where the screen shows inside a signed-in screen that has its own way out. */
  onSignOut?: () => void;
  /** Opens "Delete your account" (E12 S9); with it, "Download your data" shows too. */
  onDeleteAccount?: () => void;
  /** Safe-area edges; inside a tab, the header and tab bar pad the top and bottom. */
  edges?: ReadonlyArray<Edge>;
}

/**
 * The welcome panel above the terms card (A6): the onboarding picture on a quiet panel, with no
 * words of its own. Decorative, so screen readers skip it and go straight to the card.
 */
function WelcomePanel() {
  return (
    <Card
      surface="subtle"
      padding="sm"
      style={[styles.welcome, styles.welcomePanel]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      testID="terms-welcome-panel"
    >
      <DocumentPicture scene="onboarding" size="sm" testID="terms-welcome-picture" />
    </Card>
  );
}

/** The sentences, the links to the two documents, and the one button, as web's terms page. */
function TermsForm({
  status,
  marketingOrigin,
  saving,
  error,
  onAccept,
}: {
  status: TermsStatusResponse;
  marketingOrigin: string;
  saving: boolean;
  error: keyof typeof TERMS_ERRORS | null;
  onAccept: () => void;
}) {
  const ask = termsAsk(status);
  const lines = termsLines(status);
  const read = (label: string, path: string, testID: string) => (
    <Button
      label={label}
      variant="link"
      accessibilityRole="link"
      testID={testID}
      onPress={() => void Linking.openURL(sitePage(marketingOrigin, path))}
    />
  );
  return (
    <>
      {lines.terms ? (
        <>
          <Text color="secondary">{lines.terms}</Text>
          {read(legalPage("terms").title, status.terms.path, "terms-read-terms")}
        </>
      ) : null}
      <Text color="secondary">{lines.privacy}</Text>
      {read(legalPage("privacy").title, status.privacyNotice.path, "terms-read-privacy")}
      {error ? <InlineAlert message={TERMS_ERRORS[error]} testID="terms-error" /> : null}
      <Text color="secondary">{lines.button}</Text>
      <Button
        label={TERMS_BUTTON[ask]}
        size="lg"
        pending={saving}
        testID="terms-accept"
        onPress={onAccept}
      />
      <Text color="secondary">{TERMS_WAY_OUT[ask]}</Text>
    </>
  );
}

/**
 * Signed in, but the API answers 403 `terms_not_accepted` (PR #939) until the terms in force are
 * agreed. The person reads both documents on the website and agrees here, as on web's terms page:
 * both stores refuse an app that a new person cannot use without going elsewhere first. A plain way
 * on, not an error. A welcome panel sits above the terms card, and the data rights are quiet rows
 * under it with the way out (A6).
 */
export function TermsRequired({
  marketingOrigin,
  onRetry,
  onSignOut,
  onDeleteAccount,
  edges,
}: TermsRequiredProps) {
  const { status, loadFailed, saving, error, reload, accept } = useTermsAcceptance(onRetry);
  // The card changes in place, and the button a person pressed to load it again goes with it: a
  // screen reader hears the wait, then starts from the heading that came.
  const loading = status === null && !loadFailed;
  const heading = useRef<TextRef>(null);
  const waited = useRef(false);
  useAnnounceOnIos(loading ? TERMS_PHONE.loading : null);
  useEffect(() => {
    if (loading) {
      waited.current = true;
    } else if (waited.current) {
      waited.current = false;
      focusScreenReader(heading.current);
    }
  }, [loading]);
  const after =
    onDeleteAccount || onSignOut ? (
      <>
        {onDeleteAccount ? (
          <AccountDataActions layout="quiet" onOpenDelete={onDeleteAccount} />
        ) : null}
        {onSignOut ? <Button label={SIGN_OUT} variant="ghost" onPress={onSignOut} /> : null}
      </>
    ) : undefined;
  return (
    <StatusMessage
      headingRef={heading}
      heading={status ? termsHeading(status) : TERMS_PHONE.heading}
      edges={edges}
      illustration={null}
      before={<WelcomePanel />}
      after={after}
      testID="terms-required"
    >
      {status ? (
        <TermsForm
          status={status}
          marketingOrigin={marketingOrigin}
          saving={saving}
          error={error}
          onAccept={accept}
        />
      ) : loadFailed ? (
        <>
          <InlineAlert haptic={false} message={TERMS_PHONE.loadFailed} testID="terms-load-failed" />
          <Button label={TRY_AGAIN} variant="secondary" testID="terms-retry" onPress={reload} />
        </>
      ) : (
        <Text color="secondary" accessibilityLiveRegion="polite" testID="terms-loading">
          {TERMS_PHONE.loading}
        </Text>
      )}
    </StatusMessage>
  );
}
