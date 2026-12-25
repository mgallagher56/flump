import type { AppColourKey } from "@flump/api-contract";
import { APP_COLOUR, APP_COLOUR_CHOICES, APP_COLOUR_NAMES } from "@flump/copy/appColours";
import type { AppColourChoice } from "@flump/copy/appColours";
import { SAVE } from "@flump/copy/settings";
import { Palette } from "@flump/icons/web";
import { Card, PageSection, RadioCardGroup, useOptionalToast } from "@repo/ui";

import { useState } from "react";
import type { FC } from "react";
import { AppColourSheet } from "~/features/app-colours/components/AppColourSheet/AppColourSheet";
import { PlusPrompt } from "~/features/plus/components/PlusPrompt/PlusPrompt";
import { sectionCard } from "~/features/settings/settings.styles";
import { swatch } from "./AppColourSetting.styles";

export interface AppColourSettingProps {
  /** The colour the app shows now, or null for mint. */
  colour: AppColourKey | null;
  /** Whether the person has Flump Plus. Without it every colour but mint waits. */
  hasPlus: boolean;
  /** Saves the change through the profile update. Rejects when the save fails. */
  onSave: (update: { appColour: AppColourKey | null }) => Promise<void>;
}

/** The app's colour. Saves as soon as it changes, and goes back if the save fails. */
export const AppColourSetting: FC<AppColourSettingProps> = ({ colour, hasPlus, onSave }) => {
  const toast = useOptionalToast()?.toast;
  const [pending, setPending] = useState<AppColourChoice | null>(null);
  const [error, setError] = useState<string>();

  const change = async (next: AppColourChoice) => {
    if (pending) {
      return;
    }
    setPending(next);
    setError(undefined);
    try {
      await onSave({ appColour: next === "mint" ? null : next });
      toast?.({ title: SAVE.saved, tone: "positive" });
    } catch {
      setError(SAVE.failed);
    } finally {
      setPending(null);
    }
  };

  return (
    <PageSection
      headingId="settings-colour-heading"
      icon={Palette}
      id="settings-colour"
      title={APP_COLOUR.title}
      tone="neutral"
    >
      <AppColourSheet />
      <Card className={sectionCard()} grain="standard">
        <RadioCardGroup
          error={error}
          hint={APP_COLOUR.note}
          id="settings-colour-choice"
          legend={APP_COLOUR.legend}
          onValueChange={(value) => {
            const next = APP_COLOUR_CHOICES.find((choice) => choice === value);
            if (next) {
              void change(next);
            }
          }}
          options={APP_COLOUR_CHOICES.map((choice) => ({
            value: choice,
            label: APP_COLOUR_NAMES[choice],
            disabled: !hasPlus && choice !== "mint",
            sample: <span className={swatch()} data-colour-swatch={choice} />,
          }))}
          value={pending ?? colour ?? "mint"}
        />
        {hasPlus ? null : <PlusPrompt kind="appColour" />}
      </Card>
    </PageSection>
  );
};
