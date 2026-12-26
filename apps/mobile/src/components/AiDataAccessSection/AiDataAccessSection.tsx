import { AI_DATA_SET_NAME, AI_DATA_SETS, aiDataSetDescription } from "@flump/api-contract";
import type { AiDataAccessResponse, AiDataSet } from "@flump/api-contract";
import { RECENT_LOGIN } from "@flump/copy/conflict";
import { AI_DATA_ACCESS } from "@flump/copy/connectAi";
import { useMemo, useRef, useState } from "react";
import { View } from "react-native";
import type { LayoutChangeEvent } from "react-native";
import { useUkRules } from "../../country/ukRules";
import { useMotionPreference } from "../../theme/MotionProvider/MotionProvider";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { Card } from "../Card/Card";
import { ConfirmDialog } from "../ConfirmDialog/ConfirmDialog";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { Screen } from "../Screen/Screen";
import { SectionHeader } from "../SectionHeader/SectionHeader";
import { SharingFailureNote } from "../SharingFailureNote/SharingFailureNote";
import { useSaidNotSaved } from "../SheetModal/savingOff";
import { SheetModal } from "../SheetModal/SheetModal";
import { Switch } from "../Switch/Switch";
import { Text } from "../Text/Text";
import { Toast } from "../Toast/Toast";
import { createStyles } from "./AiDataAccessSection.styles";

interface AiDataAccessChoice {
  dataSets: ReadonlyArray<AiDataSet>;
  showPersonalDetails: boolean;
}

export interface AiDataAccessSectionProps {
  /** The saved choices; null while loading or when the read failed. */
  access: AiDataAccessResponse | null;
  status: "loading" | "ready" | "failed";
  /** The sets whose area is open to the person (`offeredAiDataSets`), in settings order. */
  offeredSets: ReadonlyArray<AiDataSet>;
  /** Saves the whole choice; throws an Error whose message is safe to show. */
  onSave: (choice: AiDataAccessChoice) => Promise<void>;
  onReload: () => void;
  /** Before the title: the set-up step this section is. */
  step?: string;
  /** Where the section sits in the screen, so the Connect AI notice can scroll up to it. */
  onLayout?: (event: LayoutChangeEvent) => void;
}

/**
 * What AI can use (web's `AiDataAccessCard`): one switch for all AI access (owner, 24 Dec 2026), off
 * until the person turns it on. On shares every set offered with names hidden; off shares nothing
 * and hides names again. A button opens the detail in a sheet: one switch per data set and the names
 * and details switch, each saved as it is switched, so the sheet can always be pulled down, and Done stays in view above the switches. Turning
 * names and details on asks first through `ConfirmDialog`; turning it off does not. A set whose area is not open is not offered, unless it is already on: then it can be turned off.
 *
 * The switches show the choice being saved, then what is saved; a failed save puts them back.
 */
export function AiDataAccessSection({
  access,
  status,
  offeredSets,
  onSave,
  onReload,
  step,
  onLayout,
}: AiDataAccessSectionProps) {
  const theme = useTheme();
  const ukRules = useUkRules();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const saved: AiDataAccessChoice = {
    dataSets: access?.dataSets ?? [],
    showPersonalDetails: access?.showPersonalDetails ?? false,
  };
  /** The choice on screen while it saves; null shows what is saved. */
  const [choice, setChoice] = useState<AiDataAccessChoice | null>(null);
  const shown = choice ?? saved;
  const [confirmingDetails, setConfirmingDetails] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const motion = useMotionPreference();
  const reduceMotion = motion.system !== false || motion.chosen;
  /** What was shared before the last switch went off here, so turning it back on shares no more. */
  const [setsBefore, setSetsBefore] = useState<ReadonlyArray<AiDataSet> | null>(null);
  const saidNotSaved = useSaidNotSaved();
  const [error, setError] = useState<string | null>(null);
  /** Counts the saves since the sheet last opened or closed: "Saved" shows where they were made. */
  const [saves, setSaves] = useState(0);
  // A finished reload takes an old error away. New choices alone do not, as a failed save can read
  // them back and still have an error to show.
  const [readStatus, setReadStatus] = useState(status);
  if (readStatus !== status) {
    setReadStatus(status);
    if (status === "ready") {
      setError(null);
    }
  }
  // A set that is shared always has its switch, even when its area has closed since.
  const listedSets = AI_DATA_SETS.filter(
    (set) => offeredSets.includes(set) || saved.dataSets.includes(set),
  );

  // Saves go one at a time, as each needs the version the one before it gave. A switch turned
  // while one is on its way waits here, and only the latest choice is sent.
  const wanted = useRef<AiDataAccessChoice | null>(null);
  const saving = useRef(false);
  const openSheet = (open: boolean) => {
    setSaves(0);
    setChoosing(open);
  };

  const save = async (next: AiDataAccessChoice) => {
    if (saidNotSaved()) {
      return;
    }
    const from = wanted.current ?? saved;
    if (next.dataSets.length === 0 && from.dataSets.length > 0) {
      setSetsBefore(from.dataSets);
    }
    wanted.current = next;
    setChoice(next);
    setError(null);
    if (saving.current) {
      return;
    }
    saving.current = true;
    try {
      while (wanted.current) {
        const sending: AiDataAccessChoice = wanted.current;
        // One at a time on purpose (see above).
        await onSave(sending);
        if (wanted.current === sending) {
          wanted.current = null;
        }
      }
      setSaves((count) => count + 1);
    } catch (error) {
      wanted.current = null;
      setSaves(0);
      const message = error instanceof Error ? error.message : "";
      setError(
        message === AI_DATA_ACCESS.conflict || message === RECENT_LOGIN
          ? message
          : AI_DATA_ACCESS.saveFailed,
      );
    } finally {
      saving.current = false;
      setChoice(null);
    }
  };

  const toggleSet = (set: AiDataSet, on: boolean) => {
    const from = wanted.current ?? saved;
    void save({
      ...from,
      dataSets: AI_DATA_SETS.filter((s) => (s === set ? on : from.dataSets.includes(s))),
    });
  };

  const setShowDetails = (showPersonalDetails: boolean) =>
    void save({ ...(wanted.current ?? saved), showPersonalDetails });

  /** What the one switch shares when it is turned on. */
  const setsToShare = setsBefore ?? offeredSets;
  const switchAll = (on: boolean) =>
    void save({ dataSets: on ? setsToShare : [], showPersonalDetails: false });

  const anyOn = shown.dataSets.length > 0;
  const problem =
    error === RECENT_LOGIN ? (
      <SharingFailureNote failure="signInAgain" testID="ai-data-access-error" />
    ) : error ? (
      <>
        <InlineAlert message={error} testID="ai-data-access-error" />
        {error === AI_DATA_ACCESS.conflict ? (
          <View style={styles.actionRow}>
            <Button
              label={AI_DATA_ACCESS.reload}
              variant="outline"
              size="sm"
              testID="ai-data-access-reload"
              onPress={onReload}
            />
          </View>
        ) : null}
      </>
    ) : null;

  let body;
  if (access === null) {
    body =
      status === "failed" ? (
        <>
          <InlineAlert
            haptic={false}
            message={AI_DATA_ACCESS.loadFailed}
            testID="ai-data-access-load-error"
          />
          <View style={styles.actionRow}>
            <Button
              label={AI_DATA_ACCESS.tryAgain}
              variant="outline"
              size="sm"
              testID="ai-data-access-retry"
              onPress={onReload}
            />
          </View>
        </>
      ) : (
        <Text color="secondary" testID="ai-data-access-loading">
          {AI_DATA_ACCESS.loading}
        </Text>
      );
  } else {
    body = (
      <>
        <Switch
          label={AI_DATA_ACCESS.allLabel}
          hint={
            anyOn
              ? AI_DATA_ACCESS.allHintOn(
                  shown.dataSets.map((set) => AI_DATA_SET_NAME[set]),
                  shown.showPersonalDetails,
                )
              : AI_DATA_ACCESS.allHintOff(setsToShare.map((set) => AI_DATA_SET_NAME[set]))
          }
          value={anyOn}
          testID="ai-access-all"
          onValueChange={switchAll}
        />
        <View style={styles.actionRow}>
          <Button
            label={AI_DATA_ACCESS.choose}
            variant="outline"
            size="sm"
            testID="ai-access-choose"
            onPress={() => openSheet(true)}
          />
        </View>
        {choosing ? null : problem}
        {saves > 0 && !choosing ? (
          <Toast key={saves} message={AI_DATA_ACCESS.saved} testID="ai-access-saved" />
        ) : null}
      </>
    );
  }

  return (
    <View style={styles.section} testID="ai-data-access" onLayout={onLayout}>
      <SectionHeader
        title={step ? `${step}: ${AI_DATA_ACCESS.title}` : AI_DATA_ACCESS.title}
        description={AI_DATA_ACCESS.description}
        tile={{ name: "shield-check", tone: "neutral" }}
        testID="ai-data-access-header"
      />
      <Card>{body}</Card>
      <SheetModal
        visible={choosing && access !== null}
        animationType={reduceMotion ? "none" : "slide"}
        presentationStyle="pageSheet"
        savesAsYouGo
        onRequestClose={() => openSheet(false)}
        testID="ai-access-choose-sheet"
      >
        <Screen
          testID="ai-access-choose-page"
          sheet
          header={
            <View style={styles.sheetHeader}>
              <Text accessibilityRole="header" textStyle="heading.md" style={styles.sheetTitle}>
                {AI_DATA_ACCESS.choose}
              </Text>
              <Button
                label={AI_DATA_ACCESS.chooseDone}
                size="sm"
                testID="ai-access-choose-done"
                onPress={() => openSheet(false)}
              />
            </View>
          }
          overlay={
            saves > 0 ? (
              <Toast
                key={saves}
                message={AI_DATA_ACCESS.saved}
                placement="overlay"
                onGone={() => setSaves(0)}
                testID="ai-access-saved-toast"
              />
            ) : null
          }
        >
          <Text color="secondary">{AI_DATA_ACCESS.chooseDescription}</Text>
          <View
            style={styles.sets}
            accessibilityLabel={AI_DATA_ACCESS.dataSetsLabel}
            testID="ai-data-sets"
          >
            <Text textStyle="label.md">{AI_DATA_ACCESS.dataSetsLabel}</Text>
            {listedSets.map((set) => (
              <Switch
                key={set}
                label={AI_DATA_SET_NAME[set]}
                hint={aiDataSetDescription(set, ukRules)}
                value={shown.dataSets.includes(set)}
                testID={`ai-data-set-${set}`}
                onValueChange={(on) => toggleSet(set, on)}
              />
            ))}
          </View>

          <View style={styles.details}>
            <Switch
              label={AI_DATA_ACCESS.detailsLabel}
              hint={AI_DATA_ACCESS.detailsHint}
              value={shown.showPersonalDetails}
              testID="ai-show-personal-details"
              onValueChange={(on) => {
                // Showing names asks first; hiding them is always safe and needs no confirm.
                if (on) {
                  setConfirmingDetails(true);
                } else {
                  setShowDetails(false);
                }
              }}
            />
          </View>
          {problem}
        </Screen>
        <ConfirmDialog
          visible={confirmingDetails}
          title={AI_DATA_ACCESS.dialogTitle}
          message={`${AI_DATA_ACCESS.dialogShares}\n\n${AI_DATA_ACCESS.dialogNever}`}
          confirmLabel={AI_DATA_ACCESS.dialogConfirm}
          cancelLabel={AI_DATA_ACCESS.dialogCancel}
          tone="default"
          onConfirm={() => {
            setShowDetails(true);
            setConfirmingDetails(false);
          }}
          onCancel={() => setConfirmingDetails(false)}
        />
      </SheetModal>
    </View>
  );
}
