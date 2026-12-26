import type { PageHelpKey } from "@flump/api-contract";
import { PAGE_HELP_BUTTON } from "@flump/copy/pageHelpButton";
import { Info } from "@flump/icons/web";
import { Icon, IconButton } from "@repo/ui";
import { useCallback, useState } from "react";
import type { FC } from "react";
import { useCodeOnOpen } from "~/hooks/useCodeOnOpen";

// Most people open the help once or twice, so it stays out of every page's first load. It is
// fetched once the page has drawn.
const loadHelp = async () => ({
  Help: (await import("./PageHelpDialog")).PageHelpDialog,
});

export interface PageHelpProps {
  /** The page whose help this is (PAGE_HELP_KEYS). */
  page: PageHelpKey;
}

/**
 * "How this page works" (Marc, 16 Dec 2026): a button for the page header's actions that opens
 * the page's help, its example and its points, any time. The one help for every page.
 */
export const PageHelp: FC<PageHelpProps> = ({ page }) => {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const code = useCodeOnOpen(loadHelp, { open, ahead: true, onFailed: close });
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
      {code ? <code.Help open={open} page={page} onOpenChange={setOpen} /> : null}
    </>
  );
};
