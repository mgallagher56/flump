import { pageHelpCopy } from "@flump/copy/intro";
import { Dialog, IconTile } from "@repo/ui";
import { lazy, Suspense } from "react";
import type { FC } from "react";
import { askFlagOn, isAskPage } from "~/features/ask/askPages";
import { useCodeOnOpen } from "~/hooks/useCodeOnOpen";
import { useRolloutFeatures } from "~/hooks/useRolloutFeatures";
import { useUkRules } from "~/hooks/useUkRules";
import { PAGE_HELP_VISUAL, pageHelpChip } from "../../introVisuals";
import { fetchIntroPicture } from "../IntroPicture/introPictureFile";
import { IntroPoints } from "../IntroPoints/IntroPoints";
import { introPointsRecipe } from "../IntroPoints/IntroPoints.styles";
import { pageHelpRecipe } from "./PageHelp.styles";

import type { PageHelpProps } from "./PageHelp";

// Loaded only when the help opens on a page with questions and the flag is on: AI questions are
// off by default, so the help carries none of it.
const AskSection = lazy(async () => ({
  default: await (await import("~/features/ask/fetchAskSection")).fetchAskSection(),
}));

const ignore = () => undefined;

export interface PageHelpDialogProps extends PageHelpProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * A page's help: its example and its points. No Close button and no "open this again" note (Marc,
 * 20 Dec 2026, H10): the close icon, Escape and the backdrop close it.
 */
export const PageHelpDialog: FC<PageHelpDialogProps> = ({ page, open, onOpenChange }) => {
  const classes = pageHelpRecipe();
  const askOn = askFlagOn(useRolloutFeatures());
  const ukRules = useUkRules();
  const copy = pageHelpCopy(page, ukRules);
  const visual = PAGE_HELP_VISUAL[page];
  // Only an area's example picture earns room; a page with none keeps one narrow column, its icon in
  // the chip (Marc, 18 Dec 2026: the half-empty two-column panel).
  // Its drawings are fetched on their own, and again on the next press where that failed; until then
  // the help opens with its words.
  const hasPicture = visual.kind === "area";
  const drawings = useCodeOnOpen(fetchIntroPicture, {
    open: open && hasPicture,
    ahead: hasPicture,
    onFailed: ignore,
  });
  const picture =
    visual.kind === "area" && drawings ? <drawings.Picture area={visual.area} /> : null;
  const chip = pageHelpChip(visual, ukRules);
  // The page's name sits level with the close button, which saves a row (Marc, 20 Dec 2026, H10).
  // A page with no chip (Home) draws its heading there instead.
  const headerStart = chip ? (
    <span
      className={introPointsRecipe({ size: "dialog" }).chip}
      data-testid="intro-chip"
      id="intro-chip"
    >
      <IconTile domain={chip.tile.domain} icon={chip.tile.icon} size={24} />
      {chip.label}
    </span>
  ) : null;
  return (
    <Dialog
      readOnly
      className={classes.dialog}
      headerStart={headerStart}
      hideTitle={chip !== null}
      id={`page-help-${page}`}
      onOpenChange={onOpenChange}
      open={open}
      size="md"
      title={copy.heading}
    >
      <div className={classes.body}>
        {picture}
        <IntroPoints
          as="p"
          heading={chip ? copy.heading : null}
          points={copy.points}
          size="dialog"
        />
        {/* In-app AI questions (design 19 Dec 2026): at the foot, only where the page has
              preset questions and AI questions are open to this person. */}
        {askOn && isAskPage(page) ? (
          <Suspense fallback={null}>
            <AskSection page={page} />
          </Suspense>
        ) : null}
      </div>
    </Dialog>
  );
};
