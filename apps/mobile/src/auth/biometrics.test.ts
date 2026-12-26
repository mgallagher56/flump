import { createBiometrics } from "./biometrics";

const words = { prompt: "Unlock Flump", usePin: "Use PIN" };

function phone(over: { level?: number; types?: Array<number> } = {}) {
  return {
    getEnrolledLevelAsync: jest.fn(async () => over.level ?? 3),
    supportedAuthenticationTypesAsync: jest.fn(async () => over.types ?? [2]),
    authenticateAsync: jest.fn(async () => ({ success: true })),
  };
}

it.each([
  ["ios", 3, [2], "faceId"],
  ["ios", 3, [1], "touchId"],
  ["android", 3, [1], "fingerprint"],
  ["android", 3, [1, 2], "fingerprintOrFace"],
  ["android", 3, [2], "fingerprintOrFace"],
  ["ios", 1, [2], null],
  ["android", 2, [2], null],
  ["android", 0, [1], null],
] as const)("%s at level %i with %j is %s", async (os, level, types, kind) => {
  expect(await createBiometrics(phone({ level, types: [...types] }), os, words).kind()).toBe(kind);
});

it.each([
  ["ios", [2], "faceId"],
  ["ios", [1], "touchId"],
  ["android", [1, 2], "fingerprintOrFace"],
  ["ios", [], null],
] as const)("%s with %j built in and nothing set up has %s", async (os, types, kind) => {
  const biometrics = createBiometrics(phone({ level: 0, types: [...types] }), os, words);
  expect(await biometrics.kind()).toBeNull();
  expect(await biometrics.hardware()).toBe(kind);
});

it("a phone that cannot answer has none", async () => {
  const native = phone();
  native.getEnrolledLevelAsync.mockRejectedValueOnce(new Error("no module"));
  expect(await createBiometrics(native, "ios", words).kind()).toBeNull();
});

it.each([
  ["ios", "fallbackLabel"],
  ["android", "cancelLabel"],
] as const)(
  "on %s, asks for strong biometrics only, with the way back to the PIN and never the phone's passcode",
  async (os, label) => {
    const native = phone();
    expect(await createBiometrics(native, os, words).confirm()).toBe(true);
    expect(native.authenticateAsync).toHaveBeenCalledWith({
      promptMessage: words.prompt,
      [label]: words.usePin,
      disableDeviceFallback: true,
      biometricsSecurityLevel: "strong",
    });
  },
);

it("a cancelled or thrown prompt is a no", async () => {
  const native = phone();
  native.authenticateAsync.mockResolvedValueOnce({ success: false });
  const biometrics = createBiometrics(native, "ios", words);
  expect(await biometrics.confirm()).toBe(false);
  native.authenticateAsync.mockRejectedValueOnce(new Error("busy"));
  expect(await biometrics.confirm()).toBe(false);
});
