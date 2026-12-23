import { isOwnColour } from "@flump/api-contract";
import type { AppColour, OwnColour } from "@flump/api-contract";
import { APP_COLOUR, APP_COLOUR_CHOICES, APP_COLOUR_NAMES } from "@flump/copy/appColours";
import type { AppColourChoice } from "@flump/copy/appColours";
import { SAVE } from "@flump/copy/settings";
import { Palette } from "@flump/icons/web";
import { Button, Card, PageSection, RadioCardGroup, useOptionalToast } from "@repo/ui";

import { useCallback, useState } from "react";
import type { FC } from "react";
import { sectionCard } from "~/components/structure/sectionLayout.styles";
import { AppColourSheet } from "~/features/app-colours/components/AppColourSheet/AppColourSheet";
import { PlusPrompt } from "~/features/plus/components/PlusPrompt/PlusPrompt";
import { useCodeOnOpen } from "~/hooks/useCodeOnOpen";
import { swatch, wheelComing } from "./AppColourSetting.styles";

export interface AppColourSettingProps {
  /** The colour the app shows now, or null for mint. */
  colour: AppColour | null;
  /** Whether the person has Flump Plus. Without it every colour but mint waits. */
  hasPlus: boolean;
  /** Saves the change through the profile update. Rejects when the save fails. */
  onSave: (update: { appColour: AppColour | null }) => Promise<void>;
}

/** The wheel and its sums, fetched only for "Your own". */
const loadWheel = async () => ({
  Wheel: (await import("~/features/settings/components/OwnColourPicker/OwnColourPicker"))
    .OwnColourPicker,
});

/**
 * The app's colour. A named one saves as soon as it is picked, and goes back if the save fails.
 * "Your own" opens the wheel, whose button saves.
 */
export const AppColourSetting: FC<AppColourSettingProps> = ({ colour, hasPlus, onSave }) => {
  const toast = useOptionalToast()?.toast;
  const [pending, setPending] = useState<AppColourChoice | null>(null);
  const [wheelOpen, setWheelOpen] = useState(false);
  const [wheelFailed, setWheelFailed] = useState(false);
  /** The person's own colour while they try a named one, which is saved in its place. */
  const [kept, setKept] = useState<OwnColour | null>(null);
  const own = isOwnColour(colour) ? colour : null;
  const [error, setError] = useState<string>();

  const save = async (choice: AppColourChoice, next: AppColour | null) => {
    setPending(choice);
    setError(undefined);
    try {
      await onSave({ appColour: next });
      // The wheel's own button says so.
      if (choice !== "own") {
        toast?.({ title: SAVE.saved, tone: "positive" });
      }
    } catch {
      setError(SAVE.failed);
    } finally {
      setPending(null);
    }
  };

  const pick = (choice: AppColourChoice) => {
    if (pending) {
      return;
    }
    setWheelOpen(choice === "own");
    setWheelFailed(false);
    if (choice !== "own") {
      setKept((before) => own ?? before);
      void save(choice, choice === "mint" ? null : choice);
    }
  };

  const shown = pending ?? (wheelOpen || own ? "own" : (colour ?? "mint"));
  const showsWheel = hasPlus && shown === "own";
  const code = useCodeOnOpen(loadWheel, {
    open: showsWheel && !wheelFailed,
    onFailed: useCallback(() => setWheelFailed(true), []),
  });

  return (
    <PageSection
      headingId="settings-colour-heading"
      icon={Palette}
      id="settings-colour"
      title={APP_COLOUR.title}
      tone="accent"
    >
      <AppColourSheet />
      <Card className={sectionCard()} grain="standard">
        <RadioCardGroup
          error={showsWheel && wheelFailed ? APP_COLOUR.wheelFailed : error}
          hint={APP_COLOUR.note}
          id="settings-colour-choice"
          legend={APP_COLOUR.legend}
          onValueChange={(value) => {
            const next = APP_COLOUR_CHOICES.find((choice) => choice === value);
            if (next) {
              pick(next);
            }
          }}
          options={APP_COLOUR_CHOICES.map((choice) => ({
            value: choice,
            label: APP_COLOUR_NAMES[choice],
            disabled: !hasPlus && choice !== "mint",
            sample: <span className={swatch()} data-colour-swatch={choice} />,
          }))}
          value={shown}
        />
        {showsWheel && !code && !wheelFailed ? <div className={wheelComing()} /> : null}
        {showsWheel && wheelFailed ? (
          <Button onClick={() => setWheelFailed(false)} variant="secondary">
            {APP_COLOUR.tryAgain}
          </Button>
        ) : null}
        {showsWheel && code ? (
          <code.Wheel
            colour={colour}
            onSave={(next) => void save("own", next)}
            saving={pending === "own"}
            start={own ?? kept ?? colour}
          />
        ) : null}
        {hasPlus ? null : <PlusPrompt kind="appColour" />}
      </Card>
    </PageSection>
  );
};
