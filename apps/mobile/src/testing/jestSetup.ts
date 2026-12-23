import { dirname } from "node:path";

/**
 * Tests only, run before each app test file (jest.config.js `setupFiles`). jest-expo stubs
 * expo-crypto's native module, so `randomUUID` answered `undefined` and a request key built from it
 * read "undefined" in every test. Here it answers a real UUID from Node, as the phone's does, and
 * the rest of the module stays as jest-expo has it. A file that mocks expo-crypto itself still wins.
 */
jest.mock("expo-crypto", () => ({
  ...jest.requireActual("expo-crypto"),
  randomUUID: () => require("node:crypto").randomUUID(),
}));

// As on Hermes, there is no global `crypto.randomUUID`: code that reaches for it (the shared API
// client's default Idempotency-Key) fails here as it does on the phone (S10 device check).
if (typeof globalThis.crypto?.randomUUID === "function") {
  Object.defineProperty(globalThis.crypto, "randomUUID", { value: undefined, configurable: true });
}

// Nor the array built-ins below, which Node has and the app's Hermes does not (read from the running app,
// React Native 0.88, 21 December 2026): a page that called `toSorted` passed here and crashed on
// the phone. Lint refuses the first two in the app and the packages it uses (.oxlintrc.json).
Reflect.deleteProperty(Array.prototype, "toSorted");
Reflect.deleteProperty(Array, "fromAsync");
const typedArray: object | null = Reflect.getPrototypeOf(Uint8Array.prototype);
if (typedArray !== null) {
  for (const name of ["toSorted", "toReversed", "with"]) {
    Reflect.deleteProperty(typedArray, name);
  }
}

// Nor any part of `Intl` but these four: a file that made an `Intl.ListFormat` as it loaded passed
// here and stopped 17 pages from opening on Android (22 December 2026). Lint refuses the others too.
const HERMES_INTL = new Set(["Collator", "DateTimeFormat", "NumberFormat", "getCanonicalLocales"]);
for (const name of Object.getOwnPropertyNames(Intl)) {
  if (!HERMES_INTL.has(name)) {
    Reflect.deleteProperty(Intl, name);
  }
}

// The phone's haptics: jest-expo's stub of the native module answers nothing, where the real one
// answers a promise the app catches. `src/device/haptics.test.ts` checks the calls.
jest.mock("expo-haptics", () => ({
  ...jest.requireActual<object>("expo-haptics"),
  notificationAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  performAndroidHapticsAsync: jest.fn(() => Promise.resolve()),
}));

// react-native-purchases (RevenueCat) ships ES modules Jest cannot load, and Settings' plan control
// reaches it through every route test. No test talks to the real store: the plus tests pass a fake
// `PlusPurchases`, and without a RevenueCat key the app's own instance never calls the SDK.
jest.mock("react-native-purchases", () => ({ __esModule: true, default: {} }));

// jest-expo stubs Expo's dev-server message socket, but only in the copy of `expo` it resolves
// itself. Bun's isolated install gives expo-router a second copy (different peer set), whose socket
// would try to reach a dev server on import. The same stub goes on the copy expo-router reaches.
jest.doMock(
  require.resolve("expo/build/async-require/messageSocket.native", {
    paths: [dirname(require.resolve("expo-router/package.json"))],
  }),
  () => undefined,
);
