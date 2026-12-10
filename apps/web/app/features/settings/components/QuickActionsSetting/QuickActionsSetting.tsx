import {
  isQuickActionKey,
  QUICK_ACTION_KEYS,
  QUICK_ACTION_LABELS,
  QUICK_ACTION_MAX,
  resolveQuickActions,
} from "@flump/api-contract";
import type { QuickActionKey } from "@flump/api-contract";
import { Plus } from "@flump/icons/web";
import {
  Button,
  Card,
  controlProps,
  FormField,
  PageSection,
  Select,
  useOptionalToast,
} from "@repo/ui";
import type { SelectOption } from "@repo/ui";
import { useState } from "react";
import type { FC } from "react";
import { isQuickActionAvailable } from "~/components/navigation/quickActions";
import { sectionCard, statusText } from "~/features/settings/settings.styles";
import { slotGrid, slotsFooter } from "./QuickActionsSetting.styles";

/** The anchor the quick actions menu's "Choose quick actions" link points at. */
const QUICK_ACTIONS_SETTING_ID = "settings-quick-actions";

const QUICK_ACTIONS_TITLE = "Quick actions";
export const QUICK_ACTIONS_DESCRIPTION =
  "On a phone, the round plus button above the bar opens a menu with the main actions of the page you are on and up to four quick actions. Choose them here. The Flump app uses the same choice.";
const QUICK_ACTION_SLOT_LABELS = [
  "First action",
  "Second action",
  "Third action",
  "Fourth action",
] as const;
const QUICK_ACTION_NONE = "None";
const QUICK_ACTIONS_DEFAULT_BUTTON = "Use the default actions";
const QUICK_ACTIONS_SWITCHED_OFF = "(switched off)";
const QUICK_ACTIONS_SWITCHED_OFF_NOTE =
  "An action for a page you have switched off is not shown in the menu until you switch the page on.";
const QUICK_ACTIONS_SAVED = "Saved";
export const QUICK_ACTIONS_ERROR = "We could not save that change. Nothing has changed. Try again.";

/** A slot with no action picked. */
type Slot = QuickActionKey | "";

interface QuickActionsUpdate {
  /** Up to four quick actions in order, or null for the default actions. */
  quickActions: Array<QuickActionKey> | null;
}

export interface QuickActionsSettingProps {
  /** The saved pick, or null when none is saved (the default actions). */
  quickActions: ReadonlyArray<string> | null;
  /** The pages switched on (the profile's `enabledPages`). */
  enabledPages: Array<string>;
  /** The profile's main work is self-employed (one way Log work is offered). */
  selfEmployed?: boolean;
  /** Saves the change through the profile update. Rejects when the save fails. */
  onSave: (update: QuickActionsUpdate) => Promise<void>;
}

/** The saved pick as distinct known keys, in order; nothing saved means the defaults. */
const pickOf = (quickActions: ReadonlyArray<string> | null): Array<QuickActionKey> =>
  resolveQuickActions(quickActions, () => true);

/**
 * Puts `key` in `slot` ("" clears it). A key already in another slot swaps with the one it
 * replaces. Empty slots close up, so the saved list keeps the order shown, with no gaps.
 */
export function placeQuickAction(
  pick: ReadonlyArray<QuickActionKey>,
  slot: number,
  key: Slot,
): Array<QuickActionKey> {
  const slots: Array<Slot> = Array.from({ length: QUICK_ACTION_MAX }, (_, i) => pick[i] ?? "");
  const other = key === "" ? -1 : slots.indexOf(key);
  if (other !== -1) {
    slots[other] = slots[slot];
  }
  slots[slot] = key;
  return slots.filter((s): s is QuickActionKey => s !== "");
}

/**
 * Which actions the phone quick actions menu offers under "Your quick actions" (owner, 10 Dec
 * 2026), beside Phone tabs. Saved to the profile, so the web phone menu and the mobile app match.
 * Saves as soon as a slot changes and goes back if the save fails, like Phone tabs. Actions for
 * switched-off pages can still be picked, marked as switched off.
 */
export const QuickActionsSetting: FC<QuickActionsSettingProps> = ({
  quickActions,
  enabledPages,
  selfEmployed = false,
  onSave,
}) => {
  const toast = useOptionalToast()?.toast;
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The pick shown while a save is on its way, for the saved pick it started from (PhoneTabsSetting).
  const savedKey = quickActions ? `[${quickActions.join(",")}]` : "default";
  const [shown, setShown] = useState<{ from: string; pick: Array<QuickActionKey> } | null>(null);
  const pick = shown?.from === savedKey ? shown.pick : pickOf(quickActions);

  const facts = { selfEmployed };
  const isOn = (key: QuickActionKey) => isQuickActionAvailable(enabledPages, key, facts);
  // Log work is offered only to people who work for themselves (or kept if already picked);
  // every other action is offered, marked when its page is switched off.
  const options: ReadonlyArray<SelectOption> = [
    { value: "", label: QUICK_ACTION_NONE },
    ...QUICK_ACTION_KEYS.filter((key) => key !== "logWork" || isOn(key) || pick.includes(key)).map(
      (key) => ({
        value: key,
        label: isOn(key)
          ? QUICK_ACTION_LABELS[key]
          : `${QUICK_ACTION_LABELS[key]} ${QUICK_ACTIONS_SWITCHED_OFF}`,
      }),
    ),
  ];
  const anySwitchedOff = pick.some((key) => !isOn(key));

  const save = async (next: Array<QuickActionKey> | null) => {
    if (saving) {
      return;
    }
    setShown({ from: savedKey, pick: next ?? pickOf(null) });
    setSaving(true);
    setError(null);
    try {
      await onSave({ quickActions: next });
      toast?.({ title: QUICK_ACTIONS_SAVED, tone: "positive" });
    } catch {
      setShown(null);
      setError(QUICK_ACTIONS_ERROR);
    } finally {
      setSaving(false);
    }
  };

  return (
    <PageSection
      description={QUICK_ACTIONS_DESCRIPTION}
      headingId="settings-quick-actions-heading"
      icon={Plus}
      id={QUICK_ACTIONS_SETTING_ID}
      title={QUICK_ACTIONS_TITLE}
      tone="neutral"
    >
      <Card grain="standard" className={sectionCard()}>
        <div className={slotGrid()}>
          {QUICK_ACTION_SLOT_LABELS.map((slotLabel, slot) => (
            <FormField id={`quick-action-${slot + 1}`} key={slotLabel} label={slotLabel}>
              {(field) => (
                <Select
                  {...controlProps(field)}
                  aria-disabled={saving || undefined}
                  aria-describedby={
                    [
                      field.describedBy,
                      anySwitchedOff ? "quick-actions-switched-off" : null,
                      error ? "quick-actions-error" : null,
                    ]
                      .filter(Boolean)
                      .join(" ") || undefined
                  }
                  data-testid={`quick-action-${slot + 1}`}
                  onChange={(e) => {
                    const key = e.target.value;
                    if (key === "" || isQuickActionKey(key)) {
                      void save(placeQuickAction(pick, slot, key));
                    }
                  }}
                  options={options}
                  value={pick[slot] ?? ""}
                />
              )}
            </FormField>
          ))}
        </div>
        {anySwitchedOff ? (
          <p
            className={statusText({ tone: "muted" })}
            data-testid="quick-actions-switched-off"
            id="quick-actions-switched-off"
          >
            {QUICK_ACTIONS_SWITCHED_OFF_NOTE}
          </p>
        ) : null}
        <div className={slotsFooter()}>
          <Button
            data-testid="quick-actions-default"
            id="quick-actions-default"
            disabled={quickActions === null || saving}
            onClick={() => void save(null)}
            size="sm"
            type="button"
            variant="outline"
          >
            {QUICK_ACTIONS_DEFAULT_BUTTON}
          </Button>
        </div>
        {error ? (
          <p
            className={statusText({ tone: "danger" })}
            data-testid="quick-actions-error"
            id="quick-actions-error"
            role="alert"
          >
            {error}
          </p>
        ) : null}
      </Card>
    </PageSection>
  );
};
