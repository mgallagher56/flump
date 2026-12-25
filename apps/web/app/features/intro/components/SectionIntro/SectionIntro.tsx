import { isPageEnabled } from "@flump/api-contract";
import type { SectionSwitchKey } from "@flump/api-contract";
import { SECTION_INTRO_CLOSE, SECTION_INTRO_COPY } from "@flump/copy/intro";
import { Button, Dialog } from "@repo/ui";
import { useState } from "react";
import type { FC } from "react";
import { SECTION_SWITCH_TILE } from "../../introVisuals";
import { IntroPicture } from "../IntroPicture/IntroPicture";
import { IntroPoints } from "../IntroPoints/IntroPoints";
import { sectionIntroRecipe } from "./SectionIntro.styles";

export interface SectionIntroProps {
  /**
   * The sections this page introduces, in order: the first one due shows, and the next once that
   * one is closed (the Mortgage page: mortgage, then landlord). After an action, which opens its
   * own sheet, the rest wait for the next visit, so only one sheet is open at a time.
   */
  sections: ReadonlyArray<SectionSwitchKey>;
  /** The profile's `enabledPages`: an intro shows only while its switch is on. */
  enabledPages: ReadonlyArray<string> | null | undefined;
  /** The profile's `introsSeen`: an intro seen once never shows again. */
  introsSeen: ReadonlyArray<string> | null | undefined;
  /** Saves the intros seen (the whole list), on Close and on the action alike. */
  onSeen: (introsSeen: Array<string>) => Promise<void> | void;
  /** The intro's action (SECTION_INTRO_COPY), run once the intro has closed. */
  onAction: (section: SectionSwitchKey) => void;
}

/**
 * The first-visit intro for a section not everyone needs (Marc, 16 Dec 2026): shown on its page
 * while its switch is on and the profile has not seen it. A dialog on a wide screen and a sheet on
 * a phone (the Dialog primitive), with the section's stamp, a heading, two points, Close and the
 * section's first action. Either button saves it as seen.
 */
export const SectionIntro: FC<SectionIntroProps> = ({
  sections,
  enabledPages,
  introsSeen,
  onSeen,
  onAction,
}) => {
  const classes = sectionIntroRecipe();
  // Closed here: the saved list catches up when the profile reloads.
  const [closed, setClosed] = useState<ReadonlyArray<SectionSwitchKey>>([]);
  const [acted, setActed] = useState(false);
  const seen = new Set<string>([...(introsSeen ?? []), ...closed]);
  const due = sections.find((key) => isPageEnabled(enabledPages, key) && !seen.has(key));
  if (!due || acted) {
    return null;
  }
  const copy = SECTION_INTRO_COPY[due];

  const close = (then?: () => void) => {
    setClosed((now) => [...now, due]);
    const list = [...(introsSeen ?? [])];
    for (const key of [...closed, due]) {
      if (!list.includes(key)) {
        list.push(key);
      }
    }
    // A refused save is said by the profile's own toast; the intro shows again next visit.
    void Promise.resolve(onSeen(list)).catch(() => undefined);
    then?.();
  };

  return (
    <Dialog
      readOnly
      footer={
        <>
          <Button
            data-testid="section-intro-close"
            id="section-intro-close"
            onClick={() => close()}
            type="button"
            variant="secondary"
          >
            {SECTION_INTRO_CLOSE}
          </Button>
          <Button
            data-testid="section-intro-action"
            id="section-intro-action"
            onClick={() =>
              close(() => {
                setActed(true);
                onAction(due);
              })
            }
            type="button"
          >
            {copy.action}
          </Button>
        </>
      }
      id={`section-intro-${due}`}
      onOpenChange={(open) => {
        if (!open) {
          close();
        }
      }}
      open
      size="sm"
      title={copy.title}
    >
      <div className={classes.body}>
        <IntroPicture tiles={[SECTION_SWITCH_TILE[due]]} />
        <IntroPoints as="h3" heading={copy.heading} points={copy.points} size="dialog" />
      </div>
    </Dialog>
  );
};
