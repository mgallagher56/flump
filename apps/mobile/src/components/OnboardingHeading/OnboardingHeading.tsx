import type { StepId } from "@flump/finance-engine/onboarding";
import { useMemo } from "react";
import { View } from "react-native";
import { useKeyboardShown } from "../../device/keyboardInset";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useRoom } from "../../theme/useRoom";
import { OrbCluster, useShowsOrbs } from "../OrbCluster/OrbCluster";
import { Text } from "../Text/Text";
import { createStyles, headingOrbs, isTall } from "./OnboardingHeading.styles";

export interface OnboardingHeadingProps {
  step: StepId;
  title: string;
  description: string;
  testID?: string;
}

/**
 * The top of a set-up step: its name and line, with its orbs in the height the form below leaves.
 * On a tall phone they are large and stand over the words; on a short one small and beside them,
 * the words at the top, so an answer that makes the form taller does not move them.
 * The height is held while the keyboard is open, so nothing jumps as someone starts to type.
 */
export function OnboardingHeading({
  step,
  title,
  description,
  testID = "onboarding-heading",
}: OnboardingHeadingProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const showsOrbs = useShowsOrbs();
  const typing = useKeyboardShown();
  const { ref, room, onLayout } = useRoom(typing);
  const words = useRoom();
  const tall = Boolean(room && words.room && isTall(room.height, words.room.height));
  const beside = showsOrbs && !tall;
  return (
    <View
      ref={ref}
      style={[
        styles.base,
        tall ? styles.baseTall : null,
        typing && room ? { minHeight: room.height } : null,
      ]}
      onLayout={onLayout}
      testID={testID}
    >
      {room && words.room ? (
        <OrbCluster
          orbs={headingOrbs(step, room, words.room.height)}
          width={room.width}
          testID={`${testID}-orbs`}
        />
      ) : null}
      <View
        ref={words.ref}
        style={[styles.words, beside ? styles.wordsBeside : null]}
        onLayout={words.onLayout}
        testID={`${testID}-words`}
      >
        <Text textStyle="pageTitle" accessibilityRole="header">
          {title}
        </Text>
        <Text color="secondary">{description}</Text>
      </View>
    </View>
  );
}
