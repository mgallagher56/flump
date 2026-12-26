import { VIEW_CHOICE } from "@flump/copy/clearView";
import { SAVE } from "@flump/copy/settings";
import { Eye } from "@flump/icons/web";
import { Button, Card, PageSection, RadioCardGroup, useOptionalToast } from "@repo/ui";
import { useState } from "react";
import type { FC } from "react";
import { Link } from "react-router";
import { sectionCard } from "~/components/structure/sectionLayout.styles";
import { openRow } from "./ViewSetting.styles";

const OPTIONS = [
  { value: "full", label: VIEW_CHOICE.full, description: VIEW_CHOICE.fullHint },
  { value: "clear", label: VIEW_CHOICE.clear, description: VIEW_CHOICE.clearHint },
];

export interface ViewSettingProps {
  /** Whether the person has chosen Clear view. */
  clearView: boolean;
  /** Saves the change through the profile update. Rejects when the save fails. */
  onSave: (update: { clearView: boolean }) => Promise<void>;
}

/** Full view or Clear view. Saves as soon as it changes, and goes back if the save fails. */
export const ViewSetting: FC<ViewSettingProps> = ({ clearView, onSave }) => {
  const toast = useOptionalToast()?.toast;
  const [saved, setSaved] = useState(clearView);
  const [chosen, setChosen] = useState(clearView);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();

  // The saved choice moved, here or on another device: show it.
  if (saved !== clearView) {
    setSaved(clearView);
    setChosen(clearView);
  }

  const change = async (next: boolean) => {
    if (saving) {
      return;
    }
    setChosen(next);
    setSaving(true);
    setError(undefined);
    try {
      await onSave({ clearView: next });
      toast?.({ title: SAVE.saved, tone: "positive" });
    } catch {
      setChosen(!next);
      setError(SAVE.failed);
    } finally {
      setSaving(false);
    }
  };

  return (
    <PageSection
      headingId="settings-view-heading"
      icon={Eye}
      id="settings-view"
      title={VIEW_CHOICE.title}
      tone="sky"
    >
      <Card className={sectionCard()} grain="standard">
        <RadioCardGroup
          error={error}
          hint={VIEW_CHOICE.note}
          id="settings-view-choice"
          legend={VIEW_CHOICE.legend}
          onValueChange={(value) => void change(value === "clear")}
          options={OPTIONS}
          value={chosen ? "clear" : "full"}
        />
        {clearView ? (
          <div className={openRow()}>
            <Button asChild size="sm" variant="secondary">
              <Link to="/">{VIEW_CHOICE.open}</Link>
            </Button>
          </div>
        ) : null}
      </Card>
    </PageSection>
  );
};
