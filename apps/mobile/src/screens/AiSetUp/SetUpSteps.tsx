import { AI_DATA_SET_NAME, arrivingCounts } from "@flump/api-contract";
import type { AiDataSet } from "@flump/api-contract";
import { AI_SET_UP, aiSetUpMessage, aiSetUpSteps } from "@flump/copy/aiSetUp";
import type { AiSetUpApp, AiSetUpAppId } from "@flump/copy/aiSetUp";
import { RECENT_LOGIN } from "@flump/copy/conflict";
import { CONNECTED_APPS } from "@flump/copy/connectAi";
import { useEffect, useMemo, useState } from "react";
import { AccessibilityInfo } from "react-native";
import { AiAppList } from "../../components/AiAppList/AiAppList";
import { AiConnectSteps } from "../../components/AiConnectSteps/AiConnectSteps";
import { AiDataTiles } from "../../components/AiDataTiles/AiDataTiles";
import { AiMessageCard } from "../../components/AiMessageCard/AiMessageCard";
import { AiRoutePicture } from "../../components/AiRoutePicture/AiRoutePicture";
import { ApproveAppSheet } from "../../components/ApproveAppSheet/ApproveAppSheet";
import { ArrivingPicture } from "../../components/ArrivingPicture/ArrivingPicture";
import { Button } from "../../components/Button/Button";
import { HintRow } from "../../components/HintRow/HintRow";
import { InlineAlert } from "../../components/InlineAlert/InlineAlert";
import { TickedPoints } from "../../components/IntroPoints/IntroPoints";
import { PlusPlans } from "../../components/PlusPlans/PlusPlans";
import { SharingFailureNote } from "../../components/SharingFailureNote/SharingFailureNote";
import { Text } from "../../components/Text/Text";
import { WaitingLine } from "../../components/WaitingLine/WaitingLine";
import type { UseAiDataAccessResult } from "../../features/ai-connections/useAiDataAccess";
import type { UseMcpConnectionsResult } from "../../features/ai-connections/useMcpConnections";
import type { SetUpImport } from "../../features/ai-set-up/setUpImports";
import type { PlusPayment } from "../../features/ai-set-up/useAiSetUpVisit";
import { useCheckWhileInFront } from "../../features/ai-set-up/useCheckWhileInFront";
import { usePlusStep } from "../../features/ai-set-up/usePlusStep";
import { usePlusPurchase } from "../../features/plus/usePlusPurchase";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { createStyles } from "./AiSetUp.styles";
import { StepFrame } from "./StepFrame";
import type { StepPage } from "./StepFrame";

interface StepProps {
  page: StepPage;
  onBack: () => void;
}

function useStyles() {
  const theme = useTheme();
  return useMemo(() => createStyles(theme), [theme]);
}

function BackButton({ onPress, disabled }: { onPress: () => void; disabled?: boolean }) {
  return (
    <Button
      label={AI_SET_UP.back}
      variant="outline"
      disabled={disabled}
      testID="ai-set-up-back"
      onPress={onPress}
    />
  );
}

export function AppStep({
  page,
  onBack,
  picked,
  onNext,
  onQuestions,
}: StepProps & {
  picked: AiSetUpAppId | null;
  onNext: (app: AiSetUpAppId) => void;
  onQuestions?: () => void;
}) {
  const styles = useStyles();
  const [app, setApp] = useState(picked);
  const words = AI_SET_UP.app;
  return (
    <StepFrame
      page={page}
      title={words.title}
      description={words.description}
      wash="surface.tint.sky"
      actions={
        <>
          <BackButton onPress={onBack} />
          <Button
            label={AI_SET_UP.next}
            accessibilityHint={app ? undefined : words.pickOne}
            disabled={app === null || page.offline}
            style={styles.next}
            testID="ai-set-up-next"
            onPress={() => (app ? onNext(app) : undefined)}
          />
        </>
      }
      testID="ai-set-up-app"
    >
      <AiAppList value={app} onChange={setApp} />
      {onQuestions ? (
        <HintRow
          title={words.none}
          line={words.noneLine}
          tint="teal"
          testID="ai-set-up-none"
          onPress={onQuestions}
        />
      ) : null}
    </StepFrame>
  );
}

export function BeforeStep({
  page,
  onBack,
  app,
  plus,
  marketingOrigin,
  payment,
  onPaid,
  onNotPaid,
  onNext,
  onQuestions,
}: StepProps & {
  app: AiSetUpApp;
  plus: boolean;
  marketingOrigin: string;
  payment: PlusPayment | null;
  onPaid: (payment: PlusPayment) => void;
  onNotPaid: () => void;
  onNext: () => void;
  onQuestions?: () => void;
}) {
  const styles = useStyles();
  const store = usePlusPurchase();
  const step = usePlusStep(store, {
    offline: page.offline,
    payment,
    onPaid,
    onNotPaid,
  });
  const words = AI_SET_UP.before;
  const checkPlus = async () => {
    await store.refreshEntitlements();
  };
  useCheckWhileInFront(checkPlus, payment !== null && !plus && !page.offline);
  return (
    <StepFrame
      page={page}
      title={words.title}
      wash="surface.tint.sky"
      actions={
        <>
          <BackButton onPress={onBack} disabled={step.action.pending} />
          {plus ? (
            <Button
              label={AI_SET_UP.next}
              disabled={page.offline}
              style={styles.next}
              testID="ai-set-up-next"
              onPress={onNext}
            />
          ) : (
            <Button {...step.action} style={styles.next} testID="ai-set-up-next" />
          )}
        </>
      }
      testID="ai-set-up-before"
    >
      <AiRoutePicture app={app.short} />
      <TickedPoints quiet points={[app.maker, ...words.points(app.short)]} />
      <PlusPlans {...step.plans} hasPlus={plus} marketingOrigin={marketingOrigin} />
      {onQuestions && !plus ? (
        <HintRow
          title={words.ratherNot}
          line={AI_SET_UP.app.noneLine}
          tint="teal"
          testID="ai-set-up-none"
          onPress={onQuestions}
        />
      ) : null}
    </StepFrame>
  );
}

export function DataStep({
  page,
  onBack,
  appName,
  offered,
  access,
  onSaved,
}: StepProps & {
  appName: string;
  offered: ReadonlyArray<AiDataSet>;
  access: UseAiDataAccessResult;
  onSaved: () => void;
}) {
  const styles = useStyles();
  const saved = access.access;
  const [picked, setPicked] = useState<ReadonlyArray<AiDataSet>>(
    () => saved?.dataSets.filter((set) => offered.includes(set)) ?? [],
  );
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<"save" | "signIn" | null>(null);
  const words = AI_SET_UP.data;
  const save = async () => {
    setSaving(true);
    setFailure(null);
    try {
      await access.save({
        dataSets: [...picked, ...(saved?.dataSets.filter((set) => !offered.includes(set)) ?? [])],
        showPersonalDetails: saved?.showPersonalDetails ?? false,
      });
      onSaved();
    } catch (error) {
      setFailure(error instanceof Error && error.message === RECENT_LOGIN ? "signIn" : "save");
      setSaving(false);
    }
  };
  return (
    <StepFrame
      page={page}
      title={words.title}
      description={words.description(appName)}
      notice={
        <>
          <Text textStyle="body.sm" color="secondary" accessibilityLiveRegion="polite">
            {picked.length === 0 ? `${words.note} ${words.pickOne}` : words.note}
          </Text>
          {failure === "signIn" ? (
            <SharingFailureNote failure="signInAgain" testID="ai-set-up-data-error" />
          ) : failure ? (
            <InlineAlert message={words.failed} testID="ai-set-up-data-error" />
          ) : null}
        </>
      }
      actions={
        <>
          <BackButton onPress={onBack} disabled={saving} />
          <Button
            label={AI_SET_UP.next}
            accessibilityHint={picked.length === 0 ? words.pickOne : undefined}
            pending={saving}
            disabled={picked.length === 0 || page.offline}
            style={styles.next}
            testID="ai-set-up-next"
            onPress={() => void save()}
          />
        </>
      }
      testID="ai-set-up-data"
    >
      <AiDataTiles
        label={words.legend}
        offered={offered}
        picked={picked}
        disabled={saving}
        onChange={setPicked}
      />
    </StepFrame>
  );
}

export interface PhoneActions {
  copy: (text: string, done: string) => Promise<boolean>;
  openUrl: (url: string) => void;
}

export function ConnectStep({
  page,
  onBack,
  picked,
  appName,
  address,
  phone,
  sharedSets,
  sharesDetails,
  connections,
  onNext,
}: StepProps & {
  picked: AiSetUpApp | null;
  appName: string;
  address: string;
  phone: PhoneActions;
  sharedSets: ReadonlyArray<AiDataSet>;
  sharesDetails: boolean;
  connections: UseMcpConnectionsResult;
  onNext: () => void;
}) {
  const styles = useStyles();
  const words = AI_SET_UP.connect;
  const [checkFailed, setCheckFailed] = useState(false);
  const [sheet, setSheet] = useState<{ id: string; open: boolean } | null>(null);
  const [busy, setBusy] = useState<"approve" | "refuse" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const pending = connections.apps?.filter((app) => app.status === "pending") ?? [];
  const [newest] = pending;
  if (sheet === null && newest) {
    setSheet({ id: newest.id, open: true });
  }
  const shownAt = pending.findIndex((app) => app.id === sheet?.id);
  const held = pending[shownAt];
  const visible = sheet?.open ?? false;
  const look = () => {
    const app = (visible ? held : null) ?? pending[(shownAt + 1) % pending.length];
    if (app) {
      setError(null);
      setSheet({ id: app.id, open: true });
    }
  };
  const close = () => {
    setError(null);
    setSheet((now) => now && { ...now, open: false });
  };
  const check = async () => setCheckFailed(!(await connections.refresh()));
  useCheckWhileInFront(check, !page.offline && pending.length === 0);

  const decide = async (kind: "approve" | "refuse", id: string) => {
    setBusy(kind);
    setError(null);
    const done = await (kind === "approve" ? connections.approve(id) : connections.disconnect(id));
    setBusy(null);
    if (!done) {
      setError(kind === "approve" ? AI_SET_UP.approve.failed : AI_SET_UP.approve.refuseFailed);
    } else if (kind === "approve") {
      onNext();
    } else {
      close();
    }
  };
  const open = picked?.url;
  const connected = connections.apps?.some((app) => app.status === "approved") ?? false;
  return (
    <>
      <StepFrame
        page={page}
        title={words.title(appName)}
        description={words.description(appName)}
        wash="surface.tint.sky"
        actions={
          <>
            <BackButton onPress={onBack} />
            {newest ? (
              <Button
                label={AI_SET_UP.approve.look}
                style={styles.next}
                testID="ai-set-up-next"
                onPress={look}
              />
            ) : connected ? (
              <Button
                label={AI_SET_UP.next}
                style={styles.next}
                testID="ai-set-up-next"
                onPress={onNext}
              />
            ) : open ? (
              <Button
                label={picked.id === "claude" ? words.openClaude : words.open(picked.short)}
                accessibilityRole="link"
                style={styles.next}
                testID="ai-set-up-next"
                onPress={() => phone.openUrl(open)}
              />
            ) : (
              <Button
                label={words.copyAddress}
                style={styles.next}
                testID="ai-set-up-next"
                onPress={() => void phone.copy(address, words.copied)}
              />
            )}
          </>
        }
        testID="ai-set-up-connect"
      >
        <AiConnectSteps
          steps={aiSetUpSteps(picked?.id ?? "other", address, true)}
          onCopy={(text, done) => void phone.copy(text, done)}
        />
        <HintRow
          title={words.computerTitle}
          line={words.computerLine}
          tint="sky"
          tile={{ name: "laptop", tone: "sky" }}
        />
        {newest || connected ? null : checkFailed && !page.offline ? (
          <>
            <InlineAlert message={words.checkFailed} testID="ai-set-up-check-failed" />
            <Button
              label={AI_SET_UP.tryAgain}
              variant="outline"
              testID="ai-set-up-check-again"
              onPress={() => void check()}
            />
          </>
        ) : (
          <WaitingLine testID="ai-set-up-waiting">{words.waiting(appName)}</WaitingLine>
        )}
      </StepFrame>
      {held ? (
        <ApproveAppSheet
          visible={visible}
          app={held.clientName ?? CONNECTED_APPS.unnamed}
          signedInAt={held.createdAt}
          several={pending.length > 1}
          approvedBefore={
            connections.apps?.some(
              (app) => app.status === "approved" && app.clientId === held.clientId,
            ) ?? false
          }
          sharedNames={sharedSets.map((set) => AI_DATA_SET_NAME[set])}
          sharesDetails={sharesDetails}
          busy={busy}
          disabled={page.offline}
          error={error && connections.error === RECENT_LOGIN ? RECENT_LOGIN : error}
          onApprove={() => void decide("approve", held.id)}
          onRefuse={() => void decide("refuse", held.id)}
          onClose={close}
        />
      ) : null}
    </>
  );
}

interface ImportCheck {
  failed: boolean;
  check: () => Promise<void>;
}

function ImportCheckLine({ failed, check, waiting }: ImportCheck & { waiting: string }) {
  return failed ? (
    <>
      <InlineAlert message={AI_SET_UP.loadFailed} testID="ai-set-up-check-failed" />
      <Button
        label={AI_SET_UP.tryAgain}
        variant="outline"
        testID="ai-set-up-check-again"
        onPress={() => void check()}
      />
    </>
  ) : (
    <WaitingLine testID="ai-set-up-waiting">{waiting}</WaitingLine>
  );
}

export function SendStep({
  page,
  onBack,
  picked,
  appName,
  phone,
  imports,
}: StepProps & {
  picked: AiSetUpApp | null;
  appName: string;
  phone: PhoneActions;
  imports: ImportCheck;
}) {
  const styles = useStyles();
  const words = AI_SET_UP.send;
  useCheckWhileInFront(imports.check, !page.offline);
  const url = picked?.url;
  return (
    <StepFrame
      page={page}
      title={words.title(appName)}
      description={words.description(appName)}
      actions={
        <>
          <BackButton onPress={onBack} />
          <Button
            label={url ? words.copyAndOpen(appName) : words.copy}
            style={styles.next}
            testID="ai-set-up-next"
            onPress={() =>
              void phone.copy(aiSetUpMessage(), words.copied).then((copied) => {
                if (copied && url) {
                  phone.openUrl(url);
                }
              })
            }
          />
        </>
      }
      testID="ai-set-up-send"
    >
      <AiMessageCard />
      <TickedPoints quiet points={words.ticks} />
      <ImportCheckLine
        {...imports}
        failed={imports.failed && !page.offline}
        waiting={words.waiting}
      />
    </StepFrame>
  );
}

export function ArrivingStep({
  page,
  picked,
  appName,
  phone,
  batch,
  imports,
  onCheck,
}: {
  page: StepPage;
  picked: AiSetUpApp | null;
  appName: string;
  phone: PhoneActions;
  batch: SetUpImport;
  imports: ImportCheck;
  onCheck: () => void;
}) {
  const styles = useStyles();
  const words = AI_SET_UP.arriving;
  const arriving = batch.stillArriving;
  const [wasArriving] = useState(arriving);
  const ready = wasArriving && !arriving;
  useEffect(() => {
    if (ready) {
      AccessibilityInfo.announceForAccessibility(
        `${AI_SET_UP.check.title}. ${AI_SET_UP.check.description}`,
      );
    }
  }, [ready]);
  useCheckWhileInFront(imports.check, arriving && !page.offline);
  const url = picked?.url;
  return (
    <StepFrame
      page={page}
      title={arriving ? words.title : AI_SET_UP.check.title}
      description={arriving ? words.line(appName) : AI_SET_UP.check.description}
      headingLast
      actions={
        <>
          {url ? (
            <Button
              label={AI_SET_UP.connect.open(picked.short)}
              variant="outline"
              accessibilityRole="link"
              testID="ai-set-up-open-app"
              onPress={() => phone.openUrl(url)}
            />
          ) : null}
          <Button
            label={words.check}
            disabled={arriving || page.offline}
            style={styles.next}
            testID="ai-set-up-next"
            onPress={onCheck}
          />
        </>
      }
      notice={
        arriving ? (
          <ImportCheckLine
            {...imports}
            failed={imports.failed && !page.offline}
            waiting={words.waiting}
          />
        ) : null
      }
      testID="ai-set-up-arriving"
    >
      <ArrivingPicture app={appName} counts={arrivingCounts(batch)} arriving={arriving} />
    </StepFrame>
  );
}
