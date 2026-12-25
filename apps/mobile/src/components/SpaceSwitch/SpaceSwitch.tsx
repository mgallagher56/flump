import { SPACES, spaceSwitchLabel } from "@flump/copy/spaces";
import { useCallback, useMemo, useState } from "react";
import { View } from "react-native";
import { QUICK_ACTIONS_MENU } from "../../copy/navigation";
import type { IconName } from "../../navigation/navItems";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useLargeText } from "../../theme/useTextScale";
import { BottomSheet } from "../BottomSheet/BottomSheet";
import { Icon } from "../Icon/Icon";
import { ListRow } from "../ListRow/ListRow";
import { Pressable } from "../Pressable/Pressable";
import { Text } from "../Text/Text";
import { createStyles } from "./SpaceSwitch.styles";

export type Space = "personal" | "business";

export interface SpaceSwitchProps {
  current: Space;
  businessName: string;
  /** Called with the other space, never the one already shown. */
  onSwitch: (space: Space) => void;
  /** The icon alone, for the collapsed sidebar; the name is for screen readers. */
  compact?: boolean;
}

const ICON: Readonly<Record<Space, IconName>> = { personal: "user-round", business: "briefcase" };

/**
 * Says whether the page is the person's own or their business's, and opens a sheet to change
 * between the two (owner, 24 December 2026), as web's `SpaceSwitch`. At large text the name wraps in
 * full rather than being cut, as a cut name no longer says which of the two the page is.
 */
export function SpaceSwitch({
  current,
  businessName,
  onSwitch,
  compact = false,
}: SpaceSwitchProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const largeText = useLargeText();
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const spaces = [
    { space: "personal", name: SPACES.personal, hint: SPACES.personalHint },
    { space: "business", name: businessName, hint: SPACES.businessHint },
  ] as const;
  const here = current === "business" ? businessName : SPACES.personal;
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={spaceSwitchLabel(here)}
        accessibilityState={{ expanded: open }}
        quietState
        testID="space-switch"
        style={[styles.target, largeText ? styles.targetLargeText : null]}
        onPress={() => setOpen(true)}
      >
        {({ pressed }) => (
          <View
            testID="space-switch-outline"
            style={[
              styles.button,
              largeText ? styles.buttonLargeText : null,
              pressed ? styles.pressed : null,
            ]}
          >
            <Icon name={ICON[current]} size="sm" color="accent" />
            {compact ? null : (
              <>
                <Text
                  textStyle="label.md"
                  truncate={!largeText}
                  wholeWords={largeText}
                  style={styles.name}
                >
                  {here}
                </Text>
                <Icon name="chevron-down" size="sm" color="secondary" />
              </>
            )}
          </View>
        )}
      </Pressable>
      <BottomSheet
        visible={open}
        title={SPACES.title}
        closeLabel={QUICK_ACTIONS_MENU.close}
        testID="space-switch-sheet"
        onClose={close}
      >
        {spaces.map(({ space, name, hint }) => (
          <ListRow
            key={space}
            accessibilityRole="button"
            label={name}
            details={[hint]}
            tile={{ name: ICON[space], tone: "teal" }}
            selected={space === current}
            end={space === current ? "check" : undefined}
            testID={`space-switch-${space}`}
            onPress={() => {
              close();
              if (space !== current) {
                onSwitch(space);
              }
            }}
          />
        ))}
        {/* Under the two, not pinned at the foot: at the largest text it took the business's room. */}
        <Text textStyle="body.sm" color="secondary">
          {SPACES.apart}
        </Text>
      </BottomSheet>
    </>
  );
}
