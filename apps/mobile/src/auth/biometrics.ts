export type BiometricKind = "faceId" | "touchId" | "fingerprint" | "fingerprintOrFace";

const BIOMETRIC_STRONG = 3;
const FINGERPRINT = 1;
const FACE = 2;

export interface NativeAuthentication {
  getEnrolledLevelAsync(): Promise<number>;
  supportedAuthenticationTypesAsync(): Promise<Array<number>>;
  authenticateAsync(options: {
    promptMessage: string;
    cancelLabel?: string;
    fallbackLabel?: string;
    disableDeviceFallback: boolean;
    biometricsSecurityLevel: "strong";
  }): Promise<{ success: boolean }>;
}

export interface Biometrics {
  kind(): Promise<BiometricKind | null>;
  hardware(): Promise<BiometricKind | null>;
  confirm(): Promise<boolean>;
}

export const NO_BIOMETRICS: Biometrics = {
  kind: async () => null,
  hardware: async () => null,
  confirm: async () => false,
};

export function createBiometrics(
  native: NativeAuthentication,
  os: "ios" | "android",
  words: { prompt: string; usePin: string },
): Biometrics {
  async function hardware(): Promise<BiometricKind | null> {
    try {
      const types = await native.supportedAuthenticationTypesAsync();
      if (types.length === 0) {
        return null;
      }
      if (os === "ios") {
        return types.includes(FACE) ? "faceId" : "touchId";
      }
      return types.length === 1 && types[0] === FINGERPRINT ? "fingerprint" : "fingerprintOrFace";
    } catch {
      return null;
    }
  }
  return {
    async kind() {
      try {
        const level = await native.getEnrolledLevelAsync();
        return level === BIOMETRIC_STRONG ? await hardware() : null;
      } catch {
        return null;
      }
    },
    hardware,
    async confirm() {
      try {
        const { success } = await native.authenticateAsync({
          promptMessage: words.prompt,
          ...(os === "ios" ? { fallbackLabel: words.usePin } : { cancelLabel: words.usePin }),
          disableDeviceFallback: true,
          biometricsSecurityLevel: "strong",
        });
        return success === true;
      } catch {
        return false;
      }
    },
  };
}
