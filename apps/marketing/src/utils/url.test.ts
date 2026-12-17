import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { getAppUrl } from "./url";

interface FakeWindow {
  location: { hostname: string };
  __FLUMP_APP_URL__?: string;
}

interface FakeProcess {
  env: Record<string, string>;
}

function createWindow(): FakeWindow {
  return { location: { hostname: "localhost" } };
}

function setProcess(value: FakeProcess): void {
  vi.stubGlobal("process", value);
}

describe("getAppUrl", () => {
  let fakeWindow = createWindow();

  beforeEach(() => {
    fakeWindow = createWindow();
    vi.stubGlobal("window", fakeWindow);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("returns http://localhost:5173 when on localhost in the browser", () => {
    fakeWindow.location.hostname = "localhost";
    expect(getAppUrl()).toBe("http://localhost:5173");
  });

  it("returns http://localhost:5173 when on 127.0.0.1 in the browser", () => {
    fakeWindow.location.hostname = "127.0.0.1";
    expect(getAppUrl()).toBe("http://localhost:5173");
  });

  it("returns app.flump.io on any other browser host, Railway's included", () => {
    fakeWindow.location.hostname = "flump.io";
    expect(getAppUrl()).toBe("https://app.flump.io");
    fakeWindow.location.hostname = "flump-production.up.railway.app";
    expect(getAppUrl()).toBe("https://app.flump.io");
  });

  it("respects window.__FLUMP_APP_URL__ if injected", () => {
    fakeWindow.__FLUMP_APP_URL__ = "https://custom-app.example.test";
    expect(getAppUrl()).toBe("https://custom-app.example.test");
  });

  it("handles server-side environments when window is undefined", () => {
    vi.stubGlobal("window", undefined);

    // Explicit VITE_APP_URL env
    setProcess({ env: { VITE_APP_URL: "https://my-custom.com" } });
    expect(getAppUrl()).toBe("https://my-custom.com");

    // RAILWAY_SERVICE_WEB_URL with http
    setProcess({ env: { RAILWAY_SERVICE_WEB_URL: "https://railway.internal" } });
    expect(getAppUrl()).toBe("https://railway.internal");

    // RAILWAY_SERVICE_WEB_URL without http
    setProcess({ env: { RAILWAY_SERVICE_WEB_URL: "railway.internal" } });
    expect(getAppUrl()).toBe("https://railway.internal");

    // NODE_ENV production
    setProcess({ env: { NODE_ENV: "production" } });
    expect(getAppUrl()).toBe("https://app.flump.io");

    // Fallback development
    setProcess({ env: {} });
    expect(getAppUrl()).toBe("http://localhost:5173");
  });
});
