import { MOTION } from "@flump/copy/settings";
import { Card, Switch, useMotionPreference } from "@repo/ui";
import type { FC } from "react";
import { motionCard, motionHeading, motionSection } from "./MotionSetting.styles";

/**
 * Settings' lasting "Reduce motion" choice (app redesign W4, prototype r4 section 10): a compact
 * card, the Motion heading beside the switch. It writes the same choice as the header's Pause
 * motion button, through W1's `useMotionPreference`.
 */
export const MotionSetting: FC = () => {
  const { system, chosen, setChosen } = useMotionPreference();

  return (
    <section
      aria-labelledby="motion-setting-heading"
      className={motionSection()}
      data-testid="settings-motion"
      id="settings-motion"
    >
      <Card className={motionCard()} grain="standard">
        <h2 className={motionHeading()} id="motion-setting-heading">
          {MOTION.title}
        </h2>
        <Switch
          checked={chosen}
          hint={system ? MOTION.systemHint : MOTION.hint}
          id="reduce-motion-switch"
          label={MOTION.reduce}
          onChange={(e) => setChosen(e.target.checked)}
        />
      </Card>
    </section>
  );
};
