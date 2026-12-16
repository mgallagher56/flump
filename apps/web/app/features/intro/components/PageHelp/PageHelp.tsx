import {
  PAGE_HELP_BUTTON,
  PAGE_HELP_COPY,
  PAGE_HELP_NOTE,
  SECTION_INTRO_CLOSE,
} from "@flump/api-contract";
import type { PageHelpKey } from "@flump/api-contract";
import { Info } from "@flump/icons/web";
import { Button, Dialog, Icon } from "@repo/ui";
import { useState } from "react";
import type { FC } from "react";
import { PAGE_HELP_VISUAL, pageHelpChip, SECTION_SWITCH_TILE } from "../../introVisuals";
import { IntroPicture } from "../IntroPicture/IntroPicture";
import { IntroPoints } from "../IntroPoints/IntroPoints";
import { pageHelpRecipe } from "./PageHelp.styles";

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
  const copy = PAGE_HELP_COPY[page];
  const visual = PAGE_HELP_VISUAL[page];
  const picture =
    visual.kind === "area" ? (
      <IntroPicture area={visual.area} />
    ) : (
      <IntroPicture
        tiles={[visual.kind === "section" ? SECTION_SWITCH_TILE[visual.section] : visual.tile]}
      />
    );
  return (
    <>
      <Button
        aria-haspopup="dialog"
        data-testid="page-help-button"
        id="page-help-button"
        onClick={() => setOpen(true)}
        size="sm"
        type="button"
        variant="secondary"
      >
        <Icon icon={Info} size="sm" />
        {PAGE_HELP_BUTTON}
      </Button>
      <Dialog
        className={classes.dialog}
        hideTitle
        id={`page-help-${page}`}
        onOpenChange={setOpen}
        open={open}
        size="lg"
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
          </div>
        </div>
      </Dialog>
    </>
  );
};
