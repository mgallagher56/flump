import type { ArrivingCounts } from "@flump/api-contract";
import { AI_SET_UP } from "@flump/copy/aiSetUp";
import { Fragment, useMemo } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useRoom } from "../../theme/useRoom";
import { DashRule } from "../DashRule/DashRule";
import { OrbCluster, useShowsOrbs } from "../OrbCluster/OrbCluster";
import { Text } from "../Text/Text";
import { arrivingOrbs, createStyles } from "./ArrivingPicture.styles";

export interface ArrivingPictureProps {
  app: string;
  counts: ArrivingCounts;
  arriving: boolean;
  testID?: string;
}

const ROWS = ["accounts", "balances", "budgetLines", "other"] as const;

export function ArrivingPicture({
  app,
  counts,
  arriving,
  testID = "arriving",
}: ArrivingPictureProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const showsOrbs = useShowsOrbs();
  const { ref, room, onLayout } = useRoom();
  const words = AI_SET_UP.arriving;
  const rows = ROWS.filter((row) => counts[row] > 0 || (arriving && row !== "other"));
  return (
    <View style={styles.root} testID={testID}>
      {showsOrbs ? (
        <View ref={ref} style={styles.stage} onLayout={onLayout}>
          {room ? (
            <OrbCluster orbs={arrivingOrbs(room)} width={room.width} testID={`${testID}-orbs`} />
          ) : null}
        </View>
      ) : null}
      <View style={[styles.paper, showsOrbs ? styles.tilted : null]}>
        <Text textStyle="heading.sm" style={styles.title}>
          {words.soFar(app)}
        </Text>
        {rows.map((row) => (
          <Fragment key={row}>
            <DashRule />
            <View style={styles.row} accessible testID={`${testID}-${row}`}>
              <Text color={counts[row] > 0 ? "primary" : "secondary"}>{words[row]}</Text>
              {counts[row] > 0 ? (
                <Text textStyle="numeric.md" style={styles.figure}>
                  {counts[row].toLocaleString("en-GB")}
                </Text>
              ) : (
                <Text color="secondary">{words.toCome}</Text>
              )}
            </View>
          </Fragment>
        ))}
      </View>
      {showsOrbs ? <View style={styles.under} /> : null}
    </View>
  );
}
