import {
  BREATHING_ROOM_TARGET,
  targetLines,
  targetProgress,
  targetSummary,
} from "@flump/copy/breathingRoomTarget";
import {
  breathingRoomTargetLabel,
  isBreathingRoomTarget,
  selectBreathingRoomTarget,
} from "@flump/finance-engine";
import type { BreathingRoomTargetBasis } from "@flump/finance-engine";
import {
  Button,
  controlProps,
  FormField,
  InlineAlert,
  ProgressBar,
  WholeNumberInput,
} from "@repo/ui";
import { useLayoutEffect, useRef, useState } from "react";
import type { FC, FormEvent } from "react";
import {
  targetActions,
  targetField,
  targetForm,
  targetHeading,
  targetLine,
  targetRoot,
  targetStatus,
} from "./BreathingRoomTarget.styles";

export interface BreathingRoomTargetProps {
  /** The saved target in months of essentials, or null when none is set. */
  months: number | null;
  /** Breathing room's own figures, or null while it is not known. */
  basis: BreathingRoomTargetBasis | null;
  /** Saves the target, or null to remove it. Rejects when the save fails. */
  onSave: (months: number | null) => Promise<void>;
}

/** The target in the closed section's summary, after what it already says. */
export const BreathingRoomTargetSummary: FC<{ months: number }> = ({ months }) =>
  ` ${targetSummary(months)}`;

/** Where focus goes once what was pressed has gone from the page. */
type FocusOn = "field" | "opener" | "status";

/**
 * The person's own Breathing room target (owner, 22 Dec 2026), under the saved figure: how many
 * months of essentials they want their savings to cover, what that comes to and what they have to
 * draw on now. They type the number into an empty field: Flump suggests none (copy guide 2.3, R2),
 * nothing is saved but by their own Save (R5), and the words and colour are the same whatever the
 * size and whether or not it is covered (E35 N3 to N5).
 */
export const BreathingRoomTarget: FC<BreathingRoomTargetProps> = ({ months, basis, onSave }) => {
  const [editing, setEditing] = useState(false);
  const [typed, setTyped] = useState<number | null>(null);
  const [fieldError, setFieldError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const root = useRef<HTMLElement>(null);
  const focus = (on: FocusOn) =>
    root.current?.querySelector<HTMLElement>(`[data-focus="${on}"]`)?.focus();
  const focusNext = useRef<FocusOn | null>(null);
  // Every render: focus moves in the same frame as what was pressed leaves the page.
  useLayoutEffect(() => {
    if (focusNext.current !== null) {
      focus(focusNext.current);
      focusNext.current = null;
    }
  });

  // Nothing to set a target against yet: the card above already says what to add.
  const nothingToSet = months === null && basis === null;
  // A target just removed here still says so, and keeps focus.
  if (nothingToSet && !saving && note === null) {
    return null;
  }

  const open = () => {
    setTyped(months);
    setFieldError(false);
    setFailed(false);
    setNote(null);
    focusNext.current = "field";
    setEditing(true);
  };

  const save = async (next: number | null) => {
    setSaving(true);
    setFailed(false);
    setNote(null);
    try {
      await onSave(next);
    } catch {
      setFailed(true);
      return;
    } finally {
      setSaving(false);
    }
    focusNext.current = "status";
    setEditing(false);
    setNote(next === null ? BREATHING_ROOM_TARGET.removed : BREATHING_ROOM_TARGET.saved);
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (saving) {
      return;
    }
    if (!isBreathingRoomTarget(typed)) {
      setFieldError(true);
      focus("field");
      return;
    }
    void save(typed);
  };

  const target =
    months !== null && basis !== null ? selectBreathingRoomTarget(months, basis) : null;
  const label = months === null ? "" : breathingRoomTargetLabel(months);

  return (
    <section
      aria-labelledby="breathing-room-target-heading"
      className={targetRoot()}
      data-testid="breathing-room-target"
      id="breathing-room-target"
      ref={root}
    >
      <h3 className={targetHeading()} id="breathing-room-target-heading">
        {BREATHING_ROOM_TARGET.title}
      </h3>

      {editing ? (
        <form className={targetForm()} noValidate onSubmit={handleSubmit}>
          <FormField
            error={fieldError ? BREATHING_ROOM_TARGET.invalid : undefined}
            hint={BREATHING_ROOM_TARGET.fieldHint}
            id="breathing-room-target-months"
            label={BREATHING_ROOM_TARGET.field}
          >
            {(fp) => (
              <WholeNumberInput
                {...controlProps(fp)}
                autoComplete="off"
                className={targetField()}
                data-focus="field"
                onInvalid={() => setFieldError(true)}
                onValueChange={(value) => {
                  setTyped(value);
                  setFieldError(false);
                }}
                value={typed}
              />
            )}
          </FormField>
          <div className={targetActions()}>
            <Button aria-disabled={saving || undefined} size="sm" type="submit">
              {saving ? "Saving…" : BREATHING_ROOM_TARGET.save}
            </Button>
            <Button
              disabled={saving}
              onClick={() => {
                focusNext.current = "opener";
                setEditing(false);
                setFailed(false);
              }}
              size="sm"
              type="button"
              variant="ghost"
            >
              {BREATHING_ROOM_TARGET.cancel}
            </Button>
          </div>
        </form>
      ) : nothingToSet ? null : months === null ? (
        <>
          <p className={targetLine()}>{BREATHING_ROOM_TARGET.intro}</p>
          <div className={targetActions()}>
            <Button data-focus="opener" onClick={open} size="sm" type="button" variant="outline">
              {BREATHING_ROOM_TARGET.set}
            </Button>
          </div>
        </>
      ) : (
        <>
          {target?.status === "amount" ? (
            <ProgressBar
              label={label}
              max={100}
              size="sm"
              value={target.percent}
              valueDisplay={targetProgress(target)}
            />
          ) : (
            <p className={targetLine()}>{label}</p>
          )}
          {(target ? targetLines(months, target) : [BREATHING_ROOM_TARGET.noFigure]).map((line) => (
            <p className={targetLine()} key={line}>
              {line}
            </p>
          ))}
          <div className={targetActions()}>
            <Button
              data-focus="opener"
              disabled={saving}
              onClick={open}
              size="sm"
              type="button"
              variant="outline"
            >
              {BREATHING_ROOM_TARGET.change}
            </Button>
            <Button
              aria-disabled={saving || undefined}
              onClick={() => {
                if (!saving) {
                  void save(null);
                }
              }}
              size="sm"
              type="button"
              variant="ghost"
            >
              {BREATHING_ROOM_TARGET.remove}
            </Button>
          </div>
        </>
      )}

      {note ? (
        <output className={targetStatus()} data-focus="status" tabIndex={-1}>
          {note}
        </output>
      ) : null}
      {failed ? (
        <InlineAlert
          data-testid="breathing-room-target-error"
          id="breathing-room-target-error"
          tone="danger"
        >
          {BREATHING_ROOM_TARGET.saveFailed}
        </InlineAlert>
      ) : null}
    </section>
  );
};
