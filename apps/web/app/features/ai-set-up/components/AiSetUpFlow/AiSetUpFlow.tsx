import {
  AI_DATA_SETS,
  aiSetUpScreen,
  aiSetUpStep,
  arrivingCounts,
  offeredAiDataSets,
  openAiSetUpImport,
} from "@flump/api-contract";
import type { AiSetUpScreen } from "@flump/api-contract";
import { AI_SET_UP, aiSetUpApp } from "@flump/copy/aiSetUp";
import type { ImportBatch } from "@flump/finance-engine/imports";
import { leftOutProfileUpdate, NO_LEFT_OUT_VALUES } from "@flump/finance-engine/onboarding";
import { useEffect, useState } from "react";
import type { FC } from "react";
import { useNavigate, useRevalidator } from "react-router";
import type { NavigateFunction } from "react-router";
import { OpenImportReview } from "~/features/imports/components/OpenImportReview/OpenImportReview";
import type { ImportReviewData } from "~/features/imports/loadImportReview.server";
import { arrivalRefusal, useImportActions } from "~/features/imports/useImportActions";
import { START_ROUTE } from "~/features/intro/introRoutes";
import { useBillingSession } from "~/features/plus/useBillingSession";
import { useRolloutFeatures } from "~/hooks/useRolloutFeatures";
import { useRootData } from "~/hooks/useRootData";
import { useUkRules } from "~/hooks/useUkRules";
import { useUserProfile } from "~/hooks/useUserProfile";
import { BackendError } from "~/services/backend-error";
import { AI_SET_UP_ROUTE } from "~/utils/aiSetUpRoute";
import { isFeatureOn } from "~/utils/rollout";
import { forgetAiSetUpVisit, updateAiSetUpVisit, useAiSetUpVisit } from "../../aiSetUpVisit";
import type { AiSetUpVisit } from "../../aiSetUpVisit";
import type { AiSetUpFacts, AiSetUpProgress } from "../../loadAiSetUp.server";
import { useAiSetUpFinish } from "../../useAiSetUpFinish";
import { useArrivalCheck } from "../../useArrivalCheck";
import { useLeaveSetUp } from "../../useLeaveSetUp";
import { useOpenApproval } from "../../useOpenApproval";
import { AddFlump } from "../AddFlump/AddFlump";
import { AiSetUpFrame, AiSetUpWait, NextAction } from "../AiSetUpFrame/AiSetUpFrame";
import type { AiSetUpScreenProps } from "../AiSetUpFrame/AiSetUpFrame";
import { ApproveApp } from "../ApproveApp/ApproveApp";
import { BeforeYouStart } from "../BeforeYouStart/BeforeYouStart";
import { ChooseAiApp } from "../ChooseAiApp/ChooseAiApp";
import { FiguresArriving } from "../FiguresArriving/FiguresArriving";
import { FileContents } from "../FileContents/FileContents";
import { LeftOutStep } from "../LeftOutStep/LeftOutStep";
import type { LeftOutStepProps } from "../LeftOutStep/LeftOutStep";
import { SendFile } from "../SendFile/SendFile";
import { WaitingLine } from "../WaitingLine/WaitingLine";

export interface AiSetUpFlowProps {
  address: string;
  asked: string | null;
  facts: AiSetUpFacts;
  progress: AiSetUpProgress | null;
}

const at = (screen: AiSetUpScreen) => `${AI_SET_UP_ROUTE}?step=${screen}`;

const NOTHING_READ: AiSetUpProgress = {
  plus: false,
  dataSets: [],
  sharesDetails: false,
  apps: [],
  imports: [],
  review: null,
};

const goHome = async (navigate: NavigateFunction) => {
  await navigate("/");
  forgetAiSetUpVisit();
};

export const AiSetUpFlow: FC<AiSetUpFlowProps> = ({ address, asked, facts, progress }) => {
  const navigate = useNavigate();
  const revalidator = useRevalidator();
  const features = useRolloutFeatures();
  const ukRules = useUkRules();
  const isOnPhone = useRootData()?.isMobileClient === true;
  const billing = useBillingSession();
  const { profile } = useUserProfile();
  const visit = useAiSetUpVisit(profile.userId);
  const updateVisit = (change: Partial<AiSetUpVisit>) => updateAiSetUpVisit(profile.userId, change);
  const keepVisit = () => updateVisit(visit ?? {});
  const isLater = facts.setUpDone && visit?.finishing !== true;
  const [typed, setTyped] = useState(NO_LEFT_OUT_VALUES);
  const exit = useLeaveSetUp(isLater, leftOutProfileUpdate(typed, ukRules));

  const [lastRead, setLastRead] = useState(progress);
  if (progress !== null && progress !== lastRead) {
    setLastRead(progress);
  }
  const now = progress ?? lastRead ?? NOTHING_READ;
  const hasFailed = progress === null;
  const open = openAiSetUpImport(now.imports);

  const [saved, setSaved] = useState<ImportBatch | null>(null);
  const [unclearId, setUnclearId] = useState<string | null>(null);
  const hasLandedLater =
    isLater &&
    now.imports.some(({ batchId, status }) => batchId === unclearId && status === "committed");
  useEffect(() => {
    if (hasLandedLater) {
      void goHome(navigate);
    }
  }, [hasLandedLater, navigate]);
  const [checkable, setCheckable] = useState(() =>
    open && !open.stillArriving ? open.batchId : null,
  );
  const [firstShown, setFirstShown] = useState<AiSetUpScreen | null>(null);
  const [hasMoved, setHasMoved] = useState(false);

  const picked = aiSetUpApp(visit?.app);
  const furthest = aiSetUpScreen(
    { ...now, agreed: visit?.agreed === true, setUpDone: isLater },
    asked,
  );
  const screen = ((): AiSetUpScreen => {
    if (saved) {
      return "finish";
    }
    if (furthest === "app" && asked === "before" && picked) {
      return "before";
    }
    return furthest === "check" && open?.batchId !== checkable ? "arriving" : furthest;
  })();

  const approval = useOpenApproval(now.apps, screen === "connect" || screen === "send");
  const isWaitingForPlus = screen === "before" && visit?.agreed === true && !now.plus;
  const isWaiting =
    isWaitingForPlus ||
    screen === "connect" ||
    screen === "send" ||
    (screen === "arriving" && open?.stillArriving === true);
  const check = () => {
    if (revalidator.state === "idle") {
      void revalidator.revalidate();
    }
  };
  useArrivalCheck(isWaiting, check);

  const isRead = visit !== null || furthest !== "app";
  if (isRead && firstShown === null) {
    setFirstShown(screen);
  } else if (firstShown !== null && firstShown !== screen && !hasMoved) {
    setHasMoved(true);
  }

  const lastProblem = { hasFailed, onTryAgain: check };
  const frame: AiSetUpScreenProps = {
    exit,
    focusTitle: hasMoved,
    progress: aiSetUpStep(screen, isLater),
  };

  if (hasFailed && lastRead === null) {
    return (
      <AiSetUpFrame exit={exit} title={AI_SET_UP.app.title}>
        <WaitingLine {...lastProblem} text="" />
      </AiSetUpFrame>
    );
  }
  if (!isRead || hasLandedLater) {
    return <AiSetUpWait exit={exit} />;
  }

  const connected = now.apps.find((app) => app.status === "approved");
  const other = aiSetUpApp("other");
  const app = picked ?? other;
  const name = picked?.short ?? connected?.clientName ?? other?.short ?? "";
  const goTo = (step: AiSetUpScreen) => () => void navigate(at(step));
  const goOn = () => void navigate(AI_SET_UP_ROUTE);
  const approve = approval.app ? (
    <ApproveApp
      {...approval}
      app={approval.app}
      dataSets={now.dataSets}
      key={approval.app.id}
      onAnswered={goOn}
      onSignInAgain={keepVisit}
      sharesDetails={now.sharesDetails}
    />
  ) : null;

  switch (screen) {
    case "app":
      return (
        <ChooseAiApp
          {...frame}
          offersQuestions={!isLater}
          onBack={isLater ? undefined : () => void navigate(START_ROUTE)}
          onPick={(app) => {
            updateVisit({ app });
            void navigate(at("before"));
          }}
          picked={picked?.id ?? null}
        />
      );
    case "before":
      return app ? (
        <BeforeYouStart
          {...frame}
          app={app}
          hasPlus={now.plus}
          isBuying={billing.pending}
          offersQuestions={!isLater}
          onBack={goTo("app")}
          onBuy={(plan) => {
            updateVisit({ agreed: true });
            billing.start("checkout", plan);
          }}
          onNext={() => {
            updateVisit({ agreed: true });
            goOn();
          }}
          outcome={billing.outcome}
        />
      ) : null;
    case "data": {
      const areasOpen = offeredAiDataSets((area) => isFeatureOn(features, area));
      return (
        <FileContents
          {...frame}
          app={name}
          offered={AI_DATA_SETS.filter(
            (set) => areasOpen.includes(set) || now.dataSets.includes(set),
          )}
          onBack={goTo("before")}
          onSaved={goOn}
          onSignInAgain={keepVisit}
          saved={now.dataSets}
        />
      );
    }
    case "connect":
      return app ? (
        <AddFlump
          {...frame}
          address={address}
          app={app}
          isOnPhone={isOnPhone}
          name={name}
          next={connected ? <NextAction onNext={goOn} /> : undefined}
          onBack={goTo("data")}
          waiting={
            approve ??
            (connected ? null : (
              <WaitingLine
                {...lastProblem}
                failedText={AI_SET_UP.connect.checkFailed}
                text={AI_SET_UP.connect.waiting(name)}
              />
            ))
          }
        />
      ) : null;
    case "send":
      return (
        <SendFile
          {...frame}
          app={picked}
          name={name}
          onBack={goTo("connect")}
          waiting={
            <>
              {approve}
              <WaitingLine {...lastProblem} text={AI_SET_UP.send.waiting} />
            </>
          }
        />
      );
    case "arriving":
      return open ? (
        <FiguresArriving
          {...frame}
          app={picked}
          counts={arrivingCounts(open)}
          isReady={!open.stillArriving}
          name={name}
          onCheck={() => setCheckable(open.batchId)}
          waiting={
            open.stillArriving ? (
              <WaitingLine {...lastProblem} text={AI_SET_UP.arriving.waiting} />
            ) : null
          }
        />
      ) : null;
    case "check":
      return now.review ? (
        <CheckFigures
          frame={frame}
          key={now.review.batch.batchId}
          onCommitting={(finishing) => {
            if (!isLater) {
              updateVisit({ finishing });
            }
          }}
          onUnclear={async (batchId) => {
            setUnclearId(batchId);
            await revalidator.revalidate();
          }}
          onDiscarded={() => {
            updateVisit({ agreed: true });
            goOn();
          }}
          onSaved={(batch) => {
            if (isLater) {
              void goHome(navigate);
            } else {
              setSaved(batch);
            }
          }}
          review={now.review}
        />
      ) : (
        <AiSetUpFrame {...frame} title={AI_SET_UP.check.title}>
          <WaitingLine hasFailed onTryAgain={check} text="" />
        </AiSetUpFrame>
      );
    case "finish": {
      const batch = saved ?? now.imports.find(({ status }) => status === "committed");
      const isKnown =
        hasFailed ||
        now.imports.some((one) => one.batchId === batch?.batchId && one.status === "committed");
      return batch && isKnown ? (
        <Finish
          batch={batch}
          leftOut={facts.leftOut}
          onType={setTyped}
          typed={typed}
          ukRules={ukRules}
          {...frame}
        />
      ) : (
        <AiSetUpWait exit={exit} />
      );
    }
  }
};

const isRefused = (error: unknown) =>
  error instanceof BackendError &&
  error.status !== undefined &&
  error.status < 500 &&
  (error.status !== 409 || error.code === "import_conflict" || arrivalRefusal(error) !== null);

interface CheckFiguresProps {
  frame: AiSetUpScreenProps;
  review: ImportReviewData;
  onCommitting: (isUnderWay: boolean) => void;
  onUnclear: (batchId: string) => Promise<void>;
  onSaved: (batch: ImportBatch) => void;
  onDiscarded: () => void;
}

const CheckFigures: FC<CheckFiguresProps> = ({
  frame,
  review,
  onCommitting,
  onUnclear,
  onSaved,
  onDiscarded,
}) => {
  const actions = useImportActions(review.batch.batchId);
  if (!review.initialPreview) {
    return null;
  }
  return (
    <AiSetUpFrame {...frame}>
      <OpenImportReview
        actions={{
          ...actions,
          commit: async (...choices) => {
            onCommitting(true);
            try {
              return await actions.commit(...choices);
            } catch (error) {
              if (isRefused(error)) {
                onCommitting(false);
              } else {
                await onUnclear(review.batch.batchId);
              }
              throw error;
            }
          },
        }}
        batch={review.batch}
        existingAccounts={review.existingAccounts}
        heading={AI_SET_UP.check}
        initialPreview={review.initialPreview}
        onDiscarded={onDiscarded}
        onSaved={onSaved}
      />
    </AiSetUpFrame>
  );
};

type FinishProps = Omit<LeftOutStepProps, "isSaving" | "error" | "onFinish">;

const Finish: FC<FinishProps> = (props) => {
  const { finish, isSaving, error } = useAiSetUpFinish();
  const [leftOut] = useState(props.leftOut);
  return (
    <LeftOutStep {...props} error={error} isSaving={isSaving} leftOut={leftOut} onFinish={finish} />
  );
};
