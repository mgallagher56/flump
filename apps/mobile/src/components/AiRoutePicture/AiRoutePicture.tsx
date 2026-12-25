import { AI_SET_UP } from "@flump/copy/aiSetUp";
import { useMemo } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useRoom } from "../../theme/useRoom";
import { useTextScale } from "../../theme/useTextScale";
import { Icon } from "../Icon/Icon";
import { ICON_SIZES } from "../Icon/Icon.styles";
import { OrbCluster, useShowsOrbs } from "../OrbCluster/OrbCluster";
import { SetUpPaper } from "../SetUpPaper/SetUpPaper";
import { Text } from "../Text/Text";
import { TintPanel } from "../TintPanel/TintPanel";
import { createStyles, labelHeight, routeLayout, rowMinHeight } from "./AiRoutePicture.styles";
import type { Stop } from "./AiRoutePicture.styles";

export interface AiRoutePictureProps {
  app: string;
  testID?: string;
}

export function AiRoutePicture({ app, testID = "ai-route" }: AiRoutePictureProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const draws = useShowsOrbs();
  const { ref, room, onLayout } = useRoom();
  const textScale = useTextScale();
  const { file, app: reads, flump } = AI_SET_UP.before;
  const name = `${app.charAt(0).toUpperCase()}${app.slice(1)}`;
  const stops: ReadonlyArray<{ stop: Stop; label: string; line: string }> = [
    { stop: "file", label: file.label, line: file.line },
    { stop: "app", label: name, line: reads.line },
    { stop: "flump", label: flump.label, line: flump.line },
  ];
  if (!draws) {
    return (
      <TintPanel tint="sky" testID={testID}>
        <View style={styles.list}>
          {stops.map(({ stop, label, line }) => (
            <View key={stop} accessible>
              <Text textStyle="label.md">{label}</Text>
              <Text textStyle="body.sm" color="secondary">
                {line}
              </Text>
            </View>
          ))}
        </View>
      </TintPanel>
    );
  }
  const labelSpace = room
    ? labelHeight(
        room,
        stops.map((stop) => [stop.label, stop.line]),
        textScale,
      )
    : null;
  const layout = room && labelSpace !== null ? routeLayout(room, labelSpace) : null;
  return (
    <TintPanel tint="sky" style={styles.panel} testID={testID}>
      <View
        ref={ref}
        style={[styles.stage, labelSpace === null ? null : { minHeight: rowMinHeight(labelSpace) }]}
        onLayout={onLayout}
        testID={`${testID}-stage`}
      >
        {layout && room
          ? stops.map(({ stop, label, line }) => {
              const { left, top, width, art, artHeight } = layout.stops[stop];
              return (
                <View
                  key={stop}
                  accessible
                  style={[styles.stop, { left, top, width }]}
                  testID={`${testID}-${stop}`}
                >
                  <View style={{ width: art, height: artHeight }}>
                    {stop === "app" ? (
                      <OrbCluster
                        orbs={[{ tone: "violet", size: art, x: art / 2, y: art / 2 }]}
                        width={art}
                      />
                    ) : (
                      <SetUpPaper paper={stop === "file" ? "figures" : "check"} width={art} />
                    )}
                  </View>
                  <Text textStyle="label.md" style={styles.centred}>
                    {label}
                  </Text>
                  <Text textStyle="body.sm" color="secondary" style={styles.centred}>
                    {line}
                  </Text>
                </View>
              );
            })
          : null}
        {layout && room && !layout.tall
          ? [1, 2].map((gap) => (
              <View
                key={gap}
                style={[
                  styles.arrow,
                  {
                    left: (room.width / 3) * gap - ICON_SIZES.md / 2,
                    top: layout.stops.app.top + layout.stops.app.art / 2 - ICON_SIZES.md / 2,
                  },
                ]}
              >
                <Icon name="arrow-right" color="primary" />
              </View>
            ))
          : null}
      </View>
    </TintPanel>
  );
}
