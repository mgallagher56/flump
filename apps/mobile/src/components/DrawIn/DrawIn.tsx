import { durations, easings } from "@flump/tokens/native";
import { useState } from "react";
import type { ReactNode } from "react";
import { Animated } from "react-native";
import type { LayoutChangeEvent } from "react-native";
import { useEntrance } from "../../theme/entrance";
import { drawInStyles as styles } from "./DrawIn.styles";

export interface DrawInProps {
  /** The finished drawing. It fills this box, which fills its parent. */
  children: ReactNode;
  /** The drawing's name: it draws in once per visit. Left out, it is drawn complete. */
  once?: string;
  /** A line draws from the left; bars that stand on the baseline rise from the bottom. */
  from: "left" | "bottom";
  testID?: string;
}

/**
 * A chart drawing itself in, once per visit (STYLE-GUIDE 11.1, "A chart draws in", `draw`). A
 * window slides over the drawing while the drawing is moved back by the same amount, so nothing in
 * it stretches or shifts and dashes, dots and round ends keep their shape. Transform only, on the
 * native driver. Complete from the start with reduced motion.
 */
export function DrawIn({ children, once, from, testID }: DrawInProps) {
  const progress = useEntrance({
    duration: durations.draw,
    easing: easings.standard,
    once,
    enabled: once !== undefined,
  });
  const [size, setSize] = useState<number | null>(null);
  if (once === undefined) {
    return <>{children}</>;
  }
  const onLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setSize(from === "left" ? width : height);
  };
  const start = (size ?? 0) * (from === "left" ? -1 : 1);
  const slide = (offset: number) => {
    const by = progress.interpolate({ inputRange: [0, 1], outputRange: [offset, 0] });
    return { transform: from === "left" ? [{ translateX: by }] : [{ translateY: by }] };
  };
  return (
    // Hidden for the frame before its size is known, unless it is complete already.
    <Animated.View
      style={[styles.fill, size === null ? { opacity: progress } : null]}
      onLayout={onLayout}
    >
      <Animated.View style={[styles.window, slide(start)]} testID={testID}>
        <Animated.View style={[styles.fill, slide(start === 0 ? 0 : -start)]}>
          {children}
        </Animated.View>
      </Animated.View>
    </Animated.View>
  );
}
