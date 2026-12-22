import type { SettingsSwitchKey } from "@flump/api-contract";
import { PROFILE, SAVE } from "@flump/copy/settings";
import { LayoutGrid } from "@flump/icons/web";
import { Card, PageSection, useOptionalToast } from "@repo/ui";
import { useState } from "react";
import type { FC } from "react";
import { SectionSwitchList } from "~/features/intro/components/SectionSwitchList/SectionSwitchList";
import { sectionCard, statusText } from "~/features/settings/settings.styles";
import type { UserProfile, UserProfileUpdate } from "~/hooks/useUserProfile";
import { ALL_DASHBOARD_WIDGET_KEYS, isPageEnabled, withSectionSwitches } from "~/utils/pageConfig";
import { sectionsSwitches } from "./SectionsYouUse.styles";

const SECTIONS_SAVED_MESSAGE = SAVE.saved;
/** What a failed save says on the card, by switch (each names the switch's label). */
const SWITCH_FAILED = SAVE.sectionFailed;

/** A switch that is also a home section (Self Assessment, Pension) shows or hides its section. */
const isDashboardSection = (key: string): boolean =>
  (ALL_DASHBOARD_WIDGET_KEYS as ReadonlyArray<string>).includes(key);

/** The dashboard list with one section shown or hidden; any other key stays as it was. */
const withDashboardSection = (
  list: ReadonlyArray<string> | undefined,
  key: SettingsSwitchKey,
  on: boolean,
): Array<string> => {
  const base = (list ?? []).filter((k) => k !== key);
  return on ? [...base, key] : base;
};

export interface SectionsYouUseProps {
  /** The saved profile: its page and dashboard lists decide which switches are on. */
  profile: Pick<UserProfile, "enabledPages" | "dashboardWidgets">;
  /** The switches whose area is open to the person (`openSettingsSwitches`), in order. */
  switches: ReadonlyArray<SettingsSwitchKey>;
  /** Saves a profile change (`useUserProfile().updateProfile`). */
  onSave: (update: UserProfileUpdate) => Promise<void>;
}

/**
 * Sections you use (Settings, General tab): the sections not everyone needs. The intro's last
 * screen's four (owner, 16 Dec 2026), and Cards and loans and Pension and retirement, which set-up
 * leaves off when its figures are skipped (owner, 22 Dec 2026). Each saves straight away, like every
 * other setting, with a short "Saved" toast; a failed save says so on the card. Switching one never
 * turns the default pages off: nothing stored stands for the default set.
 */
export const SectionsYouUse: FC<SectionsYouUseProps> = ({ profile, switches, onSave }) => {
  const toast = useOptionalToast()?.toast;
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleToggle = async (key: SettingsSwitchKey, on: boolean) => {
    setSaving(true);
    setError(null);
    try {
      const update: UserProfileUpdate = {
        enabledPages: withSectionSwitches(profile.enabledPages, { [key]: on }),
      };
      // Only the pages have a dashboard section. No dashboardWidgetOrder: the dashboard puts a
      // newly shown section at the end.
      if (isDashboardSection(key)) {
        update.dashboardWidgets = withDashboardSection(profile.dashboardWidgets, key, on);
      }
      await onSave(update);
      toast?.({ title: SECTIONS_SAVED_MESSAGE, tone: "positive" });
    } catch {
      setError(SWITCH_FAILED[key]);
    } finally {
      setSaving(false);
    }
  };

  return (
    <PageSection
      description={PROFILE.sectionsDescription}
      headingId="modules-heading"
      icon={LayoutGrid}
      id="settings-modules"
      title={PROFILE.sectionsTitle}
      tone="neutral"
    >
      <Card grain="standard" className={sectionCard()}>
        <div className={sectionsSwitches()}>
          <SectionSwitchList
            disabled={saving}
            idPrefix="section-switch"
            isOn={(key) => isPageEnabled(profile.enabledPages, key)}
            switches={switches}
            onChange={(key, on) => void handleToggle(key, on)}
          />
        </div>
        {error ? (
          <p
            className={statusText({ tone: "danger" })}
            data-testid="profile-modules-error"
            id="profile-modules-error"
            role="alert"
          >
            {error}
          </p>
        ) : null}
      </Card>
    </PageSection>
  );
};
