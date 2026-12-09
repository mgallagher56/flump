import { monotonicNow } from "./nativeClock";

let mockNative: { elapsedRealtimeMs: jest.Mock } | null = null;

jest.mock("expo", () => ({
  ...jest.requireActual<typeof import("expo")>("expo"),
  requireOptionalNativeModule: (name: string) => (name === "FlumpDevice" ? mockNative : null),
}));

describe("monotonicNow", () => {
  afterEach(() => {
    mockNative = null;
  });

  it("reads the phone's monotonic clock in milliseconds", () => {
    mockNative = { elapsedRealtimeMs: jest.fn(() => 123_456.5) };
    expect(monotonicNow()).toBe(123_456.5);
  });

  it("is null in a build without the FlumpDevice module", () => {
    expect(monotonicNow()).toBeNull();
  });

  it("is null when the native call throws", () => {
    mockNative = {
      elapsedRealtimeMs: jest.fn(() => {
        throw new Error("boom");
      }),
    };
    expect(monotonicNow()).toBeNull();
  });

  it("is null when the native call returns something other than a finite number", () => {
    mockNative = { elapsedRealtimeMs: jest.fn(() => Number.NaN) };
    expect(monotonicNow()).toBeNull();
  });
});
