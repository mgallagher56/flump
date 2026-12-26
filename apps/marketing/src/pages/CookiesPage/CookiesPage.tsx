import { COOKIES } from "@flump/product";
import { MOTION_STORAGE_KEY, SECTION_OPEN_STORAGE_KEY, THEME_STORAGE_KEY } from "@repo/ui";
import { VISIT_COUNTING_STORAGE_KEY } from "@repo/ui/analytics";
import type { FC } from "react";
import { AdvertChoice } from "../../components/AdvertChoice/AdvertChoice";
import { LegalLink, LegalPage, LegalSection } from "../../components/LegalPage/LegalPage";
import {
  VISIT_COUNT_LABEL,
  VisitCountToggle,
} from "../../components/VisitCountToggle/VisitCountToggle";
import { item, itemList, versionHistory } from "./CookiesPage.styles";

interface StoredItem {
  /** The key as it appears in the browser's storage tools. */
  name: string;
  kind: string;
  purpose: string;
  lifetime: string;
}

/**
 * Needed to do what you asked: sign-in, links you opened, and choices you made. PECR Schedule A1
 * paragraph 4 (strictly necessary). Mirrors `browser_storage` in docs/system/value-map.yaml.
 */
export const NEEDED_ITEMS: Array<StoredItem> = [
  {
    name: "__Host-wos-session",
    kind: "Cookie set by the Flump app",
    purpose: "Keeps you signed in. It is sealed, and scripts on the page cannot read it.",
    lifetime:
      'It goes when you close your browser, or sooner when you are signed out. If you turn on "Keep me signed in on this browser", it lasts up to 14 days after you last used Flump.',
  },
  {
    name: "flump_has_session",
    kind: "Cookie set by the Flump app",
    purpose: "Holds the number 1 to show that you may be signed in. It holds nothing about you.",
    lifetime:
      'It goes when you close your browser, or sooner when you are signed out. If you turn on "Keep me signed in on this browser", it lasts up to 14 days after you last used Flump.',
  },
  {
    name: "flump_web_sign_in",
    kind: "Cookie set by the Flump app",
    purpose:
      'Lets Flump sign you out by itself when you stop using it. It holds your account reference, a reference for this sign-in, when you signed in and when you last used Flump. It also holds whether you turned on "Keep me signed in on this browser". It is signed, and scripts on the page cannot read it. Your browser shows __Host- in front of its name.',
    lifetime:
      'It goes when you close your browser, or sooner when you are signed out. If you turn on "Keep me signed in on this browser", it lasts up to 14 days.',
  },
  {
    name: "flump_open",
    kind: "Cookie set by the Flump app",
    purpose:
      "Shows that Flump is open in a tab, so that closing it signs you out. It holds the number 1 and nothing about you.",
    lifetime:
      'It lasts until a minute after you close Flump, or 15 minutes after you go from Flump to another site, such as a payment page. It is removed when you sign out. If you turn on "Keep me signed in on this browser", closing Flump does not sign you out. The item then stays until you close your browser at the latest.',
  },
  {
    name: "flump_sign_in",
    kind: "Cookie set by the Flump app",
    purpose:
      "Keeps your place between asking for a sign-in code and typing it: your email address, which code is yours and the page to go to next. It is signed, and scripts on the page cannot read it. Your browser shows __Host- in front of its name.",
    lifetime: "It lasts 10 minutes or until you have signed in.",
  },
  {
    name: "flump_sign_in_device",
    kind: "Cookie set by the Flump app",
    purpose:
      "Shows that this browser has signed in to your account before, so that a stranger who asks for codes with your email address cannot stop you signing in. It holds your email address, sealed so that only Flump's servers can read it. It signs nobody in. Your browser shows __Host- in front of its name.",
    lifetime:
      "180 days after you last signed in with a code. It stays when you sign out, and is removed if you delete your account in this browser.",
  },
  {
    name: "flump_sign_in_again",
    kind: "Cookie set by the Flump app",
    purpose:
      'Remembers which page to bring you back to when you press "Sign in again". It holds the address of one of a few pages in the Flump app and nothing else, and scripts on the page cannot read it.',
    lifetime: "It lasts 10 minutes or until you are back at sign-in.",
  },
  {
    name: "flump_household_invite",
    kind: "Cookie set by the Flump app",
    purpose:
      "Holds the code from a link to join somebody's household while you sign in, so you can join. Set only when you open one. Scripts on the page cannot read it.",
    lifetime: "1 hour, or until you join or the link cannot be used, if that is sooner.",
  },
  {
    name: "flump_view_invite",
    kind: "Cookie set by the Flump app",
    purpose:
      "Holds the link to somebody's finances while you sign in, so you can open it. Set only when you open one. Scripts on the page cannot read it.",
    lifetime: "1 hour, or until you open it or the link cannot be used, if that is sooner.",
  },
  {
    name: "flump_app_sign_in",
    kind: "Cookie set by the Flump app",
    purpose:
      "Holds which AI app is signing in, and the reference of that sign-in, while you choose whether to approve it. Set only when you connect an AI app. Scripts on the page cannot read it.",
    lifetime: "1 hour, or until you approve or cancel or the sign-in ends, if that is sooner.",
  },
  {
    name: "flump_split_link",
    kind: "Cookie set by the Flump app",
    purpose:
      "Holds the code from the last expense group link you opened, so you can look at the group again. Set only when you open one. Scripts on the page cannot read it.",
    lifetime:
      "7 days, or until you join the group, sign out or the link stops working, if that is sooner.",
  },
  {
    name: "flump_plus_invite",
    kind: "Cookie set by the Flump app",
    purpose:
      "Holds the link to somebody's plan for two while you sign in, so the page can show what the link offers. Needed for the link to work.",
    lifetime: "1 hour, or until you accept or the link cannot be used, if that is sooner.",
  },
  {
    name: "flump_example",
    kind: "Cookie set by the Flump app",
    purpose:
      "Remembers which example you chose to look around with. It holds the example's name and nothing about you. Set only when you choose one. Scripts on the page cannot read it.",
    lifetime: "Until you leave the example, sign in or close your browser.",
  },
  {
    name: "flump_ai_set_up",
    kind: "Session storage in the Flump app",
    purpose:
      "Keeps your place while you set up with an AI app. It holds the app you picked, which steps you have done and your account reference, never your figures. Set only when you pick an app or go on to the next step.",
    lifetime: "Until you finish or leave that set-up, sign out or close the tab.",
  },
  {
    name: "flump_view_access_draft",
    kind: "Session storage in the Flump app",
    purpose:
      "Keeps what you ticked while you sign in again to give or change view-only access. It never holds the other person's email address.",
    lifetime: "15 minutes, or until the page reads it, you sign out or close the tab.",
  },
  {
    name: THEME_STORAGE_KEY,
    kind: "Local storage on this site and in the Flump app",
    purpose: "Remembers that you chose the light or the dark theme. Set only when you choose one.",
    lifetime: 'Until you choose "System theme" again, which removes it.',
  },
  {
    name: MOTION_STORAGE_KEY,
    kind: "Local storage on this site and in the Flump app",
    purpose:
      'Remembers that you pressed "Reduce motion" on this site or "Pause motion" in the Flump app, so the motion you stopped stays stopped on later pages and visits. The site and the app each keep their own. Set only when you press one.',
    lifetime: "Until you press the same button again, which removes it.",
  },
  {
    name: SECTION_OPEN_STORAGE_KEY,
    kind: "Local storage in the Flump app",
    purpose:
      "Remembers which page sections you opened or closed and whether you collapsed the side menu, so they stay that way when you come back. It holds section names only, never your figures. Set only when you open or close one.",
    lifetime:
      "Until you put them back as they were or clear your browser's site data. It stays when you sign out.",
  },
  {
    name: "react-router-manifest-version",
    kind: "Session storage in the Flump app",
    purpose:
      "Remembers that a page has just reloaded to pick up a new version of Flump, so that it does not keep reloading. It holds a code for that version and nothing about you.",
    lifetime: "Until the app next loads a page normally or you close the tab.",
  },
  {
    name: VISIT_COUNTING_STORAGE_KEY,
    kind: "Local storage on this site and in the Flump app",
    purpose: `Remembers that you pressed "${VISIT_COUNT_LABEL}" on this site or switched off "Count my visits" in the Flump app, so your visits are not counted. The site and the app each keep their own. Set only when you do.`,
    lifetime: "Until you press the same button again or switch counting back on, which removes it.",
  },
  {
    name: "flump_onboarding_seed",
    kind: "Cookie and local storage",
    purpose:
      "Carries the salary you typed into the pay calculator on this site into account setup. Not used at the moment.",
    lifetime:
      "The cookie lasts 1 hour. The stored copy stays until you clear it or sign out of the Flump app.",
  },
];

export const ADVERT_ITEMS: Array<StoredItem> = [
  {
    name: COOKIES.advert,
    kind: "Cookie on this site and in the Flump app",
    purpose:
      'Holds the name of the advert you came from if you accept, or the word "no" if you reject it. It says nothing else about you.',
    lifetime:
      "30 days if you accept, or until you create an account if that is sooner. Six months if you reject it.",
  },
];

const Items: FC<{ items: Array<StoredItem>; label: string }> = ({ items, label }) => (
  <dl aria-label={label} className={itemList()}>
    {items.map((stored) => (
      <div className={item()} data-storage-key={stored.name} key={stored.name}>
        <dt>
          <code>{stored.name}</code>
        </dt>
        <dd>{stored.kind}</dd>
        <dd>{stored.purpose}</dd>
        <dd>{stored.lifetime}</dd>
      </div>
    ))}
  </dl>
);

export const CookiesPage: FC = () => (
  <LegalPage
    description="Every cookie and browser storage item Flump uses, what each is for, how long it lasts, and how to stop your visits being counted."
    intro="What Flump keeps in your browser, what each item is for, and how to stop your visits being counted."
    page="cookies"
  >
    <LegalSection id="summary" title="The short version">
      <ul>
        <li>
          Flump uses one cookie to remember which advert brought you here, and only if you accept
          it. It uses no other advertising, tracking or analytics cookies.
        </li>
        <li>
          No other company&apos;s trackers are loaded on this site or in the Flump app. The Flump
          app&apos;s sign-in page loads one security check from Cloudflare, described below.
        </li>
        <li>
          Flump counts visits to this site, the Flump app and our phone app with its own tool,
          without cookies. You can turn this off.
        </li>
        <li>
          Flump keeps a few items it needs to sign you in and remember your choices. The law does
          not ask for your consent for these. We ask you only if you come from one of our adverts.
        </li>
      </ul>
    </LegalSection>

    <LegalSection id="needed" title="Items Flump needs">
      <p>
        These are needed to do what you asked for: sign in, open a link someone gave you, or keep a
        choice you made. One stops a page reloading again and again after an update. They cannot be
        switched off here. You can clear them in your browser, which signs you out.
      </p>
      <Items items={NEEDED_ITEMS} label="Items Flump needs" />
      <p>
        You sign in on a page of the Flump app, or on one run by our sign-in provider, WorkOS, at
        its own web address. That one sets the cookies WorkOS needs to sign you in.
      </p>
      <p>
        Flump&apos;s own sign-in page also loads a check from Cloudflare that you are a person and
        not a program. The check reads details of your browser and device. It is there for security
        only, so the law does not ask for your consent. Cloudflare may keep items at its own web
        address in your browser to do it.
      </p>
    </LegalSection>

    <LegalSection id="counting-visits" title="Counting visits">
      <p>
        Flump counts visits to this site, to the Flump app and to our phone app, to learn which
        pages and parts of Flump are used. It uses its own counting tool, Umami, and sets no cookie.
      </p>
      <p>Each time you open a page, the tool receives:</p>
      <ul>
        <li>the page address, without anything after a question mark or a hash sign</li>
        <li>
          the site you came from, if your browser says, kept only as that site&apos;s address
          without the page
        </li>
        <li>your browser, operating system, type of device, screen size and language</li>
        <li>your country, region and city, worked out from your internet address</li>
        <li>
          a few named actions, such as pressing &quot;Get started&quot; or finishing setup, with the
          page or step they happened on
        </li>
      </ul>
      <p>
        Your internet address and browser are used to make a visitor code that changes every day, so
        the tool does not link your visits from one day to the next. Your internet address is not
        kept.
      </p>
      <p>
        The tool never receives your figures, your name, your email address or page titles. In the
        Flump app, codes in page addresses are removed before anything is sent.
      </p>
      <p>
        Our phone app sends less: the name of the screen, your phone&apos;s system and its main
        version number, whether it is a phone or a tablet, and your language. It sends no screen
        size and no site you came from, and nothing until you sign in.
      </p>
      <p>
        The tool runs on Flump&apos;s own service, hosted by Railway in the Netherlands. The counts
        are shared with no one else and kept for 25 months.
      </p>
      <p>To stop your visits being counted, do any of these:</p>
      <ul>
        <li>press &quot;{VISIT_COUNT_LABEL}&quot; below, for this site in this browser</li>
        <li>
          in the Flump app, press &quot;Privacy choices&quot; in Settings, under &quot;Data and
          export&quot;, then switch off &quot;Count my visits&quot;
        </li>
        <li>
          turn on Do Not Track or Global Privacy Control in your browser, which covers this site and
          the Flump app
        </li>
        <li>
          in our phone app, switch off &quot;Count my visits&quot; in Settings, under
          &quot;Data&quot;. That choice is kept on your phone. If you delete the app and install it
          again, switch it off again
        </li>
      </ul>
      <VisitCountToggle />
    </LegalSection>

    <LegalSection id="adverts" title="If you came from an advert">
      <p>
        Each of our adverts has a name, such as &quot;meta-budget-jan&quot;, and its link carries
        that name. Everyone who sees the advert gets the same name, so it says nothing about you.
      </p>
      <p>
        If you accept, a cookie remembers the name for 30 days, or until you create an account if
        that is sooner. If you reject it, we remember only that, for six months, so that we do not
        ask again. If you do not answer, we keep nothing in your browser.
      </p>
      <p>
        If you create an account, we save the advert&apos;s name with it, unless you pressed
        &quot;Reject&quot;. We save it even if you did not answer. We do not ask, and we save
        nothing, if your browser asks sites not to track you. We do not share the name for
        advertising.
      </p>
      <Items items={ADVERT_ITEMS} label="The item for adverts" />
      <p>
        You can change your answer here at any time. If you already have an account, this button
        does not remove the name from it: do that in Settings, under &quot;Privacy choices&quot;.
      </p>
      <AdvertChoice />
    </LegalSection>

    <LegalSection id="clearing" title="Clearing what is stored">
      <p>
        Your browser&apos;s settings let you see and delete cookies and site data for any site.
        Signing out of Flump removes the cookies that keep you signed in. Private or incognito
        windows clear everything when you close them.
      </p>
      <p>
        The <LegalLink to="/privacy">privacy notice</LegalLink> covers the data Flump holds on its
        servers.
      </p>
    </LegalSection>

    <LegalSection id="changes" title="Changes to this page">
      <p>When Flump starts or stops using an item, this page and its version change with it.</p>
      <ul className={versionHistory()}>
        <li>
          Version 0.16, 26 December 2026: adds the item that holds an AI app&apos;s sign-in while
          you choose whether to approve it.
        </li>
        <li>
          Version 0.15, 26 December 2026: adds the two items that let the Flump app sign you out by
          itself. The items that keep you signed in now go when you close your browser, unless you
          ask Flump to keep you signed in.
        </li>
        <li>
          Version 0.14, 26 December 2026: adds the cookie that remembers which advert brought you
          here, if you accept it, and how to change your answer.
        </li>
        <li>
          Version 0.13, 26 December 2026: removes the optional items and their switch. Flump no
          longer keeps your scroll position, which illustrations have moved or how many setup steps
          were done. Flump still remembers the sections you open or close, and you can no longer
          switch that off. Adds the item that stops a page reloading again and again after an
          update.
        </li>
        <li>
          Version 0.12, 25 December 2026: adds the item that holds a link to somebody&apos;s
          finances, and the item that keeps what you ticked for view-only access.
        </li>
        <li>
          Version 0.11, 25 December 2026: adds the item that keeps your place while you set up with
          an AI app.
        </li>
        <li>
          Version 0.10, 25 December 2026: adds the item that remembers which example you chose to
          look around with.
        </li>
        <li>
          Version 0.9, 24 December 2026: adds the item that holds a link to join somebody&apos;s
          household.
        </li>
        <li>
          Version 0.8, 23 December 2026: adds Flump&apos;s own sign-in page: the two items it keeps
          and the check from Cloudflare. Adds the item that brings you back after &quot;Sign in
          again&quot;. Removes the item for invites, which Flump no longer uses.
        </li>
        <li>
          Version 0.7, 23 December 2026: adds the item that holds the link to somebody&apos;s plan
          for two.
        </li>
        <li>
          Version 0.6, 23 December 2026: adds the item that remembers the last expense group link
          you opened.
        </li>
        <li>
          Version 0.5, 21 December 2026: adds counting visits to this site, the Flump app and our
          phone app with Flump&apos;s own tool, without cookies, and the item that remembers if you
          turned it off.
        </li>
        <li>
          Version 0.4, 9 December 2026: adds the optional item that remembers which page sections
          you opened or closed in the Flump app.
        </li>
        <li>
          Version 0.3, 2 December 2026: the motion item is now also used by the Flump app, for its
          &quot;Pause motion&quot; button.
        </li>
        <li>
          Version 0.2, 28 November 2026: adds the item that remembers &quot;Reduce motion&quot;.
        </li>
        <li>Version 0.1, 25 November 2026: first version, for the test phase.</li>
      </ul>
    </LegalSection>
  </LegalPage>
);
