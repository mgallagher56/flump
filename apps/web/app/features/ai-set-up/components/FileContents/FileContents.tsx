import { AI_DATA_SET_NAME } from "@flump/api-contract";
import type { AiDataSet } from "@flump/api-contract";
import { AI_SET_UP } from "@flump/copy/aiSetUp";
import {
  Banknote,
  Clock,
  CreditCard,
  FileText,
  Landmark,
  PiggyBank,
  Receipt,
  TrendingUp,
  WalletCards,
} from "@flump/icons/web";
import type { IconComponent } from "@flump/icons/web";
import { Checkbox, IconTile, InlineAlert } from "@repo/ui";
import type { IconTileDomain } from "@repo/ui";
import { useState } from "react";
import type { FC } from "react";
import { DATA_ACCESS_CONFLICT, useAiDataAccess } from "~/features/ai-connections/useAiDataAccess";
import { RECENT_LOGIN_MESSAGE } from "~/features/settings/account";
import { SignInAgainButton } from "~/features/settings/components/SignInAgainButton/SignInAgainButton";
import { AI_SET_UP_PATH } from "~/features/sign-in/returnPaths";
import { isRecentLoginRequired } from "~/services/backend-error";
import { AiSetUpFrame, NextAction } from "../AiSetUpFrame/AiSetUpFrame";
import type { AiSetUpScreenProps } from "../AiSetUpFrame/AiSetUpFrame";
import { smallPrint } from "../AiSetUpFrame/AiSetUpFrame.styles";
import { dataTiles } from "./FileContents.styles";

const TILE: Readonly<Record<AiDataSet, { icon: IconComponent; domain: IconTileDomain }>> = {
  accounts: { icon: WalletCards, domain: "accounts" },
  budget: { icon: TrendingUp, domain: "budget" },
  debt: { icon: CreditCard, domain: "debt" },
  selfAssessment: { icon: FileText, domain: "tax" },
  workLog: { icon: Clock, domain: "pay" },
  savingsGoals: { icon: PiggyBank, domain: "savings" },
  retirement: { icon: Landmark, domain: "pension" },
  profile: { icon: Banknote, domain: "tax" },
  business: { icon: Receipt, domain: "pay" },
};

export interface FileContentsProps extends AiSetUpScreenProps {
  app: string;
  offered: ReadonlyArray<AiDataSet>;
  saved: ReadonlyArray<AiDataSet>;
  onSaved: () => void;
  onSignInAgain: () => void;
}

const COPY = AI_SET_UP.data;

export const FileContents: FC<FileContentsProps> = ({
  app,
  offered,
  saved,
  onSaved,
  onSignInAgain,
  ...frame
}) => {
  const { access, status, reload, save } = useAiDataAccess();
  const [ticked, setTicked] = useState<ReadonlyArray<AiDataSet>>(() =>
    offered.filter((set) => saved.includes(set)),
  );
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const classes = dataTiles();

  const next = async () => {
    setIsSaving(true);
    setError(null);
    try {
      await save({ dataSets: ticked, showPersonalDetails: access?.showPersonalDetails ?? false });
      onSaved();
    } catch (error_) {
      const message = error_ instanceof Error ? error_.message : "";
      setError(
        isRecentLoginRequired(error_)
          ? RECENT_LOGIN_MESSAGE
          : message === DATA_ACCESS_CONFLICT
            ? message
            : COPY.failed,
      );
      reload();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <AiSetUpFrame
      {...frame}
      action={
        <NextAction
          isPending={isSaving || status === "loading"}
          onNext={() => void next()}
          whyOff={ticked.length > 0 ? null : COPY.pickOne}
        />
      }
      description={COPY.description(app)}
      title={COPY.title}
    >
      <fieldset
        className={classes.root}
        data-testid="ai-set-up-data"
        disabled={isSaving}
        id="ai-set-up-data"
      >
        <legend className={classes.legend}>{COPY.legend}</legend>
        <div className={classes.grid}>
          {offered.map((set) => (
            <div className={classes.tile} key={set}>
              <IconTile {...TILE[set]} />
              <Checkbox
                checked={ticked.includes(set)}
                className={classes.box}
                data-testid={`ai-set-up-data-${set}`}
                id={`ai-set-up-data-${set}`}
                label={AI_DATA_SET_NAME[set]}
                onChange={(event) => {
                  const { checked } = event.currentTarget;
                  setTicked((now) =>
                    offered.filter((one) => (one === set ? checked : now.includes(one))),
                  );
                }}
              />
            </div>
          ))}
        </div>
      </fieldset>
      <p className={smallPrint()}>{COPY.note}</p>
      {error ? (
        <InlineAlert
          action={
            error === RECENT_LOGIN_MESSAGE ? (
              <SignInAgainButton onCleared={onSignInAgain} returnPath={AI_SET_UP_PATH} />
            ) : undefined
          }
          tone="danger"
        >
          {error}
        </InlineAlert>
      ) : null}
    </AiSetUpFrame>
  );
};
