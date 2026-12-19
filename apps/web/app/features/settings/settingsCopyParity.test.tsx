// @vitest-environment node

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { SECTION_SWITCH_COPY } from "@flump/api-contract";
import { ThemeToggle } from "@repo/ui";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vite-plus/test";
import {
  CHECK_IN_DAY_ERROR,
  CHECK_IN_DAY_HINT,
  CHECK_IN_DAY_LABEL,
  CHECK_IN_DAY_SAVED,
  CHECK_IN_SETTING_TITLE,
  ordinalDay,
} from "~/features/settings/components/CheckInDaySetting/CheckInDaySetting";
import {
  NET_WORTH_CHOICES_ERROR,
  NET_WORTH_CHOICES_HELPER,
  NET_WORTH_CHOICES_TITLE,
  PENSION_CHOICE_LABEL,
  PROPERTY_CHOICE_LABEL,
  STUDENT_LOAN_CHOICE_LABEL,
} from "~/features/settings/components/NetWorthChoices/NetWorthChoices";
import {
  PHONE_TAB_SLOT_LABELS,
  PHONE_TABS_DEFAULT_BUTTON,
  PHONE_TABS_DESCRIPTION,
  PHONE_TABS_SWITCHED_OFF,
  PHONE_TABS_SWITCHED_OFF_NOTE,
  PHONE_TABS_TITLE,
} from "~/features/settings/components/PhoneTabsSetting/PhoneTabsSetting";
import {
  PROFILE_SAVE_FAILED,
  PROFILE_SAVED_MESSAGE,
} from "~/features/settings/components/ProfileSections/ProfileSections";
import { QUICK_ACTIONS_DESCRIPTION } from "~/features/settings/components/QuickActionsSetting/QuickActionsSetting";
import { SectionsYouUse } from "~/features/settings/components/SectionsYouUse/SectionsYouUse";
import { settingsTabItems } from "~/features/settings/settings-tabs";
import { CONFLICT_MESSAGE } from "~/services/conflict";
import enCommon from "../../../public/locales/en/common.json";

/**
 * The mobile app's Settings say what web's Settings say (E12 S9, plan 9.10). The app keeps its words
 * in `apps/mobile/src/copy/settings.ts`; this test, run by web's suite so a web-only change fails at
 * once, pins them to web's own constants, and to the words web writes inline in its components. The
 * mobile file sits outside this project, so it is loaded by path (as `homeCopyParity.test.tsx`).
 */
const MOBILE_COPY = new URL("../../../../mobile/src/copy/settings.ts", import.meta.url);

type ThemePreference = "system" | "light" | "dark";
interface MobileSettings {
  SETTINGS: Record<string, string>;
  SAVE: Record<string, string> & { sectionFailed: Record<string, string> };
  PROFILE: Record<string, string>;
  SECURITY: Record<string, string>;
  PHONE: Record<string, string>;
  PHONE_TABS: Record<string, string> & { slotLabels: ReadonlyArray<string> };
  QUICK_ACTIONS: Record<string, string>;
  checkInDayLabel(day: number): string;
  THEME_SWITCH: Record<ThemePreference, string>;
}

const load = async () =>
  (await import(/* @vite-ignore */ fileURLToPath(MOBILE_COPY))) as MobileSettings;

const source = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const EN: Record<string, string> = enCommon;
/** A description's first sentence, up to and including its first full stop. */
const firstSentence = (text: string) => text.slice(0, text.indexOf(".") + 1);

describe("the mobile Settings say what web's Settings say", () => {
  it("the list's title and pages are web's drawer row, Profile page and tabs, in web's order", async () => {
    const { SETTINGS } = await load();
    expect(SETTINGS.title).toBe(EN.settings);
    const web = settingsTabItems(false).map((tab) => tab.label);
    // Web split Profile out into its own page and gave Settings General and Connect AI tabs
    // (December 2026); the app keeps Profile, Security and Data in one list, and has Connect AI
    // and its phone settings as its own pages. Its Profile row is web's Profile page.
    expect(web).toEqual(["General", "Security", "Connect AI", "Data"]);
    expect(source("./components/ProfilePage/ProfilePage.tsx")).toContain(
      `title="${SETTINGS.profile}"`,
    );
    expect([SETTINGS.security, SETTINGS.data]).toEqual([web[1], web[3]]);
  });

  it("a save's words: Saved, the failure and the change made somewhere else", async () => {
    const { SAVE } = await load();
    expect(SAVE.saved).toBe(PROFILE_SAVED_MESSAGE);
    expect(SAVE.saved).toBe(CHECK_IN_DAY_SAVED);
    expect(SAVE.failed).toBe(PROFILE_SAVE_FAILED);
    expect(SAVE.failed).toBe(NET_WORTH_CHOICES_ERROR);
    expect(SAVE.failed).toBe(CHECK_IN_DAY_ERROR);
    expect(SAVE.conflict).toBe(CONFLICT_MESSAGE);
    // One failure line per section switch, each as web's Sections you use writes it.
    const sections = source("./components/SectionsYouUse/SectionsYouUse.tsx");
    expect(Object.keys(SAVE.sectionFailed)).toEqual(["tax", "mortgage", "landlord", "invoicing"]);
    for (const message of Object.values(SAVE.sectionFailed)) {
      expect(sections).toContain(`"${message}"`);
    }
  });

  it("the net worth choices, word for word", async () => {
    const { PROFILE } = await load();
    expect(PROFILE.netWorthTitle).toBe(NET_WORTH_CHOICES_TITLE);
    expect(PROFILE.countProperty).toBe(PROPERTY_CHOICE_LABEL);
    expect(PROFILE.countStudentLoan).toBe(STUDENT_LOAN_CHOICE_LABEL);
    expect(PROFILE.countPension).toBe(PENSION_CHOICE_LABEL);
    expect(PROFILE.netWorthHelper).toBe(NET_WORTH_CHOICES_HELPER);
  });

  it("the check-in day: title, label, hint, and the 1st to the 31st", async () => {
    const { PROFILE, checkInDayLabel } = await load();
    expect(PROFILE.checkInTitle).toBe(CHECK_IN_SETTING_TITLE);
    expect(PROFILE.checkInDay).toBe(CHECK_IN_DAY_LABEL);
    expect(PROFILE.checkInDayHint).toBe(CHECK_IN_DAY_HINT);
    const days = Array.from({ length: 31 }, (_, i) => i + 1);
    expect(days.map(checkInDayLabel)).toEqual(days.map(ordinalDay));
  });

  it("the details and Sections you use, as ProfileSections and SectionsYouUse write them", async () => {
    const { PROFILE } = await load();
    const details = source("./components/ProfileSections/ProfileSections.tsx");
    for (const words of [
      `title="${PROFILE.detailsTitle}"`,
      `label="${PROFILE.firstName}"`,
      `label="${PROFILE.lastName}"`,
    ]) {
      expect(details).toContain(words);
    }
    const tab = source("./components/SectionsYouUse/SectionsYouUse.tsx");
    for (const words of [
      `title="${PROFILE.sectionsTitle}"`,
      `description="${PROFILE.sectionsDescription}"`,
    ]) {
      expect(tab).toContain(words);
    }
  });

  it("the section switches: both apps say the shared switch copy", async () => {
    // The app's switches (Settings and the tour) draw the shared copy itself, as web's do
    // (coordinator, 16 Dec 2026), so there are no app words to pin: its list reads the contract.
    const appList = readFileSync(
      new URL(
        "../../../../mobile/src/components/SectionSwitchList/SectionSwitchList.tsx",
        import.meta.url,
      ),
      "utf8",
    );
    expect(appList).toContain("const copy = SECTION_SWITCH_COPY[key];");
    // Web's Sections you use shows the same shared copy on its Self Assessment switch.
    const markup = renderToStaticMarkup(
      createElement(SectionsYouUse, {
        profile: { enabledPages: [], dashboardWidgets: [] },
        switches: ["tax"],
        onSave: async () => undefined,
      }),
    );
    expect(markup).toContain(`>${SECTION_SWITCH_COPY.tax.label}<`);
    expect(markup).toContain(`>${SECTION_SWITCH_COPY.tax.description}<`);
  });

  it("Phone tabs: web's words, but the app's description names the website where web's names the app", async () => {
    const { PHONE_TABS } = await load();
    expect(PHONE_TABS.title).toBe(PHONE_TABS_TITLE);
    expect(PHONE_TABS.slotLabels).toEqual(PHONE_TAB_SLOT_LABELS);
    expect(PHONE_TABS.defaultButton).toBe(PHONE_TABS_DEFAULT_BUTTON);
    expect(PHONE_TABS.switchedOff).toBe(PHONE_TABS_SWITCHED_OFF);
    expect(PHONE_TABS.switchedOffNote).toBe(PHONE_TABS_SWITCHED_OFF_NOTE);
    // The first sentence is web's own; the second points at the other place the choice applies.
    expect(firstSentence(PHONE_TABS.description)).toBe(firstSentence(PHONE_TABS_DESCRIPTION));
    expect(PHONE_TABS_DESCRIPTION).toBe(
      "Choose the three tabs between Home and More on your phone's bar. The Flump app uses the same choice.",
    );
    expect(PHONE_TABS.description).toBe(
      "Choose the three tabs between Home and More on your phone's bar. The Flump website uses the same choice.",
    );
  });

  it("Quick actions: web's words, but the app's last sentence names the website where web's names the app", async () => {
    const { QUICK_ACTIONS } = await load();
    const shared =
      "On a phone, the round plus button above the bar opens a menu. It lists the main actions of the page you are on and up to four quick actions. Choose them here.";
    expect(QUICK_ACTIONS_DESCRIPTION).toBe(`${shared} The Flump app uses the same choice.`);
    // The app shows the description under the section title and the rest above the pickers.
    expect(`${QUICK_ACTIONS.description} ${QUICK_ACTIONS.choiceLine}`).toBe(
      `${shared} The Flump website uses the same choice.`,
    );
  });

  it("Security: the section, the email label and Change password, as SecurityTab writes them", async () => {
    const { SECURITY } = await load();
    const tab = source("./components/SecurityTab/SecurityTab.tsx");
    expect(tab).toContain(`title="${SECURITY.title}"`);
    expect(tab).toContain(`>${SECURITY.email}</p>`);
    expect(tab).toContain(`email || "${SECURITY.emailNotSet}"`);
    expect(tab).toContain(`${SECURITY.changePassword}\n            </Button>`);
  });

  it.each(["system", "light", "dark"] as const)(
    "the menu's theme switch names %s as web's ThemeToggle names it",
    async (value) => {
      const { THEME_SWITCH } = await load();
      const markup = renderToStaticMarkup(
        createElement(ThemeToggle, { preference: "system", onChange: () => {} }),
      );
      expect(markup).toContain(`aria-label="${THEME_SWITCH[value]}"`);
      expect(markup).toContain(`data-testid="theme-toggle-${value}"`);
    },
  );

  it("This phone's colour theme group has web's name", async () => {
    const { PHONE } = await load();
    const markup = renderToStaticMarkup(
      createElement(ThemeToggle, { preference: "system", onChange: () => {} }),
    );
    expect(markup).toContain(`aria-label="${PHONE.themeTitle}"`);
  });
});
