import { BUSINESS_DETAILS } from "@flump/business-details";
import { WEB_DELETE } from "@flump/copy/accountData";
import { Inbox, LifeBuoy, Lock, ShieldCheck } from "lucide-react";
import { useRef } from "react";
import type { FC } from "react";
import { Link } from "react-router";
import { Footer } from "../../components/Footer/Footer";
import { Header } from "../../components/Header/Header";
import { HeroBand } from "../../components/HeroBand/HeroBand";
import { MarketingBand } from "../../components/MarketingBand/MarketingBand";
import { MarketingPageShell } from "../../components/MarketingPageShell/MarketingPageShell";
import { PageMeta } from "../../components/PageMeta/PageMeta";
import { SoftCard } from "../../components/SoftCard/SoftCard";
import { StampList } from "../../components/StampList/StampList";
import { StillHeroOrbs } from "../../components/StillHeroOrbs/StillHeroOrbs";
import type { HeroOrbTones } from "../../components/StillHeroOrbs/StillHeroOrbs";
import { TiltLight } from "../../components/TiltLight/TiltLight";
import { arriveMoment } from "../../motion/moments/bandMoments";
import { useGsapMoment } from "../../motion/useGsapMoment";
import { HELP_LINK } from "../../utils/helpLink";
import { isHelpOpen, isPlusOpen } from "../../utils/openAreas";
import { mailto, SUPPORT_EMAIL } from "../../utils/site";
import {
  addressLine,
  card,
  cardHeading,
  deletedList,
  deletion,
  link,
  mainContent,
  placeholderNote,
  prose,
  routes,
  steps,
} from "./ContactPage.styles";

const SUPPORT_SUBJECT = "Flump support";
const DELETE_SUBJECT = "Delete my Flump account";

/** The hero's orbs, biggest first (the approved contact prototype). */
const CONTACT_HERO_TONES: HeroOrbTones = ["violet", "teal", "rose", "sky"];

const contactArrives = arriveMoment("[data-arrive-item]", 14);

/**
 * Contact (E16 PR 12, R2-10; the approved contact prototype, 27 Nov 2026, OTHER-PAGES-PLAN slice
 * P2): the compact hero with still orbs (scene level S0, no script), one glass card with the
 * address large on its own line, beside three stamped lines: what else comes here, what to leave
 * out and the security route (owner, 23 December 2026: the page looked plain). No picture
 * and no bubbles behind the text. One mailbox, one mailto link and no response-time promise.
 * Privacy requests and complaints go to the same mailbox (E19 holds any further wording). Mail
 * subjects never carry financial data. Under it, how to delete an account (`#delete-account`):
 * Google Play asks for a public page that says so, and its listing links here.
 */
export const ContactPage: FC = () => {
  const ref = useRef<HTMLDivElement>(null);
  useGsapMoment(ref, contactArrives);
  return (
    <MarketingPageShell>
      <PageMeta
        title="Contact | Flump"
        description="Email Flump with a question or feedback, or to raise a complaint."
      />

      <Header />

      <main className={mainContent} id="main" tabIndex={-1}>
        <HeroBand
          compact
          data-testid="contact-hero"
          lead="Email us with a question or with feedback."
          orbs={<StillHeroOrbs tones={CONTACT_HERO_TONES} />}
          title="Contact Flump"
          titleId="contact-title"
        />
        <MarketingBand id="email" tone="card">
          <div className={routes} ref={ref}>
            <TiltLight data-arrive-item="">
              <SoftCard
                aria-labelledby="contact-email"
                as="section"
                className={card}
                radius="showcase"
              >
                <h2 className={cardHeading} id="contact-email">
                  Email
                </h2>
                <p className={addressLine}>
                  <a className={link} href={mailto(SUPPORT_EMAIL, SUPPORT_SUBJECT)}>
                    {SUPPORT_EMAIL}
                  </a>
                  {BUSINESS_DETAILS.supportEmail.isPlaceholder && (
                    <span className={placeholderNote}>
                      This address is a placeholder and is not monitored yet.
                    </span>
                  )}
                </p>
              </SoftCard>
            </TiltLight>
            <div data-arrive-item="">
              <StampList
                aria-label="Before you write"
                items={[
                  ...(isHelpOpen()
                    ? [
                        {
                          id: "help",
                          icon: LifeBuoy,
                          text: (
                            <>
                              <Link className={link} to={HELP_LINK.path}>
                                {HELP_LINK.name}
                              </Link>{" "}
                              has step by step guides.
                            </>
                          ),
                        },
                      ]
                    : []),
                  {
                    id: "privacy",
                    icon: Inbox,
                    text: "Privacy requests and complaints come here too.",
                  },
                  {
                    id: "leave-out",
                    icon: Lock,
                    text: "Please leave out account numbers, balances and other financial details.",
                  },
                  {
                    id: "security",
                    icon: ShieldCheck,
                    text: (
                      <>
                        To report a security issue, see{" "}
                        <Link className={link} to="/security">
                          Security and privacy
                        </Link>
                        .
                      </>
                    ),
                  },
                ]}
              />
            </div>
          </div>
        </MarketingBand>
        <MarketingBand id="delete-account">
          <section aria-labelledby="delete-account-title" className={deletion}>
            <h2 className={cardHeading} id="delete-account-title">
              {WEB_DELETE.heading}
            </h2>
            <p className={prose}>You can delete your account yourself, in the app or on the web.</p>
            <ol className={steps}>
              <li>Sign in to Flump and open Settings.</li>
              <li>Open Data, then select {WEB_DELETE.trigger}.</li>
              <li>Type DELETE to confirm.</li>
            </ol>
            <p className={prose}>{WEB_DELETE.listIntro}</p>
            <ul className={deletedList}>
              {WEB_DELETE.list(true).map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
            <p className={prose}>
              {WEB_DELETE.retention} The{" "}
              <Link className={link} to="/privacy#how-long">
                privacy notice
              </Link>{" "}
              lists anything else that is kept, and for how long.
            </p>
            {isPlusOpen() && <p className={prose}>{WEB_DELETE.storePlan}</p>}
            <p className={prose}>
              If you cannot sign in,{" "}
              <a className={link} href={mailto(SUPPORT_EMAIL, DELETE_SUBJECT)}>
                email us
              </a>{" "}
              from the address you use for Flump and ask us to delete your account.
            </p>
          </section>
        </MarketingBand>
      </main>

      <Footer />
    </MarketingPageShell>
  );
};
