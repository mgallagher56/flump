import { NEWS_EMAIL_CONSENT } from "@flump/api-contract";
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
import { isUpcoming, longDate, termsAsk, termsHeading } from "~/features/legal/terms";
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

export type TermsAcceptanceError = "changed" | "failed";

const ERRORS: Record<TermsAcceptanceError, string> = {
  changed: "The terms or privacy notice changed while you were reading. Read the new versions.",
  failed: "We could not save that. Try again.",
};

export interface TermsAcceptanceScreenProps {
  status: TermsStatus;
  /** Origin of the marketing site, where the legal pages live. */
  marketingOrigin: string;
  /** Where to go after agreeing, already checked to be a path on this site. */
  next: string;
  /** The last submit failed. */
  error?: TermsAcceptanceError | null;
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
 * Terms acceptance: the first page after sign-up (and the invite), before onboarding, and again
 * when a version of the terms or the privacy notice changes. The terms of use are a contract the
 * person agrees to; the privacy notice is information they are shown, never agreed or consented
 * to. One clear action. A new person may also ask for news and offers by email: a box of its own
 * marked optional, never ticked for them and nothing to do with the agreement (it replaces the "no
 * marketing consent" rule of round 6, docs/legal/legal-pages-review.md round 25). A person who does
 * not agree can still download their data (when there is any), delete their account or sign out.
 */
export const TermsAcceptanceScreen: FC<TermsAcceptanceScreenProps> = ({
  status,
  marketingOrigin,
  next,
  error = null,
  submitting = false,
  download,
  offerDownload = true,
  offerNews = false,
}) => {
  const origin = marketingOrigin.replace(/\/+$/, "");
  const termsHref = `${origin}${status.terms.path}`;
  const privacyHref = `${origin}${status.privacyNotice.path}`;
  const ask = termsAsk(status);
  const upcoming = isUpcoming(status);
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
            {termsHeading(status)}
          </h1>
          {ask === "agree" ? (
            <p className={copy()}>
              Read our <LegalLink href={termsHref}>terms of use</LegalLink> (version{" "}
              {status.terms.version}, {status.terms.updated}). They are the agreement between you
              and Flump.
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
          {error ? <InlineAlert tone="danger">{ERRORS[error]}</InlineAlert> : null}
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
                <LegalLink href={termsHref}>terms of use</LegalLink>.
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
                {ask === "agree" ? "Agree and continue" : "Continue"}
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
              {ask === "agree"
                ? `If you do not agree, you cannot use Flump. ${
                    offerDownload
                      ? "You can still download your data or delete your account."
                      : "You can still delete your account."
                  }`
                : offerDownload
                  ? "If you would rather not continue, you can still download your data or delete your account."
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
            <p className={welcomeKicker()}>Welcome to Flump</p>
            <p className={welcomeLead()}>
              Your money, in one clear picture. First the agreement, then four short steps.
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
