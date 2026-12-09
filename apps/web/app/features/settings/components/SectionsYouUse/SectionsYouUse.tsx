import { LayoutGrid } from "@flump/icons/web";
import { Card, PageSection, Switch, useOptionalToast } from "@repo/ui";
import { useState } from "react";
import type { FC } from "react";
import { sectionCard, statusText } from "~/features/settings/settings.styles";
import type { UserProfile, UserProfileUpdate } from "~/hooks/useUserProfile";
import { sectionsSwitches } from "./SectionsYouUse.styles";

export const SECTIONS_SAVED_MESSAGE = "Saved";
export const SELF_ASSESSMENT_FAILED =
  "We could not change the Self Assessment section. Nothing has changed. Try again.";

export interface SectionsYouUseProps {
  /** The saved profile: its page and dashboard lists decide whether Self Assessment is on. */
  profile: Pick<UserProfile, "enabledPages" | "dashboardWidgets">;
  /** Saves a profile change (`useUserProfile().updateProfile`). */
  onSave: (update: UserProfileUpdate) => Promise<void>;
}

/**
 * Sections you use (Settings, General tab): the opt-in sections for the menu and dashboard. Self
 * Assessment is the only one today (E16 D3-B): a page, a nav entry and a dashboard section. It
 * saves straight away, like every other setting, with a short "Saved" toast; a failed save says
 * so on the card.
 */
export const SectionsYouUse: FC<SectionsYouUseProps> = ({ profile, onSave }) => {
  const toast = useOptionalToast()?.toast;
  const selfAssessmentOn = (profile.enabledPages ?? []).includes("tax");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleToggleSelfAssessment = async (on: boolean) => {
    const withTax = (list: Array<string> | undefined) => {
      const base = (list ?? []).filter((k) => k !== "tax");
      return on ? [...base, "tax"] : base;
    };
    setSaving(true);
    setError(null);
    try {
      await onSave({
        enabledPages: withTax(profile.enabledPages),
        dashboardWidgets: withTax(profile.dashboardWidgets),
        // No dashboardWidgetOrder: the dashboard puts a newly shown section at the end.
      });
      toast?.({ title: SECTIONS_SAVED_MESSAGE, tone: "positive" });
    } catch {
      setError(SELF_ASSESSMENT_FAILED);
    } finally {
      setSaving(false);
    }
  };

  return (
    <PageSection
      description="Turn on extra sections for your menu and dashboard."
      headingId="modules-heading"
      icon={LayoutGrid}
      id="settings-modules"
      title="Sections you use"
      tone="neutral"
    >
      <Card grain="standard" className={sectionCard()}>
        <div className={sectionsSwitches()}>
          <Switch
            checked={selfAssessmentOn}
            data-testid="self-assessment-module-toggle"
            disabled={saving}
            hint="Income and expense records by tax year, for self-employed or rental income. Adds a tax page to your menu and dashboard."
            id="self-assessment-module-toggle"
            label="Self Assessment"
            onChange={(e) => void handleToggleSelfAssessment(e.target.checked)}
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
