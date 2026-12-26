import { EXPORT } from "@flump/copy/accountData";
import { APP_LOCK, APP_PIN, LOCKED } from "@flump/copy/appLock";
import { setDeviceNoun } from "@flump/copy/device";
import type { DeviceNoun } from "@flump/copy/device";
import { REVIEW, SAVE_ERRORS } from "@flump/copy/onboarding";
import { CHECK_IN_REMINDER, HIDE_AMOUNTS, PHONE } from "@flump/copy/settings";
import { sessionEndedBody, signOutConfirmMessage } from "./auth";
import { OFFLINE_EDITS } from "./offline";

/** Every string that names the device, read after the noun is set. */
const read = () => ({
  someKept: OFFLINE_EDITS.someKept,
  formNote: OFFLINE_EDITS.formNote,
  checkInNote: OFFLINE_EDITS.checkInNote,
  checkInWaiting: OFFLINE_EDITS.checkInWaiting,
  kept: OFFLINE_EDITS.kept,
  onThisPhone: OFFLINE_EDITS.onThisPhone,
  keepMine: OFFLINE_EDITS.keepMine,
  toCheck: OFFLINE_EDITS.toCheck(2),
  signOutLoses: OFFLINE_EDITS.signOutLoses(1),
  themeHint: PHONE.themeHint,
  hideAmounts: HIDE_AMOUNTS.hint,
  reminder: CHECK_IN_REMINDER.hint,
  permissionDenied: CHECK_IN_REMINDER.permissionDenied,
  openSettings: CHECK_IN_REMINDER.openPhoneSettings,
  exportShared: EXPORT.shared,
  lockNoPin: LOCKED.noPin,
  choosePin: APP_PIN.body,
  biometricsOff: APP_LOCK.biometricsOff("touchId", false),
  sessionEnded: sessionEndedBody(),
  signOutIos: signOutConfirmMessage("ios"),
  signOutAndroid: signOutConfirmMessage("android"),
  unconfirmed: REVIEW.savedNotes.unconfirmed,
  finishError: SAVE_ERRORS.finish,
  saveAndExitError: SAVE_ERRORS.saveAndExit,
});

/** The words as a device with this noun reads them, written out in full. */
function expected(noun: DeviceNoun) {
  return {
    someKept: `Some changes need a connection. Others are kept on this ${noun} until you reconnect.`,
    formNote: `You are offline. Saving keeps this change on your ${noun} and sends it when you reconnect.`,
    checkInNote: `You are offline. Your answers are saved on this ${noun} and sent when you reconnect.`,
    checkInWaiting: `Your answers are saved on this ${noun}. They are sent once Flump can be reached.`,
    kept: `Saved on this ${noun}. It is sent once Flump can be reached.`,
    onThisPhone: `On this ${noun}`,
    keepMine: `Keep the version on this ${noun}`,
    toCheck: `2 changes made on this ${noun} need you to choose what happens to them.`,
    signOutLoses: `1 change on this ${noun} is not sent yet. Signing out deletes it.`,
    themeHint: `System follows your ${noun}'s setting. Your choice stays on this ${noun}.`,
    hideAmounts: `Hides the figures on Home and Accounts on this ${noun}. The check-in and anything you are editing stay readable.`,
    reminder: `Sends a reminder at 9am or later on your check-in day, if this ${noun} is switched on at 9am.`,
    permissionDenied: `Notifications are off for Flump. Allow them in your ${noun}'s settings to turn on reminders.`,
    openSettings: `Open ${noun} settings`,
    exportShared: `Flump has removed its copy of the file from this ${noun}.`,
    lockNoPin: `Flump now opens with its own PIN on this ${noun}. Sign in once more, then choose it.`,
    choosePin: `You use these 6 digits to open Flump on this ${noun}. How you sign in stays the same.`,
    biometricsOff: `To use Touch ID here, turn it on in the settings of this ${noun}, then change your PIN.`,
    sessionEnded: `Your sign-in has ended, so we removed it from this ${noun}. Sign in again to carry on.`,
    signOutIos: `This removes your sign-in from this ${noun}. Your data stays in your Flump account.`,
    signOutAndroid: `This removes your sign-in from this ${noun}. Your data stays in your Flump account. If you sign in with Google, the Google account in this ${noun}'s browser can sign you back in without a password.`,
    unconfirmed: `We could not confirm your details were saved. They are still on this ${noun}. Select "Finish and open Home" again.`,
    finishError: `We could not save your details. They are still on this ${noun}. Check your connection and try again.`,
    saveAndExitError: `We could not save your details. They are still on this ${noun}. Check your connection and try again.`,
  };
}

describe("the words that name the device", () => {
  afterEach(() => setDeviceNoun("phone"));

  it("on a phone, and before anything sets the noun, they are the phone's words as before", () => {
    expect(read()).toEqual(expected("phone"));
    // One in full, so the phone's words are pinned without the template above.
    expect(OFFLINE_EDITS.kept).toBe("Saved on this phone. It is sent once Flump can be reached.");
  });

  it("on an iPad, they name the iPad", () => {
    setDeviceNoun("iPad");
    expect(read()).toEqual(expected("iPad"));
    expect(LOCKED.noPin).toBe(
      "Flump now opens with its own PIN on this iPad. Sign in once more, then choose it.",
    );
  });

  it("on a large Android screen, they say device", () => {
    setDeviceNoun("device");
    expect(read()).toEqual(expected("device"));
    expect(CHECK_IN_REMINDER.openPhoneSettings).toBe("Open device settings");
  });

  it("no string that names the device says phone on an iPad or a device", () => {
    for (const noun of ["iPad", "device"] as const) {
      setDeviceNoun(noun);
      expect(Object.values(read()).filter((words) => /phone/i.test(words))).toEqual([]);
    }
  });
});
