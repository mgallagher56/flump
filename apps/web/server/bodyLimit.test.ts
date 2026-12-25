// @vitest-environment node
import { request } from "node:http";
import type { Server } from "node:http";
import { PassThrough } from "node:stream";
import { RECEIPT_MAX_IMAGE_BYTES, RECEIPT_MAX_PDF_BYTES } from "@flump/api-contract";
import type { ActionFunctionArgs, ServerBuild } from "react-router";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { MAX_BODY_BYTES } from "../app/services/api-proxy.server";
import { createApp } from "./app";
import {
  bodyLimitFor,
  DEFAULT_BODY_BYTES,
  RECEIPT_FILE_BYTES,
  RECEIPT_FORM_BYTES,
  RECEIPT_PHOTO_BYTES,
} from "./bodyLimit";

vi.mock("~/utils/auth.server", () => ({ getAuthSession: vi.fn() }));

describe("bodyLimitFor", () => {
  it.each([
    "/app/self-assessment",
    "/app/self-assessment.data",
    "/app/self-assessment/employment",
    "/app/self-assessment/employment.data",
    "/app/business",
    "/app/business.data",
    "/app/business/costs.data",
    "/app/business/payments.data",
    "/app/business/payments/",
  ])("gives the receipt form at %s room for the largest receipt and its fields", (path) => {
    expect(bodyLimitFor(path)).toBe(RECEIPT_FORM_BYTES);
  });

  it("gives receipt reading the largest photo", () => {
    expect(bodyLimitFor("/api/tax-records/read-receipt")).toBe(RECEIPT_PHOTO_BYTES);
  });

  it.each([
    "/",
    "/logout",
    "/sign-in",
    "/email/unsubscribe",
    "/api/accounts",
    "/app/business/receipts/1",
    "/app/self-assessment/a/b",
    "/x/app/business",
    "/app/businesses",
  ])("keeps %s on the small default", (path) => {
    expect(bodyLimitFor(path)).toBe(DEFAULT_BODY_BYTES);
  });

  it("matches the sizes the backend takes, and leaves the proxy's own cap to answer first", () => {
    expect(RECEIPT_FILE_BYTES).toBe(RECEIPT_MAX_PDF_BYTES);
    expect(RECEIPT_PHOTO_BYTES).toBe(RECEIPT_MAX_IMAGE_BYTES);
    expect(DEFAULT_BODY_BYTES).toBeGreaterThan(MAX_BODY_BYTES);
  });
});

const route = (
  id: string,
  path: string,
  action: (args: ActionFunctionArgs) => Promise<{ ok: boolean }>,
): ServerBuild["routes"][string] => ({
  id,
  path,
  module: { default: () => null, action },
});

describe("bodyLimit ahead of the React Router handler", () => {
  let server: Server | undefined;
  afterEach(() => {
    server?.closeAllConnections();
    server?.close();
    vi.restoreAllMocks();
  });

  async function start() {
    const read = vi.fn<(bytes: number) => void>();
    const action = async ({ request: req }: ActionFunctionArgs) => {
      const form = await req.formData();
      read(String(form.get("a")).length);
      return { ok: true };
    };
    const build: ServerBuild = {
      entry: { module: { default: () => new Response("rendered"), handleError: () => {} } },
      routes: {
        form: route("form", "logout", action),
        receipt: route("receipt", "app/business", action),
      },
      assets: { version: "test", entry: { module: "", imports: [] }, routes: {}, url: "" },
      publicPath: "/",
      assetsBuildDirectory: "/nonexistent",
      future: {},
      ssr: true,
      isSpaMode: false,
      prerender: [],
      routeDiscovery: { mode: "initial", manifestPath: "/__manifest" },
    };
    const app = createApp({
      build,
      mode: "production",
      publicDir: "/nonexistent",
      logWrite: () => {},
      env: {},
    });
    const port = await new Promise<number>((resolve) => {
      const listening = app.listen(0, "127.0.0.1", () => {
        const address = listening.address();
        resolve(typeof address === "object" && address ? address.port : 0);
      });
      server = listening;
    });
    const post = (path: string, bytes: number, isDeclared: boolean) =>
      new Promise<{ status: number; csp: string | undefined }>((resolve, reject) => {
        const req = request(
          {
            host: "127.0.0.1",
            port,
            path,
            method: "POST",
            headers: {
              "Content-Type": "application/x-www-form-urlencoded",
              ...(isDeclared && { "Content-Length": String(bytes) }),
            },
          },
          (res) => {
            res.resume();
            const csp = res.headers["content-security-policy"];
            resolve({ status: res.statusCode ?? 0, csp: csp?.toString() });
          },
        );
        req.on("error", reject);
        const body = new PassThrough();
        body.pipe(req);
        body.end(`a=${"x".repeat(bytes - 2)}`);
      });
    return { post, read };
  }

  it.each([true, false])(
    "takes a form of exactly the default limit (length declared: %s)",
    async (isDeclared) => {
      const { post, read } = await start();
      expect((await post("/logout", DEFAULT_BODY_BYTES, isDeclared)).status).toBe(200);
      expect(read).toHaveBeenCalledExactlyOnceWith(DEFAULT_BODY_BYTES - 2);
    },
  );

  it.each([true, false])(
    "answers 413 one byte over it, before the action has a form (length declared: %s)",
    async (isDeclared) => {
      const { post, read } = await start();
      const res = await post("/logout", DEFAULT_BODY_BYTES + 1, isDeclared);
      expect(res.status).toBe(413);
      expect(res.csp).toContain("default-src 'none'");
      expect(read).not.toHaveBeenCalled();
    },
  );

  it.each([true, false])(
    "takes a receipt form up to its larger limit and no further (length declared: %s)",
    async (isDeclared) => {
      const { post, read } = await start();
      expect((await post("/app/business", RECEIPT_FORM_BYTES, isDeclared)).status).toBe(200);
      expect((await post("/app/business", RECEIPT_FORM_BYTES + 1, isDeclared)).status).toBe(413);
      expect(read).toHaveBeenCalledExactlyOnceWith(RECEIPT_FORM_BYTES - 2);
    },
  );
});
