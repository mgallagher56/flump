import { SCENARIO } from "@flump/copy/budget";
import { useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { AccessibilityInfo, View } from "react-native";
import { focusScreenReader } from "../../device/focusScreenReader";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { FieldResets } from "../FormField/FormField";
import { Icon } from "../Icon/Icon";
import { Pressable } from "../Pressable/Pressable";
import { ProjectionNotice } from "../ProjectionNotice/ProjectionNotice";
import { SimulatorSplitLayout } from "../SimulatorSplitLayout/SimulatorSplitLayout";
import { StatusBadge } from "../StatusBadge/StatusBadge";
import { Text } from "../Text/Text";
import type { TextRef } from "../Text/Text";
import { createStyles } from "./ScenarioZone.styles";

export interface ScenarioZoneProps {
  /** The zone's heading ("Estimate a change"). */
  title: string;
  /**
   * Web's `intro`: one line under the heading, open or closed, naming a real-life moment the zone
   * helps with. The same words for everyone (advice boundary R4).
   */
  intro?: string;
  /**
   * While open: a line that states saved figures or a condition, from saved values only (S5, owner
   * 18 December 2026). Left out where web's zone has none, never a filler such as "Starting from
   * your saved accounts": then no line shows while open.
   */
  basis?: string;
  /** While closed: one line in place of the basis (the starting point, or the illustration). */
  summary?: string;
  /** The inputs. Mounted only while open; their values live with the caller, so none is lost. */
  children: ReactNode;
  /**
   * The outcome, under the inputs (STYLE-GUIDE 12.5 on a phone), beside them on a wide page. While
   * there is none, pass `null` rather than leaving it out, so the inputs keep one layout (see
   * `SimulatorSplitLayout`).
   */
  result?: ReactNode;
  /** Below the outcome: more inputs one step away. */
  extra?: ReactNode;
  /** After "Reset to saved figures", before the notice: web's zone footer actions. */
  footer?: ReactNode;
  /** True when any input differs from where the zone starts: then "Reset to saved figures" shows. */
  isModified?: boolean;
  /** Puts every input back. Only offered while `isModified`. */
  onReset?: () => void;
  /**
   * The outcome in words once a person changes something, read out with "Illustration:" before
   * it. Empty while nothing has changed, so nothing is announced on arrival.
   */
  announcement?: string;
  /** Starts closed behind a show and hide control, with the summary in place of the basis. */
  collapsible?: boolean;
  /**
   * Open or closed, held by the screen, as web's `open`: a link elsewhere on the screen opens the
   * zone (the Mortgage screen's "Try a rate change", S11). Leave out and the zone holds it.
   */
  open?: boolean;
  /** Called with the new state when the show and hide control is pressed. */
  onOpenChange?: (open: boolean) => void;
  /** The screen's own caveat, first inside the projection notice (web's `notice` lead). */
  noticeLead?: string;
  /** Web's `showNotice`: false where the screen shows its one notice itself, open or closed. */
  showNotice?: boolean;
  /** The control's words while closed. */
  showLabel?: string;
  /** Its words while open. Defaults to "Hide estimate". */
  hideLabel?: string;
  /** Defaults to "scenario-zone". */
  testID?: string;
}

/**
 * The one home for a what-if on a screen, as web's `ScenarioZone`: the dashed illustration card (no
 * fill, a dashed `border.input` edge, 24 point corners), a heading with the "Illustration, not
 * saved" chip and its dashed ring, a basis line where it states figures, the inputs, the outcome and the projection
 * notice. The inputs and the outcome always go through `SimulatorSplitLayout`: beside each other on
 * a wide page, stacked 16 apart (as the zone's own gap) anywhere else, in one tree either way, so
 * turning a tablet across 840 keeps a field's focus and words. Reset, the footer and the notice
 * stay full width below. Nothing in it saves or sends anything, and there is
 * no "apply". It opens and closes with no animation, so there is nothing for Reduce Motion to stop.
 */
export function ScenarioZone({
  title,
  intro,
  basis,
  summary,
  children,
  result,
  extra,
  footer,
  isModified = false,
  onReset,
  announcement = "",
  collapsible = false,
  open: openProp,
  onOpenChange,
  noticeLead,
  showNotice = true,
  showLabel = title,
  hideLabel = SCENARIO.hide,
  testID = "scenario-zone",
}: ScenarioZoneProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [ownOpened, setOwnOpened] = useState(false);
  // Each reset draws the fields afresh (`FieldResets`), so words a field could not read go with the
  // figures, while the rest of the zone (an open drawer, a choice made) stays as it was.
  const [resets, setResets] = useState(0);
  const opened = openProp ?? ownOpened;
  const open = !collapsible || opened;
  const headerLine = open ? basis : (summary ?? basis);
  const toggle = () => {
    setOwnOpened(!opened);
    onOpenChange?.(!opened);
  };

  useEffect(() => {
    if (announcement) {
      AccessibilityInfo.announceForAccessibility(`${SCENARIO.announcementPrefix} ${announcement}`);
    }
  }, [announcement]);

  // Reset goes once it is pressed, so a screen reader's focus moves to the zone's heading, as on
  // web. Nothing is announced with it: the two would talk over each other.
  const heading = useRef<TextRef>(null);
  useEffect(() => {
    if (resets > 0) {
      focusScreenReader(heading.current);
    }
  }, [resets]);

  const inputs = (
    <View style={styles.inputs}>
      <FieldResets.Provider value={resets}>{children}</FieldResets.Provider>
    </View>
  );
  const outcome = result ? <View testID={`${testID}-result`}>{result}</View> : null;
  // Whether the zone has an outcome column is the caller's choice (it passes `result` or `extra`
  // at all), not whether one is drawn right now, so the inputs keep one layout as it comes and
  // goes. A zone with neither leaves its inputs the page's layout, so a tool in them splits itself.
  const hasResultsSlot = result !== undefined || extra !== undefined;

  return (
    <View style={styles.base} testID={testID}>
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <Text
            ref={heading}
            accessibilityRole="header"
            textStyle="heading.sm"
            style={styles.title}
            testID={`${testID}-title`}
          >
            {title}
          </Text>
          <StatusBadge label={SCENARIO.badge} icon="circle-dashed" testID={`${testID}-badge`} />
        </View>
        {intro ? (
          <Text textStyle="body.sm" testID={`${testID}-intro`}>
            {intro}
          </Text>
        ) : null}
        {headerLine ? (
          <Text
            textStyle="body.sm"
            color="secondary"
            tabular
            testID={open ? `${testID}-basis` : `${testID}-summary`}
          >
            {headerLine}
          </Text>
        ) : null}
        {collapsible ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={open ? hideLabel : showLabel}
            accessibilityState={{ expanded: open }}
            testID={`${testID}-toggle`}
            style={styles.toggle}
            onPress={toggle}
          >
            <Text textStyle="label.sm" style={styles.toggleLabel}>
              {open ? hideLabel : showLabel}
            </Text>
            <View style={open ? styles.up : styles.down}>
              <Icon name="chevron-right" size="sm" />
            </View>
          </Pressable>
        ) : null}
      </View>
      {open ? (
        <View style={styles.content} testID={`${testID}-content`}>
          <SimulatorSplitLayout
            testID={`${testID}-split`}
            controls={inputs}
            results={
              hasResultsSlot ? (
                outcome || extra ? (
                  <>
                    {outcome}
                    {extra}
                  </>
                ) : null
              ) : undefined
            }
          />
          {isModified && onReset ? (
            <Button
              label={SCENARIO.reset}
              variant="secondary"
              size="sm"
              testID={`${testID}-reset`}
              onPress={() => {
                setResets((n) => n + 1);
                onReset();
              }}
            />
          ) : null}
          {footer}
          {showNotice ? <ProjectionNotice lead={noticeLead} testID={`${testID}-notice`} /> : null}
        </View>
      ) : null}
    </View>
  );
}
