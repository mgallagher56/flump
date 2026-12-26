import { SET_UP_START } from "@flump/copy/aiSetUp";
import { Icon, OrbImage } from "@repo/ui";
import { ChevronRight } from "lucide-react";
import type { FC, ReactNode } from "react";
import { Link } from "react-router";
import { ONBOARDING_ROUTE } from "~/features/intro/introRoutes";
import { plusPriceLine } from "~/features/plus/plusPlans";
import { AI_SET_UP_ROUTE } from "~/utils/aiSetUpRoute";
import { forgetAiSetUpVisit } from "../../aiSetUpVisit";
import { AiSetUpFrame } from "../AiSetUpFrame/AiSetUpFrame";
import type { AiSetUpExit } from "../AiSetUpFrame/AiSetUpFrame";
import { smallPrint } from "../AiSetUpFrame/AiSetUpFrame.styles";
import { AnswersNote, FileSheet } from "../SetUpPictures/SetUpPictures";
import { ways, wayCard } from "./SetUpStart.styles";

interface WayProps {
  id: string;
  to: string;
  tone: "teal" | "sky";
  chip: string;
  title: string;
  line: string;
  picture: ReactNode;
  onChoose?: () => void;
}

const Way: FC<WayProps> = ({ id, to, tone, chip, title, line, picture, onChoose }) => {
  const classes = wayCard({ tone });
  return (
    <Link className={classes.root} data-testid={id} id={id} onClick={onChoose} to={to}>
      <span className={classes.art}>
        <OrbImage className={classes.largeOrb} emphasis="still" size={150} tone={tone} />
        <OrbImage
          className={classes.smallOrb}
          emphasis="still"
          size={48}
          tone={tone === "teal" ? "sky" : "rose"}
        />
        {picture}
      </span>
      <span className={classes.words}>
        <span className={classes.chip}>{chip}</span>
        <strong className={classes.title}>{title}</strong>
        <span className={classes.line}>{line}</span>
      </span>
      <span className={classes.go}>
        <Icon icon={ChevronRight} size="md" />
      </span>
    </Link>
  );
};

export const SetUpStart: FC<{ exit: AiSetUpExit }> = ({ exit }) => (
  <AiSetUpFrame description={SET_UP_START.description} exit={exit} title={SET_UP_START.title}>
    <div className={ways()}>
      <Way
        chip={SET_UP_START.questions.chip}
        id="set-up-with-questions"
        line={SET_UP_START.questions.line}
        onChoose={forgetAiSetUpVisit}
        picture={<AnswersNote />}
        title={SET_UP_START.questions.title}
        to={ONBOARDING_ROUTE}
        tone="teal"
      />
      <Way
        chip={SET_UP_START.file.chip(plusPriceLine("monthly"))}
        id="set-up-with-a-file"
        line={SET_UP_START.file.line}
        picture={<FileSheet />}
        title={SET_UP_START.file.title}
        to={AI_SET_UP_ROUTE}
        tone="sky"
      />
    </div>
    <p className={smallPrint()}>{SET_UP_START.note}</p>
  </AiSetUpFrame>
);
