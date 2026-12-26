import { APP_PIN_KEY } from "../device/storageKeys";
import type { SecureStoreLike } from "./tokenStore";

export const PIN_LENGTH = 6;
export const MAX_TRIES = 5;
const SALT_BYTES = 16;

interface PinRecord {
  salt: string;
  hash: string;
  tries: number;
  biometrics: boolean;
}

interface PinState {
  triesLeft: number;
  biometrics: boolean;
}

export type PinCheck =
  | { result: "right" }
  | { result: "wrong"; triesLeft: number }
  | { result: "tooMany" }
  | { result: "unavailable" };

export interface AppPin {
  read(): Promise<PinState | null>;
  save(pin: string): Promise<boolean>;
  check(pin: string): Promise<PinCheck>;
  change(pin: string): Promise<boolean>;
  setBiometrics(on: boolean): Promise<boolean>;
  resetTries(): Promise<void>;
  clear(): Promise<void>;
}

export interface AppPinDeps {
  store: SecureStoreLike;
  accessible: number;
  crypto: {
    randomBytes: (count: number) => Uint8Array;
    sha256: (text: string) => Promise<Uint8Array>;
  };
}

export function isEasyPin(pin: string): boolean {
  const steps = new Set(Array.from(pin.slice(1), (digit, i) => Number(digit) - Number(pin[i])));
  const [step] = steps;
  return steps.size === 1 && step !== undefined && Math.abs(step) <= 1;
}

const toHex = (bytes: Uint8Array): string =>
  Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");

function parseRecord(stored: string | null): PinRecord | null {
  if (!stored) {
    return null;
  }
  let value: unknown;
  try {
    value = JSON.parse(stored);
  } catch {
    return null;
  }
  if (
    typeof value !== "object" ||
    value === null ||
    !("salt" in value && "hash" in value && "tries" in value && "biometrics" in value)
  ) {
    return null;
  }
  const { salt, hash, tries, biometrics } = value;
  if (typeof salt !== "string" || typeof hash !== "string" || typeof tries !== "number") {
    return null;
  }
  return { salt, hash, tries, biometrics: biometrics === true };
}

export function createAppPin({ store, accessible, crypto }: AppPinDeps): AppPin {
  const options = { keychainAccessible: accessible };
  let last: Promise<unknown> = Promise.resolve();

  function inTurn<T>(task: () => Promise<T>): Promise<T> {
    const next = last.then(task, task);
    last = next.catch(() => undefined);
    return next;
  }

  const load = async () => parseRecord(await store.getItemAsync(APP_PIN_KEY, options));
  const write = (record: PinRecord) =>
    store.setItemAsync(APP_PIN_KEY, JSON.stringify(record), options);
  const digest = async (salt: string, pin: string) => toHex(await crypto.sha256(`${salt}:${pin}`));

  async function newRecord(pin: string, biometrics: boolean): Promise<PinRecord> {
    const salt = toHex(crypto.randomBytes(SALT_BYTES));
    return { salt, hash: await digest(salt, pin), tries: 0, biometrics };
  }

  const update = (next: (record: PinRecord) => PinRecord | Promise<PinRecord>) =>
    inTurn(async () => {
      try {
        const record = await load();
        if (!record) {
          return false;
        }
        await write(await next(record));
        return true;
      } catch {
        return false;
      }
    });

  return {
    read: () =>
      inTurn(async () => {
        const record = await load();
        return (
          record && {
            triesLeft: Math.max(0, MAX_TRIES - record.tries),
            biometrics: record.biometrics,
          }
        );
      }),
    save: (pin) =>
      inTurn(async () => {
        try {
          await write(await newRecord(pin, false));
          return true;
        } catch {
          return false;
        }
      }),
    check: (pin) =>
      inTurn(async (): Promise<PinCheck> => {
        try {
          const record = await load();
          if (!record) {
            return { result: "unavailable" };
          }
          if (record.tries >= MAX_TRIES) {
            return { result: "tooMany" };
          }
          const tries = record.tries + 1;
          await write({ ...record, tries });
          if ((await digest(record.salt, pin)) !== record.hash) {
            const triesLeft = MAX_TRIES - tries;
            return triesLeft > 0 ? { result: "wrong", triesLeft } : { result: "tooMany" };
          }
          await write({ ...record, tries: 0 });
          return { result: "right" };
        } catch {
          return { result: "unavailable" };
        }
      }),
    change: (pin) => update((record) => newRecord(pin, record.biometrics)),
    setBiometrics: (on) => update((record) => ({ ...record, biometrics: on })),
    async resetTries() {
      await update((record) => ({ ...record, tries: 0 }));
    },
    clear: () =>
      inTurn(async () => {
        try {
          await store.deleteItemAsync(APP_PIN_KEY, options);
        } catch {
          await store.setItemAsync(APP_PIN_KEY, "", options).catch(() => undefined);
        }
      }),
  };
}
