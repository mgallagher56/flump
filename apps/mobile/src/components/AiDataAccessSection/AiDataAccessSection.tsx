import { AI_DATA_SET_NAME, AI_DATA_SETS, aiDataSetDescription } from "@flump/api-contract";
import type { AiDataAccessResponse, AiDataSet } from "@flump/api-contract";
import { AI_DATA_ACCESS } from "@flump/copy/connectAi";
import { useMemo, useRef, useState } from "react";
import { View } from "react-native";
import type { LayoutChangeEvent } from "react-native";
import { useUkRules } from "../../country/ukRules";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { Card } from "../Card/Card";
import { ConfirmDialog } from "../ConfirmDialog/ConfirmDialog";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { SectionHeader } from "../SectionHeader/SectionHeader";
import { Switch } from "../Switch/Switch";
import { Text } from "../Text/Text";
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
  /** Called after a save went through (the screen raises its "Saved" toast). */
  onSaved?: () => void;
  onReload: () => void;
  /** Where the section sits in the screen, so the Connect AI notice can scroll up to it. */
  onLayout?: (event: LayoutChangeEvent) => void;
}

/**
 * What AI can use (web's `AiDataAccessCard`, owner 20 Dec 2026): one switch per data set and the
 * names and details switch, all off until the person turns them on, each saved as it is switched.
 * Turning names and details on asks first through `ConfirmDialog`; turning it off does not. A
 * set whose area is not open is not offered, unless it is already on: then it can be turned off.
 *
 * The switches show the choice being saved, then what is saved; a failed save puts them back.
 */
export function AiDataAccessSection({
  access,
  status,
  offeredSets,
  onSave,
  onSaved,
  onReload,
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
  const [error, setError] = useState<string | null>(null);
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

  const save = async (next: AiDataAccessChoice) => {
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
      onSaved?.();
    } catch (error) {
      wanted.current = null;
      const message = error instanceof Error ? error.message : "";
      setError(
        message === AI_DATA_ACCESS.conflict ? AI_DATA_ACCESS.conflict : AI_DATA_ACCESS.saveFailed,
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

        {error ? <InlineAlert message={error} testID="ai-data-access-error" /> : null}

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
    );
  }

  return (
    <View style={styles.section} testID="ai-data-access" onLayout={onLayout}>
      <SectionHeader
        title={AI_DATA_ACCESS.title}
        description={
          shown.dataSets.length > 0 ? AI_DATA_ACCESS.descriptionSharing : AI_DATA_ACCESS.description
        }
        tile={{ name: "shield-check", tone: "neutral" }}
        testID="ai-data-access-header"
      />
      <Card>{body}</Card>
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
    </View>
  );
}
