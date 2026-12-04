import type { ReactNode } from "react";
import type { Edge } from "react-native-safe-area-context";
import { FlumpLogo } from "../../components/FlumpLogo";
import { Screen } from "../../components/Screen";
import { Text } from "../../components/Text";

export interface StatusMessageProps {
  heading: string;
  body?: string;
  /** The way on: one or two buttons. */
  children?: ReactNode;
  /** Safe-area edges to pad; a screen under a header and above the tab bar pads only the sides. */
  edges?: ReadonlyArray<Edge>;
  /**
   * A still picture in the logo's place, for a screen under the app's header, which already shows
   * where you are (web's error card: the picture, never the logo). Decorative.
   */
  illustration?: ReactNode;
  testID?: string;
}

/** The shared layout of the signed-in placeholder and the sign-in status screens. */
export function StatusMessage({
  heading,
  body,
  children,
  edges,
  illustration,
  testID,
}: StatusMessageProps) {
  return (
    <Screen centred edges={edges} testID={testID}>
      {illustration ?? <FlumpLogo size="md" />}
      <Text accessibilityRole="header" textStyle="heading.md">
        {heading}
      </Text>
      {body ? (
        <Text textStyle="body.md" color="secondary">
          {body}
        </Text>
      ) : null}
      {children}
    </Screen>
  );
}
