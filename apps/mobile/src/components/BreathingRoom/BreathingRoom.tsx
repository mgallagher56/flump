import { targetSummary } from "@flump/copy/breathingRoomTarget";
import {
  BASIS,
  BREATHING_ROOM,
  basisSubtitle,
  breathingRoomSource,
  MONEY_LASTS,
  moneyLastsSummary,
  spendingHint,
} from "@flump/copy/budget";
import { breathingRoomPhrase, describeBreathingRoom } from "@flump/finance-engine/budget";
import type {
  BreathingRoomFixedReason,
  FigureWorking as Working,
} from "@flump/finance-engine/budget";
import { useMemo } from "react";
import type { ReactNode } from "react";
import { View } from "react-native";
import { NARROW_PAGE_LAYOUT, PageLayoutContext, usePageLayout } from "../../theme/pageColumn";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useLargeText } from "../../theme/useTextScale";
import { Button } from "../Button/Button";
import { Card } from "../Card/Card";
import { CollapsibleDrawer } from "../CollapsibleDrawer/CollapsibleDrawer";
import { CollapsibleSection } from "../CollapsibleSection/CollapsibleSection";
import { FigureWorking } from "../FigureWorking/FigureWorking";
import { formatWholePounds, Money } from "../Money/Money";
import { StatusBadge } from "../StatusBadge/StatusBadge";
import { Text } from "../Text/Text";
import { createStyles } from "./BreathingRoom.styles";

/** The saved figure (the engine's `monthsOfCover`), or null when it is not known. */
interface BreathingRoomFigure {
  months: number;
  liquidCash: number;
  monthlyEssentials: number;
  /** The engine's workings for the figure and its two inputs (W5), when it has them. */
  workings?: { months?: Working; liquidCash?: Working; monthlyEssentials?: Working } | null;
}

/** One spending row in "What Breathing room counts", from the engine's basis. */
interface BasisSpending {
  id: string;
  name: string;
  category: string;
  monthly: number;
  /** Why it always counts, or null when the entry's Essential flag decides. */
  fixedReason: BreathingRoomFixedReason | null;
  /** Counted: essential, or always counted. */
  counted: boolean;
}

export interface BreathingRoomProps {
  figure: BreathingRoomFigure | null;
  /** The accounts it draws on, each at its latest balance (never below £0). */
  drawOn: ReadonlyArray<{ id: string; name: string; balance: number }>;
  spending: ReadonlyArray<BasisSpending>;
  /** How many spending rows count (the engine's count). */
  counted: number;
  /** Opens where the savings accounts are listed (the app's Accounts tab). */
  onViewSavings: () => void;
  /**
   * Opens Edit budget, where the Essential switch lives (web's `onEditEssentials`). Left out
   * where the budget cannot be edited (offline): then the button is not offered.
   */
  onEditEssentials?: () => void;
  /** The person's own target in months, said in the closed summary; null or absent for none. */
  targetMonths?: number | null;
  /** Under the figure and what it counts: the person's own target (`BreathingRoomTarget`). */
  target?: ReactNode;
  /** Under the figure and what it counts: the runway what-if, in the same section (choice C). */
  whatIf?: ReactNode;
  /** Defaults to "breathing-room". */
  testID?: string;
}

/** The section's fixed name on this phone (web's `persistKey`). Never built from anything typed. */
const PERSIST_KEY = "budget.money-lasts";

/**
 * "How long your money lasts", as web's `BreathingRoom` and `BreathingRoomBasis` (collapsible
 * sections spec, choices B to D): one collapsible section, closed by default and remembered on
 * this phone, whose summary still says the saved figure. Inside: the figure in words ("About 4.7
 * months"), where it comes from, a drawer saying what it counts (each entry "Essential, counted"
 * or "Not counted", changed in Edit budget only) and the runway what-if. Facts only: Flump
 * sets no target (the person can set their own, `target`), and no colour grades the figure. On a
 * wide page (tablet plan, piece 3) the result card sits beside what it counts, as web's from `lg`
 * (28rem, then the rest); the what-if stays full width below.
 */
export function BreathingRoom({
  figure,
  drawOn,
  spending,
  counted,
  onViewSavings,
  onEditEssentials,
  targetMonths = null,
  target,
  whatIf,
  testID = "breathing-room",
}: BreathingRoomProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const stacked = useLargeText();
  const { wide } = usePageLayout();
  const wording = figure ? describeBreathingRoom(figure.months) : null;
  const figureSummary = figure
    ? moneyLastsSummary(breathingRoomPhrase(figure.months))
    : MONEY_LASTS.summaryUnsaved;
  const summary =
    targetMonths === null ? figureSummary : `${figureSummary} ${targetSummary(targetMonths)}`;

  return (
    <CollapsibleSection
      title={MONEY_LASTS.title}
      description={BREATHING_ROOM.description}
      summary={summary}
      tile={{ name: "wallet", tone: "rose" }}
      persistKey={PERSIST_KEY}
      titleAddon={
        figure?.workings?.months ? (
          <FigureWorking working={figure.workings.months} testID={`${testID}-working`} />
        ) : null
      }
      testID={testID}
    >
      <Text textStyle="body.sm" color="secondary">
        {BREATHING_ROOM.detail}
      </Text>
      {/* One tree at any width, so the open "what counts" drawer stays open as the tablet turns. */}
      <View style={wide ? styles.row : styles.stack} testID={`${testID}-row`}>
        <PageLayoutContext.Provider value={NARROW_PAGE_LAYOUT}>
          <View style={wide ? styles.resultColumn : undefined} testID={`${testID}-result`}>
            <Card>
              {/* Web's result card label: the figure's own name, inside the section. */}
              <Text accessibilityRole="header" textStyle="heading.sm">
                {BREATHING_ROOM.label}
              </Text>
              {figure && wording ? (
                <>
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
                  <Text textStyle="body.sm" color="secondary" tabular testID={`${testID}-source`}>
                    {breathingRoomSource(figure.liquidCash, figure.monthlyEssentials)}
                  </Text>
                  {figure.workings?.liquidCash ? (
                    <FigureWorking
                      working={figure.workings.liquidCash}
                      testID={`${testID}-savings-working`}
                    >
                      <Text textStyle="body.sm" color="secondary">
                        {BREATHING_ROOM.savingsWorking}
                      </Text>
                    </FigureWorking>
                  ) : null}
                  {figure.workings?.monthlyEssentials ? (
                    <FigureWorking
                      working={figure.workings.monthlyEssentials}
                      testID={`${testID}-essentials-working`}
                    >
                      <Text textStyle="body.sm" color="secondary">
                        {BREATHING_ROOM.essentialsWorking}
                      </Text>
                    </FigureWorking>
                  ) : null}
                  <Button
                    label={BREATHING_ROOM.viewSavings}
                    variant="link"
                    size="sm"
                    accessibilityRole="link"
                    testID={`${testID}-savings`}
                    onPress={onViewSavings}
                  />
                </>
              ) : (
                <Text color="secondary" testID={`${testID}-empty`}>
                  {BREATHING_ROOM.emptyPrompt}
                </Text>
              )}
            </Card>
          </View>
          <View
            style={wide ? [styles.basis, styles.basisColumn] : styles.basis}
            testID={`${testID}-basis`}
          >
            <Text textStyle="label.md">{BASIS.title}</Text>
            <Text textStyle="body.sm" color="secondary" tabular>
              {basisSubtitle(drawOn.length, counted, spending.length)}
            </Text>
            <CollapsibleDrawer
              label={BASIS.closed}
              openLabel={BASIS.open}
              testID={`${testID}-drawer`}
            >
              <Text textStyle="body.sm" color="secondary">
                {BASIS.introShown}
              </Text>
              <Card>
                <Text accessibilityRole="header" textStyle="label.md">
                  {BASIS.accountsHeading}
                </Text>
                {drawOn.length > 0 ? (
                  drawOn.map((account) => (
                    <View
                      key={account.id}
                      accessible
                      accessibilityLabel={`${account.name}, ${formatWholePounds(account.balance)}`}
                      style={stacked ? styles.lineStacked : styles.line}
                      testID={`${testID}-account-${account.id}`}
                    >
                      <Text wholeWords style={stacked ? null : styles.lineName}>
                        {account.name}
                      </Text>
                      <Money value={account.balance} size="sm" />
                    </View>
                  ))
                ) : (
                  <Text color="secondary">{BASIS.noAccounts}</Text>
                )}
                <Text textStyle="body.sm" color="secondary">
                  {BASIS.notCounted}
                </Text>
                <Button
                  label={BASIS.viewOrUpdate}
                  variant="link"
                  size="sm"
                  accessibilityRole="link"
                  testID={`${testID}-basis-savings`}
                  onPress={onViewSavings}
                />
              </Card>
              <Card>
                <Text accessibilityRole="header" textStyle="label.md">
                  {BASIS.spendingHeading}
                </Text>
                {spending.length > 0 ? (
                  spending.map((row) => {
                    const status = row.counted ? BASIS.essentialCounted : BASIS.notEssential;
                    const hint = spendingHint(row.category, row.monthly, row.fixedReason);
                    return (
                      <View
                        key={row.id}
                        accessible
                        accessibilityLabel={`${row.name}, ${hint}, ${status}`}
                        style={stacked ? styles.lineStacked : styles.line}
                        testID={`${testID}-entry-${row.id}`}
                      >
                        <View style={stacked ? null : styles.lineName}>
                          <Text wholeWords>{row.name}</Text>
                          <Text textStyle="body.sm" color="secondary" tabular>
                            {hint}
                          </Text>
                        </View>
                        <StatusBadge label={status} testID={`${testID}-entry-${row.id}-status`} />
                      </View>
                    );
                  })
                ) : (
                  <Text color="secondary">{BASIS.noSpending}</Text>
                )}
                {onEditEssentials ? (
                  <Button
                    label={BASIS.editEssentials}
                    variant="outline"
                    size="sm"
                    testID={`${testID}-edit-essentials`}
                    onPress={onEditEssentials}
                  />
                ) : null}
              </Card>
            </CollapsibleDrawer>
          </View>
        </PageLayoutContext.Provider>
      </View>
      {target}
      {whatIf}
    </CollapsibleSection>
  );
}
