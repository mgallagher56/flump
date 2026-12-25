import { useContext, useMemo } from "react";
import type { ReactNode, Ref } from "react";
import { View } from "react-native";
import type { IconName } from "../../navigation/navItems";
import { LaidOutContext } from "../../theme/laidOut";
import { useRememberedOpen } from "../../theme/SectionOpenProvider/SectionOpenProvider";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useLargeText } from "../../theme/useTextScale";
import { Icon } from "../Icon/Icon";
import { IconTile } from "../IconTile/IconTile";
import type { IconTileTone } from "../IconTile/IconTile.styles";
import { Pressable } from "../Pressable/Pressable";
import type { PressableRef } from "../Pressable/Pressable";
import { Text } from "../Text/Text";
import { createStyles } from "./CollapsibleSection.styles";

/** Hidden from a screen reader, as `SectionHeader`'s `SAID_ELSEWHERE`. */
const HIDDEN_FROM_READERS = {
  accessibilityElementsHidden: true,
  importantForAccessibility: "no-hide-descendants",
} as const;

export interface CollapsibleSectionProps {
  /** Sentence case, names the section: "How long your money lasts". The toggle's name. */
  title: string;
  /** One line saying what the section is, shown while open. */
  description?: string;
  /**
   * While closed, in place of the description: the figure or count inside ("4 months recorded").
   * Saved values only. A screen reader hears it as the toggle's hint.
   */
  summary?: string;
  /**
   * The description is also said by a control inside (a chart's spoken name carries it): drawn,
   * but a screen reader skips it here so it is heard once, as `SectionHeader`'s.
   */
  descriptionSaidElsewhere?: boolean;
  /** The leading stamp tile, decorative and hidden, as `SectionHeader`'s. */
  tile?: { name: IconName; tone: IconTileTone };
  /** False drops the rule under the header, as web's. Default true. */
  ruled?: boolean;
  /** Beside the title, outside the toggle: a working or an info tip. */
  titleAddon?: ReactNode;
  /** The toggle's spoken name when it says more than the title: "Bills, 2 ticked". */
  spokenTitle?: string;
  children: ReactNode;
  /** Start state, read once on mount. Default false: closed. */
  defaultOpen?: boolean;
  /**
   * Open or closed, held by the screen (web's `open`): something else on the screen opens the
   * section ("Update your details"). With `persistKey`, presses are still remembered.
   */
  open?: boolean;
  /** Called with the next state when the title is pressed. */
  onOpenChange?: (open: boolean) => void;
  /**
   * Remembers the person's open or closed choice on this phone under this name (web's
   * `persistKey`, `flump.section-open`). Unique per section across the app, and a fixed name
   * written in the code: never built from an id, an account name or anything typed.
   */
  persistKey?: string;
  /** The toggle, so a screen can move a screen reader's focus to it. */
  toggleRef?: Ref<PressableRef>;
  /** Defaults to "collapsible-section". */
  testID?: string;
}

/**
 * A supplementary section the person can close to its header, as web's `CollapsibleSection`
 * (collapsible sections spec, 9 Dec 2026): `SectionHeader`'s look, with the title as the show and
 * hide control and `CollapsibleDrawer`'s chevron. While closed, a one-line summary replaces the
 * description. Never for a screen's main figure, its empty state, an alert, help links or a
 * guidance line a ruling keeps on every view. It opens and closes with no animation, so there is
 * nothing for Reduce Motion to stop. Closed content stays mounted, so what was typed is kept.
 */
export function CollapsibleSection({
  title,
  description,
  summary,
  descriptionSaidElsewhere = false,
  tile,
  ruled = true,
  titleAddon,
  spokenTitle = title,
  children,
  defaultOpen = false,
  open: openProp,
  onOpenChange,
  persistKey,
  toggleRef,
  testID = "collapsible-section",
}: CollapsibleSectionProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  // At large text the stamp keeps its size, so the words have the width (as `ListRow`).
  const largeText = useLargeText();
  const [remembered, setRemembered] = useRememberedOpen(persistKey, defaultOpen);
  const isOpen = openProp ?? remembered;
  const laidOut = useContext(LaidOutContext) && isOpen;
  const closedSummary = isOpen ? undefined : summary;
  const line = closedSummary ?? (isOpen ? description : undefined);
  const toggle = () => {
    const next = !isOpen;
    setRemembered(next);
    onOpenChange?.(next);
  };

  return (
    <View style={styles.base} testID={testID}>
      <View style={[styles.header, ruled ? styles.ruled : null]} testID={`${testID}-header`}>
        {tile ? (
          <IconTile
            name={tile.name}
            tone={tile.tone}
            growWithText={!largeText}
            testID={`${testID}-tile`}
          />
        ) : null}
        <View style={styles.text}>
          <View style={styles.titleRow}>
            <Pressable
              ref={toggleRef}
              accessibilityRole="button"
              accessibilityLabel={spokenTitle}
              accessibilityHint={closedSummary}
              accessibilityState={{ expanded: isOpen }}
              style={styles.toggle}
              testID={`${testID}-toggle`}
              onPress={toggle}
            >
              <Text textStyle="heading.md" style={styles.title}>
                {title}
              </Text>
              {/* The one chevron, turned to point down while closed and up while open. */}
              <View style={isOpen ? styles.up : styles.down}>
                <Icon name="chevron-right" size="sm" />
              </View>
            </Pressable>
            {titleAddon}
          </View>
          {line ? (
            <Text
              textStyle="body.sm"
              color="secondary"
              tabular={closedSummary !== undefined}
              testID={closedSummary ? `${testID}-summary` : `${testID}-description`}
              // The toggle's hint says the summary, so it is heard once; so may a control inside.
              {...(closedSummary || descriptionSaidElsewhere ? HIDDEN_FROM_READERS : {})}
            >
              {line}
            </Text>
          ) : null}
        </View>
      </View>
      <View
        style={isOpen ? styles.content : styles.hidden}
        testID={`${testID}-content`}
        {...(isOpen ? {} : HIDDEN_FROM_READERS)}
      >
        <LaidOutContext value={laidOut}>{children}</LaidOutContext>
      </View>
    </View>
  );
}
