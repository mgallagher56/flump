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
import type { FeatureSwitchGroupKey, FeatureSwitchKey } from "@flump/api-contract";
import { ordinalDay } from "@flump/format";
import { CONFLICT_MESSAGE, SAVE_FAILED, SAVED } from "./conflict.js";
import {
  amountMask,
  deviceNoun,
  FIGURE_MASK,
  thisDevice,
  thisDeviceStart,
  yourDevices,
} from "./device.js";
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
  whatYouUse: "What you use",
  connectAi: "Connect AI",
  security: "Security",
  /** Listed only while the `plus` area is open. */
  plan: "Plan",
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

/**
 * News and offers by email. The switch's own label and hint are the consent wording
 * (NEWS_EMAIL_CONSENT in `@flump/api-contract`), kept there with its version.
 */
export const NEWS_EMAILS = {
  title: "News by email",
  unverified: "Verify the email address you sign in with first, then try again.",
} as const;

/** What a save says. */
export const SAVE = {
  saved: SAVED,
  /** Also the net worth and check-in day errors. */
  failed: SAVE_FAILED,
  /** The What you use errors, one per switch, each naming the switch. */
  sectionFailed: {
    debt: "We could not change Cards and loans. Nothing has changed. Try again.",
    pension: "We could not change Pension and retirement. Nothing has changed. Try again.",
    tax: "We could not change Self Assessment. Nothing has changed. Try again.",
    mortgage: "We could not change Home and mortgage. Nothing has changed. Try again.",
    landlord: "We could not change Landlord and buy to let. Nothing has changed. Try again.",
    invoicing: "We could not change Work log and invoicing. Nothing has changed. Try again.",
    splitCosts: "We could not change Group expenses. Nothing has changed. Try again.",
    business: "We could not change Business. Nothing has changed. Try again.",
    partner: "We could not change Partner mode. Nothing has changed. Try again.",
  } satisfies Record<FeatureSwitchKey, string>,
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
  loading: "Loading your profile",
} as const;

/** What you use: web's Settings tab and the phone's Settings page. */
export const WHAT_YOU_USE = {
  title: SETTINGS.whatYouUse,
  lead: "Choose what shows in your menu and on Home. Switching something off hides it and deletes nothing.",
  groups: {
    money: "Your money",
    work: "Work and property",
    people: "With other people",
  } satisfies Record<FeatureSwitchGroupKey, string>,
  new: "New",
  always: "You always have the Income, Budget, Savings and Accounts pages too.",
  /** Under a switch just turned off: what happens to what the person has added. */
  nowOff: {
    debt: "Now hidden. Your cards and loans stay in Accounts. Your net worth does not change.",
    mortgage:
      "Now hidden. Your home and mortgage stay in Accounts. Your net worth does not change.",
    pension: "Now hidden. Your pensions stay in Accounts. Your net worth does not change.",
    tax: "Now hidden. Your records and receipts are kept.",
    invoicing: "Now hidden. Your work log and invoices are kept.",
    landlord: "Now off. Any rental properties you have added are kept.",
    splitCosts: "Now hidden. Your groups are kept.",
    business: "Now hidden. Your company's costs, payments and receipts are kept.",
    partner: "Now off. Anything marked as joint stays joint.",
  } satisfies Record<FeatureSwitchKey, string>,
  /**
   * Added while date reminders are open to the person, for the switches whose dates they cover. The
   * phone holds the reminders, so a change made on the web reaches them when the app next opens.
   */
  remindersStop: {
    phone: "Its date reminders stop too.",
    web: "Its date reminders stop once you next open Flump on your phone.",
  },
} as const;

/** The switches whose dates Flump can remind a person of (`DATE_REMINDER_KINDS`). */
const REMINDED: ReadonlySet<FeatureSwitchKey> = new Set(["debt", "mortgage", "tax", "business"]);

/** What a switch just turned off says. `remindersOn`: where, if date reminders are open to the person. */
export const nowOffNote = (key: FeatureSwitchKey, remindersOn: "web" | "phone" | null): string =>
  remindersOn !== null && REMINDED.has(key)
    ? `${WHAT_YOU_USE.nowOff[key]} ${WHAT_YOU_USE.remindersStop[remindersOn]}`
    : WHAT_YOU_USE.nowOff[key];

/** The profile picture on Profile: web's upload and the phone's choice from its photos. */
export const PROFILE_PICTURE = {
  title: "Profile picture",
  shown: "Your picture is shown across Flump.",
  initials: "Your initials are shown until you add a picture.",
  upload: "Upload picture",
  change: "Change picture",
  processing: "Processing",
  delete: "Delete picture",
  deleted: "Picture deleted",
  notAnImage: "Selected file must be an image.",
  tooLarge: "Image size must be less than 5MB.",
  unreadable: "We could not process that image. Try another one.",
  saveFailed: "We could not save your picture. Try again.",
  deleteFailed: "We could not delete your profile picture. It is still in use. Try again.",
} as const;

/** The year of birth field on Profile. */
export const BIRTH_YEAR = {
  label: "Year of birth",
  /** Under the field, once a year that can be saved is typed: the age it gives this year. */
  turns: (age: number) => `You turn ${age} this year.`,
  outOfRange: (earliest: number, latest: number) =>
    `Enter a year between ${earliest} and ${latest}.`,
} as const;

/** Phone. Profile's money basics card: what the person has saved for pay, tax region and partner mode. */
export const PROFILE_BASICS = {
  title: "Your money basics",
  pay: "Pay",
  taxRegion: "Tax region",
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
  webDescription: "Your password and how long you stay signed in.",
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
  /** The same for a hidden figure that is not money, such as a number of months. */
  plainMask: FIGURE_MASK,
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
    return `Sends a reminder at 9am or later on your check-in day, if ${thisDevice()} is switched on at 9am.`;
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

/** Web: the advert that brought somebody here, in the privacy choices (privacy notice 0.24). */
export const SIGN_UP_ADVERT = {
  heading: "The advert that brought you",
  saved: (advert: string) =>
    `You came to Flump from our advert "${advert}". We keep its name with your account to learn which adverts work.`,
  remove: "Remove the advert's name",
  removed: "Your account no longer holds the name of an advert.",
  failed: "We could not remove it. Try again.",
} as const;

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
