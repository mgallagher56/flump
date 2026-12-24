import { targetSummary } from "@flump/copy/breathingRoomTarget";
import {
  BREATHING_ROOM,
  BREATHING_ROOM_CHOICES,
  MONEY_LASTS,
  moneyLastsSummary,
} from "@flump/copy/budget";
import { breathingRoomPhrase, describeBreathingRoom } from "@flump/finance-engine/budget";
import type { FigureWorking as Working } from "@flump/finance-engine/budget";
import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { Platform, View } from "react-native";
import { useRememberedOpen } from "../../theme/SectionOpenProvider/SectionOpenProvider";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { pressedStyle } from "../Button/Button.styles";
import { Card } from "../Card/Card";
import { CollapsibleSection } from "../CollapsibleSection/CollapsibleSection";
import { workingTip } from "../FigureWorking/FigureWorking";
import { Icon } from "../Icon/Icon";
import { useInfoTip } from "../InfoTip/InfoTip";
import { Pressable } from "../Pressable/Pressable";
import { Text } from "../Text/Text";
import { createStyles } from "./BreathingRoom.styles";

/** The saved figure (the engine's `monthsOfCover`), or null when it is not known. */
interface BreathingRoomFigure {
  months: number;
  liquidCash: number;
  monthlyEssentials: number;
  /** The engine's working for the figure (W5), when it has one. */
  workings?: { months?: Working } | null;
}

export interface BreathingRoomProps {
  figure: BreathingRoomFigure | null;
  /** Opens where the savings accounts are listed (the app's Accounts tab). */
  onViewSavings: () => void;
  /**
   * Opens what the figure counts, from the pencil beside the title (web's `BreathingRoomChoicesDialog`).
   * Left out while there is no figure to change, and where nothing can be saved.
   */
  onEditChoices?: () => void;
  /** Each new value opens the section once, for a link to it from another page. */
  showRequest?: string;
  /** The person's own target in months, said in the closed summary; null or absent for none. */
  targetMonths?: number | null;
  /** Under the figure: the person's own target (`BreathingRoomTarget`). */
  target?: ReactNode;
  /** Under the figure: the runway what-if, in the same section (choice C). */
  whatIf?: ReactNode;
  /** Defaults to "breathing-room". */
  testID?: string;
}

/** The section's fixed name on this phone (web's `persistKey`). Never built from anything typed. */
const PERSIST_KEY = "budget.money-lasts";

/**
 * "How long your money lasts", as web's `BreathingRoom` (collapsible sections spec, choices B to D):
 * one collapsible section, closed by default and remembered on this phone, whose summary still says
 * the saved figure. Inside: the figure in words ("About 4.5 months"), the person's own target and
 * the runway what-if. Where the figure comes from is behind its "i", with a link to the savings it
 * draws on. Facts only: Flump sets no target, and no colour grades the figure.
 */
export function BreathingRoom({
  figure,
  onViewSavings,
  onEditChoices,
  showRequest,
  targetMonths = null,
  target,
  whatIf,
  testID = "breathing-room",
}: BreathingRoomProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [isOpen, setOpen] = useRememberedOpen(PERSIST_KEY, false);
  // A link to the section opens it for this visit: what the person chose before is kept.
  const [handled, setHandled] = useState<string | undefined>(undefined);
  if (showRequest !== handled) {
    setHandled(showRequest);
    if (showRequest !== undefined) {
      setOpen(true, false);
    }
  }
  const wording = figure ? describeBreathingRoom(figure.months) : null;
  const figureSummary = figure
    ? moneyLastsSummary(breathingRoomPhrase(figure.months))
    : MONEY_LASTS.summaryUnsaved;
  const summary =
    targetMonths === null ? figureSummary : `${figureSummary} ${targetSummary(targetMonths)}`;
  const working = workingTip(figure?.workings?.months ?? null);
  const tip = useInfoTip({
    ...(working ?? { term: BREATHING_ROOM.label, body: BREATHING_ROOM.detail }),
    testID: `${testID}-working`,
  });

  const about = tip.panel ? (
    <View style={styles.tip}>
      {tip.panel}
      <Button
        label={BREATHING_ROOM.viewSavings}
        variant="link"
        size="sm"
        accessibilityRole="link"
        style={styles.start}
        testID={`${testID}-savings`}
        onPress={onViewSavings}
      />
    </View>
  ) : null;

  return (
    <View style={styles.base}>
      <CollapsibleSection
        title={MONEY_LASTS.title}
        description={BREATHING_ROOM.description}
        summary={summary}
        tile={{ name: "wallet", tone: "rose" }}
        open={isOpen}
        onOpenChange={setOpen}
        titleAddon={
          <View style={styles.addons}>
            {tip.row}
            {onEditChoices ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={BREATHING_ROOM_CHOICES.title}
                android_ripple={{ color: theme.colors["surface.subtle"] }}
                style={({ pressed }) => [styles.iconAction, pressedStyle(pressed, Platform.OS)]}
                testID={`${testID}-edit`}
                onPress={onEditChoices}
              >
                <Icon name="pencil" size="sm" color="primary" />
              </Pressable>
            ) : null}
          </View>
        }
        testID={testID}
      >
        {isOpen ? about : null}
        <Card testID={`${testID}-result`}>
          <Text accessibilityRole="header" textStyle="heading.sm">
            {BREATHING_ROOM.label}
          </Text>
          {wording ? (
            <View
              accessible
              accessibilityLabel={`${BREATHING_ROOM.label}, ${wording.leadIn} ${wording.figure}`}
              style={styles.result}
              testID={`${testID}-figure`}
            >
              <Text textStyle="label.md" color="secondary">
                {wording.leadIn}
              </Text>
              <Text textStyle="heading.md" tabular>
                {wording.figure}
              </Text>
            </View>
          ) : (
            <Text color="secondary" testID={`${testID}-empty`}>
              {BREATHING_ROOM.emptyPrompt}
            </Text>
          )}
        </Card>
        {target}
        {whatIf}
      </CollapsibleSection>
      {/* Closed, its content is hidden, so the explanation sits under the header. */}
      {isOpen ? null : about}
    </View>
  );
}
