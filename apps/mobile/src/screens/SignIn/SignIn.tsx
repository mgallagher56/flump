import { APP_NAME, TAGLINE } from "@flump/copy/brand";
import { EXAMPLE_ENTRY } from "@flump/copy/example";
import { SPLIT_PHONE } from "@flump/copy/splitCosts";
import { useMemo } from "react";
import { View } from "react-native";
import type { SignInNotice } from "../../auth/sessionMachine";
import { Button } from "../../components/Button/Button";
import { Card } from "../../components/Card/Card";
import { FlumpLogo } from "../../components/FlumpLogo/FlumpLogo";
import { InlineAlert } from "../../components/InlineAlert/InlineAlert";
import { LegalLinks } from "../../components/LegalLinks/LegalLinks";
import { Screen } from "../../components/Screen/Screen";
import { Text } from "../../components/Text/Text";
import {
  CREATE_ACCOUNT,
  SIGN_IN,
  SIGN_IN_CALCULATORS_NOTE,
  SIGN_IN_NOTICES,
  USE_CALCULATORS,
} from "../../copy/auth";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { DevLinks } from "../DevLinks/DevLinks";
import { createStyles } from "./SignIn.styles";

export interface SignInProps {
  notice: SignInNotice | null;
  /** The browser sheet is open or the code is being exchanged. */
  pending: boolean;
  onSignIn: () => void;
  onCreateAccount: () => void;
  onOpenCalculators: () => void;
  /** Back to the Group expenses group last opened by its link, while the phone holds one. */
  onOpenSharedGroup?: () => void;
  /** Looking around with an example, while there is one to offer. */
  onLookAround?: () => void;
  marketingOrigin: string;
}

/**
 * The first screen when signed out (plan section 9.5, S2b acceptance 1 and 2). Web signs in on the
 * hosted page, so there is no web screen to match: it takes the card of the other way-in screens.
 */
export function SignIn({
  notice,
  pending,
  onSignIn,
  onCreateAccount,
  onOpenCalculators,
  onOpenSharedGroup,
  onLookAround,
  marketingOrigin,
}: SignInProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <Screen centred>
      <View style={styles.stack}>
        <Card style={styles.card} testID="sign-in-card">
          <View style={styles.content}>
            {/* Decorative: the name in words beside it is what a screen reader reads. */}
            <FlumpLogo size="lg" />
            <Text accessibilityRole="header" textStyle="heading.lg">
              {APP_NAME}
            </Text>
            <Text textStyle="body.lg" color="secondary">
              {TAGLINE}
            </Text>
            {notice ? (
              <InlineAlert
                message={SIGN_IN_NOTICES[notice]}
                tone={notice === "unavailable" ? "info" : "danger"}
              />
            ) : null}
            <View style={styles.actions}>
              <Button label={SIGN_IN} size="lg" pending={pending} onPress={onSignIn} />
              <Button
                label={CREATE_ACCOUNT}
                variant="secondary"
                disabled={pending}
                onPress={onCreateAccount}
              />
              {onLookAround ? (
                <>
                  <Button
                    label={EXAMPLE_ENTRY.button}
                    accessibilityHint={EXAMPLE_ENTRY.note}
                    variant="secondary"
                    disabled={pending}
                    testID="sign-in-example"
                    onPress={onLookAround}
                  />
                  <Text textStyle="body.sm" color="secondary" style={styles.note}>
                    {EXAMPLE_ENTRY.note}
                  </Text>
                </>
              ) : null}
            </View>
            {onOpenSharedGroup ? (
              <Button
                label={SPLIT_PHONE.openShared}
                variant="ghost"
                disabled={pending}
                testID="sign-in-shared-group"
                onPress={onOpenSharedGroup}
              />
            ) : null}
            <View style={styles.calculators}>
              <Button
                label={USE_CALCULATORS}
                accessibilityHint={SIGN_IN_CALCULATORS_NOTE}
                variant="ghost"
                disabled={pending}
                testID="sign-in-calculators"
                onPress={onOpenCalculators}
              />
              <Text
                textStyle="body.sm"
                color="secondary"
                style={styles.note}
                testID="sign-in-calculators-note"
              >
                {SIGN_IN_CALCULATORS_NOTE}
              </Text>
            </View>
          </View>
        </Card>
        <View style={styles.after}>
          <LegalLinks marketingOrigin={marketingOrigin} />
          <DevLinks />
        </View>
      </View>
    </Screen>
  );
}
