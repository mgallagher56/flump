import { PRODUCT } from "@flump/product";
import { Button, Card, InlineAlert, PageBody } from "@repo/ui";
import { useEffect, useRef } from "react";
import type { FC } from "react";
import { Form } from "react-router";
import {
  noticeCard,
  noticeCopy,
  noticeHeading,
  noticeWrap,
} from "~/features/email/components/UnsubscribeNotice/UnsubscribeNotice.styles";

export const NEWS_CONFIRM_HEADING = "Confirm your email address";
export const NEWS_CONFIRM_ASK = `Select the button to get emails about new features, releases and offers from ${PRODUCT.name}. You can stop them at any time, from a link in each one.`;
export const NEWS_CONFIRM_BUTTON = "Sign me up";
export const NEWS_CONFIRM_DONE = "You are on the list. We will email you when there is news.";
export const NEWS_CONFIRM_INVALID =
  "This link no longer works. You can ask for a new one on our website.";
export const NEWS_CONFIRM_FAILED = "We could not do that just now. Try again shortly.";

export interface NewsConfirmNoticeProps {
  /** The link's token, or null when the link has none. */
  token: string | null;
  /** After the button: done, a link that no longer works, or a failure. Null before it. */
  outcome: "done" | "invalid" | "failed" | null;
  /** A POST is on its way. */
  submitting?: boolean;
}

/**
 * The page the news confirm email's button opens (/email/confirm). Signed out, with no account data
 * on it. Opening it adds nobody (link scanners open links): the button does.
 */
export const NewsConfirmNotice: FC<NewsConfirmNoticeProps> = ({
  token,
  outcome,
  submitting = false,
}) => {
  const doneRef = useRef<HTMLOutputElement>(null);
  // The button is gone once it is done, so focus goes to the words that replaced it.
  useEffect(() => {
    if (outcome === "done") {
      doneRef.current?.focus();
    }
  }, [outcome]);
  return (
    <PageBody>
      <div className={noticeWrap()} data-testid="news-confirm-notice" id="news-confirm-notice">
        <Card
          grain="standard"
          as="section"
          aria-labelledby="news-confirm-heading"
          className={noticeCard()}
        >
          <h1 className={noticeHeading()} id="news-confirm-heading">
            {NEWS_CONFIRM_HEADING}
          </h1>
          {outcome === "done" ? (
            <output className={noticeCopy()} ref={doneRef} tabIndex={-1}>
              {NEWS_CONFIRM_DONE}
            </output>
          ) : outcome === "invalid" || token === null ? (
            <p className={noticeCopy()}>{NEWS_CONFIRM_INVALID}</p>
          ) : (
            <>
              <p className={noticeCopy()}>{NEWS_CONFIRM_ASK}</p>
              {outcome === "failed" ? (
                <InlineAlert id="news-confirm-error" tone="danger">
                  {NEWS_CONFIRM_FAILED}
                </InlineAlert>
              ) : null}
              <Form method="post">
                <input name="token" type="hidden" value={token} />
                <Button pending={submitting} type="submit">
                  {NEWS_CONFIRM_BUTTON}
                </Button>
              </Form>
            </>
          )}
        </Card>
      </div>
    </PageBody>
  );
};
