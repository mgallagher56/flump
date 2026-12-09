import { Linking } from "react-native";
import type { Edge } from "react-native-safe-area-context";
import { Button } from "../../components/Button/Button";
import { Card } from "../../components/Card/Card";
import { DocumentPicture } from "../../components/DocumentPicture/DocumentPicture";
import { Text } from "../../components/Text/Text";
import {
  OPEN_WEBSITE,
  SIGN_OUT,
  TERMS_REQUIRED_BODY,
  TERMS_REQUIRED_HEADING,
  TERMS_REQUIRED_NOTE,
  TRY_AGAIN,
} from "../../copy/auth";
import { AccountDataActions } from "../AccountDataActions/AccountDataActions";
import { StatusMessage } from "../StatusMessage/StatusMessage";
import { styles } from "./TermsRequired.styles";

export interface TermsRequiredProps {
  /** The website, where the terms are read and agreed. */
  marketingOrigin: string;
  /** Checks again, once the person has agreed on the website. */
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

/**
 * Signed in, but the API answers 403 `terms_not_accepted` (PR #939) until the terms in force are
 * agreed. The phone does not show or record the agreement: it sends the person to the website, then
 * checks again. A plain way on, not an error. As web's terms page (A6): a welcome panel above the
 * unchanged terms card, and the data rights as quiet rows under it with the way out.
 */
export function TermsRequired({
  marketingOrigin,
  onRetry,
  onSignOut,
  onDeleteAccount,
  edges,
}: TermsRequiredProps) {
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
      heading={TERMS_REQUIRED_HEADING}
      body={TERMS_REQUIRED_BODY}
      edges={edges}
      illustration={null}
      before={<WelcomePanel />}
      after={after}
    >
      <Button
        label={OPEN_WEBSITE}
        accessibilityRole="link"
        size="lg"
        testID="terms-open-website"
        onPress={() => void Linking.openURL(marketingOrigin)}
      />
      <Button label={TRY_AGAIN} variant="secondary" testID="terms-retry" onPress={onRetry} />
      <Text color="secondary">{TERMS_REQUIRED_NOTE}</Text>
    </StatusMessage>
  );
}
