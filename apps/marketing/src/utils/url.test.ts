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

  it("returns Railway web URL when on railway.app in the browser", () => {
    fakeWindow.location.hostname = "marketing-production-d21f.up.railway.app";
    expect(getAppUrl()).toBe("https://web-production-845e6c.up.railway.app");
  });

  it("returns the Railway web URL for other browser domains", () => {
    fakeWindow.location.hostname = "marketing.example.test";
    expect(getAppUrl()).toBe("https://web-production-845e6c.up.railway.app");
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

    // RAILWAY_PUBLIC_DOMAIN
    setProcess({ env: { RAILWAY_PUBLIC_DOMAIN: "something.railway.app" } });
    expect(getAppUrl()).toBe("https://web-production-845e6c.up.railway.app");

    // NODE_ENV production
    setProcess({ env: { NODE_ENV: "production" } });
    expect(getAppUrl()).toBe("https://web-production-845e6c.up.railway.app");

    // Fallback development
    setProcess({ env: {} });
    expect(getAppUrl()).toBe("http://localhost:5173");
  });
});

describe("isRailwayHost", () => {
  it("does not treat a lookalike railway suffix as Railway", async () => {
    const { isRailwayHost } = await import("./url");
    expect(isRailwayHost("web.up.railway.app")).toBe(true);
    expect(isRailwayHost("evilrailway.app")).toBe(false);
  });
});
