import {
  PAGE_HELP_BUTTON,
  PAGE_HELP_COPY,
  PAGE_HELP_NOTE,
  SECTION_INTRO_CLOSE,
} from "@flump/api-contract";
import type { PageHelpKey } from "@flump/api-contract";
import { Info } from "@flump/icons/web";
import { Button, Dialog, Icon, IconButton } from "@repo/ui";
import { lazy, Suspense, useState } from "react";
import type { FC } from "react";
import { askFlagOn, isAskPage } from "~/features/ask/askClient";
import { useRolloutFeatures } from "~/hooks/useRolloutFeatures";
import { PAGE_HELP_VISUAL, pageHelpChip } from "../../introVisuals";
import { IntroPicture } from "../IntroPicture/IntroPicture";
import { IntroPoints } from "../IntroPoints/IntroPoints";
import { pageHelpRecipe } from "./PageHelp.styles";

// Loaded only when the help opens on a page with questions and the flag is on: AI questions are
// off by default, so the pages' first load carries none of it.
const AskSection = lazy(async () => ({
  default: (await import("~/features/ask/components/AskSection/AskSection")).AskSection,
}));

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
  const copy = PAGE_HELP_COPY[page];
  const visual = PAGE_HELP_VISUAL[page];
  // Only an area's example picture earns room; a page with none keeps one narrow column, its icon in
  // the chip (Marc, 18 Dec 2026: the half-empty two-column panel).
  const picture = visual.kind === "area" ? <IntroPicture area={visual.area} /> : null;
  return (
    <>
      {/* Quiet and small (Marc, 18 Dec 2026): most people open it once or twice. The name stays
          for assistive tech, and is the tooltip once the Tooltip primitive renders one. */}
      <IconButton
        aria-haspopup="dialog"
        data-testid="page-help-button"
        id="page-help-button"
        label={PAGE_HELP_BUTTON}
        onClick={() => setOpen(true)}
        size="sm"
        tooltip={PAGE_HELP_BUTTON}
        variant="ghost"
      >
        <Icon icon={Info} size="sm" />
      </IconButton>
      <Dialog
        className={classes.dialog}
        hideTitle
        id={`page-help-${page}`}
        onOpenChange={setOpen}
        open={open}
        size="md"
        title={copy.heading}
      >
        <div className={classes.body}>
          {picture}
          <div className={classes.words}>
            <IntroPoints
              as="p"
              chip={pageHelpChip(visual)}
              heading={copy.heading}
              points={copy.points}
              size="dialog"
            />
            <div>
              <Button
                data-testid="page-help-close"
                id="page-help-close"
                onClick={() => setOpen(false)}
                type="button"
              >
                {SECTION_INTRO_CLOSE}
              </Button>
            </div>
            <p className={classes.note}>{PAGE_HELP_NOTE}</p>
            {/* In-app AI questions (design 19 Dec 2026): at the foot, only where the page has
                preset questions and AI questions are open to this person. */}
            {askOn && isAskPage(page) ? (
              <Suspense fallback={null}>
                <AskSection page={page} />
              </Suspense>
            ) : null}
          </div>
        </div>
      </Dialog>
    </>
  );
};
