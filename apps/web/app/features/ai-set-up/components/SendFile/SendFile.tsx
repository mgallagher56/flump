import { AI_SET_UP, aiSetUpMessage } from "@flump/copy/aiSetUp";
import type { AiSetUpApp } from "@flump/copy/aiSetUp";
import { Button } from "@repo/ui";
import { useState } from "react";
import type { FC, ReactNode } from "react";
import { useCopyText } from "../../useCopyText";
import { AiSetUpFrame } from "../AiSetUpFrame/AiSetUpFrame";
import type { AiSetUpScreenProps } from "../AiSetUpFrame/AiSetUpFrame";
import { column, tickList, twoColumns } from "../AiSetUpFrame/AiSetUpFrame.styles";
import { MessageCard } from "../MessageCard/MessageCard";
import { messagePanel } from "../MessageCard/MessageCard.styles";
import { TickLine } from "../TickLine/TickLine";

export interface SendFileProps extends AiSetUpScreenProps {
  app: AiSetUpApp | null;
  name: string;
  waiting: ReactNode;
}

const COPY = AI_SET_UP.send;

export const SendFile: FC<SendFileProps> = ({ app, name, waiting, ...frame }) => {
  const [isWhole, setIsWhole] = useState(false);
  const copy = useCopyText();
  const url = app?.url;

  const copyAndOpen = async () => {
    const isCopied = await copy(aiSetUpMessage(), COPY.copied);
    if (!isCopied) {
      setIsWhole(true);
      return;
    }
    if (url) {
      window.open(url, "_blank", "noopener,noreferrer");
    }
  };

  return (
    <AiSetUpFrame
      {...frame}
      action={
        <Button
          data-testid="ai-set-up-copy"
          id="ai-set-up-copy"
          onClick={() => void copyAndOpen()}
          type="button"
        >
          {url ? COPY.copyAndOpen(name) : COPY.copy}
        </Button>
      }
      description={COPY.description(name)}
      title={COPY.title(name)}
    >
      <div className={twoColumns()}>
        <div className={messagePanel()}>
          <MessageCard isWhole={isWhole} onToggle={() => setIsWhole((now) => !now)} />
        </div>
        <div className={column()}>
          <ul className={tickList()}>
            {COPY.ticks.map((tick) => (
              <TickLine key={tick}>{tick}</TickLine>
            ))}
          </ul>
          {waiting}
        </div>
      </div>
    </AiSetUpFrame>
  );
};
