import type { LegalDocumentKey, TermsStatusResponse } from "@flump/api-contract";
import { ukDate } from "@flump/business-details";
import { legalPage } from "@flump/business-details/legal-pages";
import {
  TERMS_BUTTON,
  TERMS_ERRORS,
  TERMS_PHONE,
  TERMS_ROWS,
  termsAsk,
  termsHeading,
  termsLines,
  termsStart,
} from "@flump/copy/terms";
import { useEffect, useMemo, useRef, useState } from "react";
import { View } from "react-native";
import type { Edge } from "react-native-safe-area-context";
import { Button } from "../../components/Button/Button";
import { Card } from "../../components/Card/Card";
import { InlineAlert } from "../../components/InlineAlert/InlineAlert";
import { LegalReaderSheet } from "../../components/LegalReaderSheet/LegalReaderSheet";
import { ListRow } from "../../components/ListRow/ListRow";
import { OrbBand } from "../../components/OrbBand/OrbBand";
import { Screen } from "../../components/Screen/Screen";
import { Text } from "../../components/Text/Text";
import type { TextRef } from "../../components/Text/Text";
import { TRY_AGAIN } from "../../copy/auth";
import { useAnnounceOnIos } from "../../device/announceOnIos";
import { focusScreenReader } from "../../device/focusScreenReader";
import { ButtonsFillContext } from "../../theme/pageColumn";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { createStyles } from "./TermsRequired.styles";
import { TermsWayOut } from "./TermsWayOut";
import { useTermsAcceptance } from "./useTermsAcceptance";

export interface TermsRequiredProps {
  /** The website, for the pages the app does not hold. */
  marketingOrigin: string;
  /**
   * Carries on, once the person has agreed here or elsewhere: the refused read or check is sent
   * again. It must take this screen away: until then the screen stays in its wait, with no way out.
   */
  onRetry: () => void;
  /** Left out where the screen shows inside a signed-in screen that has its own way out. */
  onSignOut?: () => void;
  /** Opens "Delete your account" (E12 S9); with it, "Download your data" shows too. */
  onDeleteAccount?: () => void;
  /** Safe-area edges; inside a tab, the header and tab bar pad the top and bottom. */
  edges?: ReadonlyArray<Edge>;
}

type Styles = ReturnType<typeof createStyles>;

/** The documents to read as rows, and the one button, saying what web's terms page says. */
function TermsForm({
  status,
  saving,
  error,
  styles,
  onRead,
  onAccept,
}: {
  status: TermsStatusResponse;
  saving: boolean;
  error: keyof typeof TERMS_ERRORS | null;
  styles: Styles;
  onRead: (document: LegalDocumentKey) => void;
  onAccept: () => void;
}) {
  const ask = termsAsk(status);
  const [today] = useState(() => ukDate(new Date()));
  const starts = termsStart(status, today);
  return (
    <View style={styles.group}>
      <Card padding="none">
        {ask === "agree" ? (
          <ListRow
            label={legalPage("terms").title}
            details={[TERMS_ROWS.terms, TERMS_ROWS.version(status.terms)]}
            tile={{ name: "file-text", tone: "teal" }}
            accessibilityRole="button"
            end="chevron-right"
            testID="terms-read-terms"
            onPress={() => onRead("terms")}
          />
        ) : null}
        <View style={ask === "agree" ? styles.ruled : null}>
          <ListRow
            label={legalPage("privacy").title}
            details={[TERMS_ROWS.privacy, TERMS_ROWS.version(status.privacyNotice)]}
            tile={{ name: "shield-check", tone: "sky" }}
            accessibilityRole="button"
            end="chevron-right"
            testID="terms-read-privacy"
            onPress={() => onRead("privacy")}
          />
        </View>
      </Card>
      {error ? <InlineAlert message={TERMS_ERRORS[error]} testID="terms-error" /> : null}
      <Text textStyle="body.sm" color="secondary">
        {termsLines(status).button}
        {starts ? ` ${starts}` : null}
      </Text>
      <Button
        label={TERMS_BUTTON[ask]}
        size="lg"
        pending={saving}
        testID="terms-accept"
        onPress={onAccept}
      />
    </View>
  );
}

/**
 * Signed in, but the API answers 403 `terms_not_accepted` (PR #939) until the terms in force are
 * agreed. The person reads both documents and agrees without leaving the app (owner, 23 December
 * 2026); both stores also refuse an app that sends a new person elsewhere first. A plain way on,
 * not an error. The way out sits under it as quiet rows.
 */
export function TermsRequired({
  marketingOrigin,
  onRetry,
  onSignOut,
  onDeleteAccount,
  edges,
}: TermsRequiredProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { status, loadFailed, saving, error, reload, accept } = useTermsAcceptance(onRetry);
  const [reading, setReading] = useState<LegalDocumentKey | null>(null);
  // The page changes in place, and the button a person pressed to load it again goes with it: a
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
  return (
    <Screen edges={edges} testID="terms-required">
      <ButtonsFillContext value>
        <View style={styles.column} testID="terms-column">
          <View style={styles.top}>
            <OrbBand testID="terms-orbs" />
            <Text ref={heading} accessibilityRole="header" textStyle="pageTitle">
              {status ? termsHeading(status) : TERMS_PHONE.heading}
            </Text>
          </View>
          {status ? (
            <TermsForm
              status={status}
              saving={saving}
              error={error}
              styles={styles}
              onRead={setReading}
              onAccept={accept}
            />
          ) : loadFailed ? (
            <View style={styles.group}>
              <InlineAlert
                haptic={false}
                message={TERMS_PHONE.loadFailed}
                testID="terms-load-failed"
              />
              <Button label={TRY_AGAIN} variant="secondary" testID="terms-retry" onPress={reload} />
            </View>
          ) : (
            <Text color="secondary" accessibilityLiveRegion="polite" testID="terms-loading">
              {TERMS_PHONE.loading}
            </Text>
          )}
          <TermsWayOut
            ask={status && termsAsk(status)}
            waiting={loading}
            onSignOut={onSignOut}
            onDeleteAccount={onDeleteAccount}
          />
        </View>
      </ButtonsFillContext>
      <LegalReaderSheet
        document={reading}
        marketingOrigin={marketingOrigin}
        onClose={() => setReading(null)}
      />
    </Screen>
  );
}
