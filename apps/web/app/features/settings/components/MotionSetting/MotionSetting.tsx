import { MOTION } from "@flump/copy/settings";
import { Play } from "@flump/icons/web";
import { Card, PageSection, Switch, useMotionPreference } from "@repo/ui";
import type { FC } from "react";
import { motionCard } from "./MotionSetting.styles";

/**
 * Settings' lasting "Reduce motion" choice (app redesign W4), in the same section and
 * card as every other setting (design review, 22 Dec 2026). It writes the same choice as the
 * header's Pause motion button, through `useMotionPreference`.
 */
export const MotionSetting: FC = () => {
  const { system, chosen, setChosen } = useMotionPreference();

  return (
    <PageSection
      description={MOTION.description}
      headingId="motion-setting-heading"
      icon={Play}
      id="settings-motion"
      title={MOTION.title}
      tone="neutral"
    >
      <Card className={motionCard()} grain="standard">
        <Switch
          checked={chosen}
          hint={system ? MOTION.systemHint : MOTION.hint}
          id="reduce-motion-switch"
          label={MOTION.reduce}
          onChange={(e) => setChosen(e.target.checked)}
        />
      </Card>
    </PageSection>
  );
};
