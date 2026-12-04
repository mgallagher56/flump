import { Pause, Play } from "@flump/icons/web";
import { Icon, useMotionPreference } from "@repo/ui";
import type { FC } from "react";

const LABEL = "Pause motion";

export interface PauseMotionButtonProps {
  className?: string;
}

/**
 * Stops the page header orbs' drift (A4, G6, R5; WCAG 2.2.2), first in the top bar's actions. A
 * real button named "Pause motion" with `aria-pressed` for its state; its tooltip is always
 * that name, so the icon-only ranges show what assistive tech reads (WCAG 2.5.3). Both glyphs are
 * in the markup; its CSS picks Pause or Play, and the pressed look, from `html[data-motion]`, which
 * the pre-paint script sets, so a stored pause looks pressed from the first paint and hydration
 * changes nothing on screen (only `aria-pressed`, which the server cannot know). The choice is kept on this device
 * (`flump-motion`, Q2) and applied before paint on later pages by `MOTION_INIT_SCRIPT`.
 * Absent when the device already asks for reduced motion: then nothing moves to pause.
 */
export const PauseMotionButton: FC<PauseMotionButtonProps> = ({ className }) => {
  const { system, chosen, setChosen } = useMotionPreference();
  if (system) {
    return null;
  }
  return (
    <button
      aria-pressed={chosen}
      className={className}
      data-pause-motion=""
      onClick={() => setChosen(!chosen)}
      title={LABEL}
      type="button"
    >
      {/* Each glyph in its own span: the Icon's display utility would beat the global rule. */}
      <span data-glyph="pause">
        <Icon icon={Pause} size="sm" stamp="small" />
      </span>
      <span data-glyph="play">
        <Icon icon={Play} size="sm" stamp="small" />
      </span>
      <span>{LABEL}</span>
    </button>
  );
};

export default PauseMotionButton;
