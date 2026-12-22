import { isPhoneTabKey, PHONE_TAB_KEYS, resolvePhoneTabs } from "@flump/api-contract";
import type { PhoneTabKey } from "@flump/api-contract";
import { LayoutGrid } from "@flump/icons/web";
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
import { phoneTabLabel } from "~/components/navigation/buildNavManifest";
import { isPhoneTabAreaOn, isPhoneTabEnabled } from "~/components/navigation/navConfig";
import { sectionCard, statusText } from "~/features/settings/settings.styles";
import { useRolloutFeatures } from "~/hooks/useRolloutFeatures";
import { useUkRules } from "~/hooks/useUkRules";
import { slotGrid, slotsFooter } from "./PhoneTabsSetting.styles";

/** The anchor a link to this setting points at (/app/settings?tab=general#settings-phone-tabs). */
const PHONE_TABS_SETTING_ID = "settings-phone-tabs";

export const PHONE_TABS_TITLE = "Phone tabs";
export const PHONE_TABS_DESCRIPTION =
  "Choose the three tabs between Home and More on your phone's bar. The Flump app uses the same choice.";
export const PHONE_TAB_SLOT_LABELS = ["Second tab", "Third tab", "Fourth tab"] as const;
export const PHONE_TABS_DEFAULT_BUTTON = "Use the default tabs";
export const PHONE_TABS_SWITCHED_OFF = "(switched off)";
export const PHONE_TABS_SWITCHED_OFF_NOTE =
  "A page you have switched off is not shown on the bar. Another page takes its place until you switch it on.";
const PHONE_TABS_SAVED = "Saved";
export const PHONE_TABS_ERROR = "We could not save that change. Nothing has changed. Try again.";

interface PhoneTabsUpdate {
  /** The three middle tabs, or null for the default tabs. */
  phoneTabs: Array<PhoneTabKey> | null;
}

export interface PhoneTabsSettingProps {
  /** The saved pick, or null when none is saved (the default tabs). */
  phoneTabs: ReadonlyArray<string> | null;
  /** The pages switched on (the profile's `enabledPages`). */
  enabledPages: Array<string>;
  /** Saves the change through the profile update. Rejects when the save fails. */
  onSave: (update: PhoneTabsUpdate) => Promise<void>;
}

/** The saved pick as three distinct known keys (gaps filled from the defaults). */
const pickOf = (phoneTabs: ReadonlyArray<string> | null): Array<PhoneTabKey> =>
  resolvePhoneTabs(phoneTabs, () => true);

/** Puts `key` in `slot`. A key already in another slot swaps with the one it replaces. */
export function placePhoneTab(
  pick: ReadonlyArray<PhoneTabKey>,
  slot: number,
  key: PhoneTabKey,
): Array<PhoneTabKey> {
  const next = [...pick];
  const other = next.indexOf(key);
  if (other !== -1) {
    next[other] = next[slot];
  }
  next[slot] = key;
  return next;
}

/**
 * Which pages the phone bar shows between Home and More (owner decision, 9 Dec 2026). Saved to the
 * profile, so the web phone bar and the mobile app match. Saves as soon as a tab changes, like the
 * check-in day, and goes back if the save fails. Switched-off pages can still be picked, marked
 * as switched off, so a pick is kept for when the page is switched back on.
 */
export const PhoneTabsSetting: FC<PhoneTabsSettingProps> = ({
  phoneTabs,
  enabledPages,
  onSave,
}) => {
  const toast = useOptionalToast()?.toast;
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The pick shown while a save is on its way, for the saved pick it started from. Once the profile
  // reloads with a new pick it no longer applies, so the setting always follows the saved value.
  const savedKey = phoneTabs ? phoneTabs.join(",") : "";
  const [shown, setShown] = useState<{ from: string; pick: Array<PhoneTabKey> } | null>(null);
  const features = useRolloutFeatures();
  const ukRules = useUkRules();
  // Outside the UK a saved pick for a UK-only page is kept, and not shown as chosen.
  const saved = ukRules
    ? pickOf(phoneTabs)
    : resolvePhoneTabs(phoneTabs, (key) => isPhoneTabAreaOn(key, features));
  const pick = shown?.from === savedKey ? shown.pick : saved;

  const facts = { features };
  const isOn = (key: PhoneTabKey) => isPhoneTabEnabled(enabledPages, key, facts);
  // Work log is offered only with the invoicing switch on (or kept if already picked); every
  // other page is offered, marked when switched off. A page whose area is not open yet (rollout
  // flags) is not offered at all.
  const options: ReadonlyArray<SelectOption> = PHONE_TAB_KEYS.filter(
    (key) =>
      isPhoneTabAreaOn(key, features) && (key !== "invoicing" || isOn(key) || pick.includes(key)),
  ).map((key) => ({
    value: key,
    label: isOn(key) ? phoneTabLabel(key) : `${phoneTabLabel(key)} ${PHONE_TABS_SWITCHED_OFF}`,
  }));
  const anySwitchedOff = pick.some((key) => !isOn(key));

  const save = async (next: Array<PhoneTabKey> | null) => {
    if (saving) {
      return;
    }
    setShown({ from: savedKey, pick: next ?? pickOf(null) });
    setSaving(true);
    setError(null);
    try {
      await onSave({ phoneTabs: next });
      toast?.({ title: PHONE_TABS_SAVED, tone: "positive" });
    } catch {
      setShown(null);
      setError(PHONE_TABS_ERROR);
    } finally {
      setSaving(false);
    }
  };

  return (
    <PageSection
      description={PHONE_TABS_DESCRIPTION}
      headingId="settings-phone-tabs-heading"
      icon={LayoutGrid}
      id={PHONE_TABS_SETTING_ID}
      title={PHONE_TABS_TITLE}
      tone="neutral"
    >
      <Card grain="standard" className={sectionCard()}>
        <div className={slotGrid()}>
          {PHONE_TAB_SLOT_LABELS.map((slotLabel, slot) => (
            <FormField id={`phone-tab-${slot + 2}`} key={slotLabel} label={slotLabel}>
              {(field) => (
                <Select
                  {...controlProps(field)}
                  aria-disabled={saving || undefined}
                  aria-describedby={
                    [
                      field.describedBy,
                      anySwitchedOff ? "phone-tabs-switched-off" : null,
                      error ? "phone-tabs-error" : null,
                    ]
                      .filter(Boolean)
                      .join(" ") || undefined
                  }
                  data-testid={`phone-tab-${slot + 2}`}
                  onChange={(e) => {
                    const key = e.target.value;
                    if (isPhoneTabKey(key)) {
                      void save(placePhoneTab(pick, slot, key));
                    }
                  }}
                  options={options}
                  value={pick[slot]}
                />
              )}
            </FormField>
          ))}
        </div>
        {anySwitchedOff ? (
          <p
            className={statusText({ tone: "muted" })}
            data-testid="phone-tabs-switched-off"
            id="phone-tabs-switched-off"
          >
            {PHONE_TABS_SWITCHED_OFF_NOTE}
          </p>
        ) : null}
        <div className={slotsFooter()}>
          <Button
            data-testid="phone-tabs-default"
            id="phone-tabs-default"
            disabled={phoneTabs === null || saving}
            onClick={() => void save(null)}
            size="sm"
            type="button"
            variant="outline"
          >
            {PHONE_TABS_DEFAULT_BUTTON}
          </Button>
        </div>
        {error ? (
          <p
            className={statusText({ tone: "danger" })}
            data-testid="phone-tabs-error"
            id="phone-tabs-error"
            role="alert"
          >
            {error}
          </p>
        ) : null}
      </Card>
    </PageSection>
  );
};
