import type { AppLockSettingProps } from "./AppLockSetting";

const actions = { onChangePin: () => {} };

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const appLockSettingStates = {
  faceIdOn: {
    ...actions,
    details: { biometricKind: "faceId", biometricHardware: "faceId", biometricsOn: true },
  },
  fingerprintOff: {
    ...actions,
    details: {
      biometricKind: "fingerprint",
      biometricHardware: "fingerprint",
      biometricsOn: false,
    },
  },
  faceIdNotSetUp: {
    ...actions,
    details: { biometricKind: null, biometricHardware: "faceId", biometricsOn: false },
  },
  pinOnly: {
    ...actions,
    details: { biometricKind: null, biometricHardware: null, biometricsOn: false },
  },
} satisfies Record<string, AppLockSettingProps>;
