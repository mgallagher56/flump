import { AI_SET_UP, AI_SET_UP_MESSAGE } from "@flump/copy/aiSetUp";
import { FileText } from "@flump/icons/web";
import { Button, IconTile } from "@repo/ui";
import type { FC } from "react";
import { TwoLines } from "../TwoLines/TwoLines";
import { messageCard } from "./MessageCard.styles";

export interface MessageCardProps {
  isWhole?: boolean;
  onToggle?: () => void;
}

const COPY = AI_SET_UP.send;

export const MessageCard: FC<MessageCardProps> = ({ isWhole = false, onToggle }) => {
  const classes = messageCard();
  return (
    <div className={classes.root}>
      <div className={classes.file}>
        <IconTile icon={FileText} size={32} tone="sage" />
        <TwoLines line={COPY.fileLabel} title={COPY.fileName} />
      </div>
      <div className={classes.message} data-testid="ai-set-up-message" id="ai-set-up-message">
        <p className={classes.part}>{AI_SET_UP_MESSAGE.start}</p>
        {isWhole
          ? AI_SET_UP_MESSAGE.rest.map((part) => (
              <p className={classes.part} key={part}>
                {part}
              </p>
            ))
          : null}
      </div>
      {onToggle ? (
        <Button
          aria-controls="ai-set-up-message"
          aria-expanded={isWhole}
          data-testid="ai-set-up-read-all"
          id="ai-set-up-read-all"
          onClick={onToggle}
          size="sm"
          type="button"
          variant="link"
        >
          {isWhole ? COPY.readLess : COPY.readAll}
        </Button>
      ) : null}
    </div>
  );
};
