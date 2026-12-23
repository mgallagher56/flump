/**
 * The Settings and Profile words, read by web's settings pages and the phone's Settings screens
 * (E12 S9, plan 9.10), so an edit here changes both. Words only one app shows say "Web." or
 * "Phone." on their line. The words for the theme choice are written again in `@repo/ui`'s
 * `ThemeToggle`, which may not depend on this package; web's `themeToggleNames.test.tsx` holds
 * them together.
 *
 * Copy guide rules: plain en-GB, sentence case, no exclamation marks. The net worth choices state
 * what each one does and never suggest which is better (advice policy R1).
 */
import type { SettingsSwitchKey } from "@flump/api-contract";
import { ordinalDay } from "@flump/format";
import { CONFLICT_MESSAGE, SAVE_FAILED, SAVED } from "./conflict.js";
import { amountMask, deviceNoun, thisDevice, thisDeviceStart, yourDevices } from "./device.js";
import type { DeviceNoun } from "./device.js";
import { NET_WORTH_CHOICES } from "./netWorthChoices.js";

/** The stored colour theme choice; System follows the device. */
export type ThemePreference = "system" | "light" | "dark";

export const SETTINGS = {
  /** The page title. */
  title: "Settings",
  /** The pages' names; `preferences` and `phone` are the phone's. */
  profile: "Profile",
  preferences: "Preferences",
  /** The page of choices kept on the device: "This phone", "This iPad" or "This device". */
  get phone() {
    return thisDeviceStart();
  },
  connectAi: "Connect AI",
  security: "Security",
  /** Phone. Listed only for someone in a household; web has a Household tab. */
  household: "Household",
  data: "Data",
} as const;

/**
 * The lasting Reduce motion choice (app redesign A9, G6): web's `MotionSetting` card and the
 * header's pause button.
 */
export const MOTION = {
  title: "Motion",
  /** Web. */
  description: "How much moves on the page.",
  reduce: "Reduce motion",
  hint: "Stops the slow movement of the decorative orbs in page headers. Your figures never move either way.",
  /** Shown in place of the hint while the phone already asks for reduced motion. */
  systemHint: "Your device already asks for reduced motion.",
  /** The header button's name. */
  pause: "Pause motion",
} as const;

/** What a save says. */
export const SAVE = {
  saved: SAVED,
  /** Also the net worth and check-in day errors. */
  failed: SAVE_FAILED,
  /** The Sections you use errors, one per switch, each naming the switch. */
  sectionFailed: {
    debt: "We could not change the Cards and loans section. Nothing has changed. Try again.",
    pension:
      "We could not change the Pension and retirement section. Nothing has changed. Try again.",
    tax: "We could not change the Self Assessment section. Nothing has changed. Try again.",
    mortgage:
      "We could not change the Property and mortgage section. Nothing has changed. Try again.",
    landlord:
      "We could not change the Landlord and buy to let section. Nothing has changed. Try again.",
    invoicing:
      "We could not change the Self-employed and business invoicing section. Nothing has changed. Try again.",
    splitCosts: "We could not change the Group expenses section. Nothing has changed. Try again.",
  } satisfies Record<SettingsSwitchKey, string>,
  /** Refused with 412, the saved profile read again. */
  conflict: CONFLICT_MESSAGE,
} as const;

export const PROFILE = {
  /** The "Your details" section. */
  detailsTitle: "Your details",
  firstName: "First name",
  lastName: "Last name",
  netWorthTitle: NET_WORTH_CHOICES.title,
  countProperty: NET_WORTH_CHOICES.countProperty,
  countStudentLoan: NET_WORTH_CHOICES.countStudentLoan,
  countPension: NET_WORTH_CHOICES.countPension,
  netWorthHelper: NET_WORTH_CHOICES.helper,
  checkInTitle: "Monthly check-in",
  checkInDay: "Check-in day",
  checkInDayHint: "In months with fewer days, the check-in falls on the last day of the month.",
  /**
   * Web's "Sections you use" section. Its switches show the shared switch copy
   * (SECTION_SWITCH_COPY) through `SectionSwitchList`, as web's do.
   */
  sectionsTitle: "Sections you use",
  sectionsDescription:
    "Choose which sections show in your menu and dashboard. Turning one off hides it and deletes nothing.",
  /**
   * The rest of web's Profile tab that the app does not edit yet. Shown whatever the build's
   * configuration, so the page says it even when the link can only say "Open the Flump website".
   */
  moreOnWebsite:
    "You can change your picture, year of birth and partner mode on the Flump website for now.",
  /** Phone. The website link's words: it opens web's Profile page. */
  openOnWebsite: "Open Profile on the website",
  loading: "Loading your profile",
} as const;

/** Phone. Profile's money basics card: what the person has saved for pay, tax region, birth year and partner mode. */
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
  /** The "How you sign in" section. */
  title: "How you sign in",
  /** The account email label, and what it shows while loading or when unavailable. */
  email: "Account email",
  emailLoading: "Loading your email…",
  emailNotSet: "Your email cannot be shown here right now.",
  /** On the phone it opens the website, which emails the link. */
  changePassword: "Change password",
  /** Web. */
  webDescription: "Your sign-in email and password.",
  /** Phone. The app never shows or takes a password, so the line says where it happens. */
  changePasswordLine: "You change your password on the Flump website, which emails you a link.",
  /** Restored without reaching Flump. */
  offline: "Changing your password needs a connection.",
} as const;

/** Phone. */
export const PHONE = {
  /** The `ThemeToggle` group name. */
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
 * Phone. Hide amounts on This phone (E12 S18): web has no such switch. The mask is the same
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
    return amountMask();
  },
  /** What a screen reader hears in place of an amount, and the trend bars' summary. */
  spoken: "Hidden",
} as const;

/** Phone. The segmented theme switch's names for the menu's icon switch (System, Light, Dark). */
export const THEME_SWITCH = {
  system: "System theme",
  light: "Light theme",
  dark: "Dark theme",
} as const;

/**
 * Phone. The colour theme choices in web's order (`ThemeToggle`): This phone's rows. The menu's switch
 * (`ThemeSwitch`, More and the sidebar) writes the same stored choice.
 */
export const THEME_OPTIONS: ReadonlyArray<{ value: ThemePreference; label: string }> = [
  { value: "system", label: PHONE.system },
  { value: "light", label: PHONE.light },
  { value: "dark", label: PHONE.dark },
];

/** Phone. The local monthly check-in day reminder on Preferences (device-only). */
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
 * The plus menu's "Your quick actions", picked in Settings beside Phone tabs.
 */
export const QUICK_ACTIONS = {
  title: "Quick actions",
  description:
    "On a phone, the round plus button above the bar opens a menu. It lists the main actions of the page you are on and up to four quick actions.",
  choiceLine: "Choose them here. The Flump website uses the same choice.",
  slotLabels: ["First action", "Second action", "Third action", "Fourth action"] as const,
  none: "None",
  /** Web. */
  webDescription:
    "The Add button opens a menu of up to four quick actions. On a computer or tablet it also offers Log work if you use invoicing. On a phone it is the round plus above the bar, and it also lists the main actions of the page you are on. Choose your quick actions here. The Flump app uses the same choice.",
  /** Web. */
  webSwitchedOffNote:
    "An action for a page you have switched off is not shown in the menu until you switch the page on.",
  defaultButton: "Use the default actions",
  switchedOff: "(switched off)",
  switchedOffNote: "A quick action for a page you have switched off is not shown in the menu.",
} as const;

/** The Phone tabs section: each app's description names the other place the choice applies. */
export const PHONE_TABS = {
  title: "Phone tabs",
  description:
    "Choose the three tabs between Home and More on your phone's bar. The Flump website uses the same choice.",
  /** Web. */
  webDescription:
    "Choose the three tabs between Home and More on your phone's bar. The Flump app uses the same choice.",
  slotLabels: ["Second tab", "Third tab", "Fourth tab"] as const,
  defaultButton: "Use the default tabs",
  switchedOff: "(switched off)",
  switchedOffNote:
    "A page you have switched off is not shown on the bar. Another page takes its place until you switch it on.",
} as const;

/**
 * Phone. "Count my visits" on each device, written out whole, as Hide amounts' hint.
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
 * Counting visits, in the privacy choices (privacy notice 0.11): both apps show the label and the
 * link.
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
  /** Web. */
  webHint:
    "Flump counts which pages are used, without cookies, and never sends your figures. This choice is for this browser only.",
  /** Web. */
  webOn: "On. Your visits in this browser are counted.",
  /** Web. */
  webOff: "Off. Your visits in this browser are not counted.",
  /** Web. */
  webBrowserAsks:
    "Off. Your browser's setting asks sites not to track you, and that stops counting.",
} as const;
