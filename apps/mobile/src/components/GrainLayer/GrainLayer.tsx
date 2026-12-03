import { useEffect, useMemo, useState } from "react";
import { AccessibilityInfo, Image, type LayoutChangeEvent, View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider";
import {
  createStyles,
  GRAIN_TILE_PT,
  GRAIN_TILES,
  type GrainStrength,
  tileGrid,
} from "./GrainLayer.styles";

export interface GrainLayerProps {
  /** Defaults to `standard`; `figure` is the fainter tile for a card holding a headline figure. */
  strength?: GrainStrength;
  testID?: string;
}

/**
 * True when the phone asks for plainer surfaces: Reduce transparency or Increase contrast on iOS,
 * High contrast text on Android (the native match for web's forced colours and `prefers-contrast`,
 * G1). Read once and heard on change. Starts
 * true, so a person with the setting on never sees the grain flash before the answer arrives. The
 * header orbs (`OrbGroup`) go with the grain under the same settings.
 */
export function usePlainSurfaces(): boolean {
  const [reduceTransparency, setReduceTransparency] = useState<boolean | null>(null);
  const [highContrast, setHighContrast] = useState<boolean | null>(null);
  const [darkerColours, setDarkerColours] = useState<boolean | null>(null);
  useEffect(() => {
    let live = true;
    const settle = (set: (on: boolean) => void) => (on: boolean) => {
      if (live) set(on);
    };
    // A platform without the setting answers false; a failed read keeps the grain off.
    AccessibilityInfo.isReduceTransparencyEnabled().then(
      settle(setReduceTransparency),
      settle(() => setReduceTransparency(true)),
    );
    AccessibilityInfo.isHighTextContrastEnabled().then(
      settle(setHighContrast),
      settle(() => setHighContrast(true)),
    );
    AccessibilityInfo.isDarkerSystemColorsEnabled().then(
      settle(setDarkerColours),
      settle(() => setDarkerColours(true)),
    );
    const transparency = AccessibilityInfo.addEventListener(
      "reduceTransparencyChanged",
      settle(setReduceTransparency),
    );
    const contrast = AccessibilityInfo.addEventListener(
      "highTextContrastChanged",
      settle(setHighContrast),
    );
    const darker = AccessibilityInfo.addEventListener(
      "darkerSystemColorsChanged",
      settle(setDarkerColours),
    );
    return () => {
      live = false;
      transparency.remove();
      contrast.remove();
      darker.remove();
    };
  }, []);
  return reduceTransparency !== false || highContrast !== false || darkerColours !== false;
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
