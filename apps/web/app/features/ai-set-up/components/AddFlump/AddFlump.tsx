import { AI_SET_UP, aiSetUpSteps } from "@flump/copy/aiSetUp";
import type { AiSetUpApp } from "@flump/copy/aiSetUp";
import { Copy, Laptop } from "@flump/icons/web";
import { Button, Card, Icon, IconTile } from "@repo/ui";
import type { FC, ReactNode } from "react";
import { useCopyText } from "../../useCopyText";
import { AiSetUpFrame } from "../AiSetUpFrame/AiSetUpFrame";
import type { AiSetUpScreenProps } from "../AiSetUpFrame/AiSetUpFrame";
import { column, twoColumns } from "../AiSetUpFrame/AiSetUpFrame.styles";
import { MessageCard } from "../MessageCard/MessageCard";
import { messagePanel, panelTitle } from "../MessageCard/MessageCard.styles";
import { TwoLines } from "../TwoLines/TwoLines";
import { addFlump } from "./AddFlump.styles";

export interface AddFlumpProps extends AiSetUpScreenProps {
  app: AiSetUpApp;
  name: string;
  address: string;
  isOnPhone: boolean;
  waiting: ReactNode;
  next?: ReactNode;
}

const COPY = AI_SET_UP.connect;

export const AddFlump: FC<AddFlumpProps> = ({
  app,
  name,
  address,
  isOnPhone,
  waiting,
  next,
  ...frame
}) => {
  const classes = addFlump();
  const copy = useCopyText();
  const openApp = app.url ? (
    <Button asChild>
      <a
        data-testid="ai-set-up-open-app"
        href={app.url}
        id="ai-set-up-open-app"
        rel="noopener noreferrer"
        target="_blank"
      >
        {app.id === "claude" ? COPY.openClaude : COPY.open(name)}
      </a>
    </Button>
  ) : null;

  return (
    <AiSetUpFrame
      {...frame}
      action={next ?? openApp}
      description={COPY.description(name)}
      title={COPY.title(name)}
    >
      <div className={twoColumns()}>
        <div className={column()}>
          <Card grain="standard">
            <ol className={classes.steps} data-testid="ai-set-up-steps" id="ai-set-up-steps">
              {aiSetUpSteps(app.id, address, isOnPhone).map((step) => (
                <li key={step.title}>
                  <TwoLines line={step.hint} title={step.title} />
                  {step.copy ? <CopyRow copy={copy} text={step.copy} /> : null}
                </li>
              ))}
            </ol>
          </Card>
          {isOnPhone ? (
            <div className={classes.computer}>
              <IconTile icon={Laptop} tone="sky" />
              <TwoLines line={COPY.computerLine} title={COPY.computerTitle} />
            </div>
          ) : null}
          {waiting}
        </div>
        <section className={messagePanel({ isPreview: true })}>
          <h2 className={panelTitle()}>{COPY.nextUp(name)}</h2>
          <MessageCard />
        </section>
      </div>
    </AiSetUpFrame>
  );
};

const CopyRow: FC<{ text: string; copy: ReturnType<typeof useCopyText> }> = ({ text, copy }) => {
  const classes = addFlump();
  const isAddress = text.startsWith("https://");
  return (
    <span className={classes.copyRow}>
      <code className={classes.code}>{text}</code>
      <Button
        aria-label={isAddress ? COPY.copyAddress : undefined}
        onClick={() => void copy(text, isAddress ? COPY.copied : COPY.textCopied)}
        size="sm"
        type="button"
        variant="outline"
      >
        <Icon icon={Copy} size="sm" stamp="small" />
        {COPY.copy}
      </Button>
    </span>
  );
};
