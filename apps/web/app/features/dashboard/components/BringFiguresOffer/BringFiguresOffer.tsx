import { AI_SET_UP_OFFER, SET_UP_START } from "@flump/copy/aiSetUp";
import { Button, InlineAlert, OrbImage } from "@repo/ui";
import { useState } from "react";
import type { FC } from "react";
import { Link } from "react-router";
import { FileSheet } from "~/features/ai-set-up/components/SetUpPictures/SetUpPictures";
import { introsSeenWith } from "~/features/intro/introRoutes";
import { plusPriceLine } from "~/features/plus/plusPlans";
import { useUserProfile } from "~/hooks/useUserProfile";
import { AI_SET_UP_ROUTE } from "~/utils/aiSetUpRoute";
import { bringFiguresOffer } from "./BringFiguresOffer.styles";

export const BringFiguresOffer: FC = () => {
  const classes = bringFiguresOffer();
  const { profile, updateProfile } = useUserProfile();
  const [isSaving, setIsSaving] = useState(false);
  const [hasFailed, setHasFailed] = useState(false);

  const putAway = async () => {
    setIsSaving(true);
    setHasFailed(false);
    try {
      await updateProfile({ introsSeen: introsSeenWith(profile, "aiSetUp") });
    } catch {
      setHasFailed(true);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <section
      aria-labelledby="bring-figures-title"
      className={classes.root}
      data-testid="bring-figures"
      id="bring-figures"
    >
      <div className={classes.words}>
        <span className={classes.chip}>{SET_UP_START.file.chip(plusPriceLine("monthly"))}</span>
        <h3 className={classes.title} id="bring-figures-title">
          {AI_SET_UP_OFFER.title}
        </h3>
        <p className={classes.line}>{AI_SET_UP_OFFER.line}</p>
        {hasFailed ? <InlineAlert tone="danger">{AI_SET_UP_OFFER.failed}</InlineAlert> : null}
        <div className={classes.buttons}>
          <Button
            data-testid="bring-figures-not-now"
            id="bring-figures-not-now"
            onClick={() => void putAway()}
            pending={isSaving}
            type="button"
            variant="outline"
          >
            {AI_SET_UP_OFFER.notNow}
          </Button>
          <Button asChild>
            <Link data-testid="bring-figures-open" id="bring-figures-open" to={AI_SET_UP_ROUTE}>
              {AI_SET_UP_OFFER.action}
            </Link>
          </Button>
        </div>
      </div>
      <div className={classes.art}>
        <OrbImage className={classes.violet} emphasis="still" size={150} tone="violet" />
        <OrbImage className={classes.rose} emphasis="still" size={40} tone="rose" />
        <FileSheet />
      </div>
    </section>
  );
};
