import { NEWS_EMAIL_CONSENT } from "@flump/api-contract";
import { PRODUCT } from "@flump/product";
import {
  Button,
  ButtonLink,
  Card,
  Checkbox,
  DocumentIllustration,
  InlineAlert,
  OrbImage,
  PageBody,
} from "@repo/ui";
import { lazy, Suspense } from "react";
import type { FC, ReactNode } from "react";
import { Form } from "react-router";
import { isUpcoming, longDate } from "~/features/legal/terms";
import type { TermsStatus } from "~/features/legal/terms";
import {
  actions,
  copy,
  dataStack,
  heading,
  legalLink,
  logoutForm,
  newsGroup,
  newsLegend,
  screenCard,
  screenWrap,
  srOnly,
  welcomeKicker,
  welcomeLead,
  welcomeOrb1,
  welcomeOrb2,
  welcomeOrb3,
  welcomeOrb4,
  welcomeOrbs,
  welcomePanel,
  welcomePicture,
} from "./TermsAcceptanceScreen.styles";

/** The product's words for a status, passed in so this page can serve another product. */
interface TermsAcceptanceWords {
  /** Whether the terms need agreeing to, or only a changed privacy notice needs reading. */
  readonly ask: "agree" | "read-privacy";
  readonly heading: string;
  readonly button: string;
  /** After the sentence above the button: the day the terms start, when that is still to come. */
  readonly starts: string | null;
  /** The way out for a person who can still download their data. */
  readonly wayOut: string;
  /** What went wrong with the last submit. */
  readonly error: string | null;
}

export interface TermsAcceptanceScreenProps {
  status: TermsStatus;
  words: TermsAcceptanceWords;
  /** Origin of the marketing site, where the legal pages live. */
  marketingOrigin: string;
  /** Where to go after agreeing, already checked to be a path on this site. */
  next: string;
  /** The agreement is being sent. */
  submitting?: boolean;
  /** Injected for tests and stories; defaults to the real download. */
  download?: () => Promise<void>;
  /**
   * Whether the account has anything to download (the server's answer). A brand-new account has
   * nothing, so only "Delete your account" is offered and the line under the button says so.
   */
  offerDownload?: boolean;
  /** Whether a new person can ask for news and offers by email here. */
  offerNews?: boolean;
}

/** A legal page on the marketing site, opening in a new tab so this page keeps its place. */
const LegalLink: FC<{ href: string; children: ReactNode }> = ({ href, children }) => (
  <a className={legalLink()} href={href} target="_blank" rel="noopener noreferrer">
    {children}
    <span className={srOnly()}> (opens in a new tab)</span>
  </a>
);

/**
 * Download and delete, for a person who does not agree, loaded apart from the page: the server
 * draws them in the first HTML, and the browser fetches their script while the page hydrates.
 * Keeps the delete flow and its dialog out of the page's first-load script (web weight, 21 Dec 2026).
 */
const TermsDataActions = lazy(async () => ({
  default: (await import("~/features/legal/components/TermsDataActions/TermsDataActions"))
    .TermsDataActions,
}));

/**
 * Terms acceptance: the first page after sign-up, before onboarding, and again
 * when a version of the terms or the privacy notice changes. The terms of use are a contract the
 * person agrees to; the privacy notice is information they are shown, never agreed or consented
 * to. One clear action. A new person may also ask for news and offers by email: a box of its own
 * marked optional, never ticked for them and nothing to do with the agreement (it replaces the "no
 * marketing consent" rule of round 6, docs/legal/legal-pages-review.md round 25). A person who does
 * not agree can still download their data (when there is any), delete their account or sign out.
 */
export const TermsAcceptanceScreen: FC<TermsAcceptanceScreenProps> = ({
  status,
  words,
  marketingOrigin,
  next,
  submitting = false,
  download,
  offerDownload = true,
  offerNews = false,
}) => {
  const origin = marketingOrigin.replace(/\/+$/, "");
  const termsHref = `${origin}${status.terms.path}`;
  const privacyHref = `${origin}${status.privacyNotice.path}`;
  const { ask } = words;
  const upcoming = isUpcoming(status);
  // An early offer already gives its dates above.
  const starts = upcoming ? null : words.starts;
  // The later of the two dates (`YYYY-MM-DD` strings sort as dates).
  const [effectiveFrom] = [status.terms.effectiveFrom, status.privacyNotice.effectiveFrom]
    .sort()
    .reverse();

  const split = status.firstTime;

  return (
    <PageBody>
      <div className={screenWrap({ split })} data-testid="terms-acceptance" id="terms-acceptance">
        <Card
          grain="standard"
          as="section"
          aria-labelledby="terms-acceptance-heading"
          className={screenCard({ split })}
          radius="tray"
        >
          <h1 className={heading()} id="terms-acceptance-heading">
            {words.heading}
          </h1>
          {ask === "agree" ? (
            <p className={copy()}>
              Read our <LegalLink href={termsHref}>terms of use</LegalLink> (version{" "}
              {status.terms.version}, {status.terms.updated}). They are the agreement between you
              and {PRODUCT.name}.
            </p>
          ) : null}
          <p className={copy()}>
            {ask === "agree" ? "Please also read our " : "Read our "}
            <LegalLink href={privacyHref}>privacy notice</LegalLink> (version{" "}
            {status.privacyNotice.version}). It explains what we hold about you and why. You do not
            need to agree to it.
          </p>
          {upcoming ? (
            <p className={copy()}>
              These changes apply from {longDate(effectiveFrom ?? status.terms.effectiveFrom)}. You
              can carry on until then.
            </p>
          ) : null}
          {words.error ? <InlineAlert tone="danger">{words.error}</InlineAlert> : null}
          <Form method="post" className={actions()} replace>
            <input type="hidden" name="termsVersion" value={status.terms.version} />
            <input type="hidden" name="privacyNoticeVersion" value={status.privacyNotice.version} />
            <input type="hidden" name="next" value={next} />
            {offerNews && status.firstTime ? (
              <fieldset className={newsGroup()} data-testid="terms-news" id="terms-news">
                <legend className={newsLegend()}>Optional</legend>
                <input name="newsConsentVersion" type="hidden" value={NEWS_EMAIL_CONSENT.version} />
                <Checkbox
                  hint={NEWS_EMAIL_CONSENT.hint}
                  id="terms-news-box"
                  label={NEWS_EMAIL_CONSENT.label}
                  name="news"
                  value="yes"
                />
              </fieldset>
            ) : null}
            {ask === "agree" ? (
              <p className={copy()}>
                By selecting Agree and continue, you agree to the{" "}
                <LegalLink href={termsHref}>terms of use</LegalLink>.{starts ? ` ${starts}` : null}
              </p>
            ) : (
              // Only the privacy notice is new to them: the agreement recorded is to the terms they
              // already agreed to, never to terms not yet in force.
              <p className={copy()}>
                By selecting Continue, you carry on under the terms of use you agreed to before
                (version {status.terms.version}).
              </p>
            )}
            <div>
              <Button type="submit" variant="primary" pending={submitting}>
                {words.button}
              </Button>
            </div>
          </Form>
          {upcoming ? (
            <div>
              <ButtonLink href={next} variant="ghost">
                Not now
              </ButtonLink>
            </div>
          ) : (
            <p className={copy()}>
              {offerDownload
                ? words.wayOut
                : ask === "agree"
                  ? `If you do not agree, you cannot use ${PRODUCT.name}. You can still delete your account.`
                  : "If you would rather not continue, you can still delete your account."}
            </p>
          )}
        </Card>
        {split ? (
          <div
            className={welcomePanel()}
            data-testid="terms-welcome-panel"
            id="terms-welcome-panel"
          >
            <span aria-hidden="true" className={welcomeOrbs()}>
              <OrbImage className={welcomeOrb1()} emphasis="full" tone="sky" />
              <OrbImage className={welcomeOrb2()} emphasis="full" tone="violet" />
              <OrbImage className={welcomeOrb3()} emphasis="full" tone="teal" />
              <OrbImage className={welcomeOrb4()} emphasis="full" tone="rose" />
            </span>
            <p className={welcomeKicker()}>Welcome to {PRODUCT.name}</p>
            <p className={welcomeLead()}>
              See all your money in one place. First the agreement, then four short steps.
            </p>
            <span aria-hidden="true" className={welcomePicture()}>
              <DocumentIllustration scene="onboarding" size="md" />
            </span>
          </div>
        ) : null}
        {upcoming ? null : (
          <div className={dataStack({ split })} data-testid="terms-data-actions">
            <Suspense fallback={null}>
              <TermsDataActions download={download} offerDownload={offerDownload} />
            </Suspense>
          </div>
        )}
        {upcoming ? null : (
          // The page has no account menu, so the way out is here (root.tsx clears this browser's
          // storage for any form posting to /logout).
          <form action="/logout" className={logoutForm({ split })} method="post">
            <Button type="submit" variant="ghost">
              Sign out
            </Button>
          </form>
        )}
      </div>
    </PageBody>
  );
};
