import { Icon, useMotionPreference } from "@repo/ui";
import { Pause, Play } from "lucide-react";
import type { FC } from "react";

const LABEL = "Pause motion";

export interface PauseMotionButtonProps {
  className?: string;
}

/**
 * Stops the page header orbs' drift (A4, G6, R5; WCAG 2.2.2), first in the top bar's actions. A
 * real button named "Pause motion" with `aria-pressed` for its state; its tooltip says what a
 * press does next ("Pause motion" or "Play motion"). The choice is kept on this device
 * (`flump-motion`, Q2) and applied before paint on later pages by `MOTION_INIT_SCRIPT`.
 * Absent when the device already asks for reduced motion: then nothing moves to pause.
 */
export const PauseMotionButton: FC<PauseMotionButtonProps> = ({ className }) => {
  const { system, chosen, setChosen } = useMotionPreference();
  if (system) return null;
  return (
    <button
      aria-pressed={chosen}
      className={className}
      data-pause-motion=""
      onClick={() => setChosen(!chosen)}
      title={chosen ? "Play motion" : LABEL}
      type="button"
    >
      <Icon icon={chosen ? Play : Pause} size="sm" stamp="small" />
      <span>{LABEL}</span>
    </button>
  );
};

export default PauseMotionButton;
