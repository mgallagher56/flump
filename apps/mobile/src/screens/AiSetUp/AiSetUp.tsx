import {
  aiSetUpScreen,
  aiSetUpStep,
  AI_DATA_SETS,
  offeredAiDataSets,
  openAiSetUpImport,
} from "@flump/api-contract";
import type { AiSetUpScreen } from "@flump/api-contract";
import { AI_SET_UP, aiSetUpApp } from "@flump/copy/aiSetUp";
import { ONBOARDING_APP, SAVE_ERRORS } from "@flump/copy/onboarding";
import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { Linking } from "react-native";
import type { Edge } from "react-native-safe-area-context";
import { ErrorState } from "../../components/ErrorState/ErrorState";
import { InlineAlert } from "../../components/InlineAlert/InlineAlert";
import { PageWash } from "../../components/PageWash/PageWash";
import { Screen } from "../../components/Screen/Screen";
import { Skeleton } from "../../components/Skeleton/Skeleton";
import { Toast } from "../../components/Toast/Toast";
import type { ToastTone } from "../../components/Toast/Toast";
import { SAVED_FIGURES } from "../../copy/offline";
import { useEntitlements } from "../../data/entitlements";
import { isFeatureOn } from "../../data/features";
import type { RolloutFeatures } from "../../data/features";
import { useImportsQuery } from "../../data/imports";
import { useOnboardingWrites } from "../../data/onboarding";
import { classifyApiError } from "../../data/problems";
import { useDelayedLoading } from "../../data/useDelayedLoading";
import { createDeviceClipboard } from "../../device/clipboard";
import type { ClipboardWriter } from "../../device/clipboard";
import { useHardwareBack } from "../../device/useHardwareBack";
import { useAiDataAccess } from "../../features/ai-connections/useAiDataAccess";
import { useMcpConnections } from "../../features/ai-connections/useMcpConnections";
import { setUpImports } from "../../features/ai-set-up/setUpImports";
import type { DoneImports } from "../../features/ai-set-up/setUpImports";
import { useAiSetUpVisit } from "../../features/ai-set-up/useAiSetUpVisit";
import { useLeftOut } from "../../features/ai-set-up/useLeftOut";
import { useSettled } from "../../features/ai-set-up/useSettled";
import { useShownOnline } from "../../features/offline/useShownOnline";
import { useScreenFocused } from "../../navigation/screenFocus";
import { ImportReview } from "../ImportReview/ImportReview";
import { ReviewInSetUpContext } from "../ImportReview/ReviewParts";
import type { ReviewInSetUp } from "../ImportReview/ReviewParts";
import { Offline } from "../Offline/Offline";
import { TermsRequired } from "../TermsRequired/TermsRequired";
import { FinishStep } from "./FinishStep";
import { SetUpBar } from "./SetUpBar";
import { AppStep, ArrivingStep, BeforeStep, ConnectStep, DataStep, SendStep } from "./SetUpSteps";
import { StepFrame } from "./StepFrame";
import type { StepPage } from "./StepFrame";

const STEP_LABELS = [
  AI_SET_UP.data.title,
  AI_SET_UP.arriving.title,
  AI_SET_UP.check.title,
  AI_SET_UP.finish.title,
];

export interface AiSetUpProps {
  setUpDone: boolean;
  profile: unknown;
  features: RolloutFeatures;
  address: string;
  offline: boolean;
  marketingOrigin: string;
  edges?: ReadonlyArray<Edge>;
  moved?: boolean;
  clipboard?: ClipboardWriter;
  onStart?: () => void;
  onQuestions?: () => void;
  onFinished: () => void;
  onLeave: () => void;
  onRetry: () => void;
  onSignOut: () => void;
  onOpenImports: () => void;
  onOpenHistory: () => void;
}

export function AiSetUp({
  setUpDone,
  profile,
  features,
  address,
  offline,
  marketingOrigin,
  edges,
  moved: movedHere = false,
  clipboard,
  onStart,
  onQuestions,
  onFinished,
  onLeave,
  onRetry,
  onSignOut,
  onOpenImports,
  onOpenHistory,
}: AiSetUpProps) {
  const online = !offline;
  const shownOnline = useShownOnline(offline);
  const { visit, change } = useAiSetUpVisit();
  const [done, setDone] = useState<DoneImports>({});
  const importsRead = useImportsQuery({ enabled: online });
  const plan = useEntitlements({ enabled: online });
  const plus = plan.data?.plus === true;
  const connecting = visit.agreed && plus;
  const access = useAiDataAccess({ online: online && connecting });
  const connections = useMcpConnections({ online: online && connecting });
  const leftOut = useLeftOut(profile);
  const writes = useOnboardingWrites();
  const inFront = useScreenFocused();
  const writer = useMemo(() => clipboard ?? createDeviceClipboard(), [clipboard]);
  const [toast, setToast] = useState<{ message: string; tone: ToastTone; id: number } | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [saving, setSaving] = useState(false);
  const [exitError, setExitError] = useState<string | null>(null);
  const [review, setReview] = useState<{ id: string; on: "arriving" | "check" } | null>(null);
  const [seen, setSeen] = useState<AiSetUpScreen | null>(null);
  const [moved, setMoved] = useState(movedHere);
  const settled = useSettled();

  const imports = setUpImports(importsRead.data, done);
  const open =
    imports.find((batch) => batch.batchId === review?.id && batch.status === "staged") ??
    openAiSetUpImport(imports);
  const shown = open?.batchId === review?.id ? review?.on : null;
  const openOn = shown ?? (open?.stillArriving || seen !== null ? "arriving" : "check");
  if (open && !shown) {
    setReview({ id: open.batchId, on: openOn });
  }
  const apps = connections.apps ?? [];
  const picked = aiSetUpApp(visit.app);
  const reached = aiSetUpScreen(
    {
      agreed: visit.agreed,
      plus,
      dataSets: access.access?.dataSets ?? [],
      apps,
      imports,
      setUpDone,
    },
    visit.asked,
  );
  const screen: AiSetUpScreen = open
    ? openOn
    : reached === "app" && visit.asked === "before" && picked
      ? "before"
      : reached === "before" && !picked
        ? "app"
        : reached;

  const early = open === null && reached !== "finish";
  const failedError =
    importsRead.data === undefined && importsRead.error
      ? importsRead.error
      : early && plan.data === undefined && plan.error
        ? plan.error
        : null;
  const setUpFailed =
    early &&
    connecting &&
    ((access.access === null && access.status === "failed") || connections.loadFailed);
  const reading =
    importsRead.data === undefined ||
    (early &&
      (plan.data === undefined ||
        (connecting && (access.access === null || connections.apps === null))));
  const skeleton = useDelayedLoading(reading && !failedError && !setUpFailed && online);
  const ready = !reading && !failedError && !setUpFailed && !skeleton;
  if (ready && screen !== seen) {
    setSeen(screen);
    setExitError(null);
    setToast(null);
    if (seen !== null) {
      setMoved(true);
    }
  }

  const exit = async () => {
    if (setUpDone) {
      onLeave();
      return;
    }
    if (offline || leaving || saving) {
      return;
    }
    setLeaving(true);
    setExitError(null);
    if ((await writes.saveDraft(screen === "finish" ? leftOut.draft() : {})) === "saved") {
      onLeave();
      return;
    }
    setLeaving(false);
    setExitError(SAVE_ERRORS.saveAndExit);
  };

  const back: Readonly<Record<AiSetUpScreen, (() => void) | null>> = {
    app: onStart ?? onLeave,
    before: () => change({ asked: visit.agreed ? "app" : null }),
    data: () => change({ asked: picked ? "before" : "app" }),
    connect: () => change({ asked: "data" }),
    send: () => change({ asked: "connect" }),
    arriving: null,
    check: null,
    finish: null,
  };
  const stepBack = back[screen];
  const hardwareBack = () => (stepBack ? stepBack() : void exit());
  useHardwareBack(inFront && ready ? hardwareBack : null);

  const retry = () => {
    if (importsRead.error) {
      void importsRead.refetch();
    }
    if (plan.error) {
      void plan.refetch();
    }
    if (access.status === "failed") {
      access.reload();
    }
    if (connections.loadFailed) {
      void connections.refresh();
    }
  };

  const step = ready ? aiSetUpStep(screen, setUpDone) : null;
  const goBack = stepBack && ready ? () => (settled() ? stepBack() : undefined) : undefined;
  const bar: ReactNode = (
    <SetUpBar
      labels={step ? STEP_LABELS.slice(0, step.of) : []}
      current={step?.step}
      onBack={goBack}
      leaveLabel={setUpDone ? AI_SET_UP.close : AI_SET_UP.saveAndExit}
      leaving={leaving}
      disabled={!setUpDone && offline}
      busy={saving}
      onExit={() => void exit()}
    />
  );

  if (offline && !shownOnline) {
    return <Offline onRetry={onRetry} onSignOut={onSignOut} />;
  }
  if (failedError && classifyApiError(failedError) === "termsNotAccepted") {
    return (
      <TermsRequired
        marketingOrigin={marketingOrigin}
        onRetry={retry}
        onSignOut={onSignOut}
        edges={edges}
      />
    );
  }
  if (!ready) {
    return (
      <Screen edges={edges} backdrop={<PageWash tint="surface.tint.teal" />} header={bar}>
        {offline ? (
          <InlineAlert message={SAVED_FIGURES.changes} tone="info" testID="ai-set-up-offline" />
        ) : null}
        {failedError || setUpFailed ? (
          <ErrorState
            heading={ONBOARDING_APP.loadErrorHeading}
            body={AI_SET_UP.loadFailed}
            retryLabel={AI_SET_UP.tryAgain}
            testID="ai-set-up-error"
            retryTestID="ai-set-up-retry"
            onRetry={retry}
          />
        ) : skeleton ? (
          <Skeleton label={ONBOARDING_APP.loading} testID="ai-set-up-loading" />
        ) : null}
      </Screen>
    );
  }

  const page: StepPage = {
    bar,
    edges,
    offline,
    moved,
    alert: exitError,
    toast: toast ? (
      <Toast
        key={toast.id}
        message={toast.message}
        tone={toast.tone}
        testID="ai-set-up-toast"
        onGone={() => setToast(null)}
      />
    ) : null,
  };
  const phone = {
    copy: async (text: string, words: string) => {
      const copied = await writer.copy(text);
      setToast((now) => ({
        message: copied ? words : AI_SET_UP.connect.copyFailed,
        tone: copied ? "done" : "notice",
        id: (now?.id ?? 0) + 1,
      }));
      return copied;
    },
    openUrl: (url: string) => void Linking.openURL(url).catch(() => undefined),
  };
  const appName =
    picked?.short ??
    apps.find((app) => app.status === "approved")?.clientName ??
    aiSetUpApp("other")?.short ??
    "";
  const offered = offeredAiDataSets((key) => isFeatureOn(features, key));
  const goOn = () => change({ agreed: true, asked: null });
  const importCheck = {
    failed: importsRead.error !== null,
    check: async () => {
      await importsRead.refetch();
    },
  };
  const shared = { page, onBack: goBack ?? onLeave };

  switch (screen) {
    case "app":
      return (
        <AppStep
          {...shared}
          picked={picked?.id ?? null}
          onNext={(app) => (settled() ? change({ app, asked: "before" }) : undefined)}
          onQuestions={onQuestions}
        />
      );
    case "before":
      return picked ? (
        <BeforeStep
          {...shared}
          app={picked}
          plus={plus}
          marketingOrigin={marketingOrigin}
          payment={visit.payment}
          onPaid={(payment) => change({ agreed: true, asked: null, payment })}
          onNotPaid={() => change({ payment: null })}
          onNext={() => (settled() ? goOn() : undefined)}
          onQuestions={onQuestions}
        />
      ) : null;
    case "data":
      return (
        <DataStep
          {...shared}
          appName={appName}
          offered={offered}
          access={access}
          onSaved={() => change({ asked: null })}
        />
      );
    case "connect":
      return (
        <ConnectStep
          {...shared}
          picked={picked}
          appName={appName}
          address={address}
          phone={phone}
          sharedSets={AI_DATA_SETS.filter((set) => access.access?.dataSets.includes(set))}
          sharesDetails={access.access?.showPersonalDetails ?? false}
          connections={connections}
          onNext={() => change({ asked: null })}
        />
      );
    case "send":
      return (
        <SendStep
          {...shared}
          picked={picked}
          appName={appName}
          phone={phone}
          imports={importCheck}
        />
      );
    case "arriving":
      return open ? (
        <ArrivingStep
          page={page}
          picked={picked}
          appName={appName}
          phone={phone}
          batch={open}
          imports={importCheck}
          onCheck={() => setReview({ id: open.batchId, on: "check" })}
        />
      ) : null;
    case "check":
      return open && offline ? (
        <StepFrame
          page={page}
          title={AI_SET_UP.check.title}
          description={AI_SET_UP.check.description}
          testID="ai-set-up-check"
        >
          {null}
        </StepFrame>
      ) : open ? (
        <CheckStep page={page}>
          <ImportReview
            id={open.batchId}
            offline={offline}
            onRetry={onRetry}
            onSignOut={onSignOut}
            onOpenList={onOpenImports}
            onOpenHistory={onOpenHistory}
            onOpenNext={(id) => setReview({ id, on: "check" })}
            onSaved={() => {
              if (setUpDone) {
                onFinished();
              } else {
                setDone((now) => ({ ...now, [open.batchId]: "committed" }));
              }
            }}
            onDiscarded={() => {
              setDone((now) => ({ ...now, [open.batchId]: "expired" }));
              goOn();
            }}
          />
        </CheckStep>
      ) : null;
    case "finish":
      return (
        <FinishStep
          page={page}
          profile={profile}
          imports={imports}
          leftOut={leftOut}
          budgetOpen={isFeatureOn(features, "budget")}
          busy={leaving}
          onSaving={setSaving}
          onFinished={onFinished}
        />
      );
  }
}

function CheckStep({ page, children }: { page: StepPage; children: ReactNode }) {
  const setUp = useMemo<ReviewInSetUp>(
    () => ({
      header: (
        <>
          {page.bar}
          {page.alert ? <InlineAlert message={page.alert} testID="ai-set-up-alert" /> : null}
        </>
      ),
      backdrop: <PageWash tint="surface.tint.teal" />,
      edges: page.edges,
      ...AI_SET_UP.check,
    }),
    [page.bar, page.alert, page.edges],
  );
  return <ReviewInSetUpContext.Provider value={setUp}>{children}</ReviewInSetUpContext.Provider>;
}
