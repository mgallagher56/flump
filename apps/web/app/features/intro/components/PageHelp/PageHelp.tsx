import type { PageHelpKey } from "@flump/api-contract";
import { PAGE_HELP_BUTTON, pageHelpCopy } from "@flump/copy/intro";
import { Info } from "@flump/icons/web";
import { Dialog, Icon, IconButton, IconTile } from "@repo/ui";
import { lazy, Suspense, useState } from "react";
import type { FC } from "react";
import { askFlagOn, isAskPage } from "~/features/ask/askPages";
import { useLateComponent } from "~/hooks/useLateComponent";
import { useRolloutFeatures } from "~/hooks/useRolloutFeatures";
import { useUkRules } from "~/hooks/useUkRules";
import { PAGE_HELP_VISUAL, pageHelpChip } from "../../introVisuals";
import { fetchedIntroPicture, fetchIntroPicture } from "../IntroPicture/introPictureFile";
import { IntroPoints } from "../IntroPoints/IntroPoints";
import { introPointsRecipe } from "../IntroPoints/IntroPoints.styles";
import { pageHelpRecipe } from "./PageHelp.styles";

// Loaded only when the help opens on a page with questions and the flag is on: AI questions are
// off by default, so the pages' first load carries none of it.
const AskSection = lazy(async () => ({
  default: (await import("~/features/ask/components/AskSection/AskSection")).AskSection,
}));

const ignore = () => undefined;

/** A page with no example never asks for the file. */
const noPicture = async (): Promise<never> => {
  throw new Error("No example picture");
};

export interface PageHelpProps {
  /** The page whose help this is (PAGE_HELP_KEYS). */
  page: PageHelpKey;
}

/**
 * "How this page works" (Marc, 16 Dec 2026): a button for the page header's actions that opens
 * the page's help, its example and its points, any time. The one help for every page.
 */
export const PageHelp: FC<PageHelpProps> = ({ page }) => {
  const classes = pageHelpRecipe();
  const [open, setOpen] = useState(false);
  const askOn = askFlagOn(useRolloutFeatures());
  const ukRules = useUkRules();
  const copy = pageHelpCopy(page, ukRules);
  const visual = PAGE_HELP_VISUAL[page];
  // Only an area's example picture earns room; a page with none keeps one narrow column, its icon in
  // the chip (Marc, 18 Dec 2026: the half-empty two-column panel).
  // Its drawings are fetched once the page has drawn; until then the help opens with its words.
  const { Late: IntroPicture, open: askForPicture } = useLateComponent(
    fetchedIntroPicture,
    visual.kind === "area" ? fetchIntroPicture : noPicture,
  );
  const picture =
    visual.kind === "area" && IntroPicture ? <IntroPicture area={visual.area} /> : null;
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
    <>
      {/* Quiet and small (Marc, 18 Dec 2026): most people open it once or twice. The name stays
          for assistive tech, and is the tooltip once the Tooltip primitive renders one. */}
      <IconButton
        aria-haspopup="dialog"
        data-testid="page-help-button"
        id="page-help-button"
        label={PAGE_HELP_BUTTON}
        onClick={() => {
          setOpen(true);
          // Asks again where the first fetch failed; the words never wait for it.
          askForPicture(ignore, ignore);
        }}
        size="sm"
        tooltip={PAGE_HELP_BUTTON}
        variant="ghost"
      >
        <Icon icon={Info} size="sm" />
      </IconButton>
      {/* No Close button and no "open this again" note (Marc, 20 Dec 2026, H10): the close icon,
          Escape and the backdrop close it. */}
      <Dialog
        readOnly
        className={classes.dialog}
        headerStart={headerStart}
        hideTitle={chip !== null}
        id={`page-help-${page}`}
        onOpenChange={setOpen}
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
    </>
  );
};
