import { AI_SET_UP } from "@flump/copy/aiSetUp";
import { Icon } from "@repo/ui";
import { ChevronRight } from "lucide-react";
import type { FC, MouseEvent } from "react";
import { Link, useNavigate } from "react-router";
import { ONBOARDING_ROUTE } from "~/features/intro/introRoutes";
import { forgetAiSetUpVisit } from "../../aiSetUpVisit";
import { TwoLines } from "../TwoLines/TwoLines";
import { arrow, questionsHint } from "./QuestionsHint.styles";

const opensElsewhere = (event: MouseEvent) =>
  event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;

export const QuestionsHint: FC<{ title: string }> = ({ title }) => {
  const navigate = useNavigate();
  const leave = async () => {
    await navigate(ONBOARDING_ROUTE);
    forgetAiSetUpVisit();
  };
  return (
    <Link
      className={questionsHint()}
      data-testid="ai-set-up-questions"
      id="ai-set-up-questions"
      onClick={(event) => {
        if (!opensElsewhere(event)) {
          event.preventDefault();
          void leave();
        }
      }}
      to={ONBOARDING_ROUTE}
    >
      <TwoLines line={AI_SET_UP.app.noneLine} title={title} />
      <span className={arrow()}>
        <Icon icon={ChevronRight} size="md" />
      </span>
    </Link>
  );
};
