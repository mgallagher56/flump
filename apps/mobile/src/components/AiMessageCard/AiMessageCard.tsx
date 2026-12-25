import { AI_SET_UP, AI_SET_UP_MESSAGE } from "@flump/copy/aiSetUp";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useRoom } from "../../theme/useRoom";
import { Button } from "../Button/Button";
import { Icon } from "../Icon/Icon";
import { IconTile } from "../IconTile/IconTile";
import { OrbCluster, useShowsOrbs } from "../OrbCluster/OrbCluster";
import { Text } from "../Text/Text";
import { TintPanel } from "../TintPanel/TintPanel";
import { createStyles, messageOrbs } from "./AiMessageCard.styles";

export interface AiMessageCardProps {
  initialOpen?: boolean;
  testID?: string;
}

export function AiMessageCard({ initialOpen = false, testID = "ai-message" }: AiMessageCardProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const showsOrbs = useShowsOrbs();
  const { ref, room, onLayout } = useRoom();
  const [open, setOpen] = useState(initialOpen);
  return (
    <TintPanel
      tint="sage"
      style={styles.panel}
      testID={testID}
      behind={
        room ? (
          <OrbCluster orbs={messageOrbs(room)} width={room.width} testID={`${testID}-orbs`} />
        ) : null
      }
    >
      {showsOrbs ? <View ref={ref} style={styles.stage} onLayout={onLayout} /> : null}
      <View style={styles.message}>
        <View style={styles.file} accessible>
          <IconTile name="file-text" tone="sage" growWithText={false} />
          <View style={styles.fileWords}>
            <Text textStyle="label.md">{AI_SET_UP.send.fileName}</Text>
            <Text textStyle="body.sm" color="secondary">
              {AI_SET_UP.send.fileLabel}
            </Text>
          </View>
        </View>
        <Text selectable>{AI_SET_UP_MESSAGE.start}</Text>
        {open
          ? AI_SET_UP_MESSAGE.rest.map((part) => (
              <Text key={part} selectable>
                {part}
              </Text>
            ))
          : null}
        <Button
          label={open ? AI_SET_UP.send.readLess : AI_SET_UP.send.readAll}
          variant="link"
          size="inline"
          style={styles.more}
          trailing={<Icon name={open ? "chevron-up" : "chevron-down"} size="sm" color="primary" />}
          accessibilityState={{ expanded: open }}
          testID={`${testID}-more`}
          onPress={() => setOpen(!open)}
        />
      </View>
    </TintPanel>
  );
}
