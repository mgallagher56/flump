import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import {
  RECEIPT_IMAGE_SOURCE_SIZE_ERROR,
  RECEIPT_PDF_SIZE_ERROR,
  RECEIPT_TYPE_ERROR,
} from "~/containers/tax/receipt-file";
import {
  chooseDriveReceipt,
  DRIVE_DOWNLOAD_ERROR,
  DRIVE_FILE_SCOPE,
  DRIVE_LOAD_ERROR,
  DRIVE_PERMISSION_ERROR,
  DRIVE_POPUP_BLOCKED_ERROR,
  DRIVE_POPUP_CLOSED_ERROR,
  GIS_SCRIPT_URL,
  PICKER_SCRIPT_URL,
} from "./googleDrivePicker";
import type { GapiNamespace, GoogleNamespace, GooglePickerData } from "./googleDrivePicker";

const CONFIG = { clientId: "client-id", apiKey: "api-key", projectNumber: "123456789012" };
/** A Drive file id of the shape Google gives, and a token, both built at run time. */
const DRIVE_ID = ["1AbC", "dEfG", "hIjK", "lMnO", "pQrS", "tUvW", "xYz0", "12_-"].join("");
const TOKEN = ["sample", "google", "token", String(Date.now())].join("-");

type TokenOutcome =
  | { response: { access_token?: string; error?: string }; granted?: boolean }
  | { errorType: string };
type PickerOutcome =
  | { action: "picked"; id?: string; name?: string; mimeType?: string; sizeBytes?: number }
  | { action: "cancel" };

/** What the test's Picker builder was given. */
interface BuilderCalls {
  token?: string;
  key?: string;
  appId?: string;
}

/** Fake Google globals: the token client and Picker answer as each test says. */
const fakeGoogle = (token: TokenOutcome, picked: PickerOutcome) => {
  const calls = {
    tokenConfig: null as null | { client_id: string; scope: string },
    mimeTypes: [] as Array<string>,
    builder: {} as BuilderCalls,
    visible: 0,
  };
  const google: GoogleNamespace = {
    accounts: {
      oauth2: {
        initTokenClient: (config) => {
          calls.tokenConfig = { client_id: config.client_id, scope: config.scope };
          return {
            requestAccessToken: () => {
              if ("errorType" in token) {
                config.error_callback?.({ type: token.errorType });
              } else {
                config.callback(token.response);
              }
            },
          };
        },
        hasGrantedAllScopes: (_response, scope) =>
          scope === DRIVE_FILE_SCOPE && !("errorType" in token) && token.granted !== false,
      },
    },
    picker: {
      ViewId: { DOCS: "all" },
      Action: { PICKED: "picked", CANCEL: "cancel" },
      DocsView: class {
        setMimeTypes(mimeTypes: string) {
          calls.mimeTypes.push(mimeTypes);
          return this;
        }
      },
      PickerBuilder: class {
        callback: (data: GooglePickerData) => void = () => undefined;
        addView() {
          return this;
        }
        setOAuthToken(value: string) {
          calls.builder.token = value;
          return this;
        }
        setDeveloperKey(value: string) {
          calls.builder.key = value;
          return this;
        }
        setAppId(value: string) {
          calls.builder.appId = value;
          return this;
        }
        setCallback(cb: (data: GooglePickerData) => void) {
          this.callback = cb;
          return this;
        }
        build() {
          const cb = this.callback;
          return {
            setVisible: () => {
              calls.visible += 1;
              // The Picker says it loaded first; only a pick or a cancel ends it.
              cb({ action: "loaded" });
              cb(
                picked.action === "cancel"
                  ? { action: "cancel" }
                  : {
                      action: "picked",
                      docs: [
                        {
                          id: picked.id,
                          name: picked.name,
                          mimeType: picked.mimeType,
                          sizeBytes: picked.sizeBytes,
                        },
                      ],
                    },
              );
            },
          };
        }
      },
    },
  };
  return { google, calls };
};

const granted: TokenOutcome = { response: { access_token: TOKEN } };
const pdfPick: PickerOutcome = {
  action: "picked",
  id: DRIVE_ID,
  name: "boiler.pdf",
  mimeType: "application/pdf",
};

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();
const realFetch = globalThis.fetch;

const install = (token: TokenOutcome, picked: PickerOutcome) => {
  const fake = fakeGoogle(token, picked);
  window.google = fake.google;
  window.gapi = { load: vi.fn() };
  return fake.calls;
};

beforeEach(() => {
  fetchMock.mockReset();
  globalThis.fetch = fetchMock;
});

afterEach(() => {
  globalThis.fetch = realFetch;
  delete window.google;
  delete window.gapi;
  vi.restoreAllMocks();
});

/** Keeps the script elements the module adds, unloaded, so a test can say how each ends. */
const captureScripts = () => {
  const added: Array<HTMLScriptElement> = [];
  vi.spyOn(document.head, "append").mockImplementation((...nodes) => {
    for (const node of nodes) {
      if (node instanceof HTMLScriptElement) {
        added.push(node);
      }
    }
  });
  return added;
};

describe("chooseDriveReceipt", () => {
  it("asks for the drive.file scope only, opens the Picker on receipt types and copies the file in", async () => {
    const calls = install(granted, pdfPick);
    fetchMock.mockResolvedValue(
      new Response("%PDF-1.4", { headers: { "Content-Type": "application/pdf; charset=binary" } }),
    );
    const steps = { onPickerOpen: vi.fn(), onPickerClose: vi.fn(), onCopying: vi.fn() };

    const result = await chooseDriveReceipt(CONFIG, steps);

    expect(calls.tokenConfig).toEqual({ client_id: "client-id", scope: DRIVE_FILE_SCOPE });
    expect(calls.mimeTypes).toEqual(["image/png,image/jpeg,image/webp,application/pdf"]);
    expect(calls.builder).toEqual({ token: TOKEN, key: "api-key", appId: "123456789012" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe(`https://www.googleapis.com/drive/v3/files/${DRIVE_ID}?alt=media`);
    expect(new Headers(init?.headers).get("Authorization")).toBe(`Bearer ${TOKEN}`);
    expect(init?.credentials).toBe("omit");
    expect(result.kind).toBe("picked");
    if (result.kind !== "picked") {
      return;
    }
    expect(result.driveFileId).toBe(DRIVE_ID);
    expect(result.file.name).toBe("boiler.pdf");
    expect(result.file.type).toBe("application/pdf");
    expect(await result.file.text()).toBe("%PDF-1.4");
    expect(steps.onPickerOpen).toHaveBeenCalledTimes(1);
    expect(steps.onPickerClose).toHaveBeenCalledTimes(1);
    expect(steps.onCopying).toHaveBeenCalledTimes(1);
  });

  it("takes the Picker's type when Drive serves the bytes as a plain stream", async () => {
    install(granted, { ...pdfPick, name: "till.png", mimeType: "image/png" });
    fetchMock.mockResolvedValue(
      new Response("png", { headers: { "Content-Type": "application/octet-stream" } }),
    );
    const result = await chooseDriveReceipt(CONFIG);
    expect(result.kind === "picked" && result.file.type).toBe("image/png");
  });

  it.each([
    ["popup_closed", DRIVE_POPUP_CLOSED_ERROR],
    ["popup_failed_to_open", DRIVE_POPUP_BLOCKED_ERROR],
    ["unknown", DRIVE_LOAD_ERROR],
  ])("says why when the Google window ends in %s, and opens no Picker", async (type, error) => {
    const calls = install({ errorType: type }, pdfPick);
    expect(await chooseDriveReceipt(CONFIG)).toEqual({ kind: "failed", error });
    expect(calls.visible).toBe(0);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    ["access is refused", { response: { error: "access_denied" } }],
    ["no token comes back", { response: {} }],
    ["the drive.file scope is not granted", { response: { access_token: TOKEN }, granted: false }],
  ])("asks for permission when %s", async (_case, token) => {
    const calls = install(token, pdfPick);
    expect(await chooseDriveReceipt(CONFIG)).toEqual({
      kind: "failed",
      error: DRIVE_PERMISSION_ERROR,
    });
    expect(calls.visible).toBe(0);
  });

  it("ends quietly when the Picker is cancelled, copying nothing", async () => {
    const steps = { onPickerClose: vi.fn() };
    install(granted, { action: "cancel" });
    expect(await chooseDriveReceipt(CONFIG, steps)).toEqual({ kind: "cancelled" });
    expect(steps.onPickerClose).toHaveBeenCalledTimes(1);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("refuses a picked file that is not a receipt type without downloading it", async () => {
    install(granted, { ...pdfPick, mimeType: "application/vnd.google-apps.document" });
    expect(await chooseDriveReceipt(CONFIG)).toEqual({ kind: "failed", error: RECEIPT_TYPE_ERROR });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("refuses an id that is not a Drive file id's shape without downloading", async () => {
    install(granted, { ...pdfPick, id: "../x" });
    expect(await chooseDriveReceipt(CONFIG)).toEqual({
      kind: "failed",
      error: DRIVE_DOWNLOAD_ERROR,
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("refuses bytes Drive serves as another type", async () => {
    install(granted, pdfPick);
    fetchMock.mockResolvedValue(
      new Response("<html>", { headers: { "Content-Type": "text/html" } }),
    );
    expect(await chooseDriveReceipt(CONFIG)).toEqual({ kind: "failed", error: RECEIPT_TYPE_ERROR });
  });

  it.each([
    ["an error status", () => Promise.resolve(new Response("no", { status: 403 }))],
    ["a network failure", () => Promise.reject(new TypeError("offline"))],
  ])("says the copy failed on %s", async (_case, answer) => {
    install(granted, pdfPick);
    fetchMock.mockImplementation(answer);
    expect(await chooseDriveReceipt(CONFIG)).toEqual({
      kind: "failed",
      error: DRIVE_DOWNLOAD_ERROR,
    });
  });

  it("loads both Google scripts only when asked, then the Picker through gapi", async () => {
    const fake = fakeGoogle(granted, { action: "cancel" });
    const picker = fake.google.picker;
    const scripts = captureScripts();
    const pending = chooseDriveReceipt(CONFIG);
    expect(scripts.map((s) => s.src)).toEqual([GIS_SCRIPT_URL, PICKER_SCRIPT_URL]);
    // Google's scripts arrive: GIS sets google.accounts, api.js sets gapi, which loads the Picker.
    const gapi: GapiNamespace = {
      load: vi.fn<GapiNamespace["load"]>((_name, { callback }) => {
        window.google = { ...window.google, picker };
        callback();
      }),
    };
    window.google = { accounts: fake.google.accounts };
    window.gapi = gapi;
    for (const script of scripts) {
      script.dispatchEvent(new Event("load"));
    }
    expect(await pending).toEqual({ kind: "cancelled" });
    expect(gapi.load).toHaveBeenCalledWith("picker", expect.anything());
  });

  it("says Drive could not open when a script does not load", async () => {
    const scripts = captureScripts();
    const pending = chooseDriveReceipt(CONFIG);
    expect(scripts).toHaveLength(2);
    scripts[0]?.dispatchEvent(new Event("error"));
    expect(await pending).toEqual({ kind: "failed", error: DRIVE_LOAD_ERROR });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

/** 4 MiB, the backend's PDF limit, written out: 4 x 1,024 x 1,024. */
const PDF_CAP = 4_194_304;
/** 40 MiB, the most of an image read before it is shrunk: 40 x 1,024 x 1,024. */
const IMAGE_SOURCE_CAP = 41_943_040;
const MIB = 1_048_576;

/** A body of `chunks` reads of `size` bytes each, counting how many reads were pulled. */
const countedBody = (chunks: number, size: number) => {
  const pulled = { count: 0 };
  const body = new ReadableStream<Uint8Array>({
    pull(controller) {
      if (pulled.count === chunks) {
        controller.close();
        return;
      }
      pulled.count += 1;
      controller.enqueue(new Uint8Array(size));
    },
  });
  return { body, pulled };
};

describe("chooseDriveReceipt, the size of the file", () => {
  it.each([
    ["a PDF one byte over 4 MB", "application/pdf", PDF_CAP + 1, RECEIPT_PDF_SIZE_ERROR],
    [
      "an image one byte over 40 MB",
      "image/png",
      IMAGE_SOURCE_CAP + 1,
      RECEIPT_IMAGE_SOURCE_SIZE_ERROR,
    ],
  ])(
    "refuses %s by the Picker's size, without downloading",
    async (_case, mimeType, sizeBytes, error) => {
      install(granted, { ...pdfPick, mimeType, sizeBytes });
      expect(await chooseDriveReceipt(CONFIG)).toEqual({ kind: "failed", error });
      expect(fetchMock).not.toHaveBeenCalled();
    },
  );

  it.each([
    ["a PDF of exactly 4 MB", "application/pdf", PDF_CAP],
    // An image is shrunk in the browser, so one over the backend's 2 MB image limit still comes in.
    ["an image of 10 MB", "image/jpeg", 10 * MIB],
    ["an image of exactly 40 MB", "image/png", IMAGE_SOURCE_CAP],
  ])("downloads %s", async (_case, mimeType, sizeBytes) => {
    install(granted, { ...pdfPick, mimeType, sizeBytes });
    fetchMock.mockResolvedValue(new Response("bytes", { headers: { "Content-Type": mimeType } }));
    expect((await chooseDriveReceipt(CONFIG)).kind).toBe("picked");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each([
    [PDF_CAP + 1, { kind: "failed", error: RECEIPT_PDF_SIZE_ERROR }],
    [PDF_CAP, { kind: "picked" }],
  ])("goes by a Content-Length of %i when the Picker gives no size", async (length, outcome) => {
    install(granted, pdfPick);
    fetchMock.mockResolvedValue(
      new Response("%PDF-1.4", {
        headers: { "Content-Type": "application/pdf", "Content-Length": String(length) },
      }),
    );
    expect(await chooseDriveReceipt(CONFIG)).toMatchObject(outcome);
  });

  it("stops reading a body once it passes the limit, with no size given", async () => {
    install(granted, pdfPick);
    // 1 MiB reads from a body of 10 MiB: the fifth read takes it past 4 MiB.
    const { body, pulled } = countedBody(10, MIB);
    fetchMock.mockResolvedValue(
      new Response(body, { headers: { "Content-Type": "application/pdf" } }),
    );
    expect(await chooseDriveReceipt(CONFIG)).toEqual({
      kind: "failed",
      error: RECEIPT_PDF_SIZE_ERROR,
    });
    expect(pulled.count).toBeLessThan(10);
  });

  it("keeps a streamed body of exactly the limit whole", async () => {
    install(granted, pdfPick);
    const { body } = countedBody(4, MIB);
    fetchMock.mockResolvedValue(
      new Response(body, { headers: { "Content-Type": "application/pdf" } }),
    );
    const result = await chooseDriveReceipt(CONFIG);
    expect(result.kind === "picked" && result.file.size).toBe(PDF_CAP);
  });
});
