import { useMemo, useState } from "react";
import { Image, View } from "react-native";
import type { LayoutChangeEvent } from "react-native";
import { usePlainSurfaces } from "../../theme/plainSurfaces";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { createStyles, GRAIN_TILE_PT, GRAIN_TILES, tileGrid } from "./GrainLayer.styles";
import type { GrainStrength } from "./GrainLayer.styles";

export interface GrainLayerProps {
  /** Defaults to `standard`; `figure` is the fainter tile for a card holding a headline figure. */
  strength?: GrainStrength;
  testID?: string;
}

/**
 * The redesign's paper grain (spec 1.1, ruling R3 A): W1's tile drawn as a grid of 160 point
 * images over the whole of its parent, which clips it to its corners. Decoration only: it takes no
 * touches and is hidden from screen readers. It draws nothing until it knows its size, and nothing
 * while the phone asks for plainer surfaces.
 */
export function GrainLayer({ strength = "standard", testID }: GrainLayerProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const plain = usePlainSurfaces();
  const [box, setBox] = useState<{ width: number; height: number } | null>(null);
  const onLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setBox((was) => (was?.width === width && was.height === height ? was : { width, height }));
  };
  const source = GRAIN_TILES[strength][theme.scheme];
  const tiles = [];
  if (box && !plain) {
    const { columns, rows } = tileGrid(box.width, box.height);
    for (let row = 0; row < rows; row += 1) {
      for (let column = 0; column < columns; column += 1) {
        tiles.push(
          <Image
            key={`${row}-${column}`}
            source={source}
            resizeMode="stretch"
            style={[styles.tile, { top: row * GRAIN_TILE_PT, left: column * GRAIN_TILE_PT }]}
          />,
        );
      }
    }
  }
  return (
    <View
      testID={testID}
      style={styles.fill}
      pointerEvents="none"
      onLayout={onLayout}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {tiles}
    </View>
  );
}
