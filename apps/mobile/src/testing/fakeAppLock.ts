import { createHash, randomBytes } from "node:crypto";
import { createAppPin } from "../auth/appPin";
import type { BiometricKind } from "../auth/biometrics";
import { createAppLock } from "../auth/deviceLock";
import type { AppLockDeps } from "../auth/deviceLock";

export const TEST_PIN = "259137";

export function memorySecureStore(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial));
  return {
    values,
    getItemAsync: jest.fn(async (key: string) => values.get(key) ?? null),
    setItemAsync: jest.fn(async (key: string, value: string) => void values.set(key, value)),
    deleteItemAsync: jest.fn(async (key: string) => void values.delete(key)),
  };
}

export const nodeCrypto = {
  randomBytes: (count: number) => new Uint8Array(randomBytes(count)),
  sha256: async (text: string) =>
    new Uint8Array(createHash("sha256").update(text, "ascii").digest()),
};

export interface FakeAppLockOptions extends Partial<
  Pick<AppLockDeps, "now" | "monotonicNow" | "screenCapture">
> {
  pin?: string | null;
  biometricsOn?: boolean;
  kind?: BiometricKind | null;
  store?: ReturnType<typeof memorySecureStore>;
}

export function fakeAppLock({
  pin = TEST_PIN,
  biometricsOn = true,
  kind = "faceId",
  store = memorySecureStore(),
  now = () => 0,
  ...deps
}: FakeAppLockOptions = {}) {
  const appPin = createAppPin({ store, accessible: 0, crypto: nodeCrypto });
  if (pin !== null) {
    void appPin.save(pin);
    void appPin.setBiometrics(biometricsOn);
  }
  const biometrics = {
    kind: jest.fn(async (): Promise<BiometricKind | null> => kind),
    hardware: jest.fn(async (): Promise<BiometricKind | null> => kind),
    confirm: jest.fn(async () => true),
  };
  const lock = createAppLock({ pin: appPin, biometrics, now, ...deps });
  return { lock, pin: appPin, biometrics, store };
}
