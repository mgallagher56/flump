import { thisDevice } from "./device.js";

type BiometricKind = "faceId" | "touchId" | "fingerprint" | "fingerprintOrFace";

const BIOMETRIC_NAMES: Record<BiometricKind, string> = {
  faceId: "Face ID",
  touchId: "Touch ID",
  fingerprint: "your fingerprint",
  fingerprintOrFace: "your fingerprint or face",
};

export const APP_LOCK = {
  label: "App lock",
  body: "Always on. Flump asks for your PIN when you open it, and after a minute away.",
  bodyWith: (kind: BiometricKind) =>
    `Always on. Flump asks for ${BIOMETRIC_NAMES[kind]} or your PIN when you open it, and after a minute away.`,
  changePin: "Change PIN",
  openWithBiometrics: (kind: BiometricKind) => `Use ${BIOMETRIC_NAMES[kind]}`,
  biometricsNotUsed: (kind: BiometricKind) =>
    `To use ${BIOMETRIC_NAMES[kind]} too, change your PIN. Flump then asks if you want it.`,
  biometricsOff: (kind: BiometricKind, isChosen: boolean) =>
    `To use ${BIOMETRIC_NAMES[kind]} here, turn it on in the settings of ${thisDevice()}${isChosen ? "" : ", then change your PIN"}.${kind === "fingerprintOrFace" ? " Flump can check your face on some phones only." : ""}`,
  biometricsFailed: "We could not check it was you, so Flump still opens with your PIN alone.",
  screenshotsOff: "Screenshots of Flump are off.",
  prompt: "Unlock Flump",
  usePin: "Use PIN",
} as const;

export const LOCKED = {
  heading: "Flump is locked",
  pin: "PIN",
  forgotten: "Forgotten your PIN?",
  signInAgain: "Sign in again",
  noTriesHeading: "Sign in again to open Flump",
  noTries: "The PIN was wrong 5 times in a row. Sign in again and you can choose a new one.",
  noTriesWith: (kind: BiometricKind) =>
    `The PIN was wrong 5 times in a row. Use ${BIOMETRIC_NAMES[kind]}, or sign in again to choose a new PIN.`,
  noPinHeading: "Sign in again to choose a PIN",
  get noPin() {
    return `Flump now opens with its own PIN on ${thisDevice()}. Sign in once more, then choose it.`;
  },
} as const;

const tries = (left: number): string => (left === 1 ? "1 try" : `${left} tries`);

export const APP_PIN = {
  heading: "Choose a PIN",
  get body() {
    return `You use these 6 digits to open Flump on ${thisDevice()}. How you sign in stays the same.`;
  },
  spoken: (label: string) => `${label}, 6 digits`,
  current: "Current PIN",
  new: "New PIN",
  again: "New PIN again",
  wrong: (left: number) => `That PIN is wrong. You have ${tries(left)} left.`,
  tooEasy: "Choose digits that are harder to guess than 123456 or 111111.",
  different: "The two PINs were different. Choose your PIN again.",
  unavailable: "We could not check your PIN. Try again.",
  notSaved: "We could not save your PIN. Try again.",
  noTries: "The PIN was wrong 5 times in a row. Sign in again to choose a new one.",
  changed: "Your PIN has changed.",
  back: "Back to Security",
} as const;

export const BIOMETRICS_OFFER = {
  heading: (kind: BiometricKind) => `Use ${BIOMETRIC_NAMES[kind]} to open Flump?`,
  body: "Your PIN still works too. If you choose Not now, Flump asks again when you change your PIN.",
  notNow: "Not now",
} as const;

export const FACE_ID_PERMISSION = "Flump uses Face ID to check it is you when you open the app.";
