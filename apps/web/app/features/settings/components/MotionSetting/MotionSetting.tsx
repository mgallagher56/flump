import { Card, IconTile, Switch, useMotionPreference } from "@repo/ui";
import { Sparkles } from "lucide-react";
import type { FC } from "react";
import {
  motionCard,
  motionHeading,
  motionIdentity,
  motionLead,
  motionSection,
  motionText,
} from "./MotionSetting.styles";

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
        <div className={motionIdentity()}>
          <IconTile icon={Sparkles} size={32} tone="neutral" />
          <div className={motionText()}>
            <h2 className={motionHeading()} id="motion-setting-heading">
              Motion
            </h2>
            <p className={motionLead()}>Control gentle movement across Flump.</p>
          </div>
        </div>
        <Switch
          checked={chosen}
          hint={
            system
              ? "Your device already asks for reduced motion."
              : "Stops decorative movement across Flump."
          }
          id="reduce-motion-switch"
          label="Reduce motion"
          onChange={(e) => setChosen(e.target.checked)}
        />
      </Card>
    </section>
  );
};
