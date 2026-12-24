import { isPageEnabled } from "@flump/api-contract";
import type { SectionSwitchKey } from "@flump/api-contract";
import { SECTION_INTRO_CLOSE, SECTION_INTRO_COPY } from "@flump/copy/intro";
import { useEffect, useMemo, useRef, useState } from "react";
import { Platform, View } from "react-native";
import { SECTION_SWITCH_TILE } from "../../illustrations/introVisuals";
import { useMotionPreference } from "../../theme/MotionProvider/MotionProvider";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { IntroPicture } from "../IntroPicture/IntroPicture";
import { IntroPoints } from "../IntroPoints/IntroPoints";
import { Screen } from "../Screen/Screen";
import { SheetModal } from "../SheetModal/SheetModal";
import { Text } from "../Text/Text";
import { createStyles } from "./SectionIntro.styles";

export interface SectionIntroProps {
  /**
   * The sections this page introduces, in order: the first one due shows, and the next once that
   * one is closed (Mortgage: mortgage, then landlord). After an action, which opens its own sheet,
   * the rest wait for the next visit, so only one sheet is open at a time.
   */
  sections: ReadonlyArray<SectionSwitchKey>;
  /** The profile's `enabledPages`: an intro shows only while its switch is on. */
  enabledPages: ReadonlyArray<string> | null | undefined;
  /** The profile's `introsSeen`: an intro seen once never shows again. */
  introsSeen: ReadonlyArray<string> | null | undefined;
  /** Saves the intros seen (the whole list), on Close and on the action alike. */
  onSeen: (introsSeen: Array<string>) => void;
  /** The intro's action (SECTION_INTRO_COPY), run once the intro's sheet has gone. */
  onAction: (section: SectionSwitchKey) => void;
}

/**
 * A section's first-visit intro (web's `SectionIntro`; Marc, 16 Dec 2026): a sheet shown on its
 * page while its switch is on and the profile has not seen it, with the section's stamp, the title,
 * a heading, two points, Close and the section's first action. Close, the action and the phone's
 * own back or swipe down all save it as seen. The action runs once the sheet has gone (on iOS when
 * it has finished closing), so the sheet it opens is never refused for this one still being there.
 */
export function SectionIntro({
  sections,
  enabledPages,
  introsSeen,
  onSeen,
  onAction,
}: SectionIntroProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const motion = useMotionPreference();
  const reduceMotion = motion.system !== false || motion.chosen;
  // Closed here: the saved list catches up when the profile is read again.
  const [closed, setClosed] = useState<ReadonlyArray<SectionSwitchKey>>([]);
  // Closed by a link to another page, not by the person: not saved, so it shows on a later visit.
  const [left, setLeft] = useState(false);
  const [acted, setActed] = useState<SectionSwitchKey | null>(null);
  // The action waiting for the sheet to go, read when it has (a ref: the callback may be an older render's).
  const pending = useRef<SectionSwitchKey | null>(null);
  const seen = new Set<string>([...(introsSeen ?? []), ...closed]);
  const due =
    acted === null && !left
      ? sections.find((key) => isPageEnabled(enabledPages, key) && !seen.has(key))
      : undefined;
  // The last intro shown stays drawn while its sheet slides away.
  const [shown, setShown] = useState<SectionSwitchKey | undefined>(due);
  if (due !== undefined && due !== shown) {
    setShown(due);
  }

  const runAction = () => {
    const section = pending.current;
    if (section !== null) {
      pending.current = null;
      onAction(section);
    }
  };
  // Android has no "finished closing" callback to wait for: the action runs once the sheet is hidden.
  // The pending ref runs it once, however often the parent's `onAction` changes.
  useEffect(() => {
    const section = pending.current;
    if (acted !== null && Platform.OS !== "ios" && section !== null) {
      pending.current = null;
      onAction(section);
    }
  }, [acted, onAction]);

  if (shown === undefined) {
    return null;
  }
  const copy = SECTION_INTRO_COPY[shown];

  const close = (then?: () => void) => {
    if (due === undefined) {
      return;
    }
    setClosed((now) => [...now, due]);
    const list: Array<string> = [...(introsSeen ?? [])];
    for (const key of [...closed, due]) {
      if (!list.includes(key)) {
        list.push(key);
      }
    }
    // A refused save is not said here (the profile save settles, never throws): the intro shows
    // again on the next visit.
    onSeen(list);
    then?.();
  };

  return (
    <SheetModal
      looking
      visible={due !== undefined}
      animationType={reduceMotion ? "none" : "slide"}
      presentationStyle="pageSheet"
      onRequestClose={() => close()}
      onLinkClose={() => setLeft(true)}
      onDismiss={runAction}
      testID="section-intro-sheet"
    >
      <Screen testID={`section-intro-${shown}`} sheet>
        <View style={styles.body}>
          <Text accessibilityRole="header" textStyle="heading.md">
            {copy.title}
          </Text>
          <IntroPicture tiles={[SECTION_SWITCH_TILE[shown]]} />
          <IntroPoints heading={copy.heading} points={copy.points} />
          <View style={styles.actions}>
            <Button
              label={SECTION_INTRO_CLOSE}
              variant="secondary"
              testID="section-intro-close"
              onPress={() => close()}
            />
            <Button
              label={copy.action}
              style={styles.action}
              testID="section-intro-action"
              onPress={() =>
                close(() => {
                  pending.current = due ?? shown;
                  setActed(due ?? shown);
                })
              }
            />
          </View>
        </View>
      </Screen>
    </SheetModal>
  );
}
