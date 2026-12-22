import { AI_DATA_SET_NAME, AI_DATA_SETS, aiDataSetDescription } from "@flump/api-contract";
import type { AiDataAccessResponse, AiDataSet } from "@flump/api-contract";
import { AI_DATA_ACCESS } from "@flump/copy/connectAi";
import { useMemo, useState } from "react";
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

const sameSets = (a: ReadonlyArray<AiDataSet>, b: ReadonlyArray<AiDataSet>) =>
  a.length === b.length && a.every((set) => b.includes(set));

/**
 * What AI can use (web's `AiDataAccessCard`, owner 20 Dec 2026): one switch per data set and the
 * names and details switch, all off until the person turns them on, saved together with Save.
 * Turning names and details on asks first through `ConfirmDialog`; turning it off does not. A
 * set whose area is not open is not offered, and a choice saved for it earlier is kept as it was.
 *
 * The screen remounts it on each new saved version, so the switches start from what is saved.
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
  const saved = access?.dataSets ?? [];
  const [chosen, setChosen] = useState<ReadonlyArray<AiDataSet>>(saved);
  const [showDetails, setShowDetails] = useState(access?.showPersonalDetails ?? false);
  const [confirmingDetails, setConfirmingDetails] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // A set not offered (its area is closed) keeps its saved choice: only what is shown changes.
  const next = AI_DATA_SETS.filter((set) =>
    offeredSets.includes(set) ? chosen.includes(set) : saved.includes(set),
  );
  const changed =
    access !== null && (!sameSets(next, saved) || showDetails !== access.showPersonalDetails);

  const toggleSet = (set: AiDataSet, on: boolean) => {
    setError(null);
    setChosen((prev) =>
      on ? [...prev.filter((s) => s !== set), set] : prev.filter((s) => s !== set),
    );
  };

  const handleSave = async () => {
    if (saving) {
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSave({ dataSets: next, showPersonalDetails: showDetails });
      onSaved?.();
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      setError(
        message === AI_DATA_ACCESS.conflict ? AI_DATA_ACCESS.conflict : AI_DATA_ACCESS.saveFailed,
      );
      setSaving(false);
    }
  };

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
          {offeredSets.map((set) => (
            <Switch
              key={set}
              label={AI_DATA_SET_NAME[set]}
              hint={aiDataSetDescription(set, ukRules)}
              value={chosen.includes(set)}
              disabled={saving}
              testID={`ai-data-set-${set}`}
              onValueChange={(on) => toggleSet(set, on)}
            />
          ))}
        </View>

        <View style={styles.details}>
          <Switch
            label={AI_DATA_ACCESS.detailsLabel}
            hint={AI_DATA_ACCESS.detailsHint}
            value={showDetails}
            disabled={saving}
            testID="ai-show-personal-details"
            onValueChange={(on) => {
              setError(null);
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

        <View style={styles.actionRow}>
          {error === AI_DATA_ACCESS.conflict ? (
            <Button
              label={AI_DATA_ACCESS.reload}
              variant="outline"
              size="sm"
              testID="ai-data-access-reload"
              onPress={onReload}
            />
          ) : null}
          <Button
            label={AI_DATA_ACCESS.save}
            variant="primary"
            size="sm"
            pending={saving}
            disabled={!changed || saving}
            testID="ai-data-access-save"
            onPress={() => void handleSave()}
          />
        </View>
      </>
    );
  }

  return (
    <View style={styles.section} testID="ai-data-access" onLayout={onLayout}>
      <SectionHeader
        title={AI_DATA_ACCESS.title}
        description={AI_DATA_ACCESS.description}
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
