/**
 * Web's `BreathingRoomTarget` (owner, 22 Dec 2026), under the saved figure: how many months of
 * essentials the person wants their savings to cover, what that comes to and what they have to draw
 * on now. They type the number into an empty field: Flump suggests none (copy guide 2.3), nothing
 * is saved but by their own Save, and the words and colour are the same whatever the size and
 * whether or not it is covered (E35 N3 to N5).
 */
import {
  BREATHING_ROOM_TARGET,
  targetLines,
  targetProgress,
} from "@flump/copy/breathingRoomTarget";
import { SAVE } from "@flump/copy/settings";
import {
  breathingRoomTargetLabel,
  isBreathingRoomTarget,
  selectBreathingRoomTarget,
} from "@flump/finance-engine/budget";
import type { BreathingRoomTargetBasis } from "@flump/finance-engine/budget";
import { useEffect, useMemo, useRef, useState } from "react";
import { View } from "react-native";
import { OFFLINE_EDITS, SAVE_NEEDS_CONNECTION, SAVED_FIGURES } from "../../copy/offline";
import { focusScreenReader } from "../../device/focusScreenReader";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { Card } from "../Card/Card";
import { FillBar } from "../FillBar/FillBar";
import { FormField } from "../FormField/FormField";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { useNoticeInstead } from "../SheetModal/savingOff";
import { Text } from "../Text/Text";
import type { TextRef } from "../Text/Text";
import { Toast } from "../Toast/Toast";
import { WholeNumberInput } from "../WholeNumberInput/WholeNumberInput";
import { createStyles } from "./BreathingRoomTarget.styles";

export interface BreathingRoomTargetProps {
  /** The saved target in months of essentials, or null when none is set. */
  months: number | null;
  /** Breathing room's own figures, or null while it is not known. */
  basis: BreathingRoomTargetBasis | null;
  /** "Not sent yet" while a change to the target waits on this phone. */
  notSent?: string | null;
  /** Offline on a phone that keeps no changes: the target shows, and changing it waits. */
  offline?: boolean;
  /** Saves the target, or null to remove it. "kept" is kept on this phone to send later. */
  onSave: (months: number | null) => Promise<"saved" | "kept" | "conflict" | "failed">;
  /** Defaults to "breathing-room-target". */
  testID?: string;
}

export function BreathingRoomTarget({
  months,
  basis,
  notSent = null,
  offline = false,
  onSave,
  testID = "breathing-room-target",
}: BreathingRoomTargetProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const heading = useRef<TextRef>(null);
  const focusHeading = useRef(false);
  const [asked, setEditing] = useState(false);
  const editing = !useNoticeInstead(asked, () => setEditing(false)) && asked;
  const [typed, setTyped] = useState<number | null>(null);
  const [fieldError, setFieldError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; count: number } | null>(null);

  // Set, Change and Cancel leave the page when pressed; the heading just above stays. A save has its
  // toast, which announces itself, and a focus move would talk over it.
  useEffect(() => {
    if (focusHeading.current) {
      focusHeading.current = false;
      focusScreenReader(heading.current);
    }
  }, [editing]);

  // Nothing to set a target against yet: the card above already says what to add.
  const nothingToSet = months === null && basis === null;
  // A target just removed here still says so.
  if (nothingToSet && !saving && toast === null && error === null) {
    return null;
  }

  const open = () => {
    setTyped(months);
    setFieldError(false);
    setError(null);
    setToast(null);
    setEditing(true);
    focusHeading.current = true;
  };

  const save = async (next: number | null) => {
    setSaving(true);
    setError(null);
    setToast(null);
    const result = await onSave(next);
    setSaving(false);
    if (result === "conflict" || result === "failed") {
      setError(result === "conflict" ? SAVE.conflict : SAVE.failed);
      return;
    }
    setEditing(false);
    const done = next === null ? BREATHING_ROOM_TARGET.removed : BREATHING_ROOM_TARGET.saved;
    setToast((t) => ({
      message: result === "kept" ? OFFLINE_EDITS.kept : done,
      count: (t?.count ?? 0) + 1,
    }));
  };

  const submit = () => {
    // The keyboard's own submit key does not know Save is disabled.
    if (offline || saving) {
      return;
    }
    if (!isBreathingRoomTarget(typed)) {
      setFieldError(true);
      return;
    }
    void save(typed);
  };

  const target =
    months !== null && basis !== null ? selectBreathingRoomTarget(months, basis) : null;
  const label = months === null ? "" : breathingRoomTargetLabel(months);

  return (
    <Card testID={testID}>
      <Text ref={heading} accessibilityRole="header" textStyle="heading.sm">
        {BREATHING_ROOM_TARGET.title}
      </Text>
      {editing ? (
        <>
          <FormField
            label={BREATHING_ROOM_TARGET.field}
            hint={BREATHING_ROOM_TARGET.fieldHint}
            error={fieldError ? BREATHING_ROOM_TARGET.invalid : null}
          >
            <WholeNumberInput
              value={typed}
              accessibilityLabel={BREATHING_ROOM_TARGET.field}
              editable={!saving}
              onValueChange={(value) => {
                setTyped(value);
                setFieldError(false);
              }}
              onSubmitEditing={submit}
              testID={`${testID}-months`}
            />
          </FormField>
          <View style={styles.actions}>
            <Button
              label={BREATHING_ROOM_TARGET.save}
              size="sm"
              pending={saving}
              disabled={offline}
              testID={`${testID}-save`}
              onPress={submit}
            />
            <Button
              label={BREATHING_ROOM_TARGET.cancel}
              variant="ghost"
              size="sm"
              disabled={saving}
              testID={`${testID}-cancel`}
              onPress={() => {
                setEditing(false);
                setError(null);
                focusHeading.current = true;
              }}
            />
          </View>
        </>
      ) : nothingToSet ? null : months === null ? (
        <>
          <Text textStyle="body.sm" color="secondary">
            {BREATHING_ROOM_TARGET.intro}
          </Text>
          <View style={styles.actions}>
            <Button
              label={BREATHING_ROOM_TARGET.set}
              variant="outline"
              size="sm"
              disabled={offline}
              testID={`${testID}-set`}
              onPress={open}
            />
          </View>
        </>
      ) : (
        <>
          <View style={styles.header}>
            <Text textStyle="label.md" tabular testID={`${testID}-label`}>
              {label}
            </Text>
            {target?.status === "amount" ? (
              <>
                <Text tabular testID={`${testID}-progress`}>
                  {targetProgress(target)}
                </Text>
                <FillBar
                  percent={target.percent}
                  spoken={{ label, value: targetProgress(target) }}
                  testID={`${testID}-bar`}
                />
              </>
            ) : null}
          </View>
          <View style={styles.lines}>
            {(target ? targetLines(months, target) : [BREATHING_ROOM_TARGET.noFigure]).map(
              (line) => (
                <Text key={line} textStyle="body.sm" color="secondary" tabular>
                  {line}
                </Text>
              ),
            )}
          </View>
          <View style={styles.actions}>
            <Button
              label={BREATHING_ROOM_TARGET.change}
              variant="outline"
              size="sm"
              disabled={offline || saving}
              testID={`${testID}-change`}
              onPress={open}
            />
            <Button
              label={BREATHING_ROOM_TARGET.remove}
              variant="ghost"
              size="sm"
              pending={saving}
              disabled={offline}
              testID={`${testID}-remove`}
              onPress={() => void save(null)}
            />
          </View>
        </>
      )}
      {notSent ? (
        <Text textStyle="body.sm" color="secondary" testID={`${testID}-not-sent`}>
          {notSent}
        </Text>
      ) : null}
      {offline ? (
        <InlineAlert
          tone="info"
          message={editing ? SAVE_NEEDS_CONNECTION : SAVED_FIGURES.changes}
          testID={`${testID}-offline`}
        />
      ) : null}
      {error ? <InlineAlert message={error} testID={`${testID}-error`} /> : null}
      {toast ? (
        <Toast key={toast.count} message={toast.message} testID={`${testID}-toast`} />
      ) : null}
    </Card>
  );
}
