import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { DisclosurePill } from "../DisclosurePill/DisclosurePill";
import { createStyles } from "./CollapsibleDrawer.styles";

export interface CollapsibleDrawerProps {
  /** The control's words while closed ("Show changes by account"). */
  label: string;
  /** Its words while open ("Hide changes by account"). */
  openLabel: string;
  children: ReactNode;
  /** Defaults to closed. */
  initiallyOpen?: boolean;
  /** Open or closed, held by the caller, for a drawer that can go and come back. Pair with `onOpenChange`. */
  open?: boolean;
  /** Called with the new state when the control is pressed. */
  onOpenChange?: (open: boolean) => void;
  /** In a card with no padding: the control lines up with the rows, which bring their own inset. */
  inset?: boolean;
  testID?: string;
}

/**
 * One quiet show and hide control over a block, as web's quiet `CollapsibleDrawer`: closed by
 * default, its words say what a press does, and a screen reader hears it expanded or collapsed.
 */
export function CollapsibleDrawer({
  label,
  openLabel,
  children,
  initiallyOpen = false,
  open: openProp,
  onOpenChange,
  inset = false,
  testID,
}: CollapsibleDrawerProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [ownOpen, setOwnOpen] = useState(initiallyOpen);
  const open = openProp ?? ownOpen;
  return (
    <View style={styles.base} testID={testID}>
      <DisclosurePill
        label={open ? openLabel : label}
        open={open}
        style={inset ? styles.inset : null}
        testID={testID ? `${testID}-toggle` : undefined}
        onPress={() => {
          setOwnOpen(!open);
          onOpenChange?.(!open);
        }}
      />
      {/* One body, so the 16px falls only under the toggle and rows inside keep their 8px. */}
      {open ? <View style={styles.body}>{children}</View> : null}
    </View>
  );
}
