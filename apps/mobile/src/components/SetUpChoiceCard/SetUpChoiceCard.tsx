import { useMemo } from "react";
import { View } from "react-native";
import type { SetUpPaperName } from "../../illustrations/setUpPapers";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useRoom } from "../../theme/useRoom";
import { Icon } from "../Icon/Icon";
import { OrbCluster, useShowsOrbs } from "../OrbCluster/OrbCluster";
import type { OrbTone } from "../OrbGroup/OrbGroup.styles";
import { SetUpPaper } from "../SetUpPaper/SetUpPaper";
import { Text } from "../Text/Text";
import { TintPanel } from "../TintPanel/TintPanel";
import { choicePicture, createStyles } from "./SetUpChoiceCard.styles";

const LOOK = {
  questions: { tint: "teal", paper: "answers", orbs: ["teal", "sky"] },
  file: { tint: "sky", paper: "figures", orbs: ["violet", "rose"] },
} as const satisfies Record<
  string,
  { tint: "teal" | "sky"; paper: SetUpPaperName; orbs: readonly [OrbTone, OrbTone] }
>;

export interface SetUpChoiceCardProps {
  way: keyof typeof LOOK;
  chip: string;
  title: string;
  line: string;
  disabled?: boolean;
  onPress: () => void;
  testID?: string;
}

export function SetUpChoiceCard({
  way,
  chip,
  title,
  line,
  disabled = false,
  onPress,
  testID = "set-up-choice",
}: SetUpChoiceCardProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const showsPicture = useShowsOrbs();
  const { ref, room, onLayout } = useRoom();
  const { tint, paper, orbs } = LOOK[way];
  const picture = room ? choicePicture(paper, orbs, room) : null;
  return (
    <TintPanel
      tint={tint}
      style={styles.card}
      disabled={disabled}
      accessibilityLabel={`${title}. ${chip}. ${line}`}
      testID={testID}
      onPress={onPress}
      behind={
        room && picture ? (
          <OrbCluster orbs={picture.orbs} width={room.width} testID={`${testID}-orbs`} />
        ) : null
      }
    >
      {showsPicture ? (
        <View ref={ref} style={styles.stage} onLayout={onLayout} testID={`${testID}-stage`}>
          {picture ? (
            <View style={[styles.paper, { top: picture.paper.top }]}>
              <SetUpPaper paper={paper} width={picture.paper.width} />
            </View>
          ) : null}
        </View>
      ) : null}
      <View style={styles.foot}>
        <View style={styles.words}>
          <View style={styles.chip}>
            <Text textStyle="label.sm">{chip}</Text>
          </View>
          <Text textStyle="heading.md">{title}</Text>
          <Text textStyle="body.sm" color="secondary">
            {line}
          </Text>
        </View>
        <View style={styles.go}>
          <Icon name="chevron-right" color="primary" />
        </View>
      </View>
    </TintPanel>
  );
}
