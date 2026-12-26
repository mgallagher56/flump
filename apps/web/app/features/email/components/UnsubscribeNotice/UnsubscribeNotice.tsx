import { PRODUCT } from "@flump/product";
import { Button, Card, InlineAlert, PageBody } from "@repo/ui";
import type { FC } from "react";
import { Form } from "react-router";
import { noticeCard, noticeCopy, noticeHeading, noticeWrap } from "./UnsubscribeNotice.styles";

export const UNSUBSCRIBE_HEADING = "Stop check-in reminder emails";
export const UNSUBSCRIBE_ASK = `This stops the monthly check-in reminder emails ${PRODUCT.name} sends you.`;
export const UNSUBSCRIBE_BUTTON = "Stop reminder emails";
export const UNSUBSCRIBE_DONE =
  "Check-in reminder emails are off. You can turn them on again in Settings.";
export const UNSUBSCRIBE_NO_TOKEN =
  "This link is not complete. You can turn reminder emails off in Settings.";
export const UNSUBSCRIBE_FAILED = "We could not do that. Try again.";

export interface UnsubscribeNoticeProps {
  /** The link's token, or null when the link has none. */
  token: string | null;
  /** After a POST: done, failed, or no usable token. Null before one (the GET). */
  outcome: "done" | "failed" | "no-token" | null;
  /** A POST is on its way. */
  submitting?: boolean;
}

/**
 * The page a reminder email's "Stop these emails" link opens (/email/unsubscribe). Signed out and
 * with no account data or figures on it. Opening it never unsubscribes (link scanners open links):
 * the button posts the token, and the page then says reminders are off.
 */
export const UnsubscribeNotice: FC<UnsubscribeNoticeProps> = ({
  token,
  outcome,
  submitting = false,
}) => {
  const missing = outcome === "no-token" || (outcome === null && token === null);
  return (
    <PageBody>
      <div className={noticeWrap()} data-testid="unsubscribe-notice">
        <Card
          grain="standard"
          as="section"
          aria-labelledby="unsubscribe-heading"
          className={noticeCard()}
        >
          <h1 className={noticeHeading()} id="unsubscribe-heading">
            {UNSUBSCRIBE_HEADING}
          </h1>
          {outcome === "done" ? (
            <output className={noticeCopy()}>{UNSUBSCRIBE_DONE}</output>
          ) : missing ? (
            <p className={noticeCopy()}>{UNSUBSCRIBE_NO_TOKEN}</p>
          ) : (
            <>
              <p className={noticeCopy()}>{UNSUBSCRIBE_ASK}</p>
              {outcome === "failed" ? (
                <InlineAlert id="unsubscribe-error" tone="danger">
                  {UNSUBSCRIBE_FAILED}
                </InlineAlert>
              ) : null}
              <Form method="post">
                <input name="token" type="hidden" value={token ?? ""} />
                <Button disabled={submitting} type="submit">
                  {UNSUBSCRIBE_BUTTON}
                </Button>
              </Form>
            </>
          )}
        </Card>
      </div>
    </PageBody>
  );
};
