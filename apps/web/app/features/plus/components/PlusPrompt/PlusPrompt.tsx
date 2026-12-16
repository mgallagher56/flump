import { Button, InlineAlert } from "@repo/ui";
import type { FC } from "react";
import { PLUS_PAGE_PATH, PLUS_PROMPT_LINK, PLUS_PROMPT_MESSAGE } from "~/features/plus/plusCopy";
import type { PlusPromptKind } from "~/features/plus/plusCopy";
import { usePlusOn } from "~/features/plus/usePlusOn";
import { promptText } from "./PlusPrompt.styles";

export interface PlusPromptProps {
  /** Where Plus was hit: a Plus feature or a free-plan limit. */
  kind: PlusPromptKind;
  className?: string;
}

/**
 * The quiet note shown where a Plus feature or a free-plan limit is reached: one factual sentence
 * and a link to the Plus page. A note, never an error. Nothing while the `plus` area is off.
 */
export const PlusPrompt: FC<PlusPromptProps> = ({ kind, className }) => {
  const plusOn = usePlusOn();
  if (!plusOn) {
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
