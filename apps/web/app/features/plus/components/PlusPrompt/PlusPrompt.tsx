import { PLUS_PROMPT_LINK } from "@flump/copy/plan";
import { Button, InlineAlert } from "@repo/ui";
import type { FC } from "react";
import { PLUS_PAGE_PATH, PLUS_PROMPT_MESSAGE } from "~/features/plus/plusCopy";
import type { PlusPromptKind } from "~/features/plus/plusCopy";
import { usePlusOn } from "~/features/plus/usePlusOn";
import { promptText } from "./PlusPrompt.styles";

export interface PlusPromptProps {
  /** Where Plus was hit: a Plus feature or a free-plan limit. */
  kind: PlusPromptKind;
  /**
   * The backend refused a call for Plus (403 `plus_required` or `plan_limit_reached`). It does so
   * only while the `plus` area is on for the caller, so its answer wins over the web's cached
   * flags, which can still say off for a short while after the owner switches Plus on. Leave it
   * unset for a note shown before any click: that one stays behind the flag.
   */
  refused?: boolean;
  className?: string;
}

/**
 * The quiet note shown where a Plus feature or a free-plan limit is reached: one factual sentence
 * and a link to the Plus page. A note, never an error. Before a click, nothing while the `plus`
 * area is off; after a refusal, always.
 */
export const PlusPrompt: FC<PlusPromptProps> = ({ kind, refused = false, className }) => {
  const plusOn = usePlusOn();
  if (!plusOn && !refused) {
    return null;
  }
  return (
    <InlineAlert
      action={
        <Button asChild size="sm" variant="outline">
          <a data-testid="plus-prompt-link" id="plus-prompt-link" href={PLUS_PAGE_PATH}>
            {PLUS_PROMPT_LINK}
          </a>
        </Button>
      }
      className={className}
      data-plus-prompt={kind}
      data-testid="plus-prompt"
      id="plus-prompt"
      tone="neutral"
    >
      <p className={promptText()}>{PLUS_PROMPT_MESSAGE[kind]}</p>
    </InlineAlert>
  );
};
