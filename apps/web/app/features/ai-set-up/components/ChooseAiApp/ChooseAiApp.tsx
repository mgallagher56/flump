import { AI_SET_UP, AI_SET_UP_APPS, aiSetUpApp } from "@flump/copy/aiSetUp";
import type { AiSetUpAppId } from "@flump/copy/aiSetUp";
import { RadioCardGroup } from "@repo/ui";
import { useState } from "react";
import type { FC } from "react";
import { AiSetUpFrame, NextAction } from "../AiSetUpFrame/AiSetUpFrame";
import type { AiSetUpScreenProps } from "../AiSetUpFrame/AiSetUpFrame";
import { QuestionsHint } from "../QuestionsHint/QuestionsHint";

export interface ChooseAiAppProps extends AiSetUpScreenProps {
  picked: AiSetUpAppId | null;
  offersQuestions: boolean;
  onPick: (app: AiSetUpAppId) => void;
}

const COPY = AI_SET_UP.app;

export const ChooseAiApp: FC<ChooseAiAppProps> = ({
  picked,
  offersQuestions,
  onPick,
  ...frame
}) => {
  const [chosen, setChosen] = useState(picked);
  return (
    <AiSetUpFrame
      {...frame}
      action={
        <NextAction
          onNext={() => {
            if (chosen) {
              onPick(chosen);
            }
          }}
          whyOff={chosen ? null : COPY.pickOne}
        />
      }
      description={COPY.description}
      title={COPY.title}
    >
      <RadioCardGroup
        id="ai-set-up-app"
        legend={COPY.legend}
        name="ai-set-up-app"
        onValueChange={(id) => setChosen(aiSetUpApp(id)?.id ?? null)}
        options={AI_SET_UP_APPS.map((app) => ({
          value: app.id,
          label: app.name,
          description: app.line,
          disabled: app.unavailable,
        }))}
        value={chosen ?? ""}
      />
      {offersQuestions ? <QuestionsHint title={COPY.none} /> : null}
    </AiSetUpFrame>
  );
};
