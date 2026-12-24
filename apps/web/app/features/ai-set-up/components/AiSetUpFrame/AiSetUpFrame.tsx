import { AI_SET_UP } from "@flump/copy/aiSetUp";
import { HEADER } from "@flump/copy/onboarding";
import { Button, HomeLogo, Icon, InlineAlert, VisuallyHidden } from "@repo/ui";
import { ArrowLeft } from "lucide-react";
import { useEffect, useRef } from "react";
import type { FC, ReactNode } from "react";
import { renderHomeLogoLink } from "~/components/navigation/renderHomeLogoLink";
import { actionWithWhy, aiSetUpFrame, progressSegment, smallPrint } from "./AiSetUpFrame.styles";

export interface AiSetUpExit {
  label: string;
  onExit: () => void;
  isSaving: boolean;
  error: string | null;
}

export interface AiSetUpScreenProps {
  exit: AiSetUpExit;
  progress?: { step: number; of: number } | null;
  onBack?: () => void;
  focusTitle?: boolean;
}

export interface AiSetUpFrameProps extends AiSetUpScreenProps {
  title?: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
}

export const AiSetUpFrame: FC<AiSetUpFrameProps> = ({
  exit,
  title,
  description,
  progress = null,
  onBack,
  action,
  children,
  focusTitle = false,
}) => {
  const classes = aiSetUpFrame();
  const root = useRef<HTMLDivElement>(null);
  const shouldFocus = useRef(focusTitle);
  useEffect(() => {
    if (shouldFocus.current) {
      const heading = root.current?.querySelector("h1");
      if (heading) {
        heading.tabIndex = -1;
        heading.focus({ preventScroll: true });
      }
      window.scrollTo(0, 0);
    }
  }, []);

  return (
    <div className={classes.root} ref={root}>
      <header className={classes.bar}>
        <HomeLogo renderLink={renderHomeLogoLink} />
        <Button
          data-testid="ai-set-up-exit"
          id="ai-set-up-exit"
          onClick={exit.onExit}
          pending={exit.isSaving}
          size="sm"
          type="button"
          variant="outline"
        >
          {exit.label}
        </Button>
      </header>
      {exit.error ? <InlineAlert tone="danger">{exit.error}</InlineAlert> : null}
      {progress ? (
        <p className={classes.progress} data-testid="ai-set-up-step" id="ai-set-up-step">
          <span aria-hidden="true" className={classes.segments}>
            {Array.from({ length: progress.of }, (_, index) => (
              <span className={progressSegment({ isDone: index < progress.step })} key={index} />
            ))}
          </span>
          {AI_SET_UP.stepOf(progress.step, progress.of)}
        </p>
      ) : null}
      {title ? (
        <div className={classes.heading}>
          <h1 className={classes.title} id="ai-set-up-title" tabIndex={-1}>
            {title}
          </h1>
          {description ? <p className={classes.description}>{description}</p> : null}
        </div>
      ) : null}
      {children}
      {onBack || action ? (
        <div className={classes.actions}>
          {onBack ? (
            <Button onClick={onBack} type="button" variant="ghost">
              <Icon icon={ArrowLeft} size="sm" /> {AI_SET_UP.back}
            </Button>
          ) : null}
          {action}
        </div>
      ) : null}
    </div>
  );
};

export const AiSetUpWait: FC<{ exit: AiSetUpExit }> = ({ exit }) => (
  <AiSetUpFrame exit={exit}>
    <div aria-busy="true" data-testid="ai-set-up-wait" id="ai-set-up-wait">
      <VisuallyHidden>
        <h1>{HEADER.title}</h1>
      </VisuallyHidden>
    </div>
  </AiSetUpFrame>
);

export interface NextActionProps {
  whyOff?: string | null;
  isPending?: boolean;
  onNext: () => void;
}

export const NextAction: FC<NextActionProps> = ({ whyOff = null, isPending = false, onNext }) => (
  <div className={actionWithWhy()}>
    <Button
      aria-describedby={whyOff ? "ai-set-up-why" : undefined}
      data-testid="ai-set-up-next"
      disabled={whyOff !== null}
      id="ai-set-up-next"
      onClick={onNext}
      pending={isPending}
      type="button"
    >
      {AI_SET_UP.next}
    </Button>
    {whyOff ? (
      <p className={smallPrint()} id="ai-set-up-why">
        {whyOff}
      </p>
    ) : null}
  </div>
);
