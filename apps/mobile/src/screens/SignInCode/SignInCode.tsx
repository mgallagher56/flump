import { SIGN_IN_PROVIDER_NAMES } from "@flump/api-contract";
import type { SignInProvider } from "@flump/api-contract";
import { SIGN_IN_CODE, SIGN_IN_PROBLEMS, signInSentBody } from "@flump/copy/signIn";
import type { SignInProblem } from "@flump/copy/signIn";
import { useEffect, useMemo, useRef, useState } from "react";
import { AccessibilityInfo, BackHandler, useWindowDimensions, View } from "react-native";
import type { SignInNotice } from "../../auth/sessionMachine";
import { Button } from "../../components/Button/Button";
import { Card } from "../../components/Card/Card";
import { FlumpLogo } from "../../components/FlumpLogo/FlumpLogo";
import { FormField } from "../../components/FormField/FormField";
import { InlineAlert } from "../../components/InlineAlert/InlineAlert";
import { LegalLinks } from "../../components/LegalLinks/LegalLinks";
import { ProviderMark } from "../../components/ProviderMark/ProviderMark";
import { Screen } from "../../components/Screen/Screen";
import { Text } from "../../components/Text/Text";
import type { TextRef } from "../../components/Text/Text";
import { TextField } from "../../components/TextField/TextField";
import { SIGN_IN_NOTICES } from "../../copy/auth";
import type { OwnSignInMode, SignInCodes } from "../../data/signInCodes";
import type { TokenResult } from "../../data/workos";
import { focusScreenReader } from "../../device/focusScreenReader";
import { ButtonsFillContext, MOBILE_WIDTH_STEPS } from "../../theme/pageColumn";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { HumanCheck } from "../HumanCheck/HumanCheck";
import { createStyles } from "./SignInCode.styles";

export interface SignInCodeProps {
  mode: OwnSignInMode;
  /** Where the legal pages are. */
  marketingOrigin: string;
  codes: Pick<SignInCodes, "sendCode" | "checkCode">;
  /** Why the last way in did not work, when it was the browser. */
  notice: SignInNotice | null;
  /** The browser is open, or the session is being made. */
  pending: boolean;
  onBack: () => void;
  /** WorkOS's own page in the browser: it alone can take a passkey or a password. */
  onOtherPage: () => void;
  onProvider: (provider: SignInProvider) => void;
  onSignedIn: (result: Extract<TokenResult, { ok: true }>) => void;
}

/** Flump's own sign-in: an email address, then the code sent to it. Web's is `SignInCard`. */
export function SignInCode({
  mode,
  marketingOrigin,
  codes,
  notice,
  pending,
  onBack,
  onOtherPage,
  onProvider,
  onSignedIn,
}: SignInCodeProps) {
  const theme = useTheme();
  const tablet = useWindowDimensions().width >= MOBILE_WIDTH_STEPS.tablet;
  const styles = useMemo(() => createStyles(theme, tablet), [theme, tablet]);
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState<{ email: string; ticket: string; isAgain: boolean } | null>(
    null,
  );
  const [problem, setProblem] = useState<SignInProblem | null>(null);
  /** `held`: pressed, and waiting for the human check before anything is asked for. */
  const [working, setWorking] = useState<"held" | "send" | "check" | null>(null);
  /** The human check's answer: undefined until it has one, null when it will have none. */
  const answer = useRef<string | null | undefined>(undefined);
  /** An answer works once, so every request for a code loads a new check. */
  const [attempt, setAttempt] = useState(0);
  const heading = useRef<TextRef>(null);
  const isCodeStep = sent !== null;
  const shownStep = useRef(isCodeStep);
  useEffect(() => {
    if (shownStep.current !== isCodeStep) {
      shownStep.current = isCodeStep;
      focusScreenReader(heading.current);
    }
  }, [isCodeStep]);

  function fail(next: SignInProblem) {
    setProblem(next);
    // Read out on both platforms: neither error line is a live region on iOS.
    AccessibilityInfo.announceForAccessibility(SIGN_IN_PROBLEMS[next]);
  }

  async function send(humanCheck: string | null) {
    setWorking("send");
    const address = sent?.email ?? email.trim();
    const result = humanCheck
      ? await codes.sendCode({ email: address, humanCheck })
      : ({ problem: "human_check" } as const);
    answer.current = undefined;
    setAttempt((last) => last + 1);
    setWorking(null);
    if ("problem" in result) {
      fail(result.problem);
    } else {
      setCode("");
      setSent({ email: address, ticket: result.ticket, isAgain: isCodeStep });
      if (isCodeStep) {
        AccessibilityInfo.announceForAccessibility(SIGN_IN_CODE.sentAgain);
      }
    }
  }

  function pressSend() {
    setProblem(null);
    if (answer.current === undefined) {
      setWorking("held");
    } else {
      void send(answer.current);
    }
  }

  function hearAnswer(next: string | null) {
    answer.current = next;
    if (working === "held") {
      void send(next);
    }
  }

  async function check(ticket: string) {
    setProblem(null);
    setWorking("check");
    const result = await codes.checkCode({ ticket, code });
    setWorking(null);
    if ("problem" in result) {
      fail(result.problem);
    } else {
      onSignedIn(result);
    }
  }

  function startAgain() {
    setProblem(null);
    setCode("");
    setSent(null);
  }

  /** Any other way in is still open while only the human check is awaited, and lets go of it. */
  const insteadOfWaiting = (act: () => void) => () => {
    setWorking(null);
    act();
  };
  const isAsking = working === "held" || working === "send";
  const busy = pending || working === "send" || working === "check";
  // Android's own Back does what the button does: no stack is under this page, so it would close the app.
  useEffect(() => {
    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      if (!busy) {
        onBack();
      }
      return true;
    });
    return () => back.remove();
  }, [busy, onBack]);
  const errorFor = (field: SignInProblem) => (problem === field ? SIGN_IN_PROBLEMS[field] : null);
  const message =
    problem && problem !== "email" && problem !== "code_refused"
      ? SIGN_IN_PROBLEMS[problem]
      : notice && !problem
        ? SIGN_IN_NOTICES[notice]
        : null;
  const top = (title: string, body: string) => (
    <>
      <View style={styles.intro}>
        <Text
          ref={heading}
          accessibilityRole="header"
          textStyle="heading.lg"
          style={styles.centred}
        >
          {title}
        </Text>
        <Text textStyle="body.md" color="secondary" style={styles.centred}>
          {body}
        </Text>
      </View>
      {message ? <InlineAlert message={message} tone="danger" /> : null}
      {sent?.isAgain && !message ? (
        <InlineAlert message={SIGN_IN_CODE.sentAgain} tone="info" />
      ) : null}
    </>
  );
  const humanCheck = (
    <HumanCheck
      key={attempt}
      onAnswer={hearAnswer}
      onAsking={() => {
        answer.current = undefined;
      }}
      url={mode.checkUrl}
    />
  );
  const otherPage = (
    <Button
      accessibilityRole="link"
      disabled={busy}
      label={SIGN_IN_CODE.otherPage}
      style={styles.otherPage}
      variant="link"
      onPress={insteadOfWaiting(onOtherPage)}
    />
  );

  return (
    <Screen centred>
      <ButtonsFillContext value>
        <View style={styles.stack}>
          {/* Decorative: the heading says the name. */}
          <FlumpLogo size="lg" />
          <Card style={styles.card} testID="sign-in-code">
            {sent ? (
              <View style={styles.content}>
                {top(SIGN_IN_CODE.sentHeading, signInSentBody(sent.email, "device"))}
                <FormField label={SIGN_IN_CODE.codeLabel} error={errorFor("code_refused")}>
                  <TextField
                    accessibilityLabel={SIGN_IN_CODE.codeLabel}
                    autoComplete="one-time-code"
                    keyboardType="number-pad"
                    maxLength={7}
                    testID="sign-in-code-field"
                    value={code}
                    onChangeText={setCode}
                    onSubmitEditing={() => void check(sent.ticket)}
                  />
                </FormField>
                <View style={styles.actions}>
                  <Button
                    disabled={busy && working !== "check"}
                    label={SIGN_IN_CODE.signIn}
                    pending={working === "check" || pending}
                    size="lg"
                    onPress={() => void check(sent.ticket)}
                  />
                  {humanCheck}
                  <Button
                    disabled={busy && !isAsking}
                    label={SIGN_IN_CODE.sendAgain}
                    pending={isAsking}
                    variant="secondary"
                    onPress={pressSend}
                  />
                  <Button
                    disabled={busy}
                    label={SIGN_IN_CODE.changeEmail}
                    variant="ghost"
                    onPress={insteadOfWaiting(startAgain)}
                  />
                  {otherPage}
                </View>
              </View>
            ) : (
              <View style={styles.content}>
                {top(SIGN_IN_CODE.heading, SIGN_IN_CODE.body)}
                <FormField label={SIGN_IN_CODE.emailLabel} error={errorFor("email")}>
                  <TextField
                    accessibilityLabel={SIGN_IN_CODE.emailLabel}
                    autoCapitalize="none"
                    autoComplete="email"
                    inputMode="email"
                    testID="sign-in-email-field"
                    value={email}
                    onChangeText={setEmail}
                    onSubmitEditing={pressSend}
                  />
                </FormField>
                <View>
                  {humanCheck}
                  <Button
                    disabled={pending}
                    label={SIGN_IN_CODE.send}
                    pending={isAsking}
                    size="lg"
                    onPress={pressSend}
                  />
                </View>
                <View style={styles.divider}>
                  <View style={styles.line} />
                  <Text textStyle="body.sm" color="muted">
                    {SIGN_IN_CODE.or}
                  </Text>
                  <View style={styles.line} />
                </View>
                <View style={styles.actions}>
                  {SIGN_IN_PROVIDER_NAMES.map((provider) => (
                    <Button
                      disabled={busy}
                      key={provider}
                      label={SIGN_IN_CODE[provider]}
                      leading={<ProviderMark provider={provider} />}
                      variant="secondary"
                      onPress={insteadOfWaiting(() => onProvider(provider))}
                    />
                  ))}
                  {otherPage}
                  <Button
                    disabled={busy}
                    label={SIGN_IN_CODE.back}
                    variant="ghost"
                    onPress={insteadOfWaiting(onBack)}
                  />
                </View>
              </View>
            )}
          </Card>
          <View style={styles.legal}>
            <LegalLinks marketingOrigin={marketingOrigin} />
          </View>
        </View>
      </ButtonsFillContext>
    </Screen>
  );
}
