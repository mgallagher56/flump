import { useEffect, useMemo, useRef } from "react";
import type { ReactNode } from "react";
import { useWindowDimensions, View } from "react-native";
import type { Edge } from "react-native-safe-area-context";
import { InlineAlert } from "../../components/InlineAlert/InlineAlert";
import { PageWash } from "../../components/PageWash/PageWash";
import type { WashTint } from "../../components/PageWash/PageWash.styles";
import { Screen } from "../../components/Screen/Screen";
import { Text } from "../../components/Text/Text";
import type { TextRef } from "../../components/Text/Text";
import { SAVED_FIGURES } from "../../copy/offline";
import { focusScreenReader } from "../../device/focusScreenReader";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useLargeText } from "../../theme/useTextScale";
import { PINNED_FROM } from "../Onboarding/Onboarding.styles";
import { createStyles } from "./AiSetUp.styles";

export interface StepPage {
  readonly bar: ReactNode;
  readonly edges?: ReadonlyArray<Edge>;
  readonly offline: boolean;
  readonly alert: string | null;
  readonly toast?: ReactNode;
  readonly moved: boolean;
}

export interface StepFrameProps {
  page: StepPage;
  title: string;
  description?: string;
  wash?: WashTint;
  before?: ReactNode;
  headingLast?: boolean;
  children: ReactNode;
  notice?: ReactNode;
  actions?: ReactNode;
  foot?: ReactNode;
  testID: string;
}

export function StepFrame({
  page,
  title,
  description,
  wash = "surface.tint.teal",
  before,
  headingLast = false,
  children,
  notice,
  actions,
  foot,
  testID,
}: StepFrameProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { height } = useWindowDimensions();
  const largeText = useLargeText();
  const pinned = height >= PINNED_FROM && !largeText;
  const heading = useRef<TextRef>(null);
  const { moved } = page;
  useEffect(() => {
    if (moved) {
      focusScreenReader(heading.current);
    }
  }, [moved]);
  const alert = page.alert ? <InlineAlert message={page.alert} testID="ai-set-up-alert" /> : null;
  const ownFoot = foot !== undefined;
  const end =
    actions || notice || alert ? (
      <View style={[styles.foot, pinned ? null : styles.pushed]}>
        {notice}
        {alert}
        {actions ? <View style={styles.actions}>{actions}</View> : null}
      </View>
    ) : null;
  const words = (
    <View style={styles.words}>
      <Text ref={heading} textStyle="pageTitle" accessibilityRole="header">
        {title}
      </Text>
      {description ? <Text color="secondary">{description}</Text> : null}
    </View>
  );
  return (
    <Screen
      edges={page.edges}
      keyboardAware={ownFoot}
      backdrop={<PageWash tint={wash} />}
      header={page.bar}
      footer={(ownFoot ? foot : pinned ? end : null) ?? undefined}
      testID={testID}
    >
      {page.offline ? (
        <InlineAlert message={SAVED_FIGURES.changes} tone="info" testID="ai-set-up-offline" />
      ) : null}
      {before}
      {headingLast ? null : words}
      {children}
      {headingLast ? words : null}
      {page.toast}
      {ownFoot || pinned ? null : end}
    </Screen>
  );
}
