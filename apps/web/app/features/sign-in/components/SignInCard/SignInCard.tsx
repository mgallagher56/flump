import { SIGN_IN_PROVIDER_NAMES } from "@flump/api-contract";
import { legalPageLink } from "@flump/business-details";
import { SIGN_IN_CODE, SIGN_IN_PROBLEMS, signInSentBody } from "@flump/copy/signIn";
import type { SignInProblem } from "@flump/copy/signIn";
import { PRODUCT } from "@flump/product";
import { Button, Card, controlProps, FlumpLogo, FormField, InlineAlert, TextInput } from "@repo/ui";
import { useEffect, useRef } from "react";
import type { FC, ReactNode } from "react";
import { Form } from "react-router";
import { SIGN_IN_PATH } from "~/features/sign-in/signIn";
import { useHeldSubmit } from "~/features/sign-in/useHeldSubmit";
import { legalHref } from "~/utils/legalLinks";
import { HumanCheck } from "../HumanCheck/HumanCheck";
import { ProviderMark } from "../ProviderMark/ProviderMark";
import {
  signInButton,
  signInCard,
  signInCode,
  signInDivider,
  signInForm,
  signInHeading,
  signInIntro,
  signInLegal,
  signInQuiet,
  signInScreen,
  signInStack,
  signInText,
} from "./SignInCard.styles";

export type SignInIntent = "send" | "check" | "restart";

const LEGAL_LINKS = ["terms", "privacy"] as const;

export interface SignInCardProps {
  /** The address a code was asked for, or null before that. */
  email: string | null;
  /** When that code was asked for: a new one each time. */
  sentAt: number | null;
  /** It was not the first code to that address. */
  isSentAgain: boolean;
  /** The last reply, when something went wrong. */
  reply?: { problem: SignInProblem };
  /** Which button's work is going on, if any. */
  busy: SignInIntent | null;
  returnTo: string;
  siteKey: string;
  /** Origin of the marketing site, where the legal pages live. */
  marketingOrigin: string;
  notice?: string | null;
  /** A quiet link under the ways to sign in, such as a look around before making an account. */
  aside?: { label: string; href: string };
}

/** A small text link to WorkOS's own page, which alone can take a passkey or a password. */
const OtherPage: FC<{ search: string }> = ({ search }) => (
  <Button asChild variant="link">
    <a href={`/login?with=workos&${search}`}>{SIGN_IN_CODE.otherPage}</a>
  </Button>
);

const SENT_TO_ID = "sign-in-sent-to";

const Intro: FC<{ heading: string; textId?: string; children: ReactNode }> = (props) => (
  <div className={signInIntro()}>
    <h1 className={signInHeading()}>{props.heading}</h1>
    <p className={signInText()} id={props.textId}>
      {props.children}
    </p>
  </div>
);

/**
 * Puts the cursor in the step's one field when the step changes or a try fails. Arriving at the
 * first step leaves focus alone, as any page does.
 */
function useFocusedField(email: string | null, reply: SignInCardProps["reply"]) {
  const field = useRef<HTMLInputElement>(null);
  const isFirst = useRef(true);
  useEffect(() => {
    if (email || !isFirst.current) {
      field.current?.focus();
    }
    isFirst.current = false;
  }, [email, reply]);
  return field;
}

/** Flump's own sign-in: an email address, then the code sent to it. */
export const SignInCard: FC<SignInCardProps> = (props) => {
  const { email, sentAt, isSentAgain, reply, busy, returnTo, siteKey, marketingOrigin } = props;
  const { aside, notice } = props;
  const { isHeld, isPersonNeeded, onSubmit, onCheckChange, onInteractive } = useHeldSubmit();
  const field = useFocusedField(email, reply);
  // Gone while the next try is under way, so the same words are read out again if it fails too.
  const problem = busy ? undefined : reply?.problem;
  const isAboutField = problem === "email" || problem === "code_refused";
  const fieldError = problem && isAboutField ? SIGN_IN_PROBLEMS[problem] : undefined;
  const alert =
    problem && !isAboutField ? (
      <InlineAlert tone="danger">{SIGN_IN_PROBLEMS[problem]}</InlineAlert>
    ) : null;
  const back = <input name="returnTo" type="hidden" value={returnTo} />;
  const search = new URLSearchParams({ returnTo }).toString();
  // An answer works once, so every reply and every code sent asks for a new one.
  const humanCheck = (
    <>
      {isPersonNeeded ? <InlineAlert tone="info">{SIGN_IN_CODE.checkNeeded}</InlineAlert> : null}
      <HumanCheck
        attempt={reply ?? sentAt}
        onChange={onCheckChange}
        onInteractive={onInteractive}
        siteKey={siteKey}
      />
    </>
  );

  const askForCode = (
    <>
      <Intro heading={SIGN_IN_CODE.heading}>{SIGN_IN_CODE.body}</Intro>
      {alert ?? (notice ? <InlineAlert tone="info">{notice}</InlineAlert> : null)}
      <Form className={signInForm()} key="ask" method="post" noValidate onSubmit={onSubmit}>
        <input name="intent" type="hidden" value="send" />
        {back}
        <FormField error={fieldError} id="email" label={SIGN_IN_CODE.emailLabel} required>
          {(control) => (
            <TextInput
              {...controlProps(control)}
              ref={field}
              autoCapitalize="none"
              autoComplete="username"
              name="email"
              spellCheck={false}
              type="email"
            />
          )}
        </FormField>
        <div>
          {humanCheck}
          <Button className={signInButton()} pending={busy === "send" || isHeld} type="submit">
            {SIGN_IN_CODE.send}
          </Button>
        </div>
      </Form>
      <p className={signInDivider()}>{SIGN_IN_CODE.or}</p>
      <div className={signInStack()}>
        {SIGN_IN_PROVIDER_NAMES.map((provider) => (
          <Button asChild className={signInButton()} key={provider} variant="secondary">
            <a href={`${SIGN_IN_PATH}?with=${provider}&${search}`}>
              <ProviderMark provider={provider} />
              {SIGN_IN_CODE[provider]}
            </a>
          </Button>
        ))}
      </div>
      <div className={signInQuiet()}>
        <OtherPage search={search} />
        {aside ? (
          <Button asChild variant="link">
            {/* A new document, without this page's security policy. */}
            <a href={aside.href}>{aside.label}</a>
          </Button>
        ) : null}
      </div>
    </>
  );

  const typeCode = email ? (
    <>
      <Intro heading={SIGN_IN_CODE.sentHeading} textId={SENT_TO_ID}>
        {signInSentBody(email, "browser")}
      </Intro>
      {alert}
      {isSentAgain && !alert ? (
        <InlineAlert key={sentAt} tone="info">
          {SIGN_IN_CODE.sentAgain}
        </InlineAlert>
      ) : null}
      <Form className={signInForm()} key="type" method="post" noValidate>
        <input name="intent" type="hidden" value="check" />
        {back}
        {/* Lets a password manager tie the code to the account. */}
        <input autoComplete="username" hidden name="username" readOnly value={email} />
        <FormField error={fieldError} id="code" label={SIGN_IN_CODE.codeLabel} required>
          {(control) => (
            <TextInput
              {...controlProps(control)}
              ref={field}
              // Focus comes straight here, past the words that say where the code went.
              aria-describedby={[SENT_TO_ID, control.describedBy].filter(Boolean).join(" ")}
              autoComplete="one-time-code"
              className={signInCode()}
              inputMode="numeric"
              maxLength={7}
              name="code"
            />
          )}
        </FormField>
        <Button className={signInButton()} pending={busy === "check"} type="submit">
          {SIGN_IN_CODE.signIn}
        </Button>
      </Form>
      <div className={signInStack()}>
        <Form method="post" onSubmit={onSubmit}>
          <input name="intent" type="hidden" value="send" />
          {back}
          <input name="email" type="hidden" value={email} />
          {humanCheck}
          <Button
            className={signInButton()}
            pending={busy === "send" || isHeld}
            type="submit"
            variant="secondary"
          >
            {SIGN_IN_CODE.sendAgain}
          </Button>
        </Form>
        <Form method="post">
          <input name="intent" type="hidden" value="restart" />
          {back}
          <Button className={signInButton()} type="submit" variant="ghost">
            {SIGN_IN_CODE.changeEmail}
          </Button>
        </Form>
      </div>
      <div className={signInQuiet()}>
        <OtherPage search={search} />
      </div>
    </>
  ) : null;

  return (
    <div className={signInScreen()}>
      <FlumpLogo label={PRODUCT.name} size="lg" />
      <Card className={signInCard()} grain="standard" radius="tray">
        {typeCode ?? askForCode}
      </Card>
      <div className={signInLegal()}>
        {LEGAL_LINKS.map((key) => (
          <a href={legalHref(key, marketingOrigin)} key={key}>
            {legalPageLink(key).title}
          </a>
        ))}
      </div>
    </div>
  );
};
