import { AI_DATA_SET_NAME } from "@flump/api-contract";
import type { AiDataSet } from "@flump/api-contract";
import { useMemo } from "react";
import { useWindowDimensions, View } from "react-native";
import type { IntroTile } from "../../illustrations/introVisuals";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useLargeText } from "../../theme/useTextScale";
import { NARROW, tileRows } from "../IntroTour/IntroTour.styles";
import { TickBox } from "../TickBox/TickBox";
import { createStyles } from "./AiDataTiles.styles";

const TILE: Readonly<Record<AiDataSet, IntroTile>> = {
  accounts: { name: "wallet-cards", tone: "teal" },
  budget: { name: "trending-up", tone: "rose" },
  debt: { name: "credit-card", tone: "apricot" },
  savingsGoals: { name: "piggy-bank", tone: "sage" },
  profile: { name: "banknote", tone: "violet" },
  retirement: { name: "landmark", tone: "sky" },
  selfAssessment: { name: "file-text", tone: "violet" },
  workLog: { name: "clock", tone: "rose" },
  business: { name: "receipt", tone: "rose" },
};
const ORDER = Object.keys(TILE);

export interface AiDataTilesProps {
  label: string;
  offered: ReadonlyArray<AiDataSet>;
  picked: ReadonlyArray<AiDataSet>;
  onChange: (picked: ReadonlyArray<AiDataSet>) => void;
  disabled?: boolean;
  testID?: string;
}

export function AiDataTiles({
  label,
  offered,
  picked,
  onChange,
  disabled = false,
  testID = "ai-data",
}: AiDataTilesProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const largeText = useLargeText();
  const inColumn = useWindowDimensions().width < NARROW || largeText;
  const sets = [...offered].sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b));
  const box = (set: AiDataSet) => (
    <TickBox
      key={set}
      label={AI_DATA_SET_NAME[set]}
      stamp={TILE[set]}
      tile={!inColumn}
      checked={picked.includes(set)}
      disabled={disabled}
      onChange={(on) => onChange(on ? [...picked, set] : picked.filter((one) => one !== set))}
      testID={`${testID}-${set}`}
    />
  );
  return (
    <View accessibilityLabel={label} style={inColumn ? styles.list : styles.tiles} testID={testID}>
      {inColumn
        ? sets.map(box)
        : tileRows(sets).map((row) => (
            <View key={row[0]} style={styles.row}>
              {row.map(box)}
            </View>
          ))}
    </View>
  );
}
