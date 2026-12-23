import { NEWS_EMAIL_CONSENT } from "@flump/api-contract";
import { Button, Card, controlProps, FormField, InlineAlert, PageBody, TextInput } from "@repo/ui";
import { useEffect, useRef } from "react";
import type { FC } from "react";
import { Form } from "react-router";
import {
  noticeCard,
  noticeCopy,
  noticeHeading,
  noticeWrap,
} from "~/features/email/components/UnsubscribeNotice/UnsubscribeNotice.styles";
import {
  sentLines,
  signUpField,
  signUpForm,
  signUpHint,
  signUpLink,
} from "./NewsSignUpForm.styles";

const NEWS_SIGN_UP_HEADING = "News by email";
export const NEWS_SIGN_UP_FIELD = "Email address";
export const NEWS_SIGN_UP_BUTTON = "Email me a confirm link";
export const NEWS_SIGN_UP_SENT_HEADING = "Check your email";
export const NEWS_SIGN_UP_SENT = [
  "If we can add that address, an email with a confirm link is on its way. You will get no news or offers until you confirm.",
  "No email after a few minutes? Check your junk folder, or try again tomorrow.",
] as const;
export const NEWS_SIGN_UP_INVALID = "Enter an email address, such as name@example.com.";
export const NEWS_SIGN_UP_FAILED = "We could not send that just now. Try again tomorrow.";

const NOTICE_WORDS = "privacy notice";
const [HINT_START = "", HINT_END = ""] = NEWS_EMAIL_CONSENT.siteHint.split(NOTICE_WORDS);

export interface NewsSignUpFormProps {
  /** The privacy notice's address on the marketing site. */
  privacyUrl: string;
  /**
   * After the button: the email is on its way, a mistyped address, or a failure. Null before it.
   * A new object for each answer, so the same mistake twice moves focus twice.
   */
  result: { outcome: "sent" | "invalid" | "failed" } | null;
  /** A POST is on its way. */
  submitting?: boolean;
}

/**
 * The page the marketing site's "News by email" link opens (/email/news). Signed out. It adds
 * nobody: the address gets one email with a confirm link. The words after it are the same whether
 * or not the address is on the list. The wording's version goes with the form, so what is recorded
 * is what the page showed.
 */
export const NewsSignUpForm: FC<NewsSignUpFormProps> = ({
  privacyUrl,
  result,
  submitting = false,
}) => {
  const outcome = result?.outcome ?? null;
  const sentRef = useRef<HTMLOutputElement>(null);
  const fieldRef = useRef<HTMLInputElement>(null);
  // Focus goes to what the person needs next, which a screen reader then reads out: the words that
  // replaced the form, or the field to put right.
  useEffect(() => {
    if (result?.outcome === "sent") {
      sentRef.current?.focus();
    } else if (result?.outcome === "invalid") {
      fieldRef.current?.focus();
    }
  }, [result]);
  return (
    <PageBody>
      <div className={noticeWrap()} data-testid="news-sign-up" id="news-sign-up">
        <Card
          grain="standard"
          as="section"
          aria-labelledby="news-sign-up-heading"
          className={noticeCard()}
        >
          <h1 className={noticeHeading()} id="news-sign-up-heading">
            {outcome === "sent" ? NEWS_SIGN_UP_SENT_HEADING : NEWS_SIGN_UP_HEADING}
          </h1>
          {outcome === "sent" ? (
            <output className={sentLines()} ref={sentRef} tabIndex={-1}>
              {NEWS_SIGN_UP_SENT.map((line) => (
                <span className={noticeCopy()} key={line}>
                  {line}
                </span>
              ))}
            </output>
          ) : (
            <Form className={signUpForm()} method="post" noValidate>
              <p className={noticeCopy()}>{NEWS_EMAIL_CONSENT.label}.</p>
              {outcome === "failed" ? (
                <InlineAlert id="news-sign-up-error" tone="danger">
                  {NEWS_SIGN_UP_FAILED}
                </InlineAlert>
              ) : null}
              <FormField
                className={signUpField()}
                error={outcome === "invalid" ? NEWS_SIGN_UP_INVALID : undefined}
                id="news-email"
                label={NEWS_SIGN_UP_FIELD}
                required
              >
                {(field) => (
                  <TextInput
                    {...controlProps(field)}
                    ref={fieldRef}
                    autoComplete="email"
                    inputMode="email"
                    maxLength={254}
                    name="email"
                    type="email"
                  />
                )}
              </FormField>
              <input name="consentVersion" type="hidden" value={NEWS_EMAIL_CONSENT.version} />
              <p className={signUpHint()}>
                {HINT_START}
                <a className={signUpLink()} href={privacyUrl}>
                  {NOTICE_WORDS}
                </a>
                {HINT_END}
              </p>
              <Button pending={submitting} type="submit">
                {NEWS_SIGN_UP_BUTTON}
              </Button>
            </Form>
          )}
        </Card>
      </div>
    </PageBody>
  );
};
