/**
 * Settings words (E12 S9, plan 9.10), copied from web so both apps say the same: the settings tabs
 * (`settings-tabs.ts`), `ProfileTab`, `NetWorthChoices`, `CheckInDaySetting`, `SecurityTab`,
 * web's conflict message (`services/conflict.ts`) and the colour theme choice
 * (`ThemeToggle`). Web's `settingsCopyParity.test.tsx` pins each one to web's own. The words only
 * the app needs (This phone, the website links) follow web's style. Replaced by `packages/copy`
 * when P5 lands.
 *
 * Copy guide rules: plain en-GB, sentence case, no exclamation marks. The net worth choices state
 * what each one does and never suggest which is better (advice policy R1).
 */
import type { SectionSwitchKey } from "@flump/api-contract";
import { currencySymbol, ordinalDay } from "@flump/format";
import type { ThemePreference } from "../device/themePreference";
import { deviceNoun, thisDevice, thisDeviceStart, yourDevices } from "./device";
import type { DeviceNoun } from "./device";

export const SETTINGS = {
  /** Web's drawer row and page title (`settings` in common.json). */
  title: "Settings",
  /** Web's tab names, in web's order, with the app's own groups. */
  profile: "Profile",
  preferences: "Preferences",
  /** The page of choices kept on the device: "This phone", "This iPad" or "This device". */
  get phone() {
    return thisDeviceStart();
  },
  connectAi: "Connect AI",
  security: "Security",
  data: "Data",
} as const;

/**
 * The lasting Reduce motion choice (app redesign A9, G6): web's `MotionSetting` card and the
 * header's `PauseMotionButton`, in web's words.
 */
export const MOTION = {
  title: "Motion",
  reduce: "Reduce motion",
  hint: "Stops the slow movement of the decorative orbs in page headers. Your figures never move either way.",
  /** Shown in place of the hint while the phone already asks for reduced motion. */
  systemHint: "Your device already asks for reduced motion.",
  /** The header button's name. */
  pause: "Pause motion",
} as const;

/** What a save says, as web's Profile tab. */
export const SAVE = {
  /** Web's `PROFILE_SAVED_MESSAGE`. */
  saved: "Saved",
  /** Web's `PROFILE_SAVE_FAILED` (also the net worth and check-in day errors). */
  failed: "We could not save that change. Nothing has changed. Try again.",
  /** Web's Sections you use errors, one per switch, each naming the switch. */
  sectionFailed: {
    tax: "We could not change the Self Assessment section. Nothing has changed. Try again.",
    mortgage:
      "We could not change the Property and mortgage section. Nothing has changed. Try again.",
    landlord:
      "We could not change the Landlord and buy to let section. Nothing has changed. Try again.",
    invoicing:
      "We could not change the Self-employed and business invoicing section. Nothing has changed. Try again.",
  } satisfies Record<SectionSwitchKey, string>,
  /** Web's `CONFLICT_MESSAGE`: refused with 412, the saved profile read again. */
  conflict:
    "We did not save this because it was changed somewhere else. The latest version is now loaded. Check it and save again.",
} as const;

export const PROFILE = {
  /** Web's "Your details" section. */
  detailsTitle: "Your details",
  firstName: "First name",
  lastName: "Last name",
  /**
   * Web's `NET_WORTH_CHOICES_TITLE`, `PROPERTY_CHOICE_LABEL`, `STUDENT_LOAN_CHOICE_LABEL`,
   * `PENSION_CHOICE_LABEL`.
   */
  netWorthTitle: "What counts in your net worth",
  countProperty: "Count property you own, less the mortgage on it",
  countStudentLoan: "Count your student loan as a debt",
  countPension: "Count your pensions in what you own",
  /** Web's `NET_WORTH_CHOICES_HELPER`. */
  netWorthHelper:
    "Other debts, including loans secured on your home, always count. Changes are saved straight away.",
  /** Web's `CHECK_IN_SETTING_TITLE`, `CHECK_IN_DAY_LABEL`, `CHECK_IN_DAY_HINT`. */
  checkInTitle: "Monthly check-in",
  checkInDay: "Check-in day",
  checkInDayHint: "In months with fewer days, the check-in falls on the last day of the month.",
  /**
   * Web's "Sections you use" section. Its four switches show the shared switch copy
   * (SECTION_SWITCH_COPY) through `SectionSwitchList`, as web's do.
   */
  sectionsTitle: "Sections you use",
  sectionsDescription: "Turn on extra sections for your menu and dashboard.",
  /**
   * The rest of web's Profile tab that the app does not edit yet. Shown whatever the build's
   * configuration, so the page says it even when the link can only say "Open the Flump website".
   */
  moreOnWebsite:
    "You can change your picture, year of birth and partner mode on the Flump website for now.",
  /** The website link's words: it opens web's Profile page. */
  openOnWebsite: "Open Profile on the website",
  loading: "Loading your profile",
} as const;

/** Profile's money basics card: what the person has saved for pay, tax region, birth year and partner mode. */
export const PROFILE_BASICS = {
  title: "Your money basics",
  pay: "Pay",
  taxRegion: "Tax region",
  birthYear: "Year of birth",
  partner: "Partner mode",
  notSet: "Not set",
  on: "On",
  off: "Off",
  editPay: "Edit pay details",
  /** Read after the name: it moves to the Income tab, whose sheet also holds the tax region. */
  editPayHint: "Opens Income, where you can change your pay and tax region.",
  salaryYearly: (formatted: string) => `${formatted} a year`,
  takeHomeMonthly: (formatted: string) => `${formatted} take-home a month`,
} as const;

/** "1st" to "31st", as web's check-in day list (`ordinalDay` from `@flump/format`). */
export const checkInDayLabel = (day: number): string => ordinalDay(day);

export const SECURITY = {
  /** Web's "How you sign in" section. */
  title: "How you sign in",
  /** Web's account email label, and what it shows while loading or when unavailable. */
  email: "Account email",
  emailLoading: "Loading your email…",
  emailNotSet: "Your email cannot be shown here right now.",
  /** Web's button. In the app it opens the website, which emails the link. */
  changePassword: "Change password",
  /** The app never shows or takes a password, so the line says where it happens. */
  changePasswordLine: "You change your password on the Flump website, which emails you a link.",
  /** Restored without reaching Flump. */
  offline: "Changing your password needs a connection.",
} as const;

export const PHONE = {
  /** Web's `ThemeToggle` group name. */
  themeTitle: "Colour theme",
  get themeHint() {
    return `System follows ${yourDevices()} setting. Your choice stays on ${thisDevice()}.`;
  },
  system: "System",
  light: "Light",
  dark: "Dark",
} as const;

/**
 * Hide amounts' hint on each device, written out whole: with the noun filled in, the copy check
 * would see only "Home and Accounts" and read the line as title case.
 */
const HIDE_AMOUNTS_HINT: Readonly<Record<DeviceNoun, string>> = {
  phone:
    "Hides the figures on Home and Accounts on this phone. The check-in and anything you are editing stay readable.",
  iPad: "Hides the figures on Home and Accounts on this iPad. The check-in and anything you are editing stay readable.",
  device:
    "Hides the figures on Home and Accounts on this device. The check-in and anything you are editing stay readable.",
};

/**
 * Hide amounts on This phone (E12 S18), mobile only: web has no such switch. The mask is the same
 * length whatever the figure, so it gives nothing away, and a screen reader hears "Hidden".
 */
export const HIDE_AMOUNTS = {
  label: "Hide amounts",
  get hint() {
    return HIDE_AMOUNTS_HINT[deviceNoun()];
  },
  /** Android only: the guard sets FLAG_SECURE while hide amounts is on. */
  screenshotsOff: "While this is on, screenshots are off and the app switcher shows a blank card.",
  /** Drawn in place of every amount on Home and the Accounts list while hidden. */
  get mask() {
    return `${currencySymbol()}••••`;
  },
  /** What a screen reader hears in place of an amount, and the trend bars' summary. */
  spoken: "Hidden",
} as const;

/** Web's segmented `ThemeToggle` names for the menu's icon switch (System, Light, Dark). */
export const THEME_SWITCH = {
  system: "System theme",
  light: "Light theme",
  dark: "Dark theme",
} as const;

/**
 * The colour theme choices in web's order (`ThemeToggle`): This phone's rows. The menu's switch
 * (`ThemeSwitch`, More and the sidebar) writes the same stored choice.
 */
export const THEME_OPTIONS: ReadonlyArray<{ value: ThemePreference; label: string }> = [
  { value: "system", label: PHONE.system },
  { value: "light", label: PHONE.light },
  { value: "dark", label: PHONE.dark },
];

/** Local monthly check-in day reminder on Preferences (device-only, mobile only). */
export const CHECK_IN_REMINDER = {
  label: "Remind me on check-in day",
  get hint() {
    return `Sends a reminder on ${thisDevice()} at 9am on your check-in day.`;
  },
  get permissionDenied() {
    return `Notifications are off for Flump. Allow them in ${yourDevices()} settings to turn on reminders.`;
  },
  get openPhoneSettings() {
    return `Open ${deviceNoun()} settings`;
  },
  notificationTitle: "Time for your monthly check-in",
  notificationBody: "Update your balances to see how your net worth has changed.",
  channelName: "Monthly check-in",
} as const;

/**
 * Web's Phone tabs section in Settings, word for word (`PhoneTabsSetting.tsx`), except that the
 * description's second sentence names the other place the choice applies: on the phone, the website.
 */
/** The plus menu's "Your quick actions", picked in Settings beside Phone tabs (web's words). */
export const QUICK_ACTIONS = {
  title: "Quick actions",
  description:
    "On a phone, the round plus button above the bar opens a menu. It lists the main actions of the page you are on and up to four quick actions.",
  choiceLine: "Choose them here. The Flump website uses the same choice.",
  slotLabels: ["First action", "Second action", "Third action", "Fourth action"] as const,
  none: "None",
  defaultButton: "Use the default actions",
  switchedOff: "(switched off)",
  switchedOffNote: "A quick action for a page you have switched off is not shown in the menu.",
} as const;

export const PHONE_TABS = {
  title: "Phone tabs",
  description:
    "Choose the three tabs between Home and More on your phone's bar. The Flump website uses the same choice.",
  slotLabels: ["Second tab", "Third tab", "Fourth tab"] as const,
  defaultButton: "Use the default tabs",
  switchedOff: "(switched off)",
  switchedOffNote:
    "A page you have switched off is not shown on the bar. Another page takes its place until you switch it on.",
} as const;

/**
 * "Count my visits" on each device, written out whole, as Hide amounts' hint: web's
 * `VisitCountSetting` words with "this browser" made the device in the person's hand.
 */
const VISIT_COUNT_HINT: Readonly<Record<DeviceNoun, string>> = {
  phone:
    "Flump counts which pages are used, without cookies, and never sends your figures. This choice is for this phone only.",
  iPad: "Flump counts which pages are used, without cookies, and never sends your figures. This choice is for this iPad only.",
  device:
    "Flump counts which pages are used, without cookies, and never sends your figures. This choice is for this device only.",
};
const VISIT_COUNT_ON: Readonly<Record<DeviceNoun, string>> = {
  phone: "On. Your visits on this phone are counted.",
  iPad: "On. Your visits on this iPad are counted.",
  device: "On. Your visits on this device are counted.",
};
const VISIT_COUNT_OFF: Readonly<Record<DeviceNoun, string>> = {
  phone: "Off. Your visits on this phone are not counted.",
  iPad: "Off. Your visits on this iPad are not counted.",
  device: "Off. Your visits on this device are not counted.",
};
const VISIT_COUNT_UNKNOWN: Readonly<Record<DeviceNoun, string>> = {
  phone: "Your choice cannot be read on this phone just now, so nothing is counted.",
  iPad: "Your choice cannot be read on this iPad just now, so nothing is counted.",
  device: "Your choice cannot be read on this device just now, so nothing is counted.",
};

/**
 * Counting visits on Settings, Data (privacy notice 0.11), as web's `VisitCountSetting` in its
 * privacy choices: the switch's label and link are web's own words.
 */
export const VISIT_COUNT = {
  label: "Count my visits",
  get hint() {
    return VISIT_COUNT_HINT[deviceNoun()];
  },
  get on() {
    return VISIT_COUNT_ON[deviceNoun()];
  },
  get off() {
    return VISIT_COUNT_OFF[deviceNoun()];
  },
  /** While the stored choice cannot be read (a locked iPhone): not an objection, and not counted. */
  get unknown() {
    return VISIT_COUNT_UNKNOWN[deviceNoun()];
  },
  link: "How counting visits works",
} as const;
