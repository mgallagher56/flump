import type { SessionState } from "../auth/sessionMachine";
import {
  createExportData,
  createYearPack,
  EXPORT_FOLDER,
  PRINT_FOLDER,
  sweepExports,
} from "./exportData";
import type { ExportFiles, ShareSheet } from "./exportData";

const CACHE = "file:///data/app/cache/";
const FOLDER = `${CACHE}${EXPORT_FOLDER}/`;
const API = "https://api.test.invalid";

interface Answer {
  status: number;
  headers?: Record<string, string>;
  /** The body written to the file; empty when left out. */
  body?: string;
  /** Runs while the download is in flight (a sign-out, say). */
  during?: () => void;
}

/** An in-memory cache folder: every path written, moved and removed is recorded. */
function memoryFiles(answers: Array<Answer | Error>) {
  const files = new Set<string>();
  const bodies = new Map<string, string>();
  const downloads: Array<{ url: string; to: string; headers: Record<string, string> }> = [];
  const fs: ExportFiles & { files: Set<string>; downloads: typeof downloads } = {
    cacheDirectory: CACHE,
    makeDirectory: jest.fn(async () => {}),
    download: jest.fn(async (url: string, to: string, headers: Record<string, string>) => {
      downloads.push({ url, to, headers });
      const answer = answers.shift() ?? { status: 500 };
      if (answer instanceof Error) {
        throw answer;
      }
      answer.during?.();
      // As expo-file-system's legacy download: the body is written whatever the status.
      files.add(to);
      bodies.set(to, answer.body ?? "");
      return { status: answer.status, headers: answer.headers ?? {} };
    }),
    readText: jest.fn(async (uri: string) => {
      if (!files.has(uri)) {
        throw new Error("no such file");
      }
      return bodies.get(uri) ?? "";
    }),
    move: jest.fn(async (from: string, to: string) => {
      files.delete(from);
      files.add(to);
    }),
    list: jest.fn(async (uri: string) => [
      ...new Set(
        [...files].flatMap((file) =>
          file.startsWith(uri) ? [file.slice(uri.length).split("/")[0] ?? ""] : [],
        ),
      ),
    ]),
    remove: jest.fn(async (uri: string) => {
      for (const file of files) {
        if (file === uri || file.startsWith(uri)) {
          files.delete(file);
        }
      }
    }),
    files,
    downloads,
  };
  return fs;
}

function shareSheet(over: Partial<ShareSheet> = {}) {
  const seen: Array<{ uri: string; filesAtShare: Array<string> }> = [];
  return {
    seen,
    sheet: {
      isAvailable: jest.fn(async () => true),
      share: jest.fn(async (uri: string) => {
        seen.push({ uri, filesAtShare: [] });
      }),
      ...over,
    } satisfies ShareSheet,
  };
}

function appInFront(leaves: Array<boolean>) {
  return {
    wait: jest.fn(async () => {}),
    watch: jest.fn(() => {
      const hasLeft = leaves.shift() ?? false;
      return () => hasLeft;
    }),
  };
}

const tokenOf = (sid: string, n: number) =>
  `h.${Buffer.from(JSON.stringify({ sid, n })).toString("base64url")}.s`;
const FIRST_TOKEN = tokenOf("s1", 1);
const SECOND_TOKEN = tokenOf("s1", 2);

const ATTACHMENT = { "Content-Disposition": 'attachment; filename="flump-export-2026-11-27.json"' };

const sessionIn = (status: SessionState["status"]): SessionState =>
  status === "signedOut" ? { status, notice: null } : { status };

function setUp(
  answers: Array<Answer | Error>,
  over: { refresh?: string; token?: string | null; leaves?: Array<boolean> } = {},
) {
  const fs = memoryFiles(answers);
  const share = shareSheet();
  const inFront = appInFront(over.leaves ?? []);
  let token: string | null = over.token === undefined ? FIRST_TOKEN : over.token;
  let status: SessionState["status"] = "signedIn";
  const setToken = (next: string | null, now?: SessionState["status"]) => {
    token = next;
    status = now ?? (next === null ? "signedOut" : "signedIn");
  };
  const session = {
    getAccessToken: jest.fn(() => token),
    getState: () => sessionIn(status),
    refresh: jest.fn(async () => {
      if ((over.refresh ?? "refreshed") === "refreshed") {
        token = SECOND_TOKEN;
      }
      return (over.refresh ?? "refreshed") as "refreshed" | "ended" | "retryable";
    }),
  };
  const deps = {
    apiBaseUrl: API,
    session,
    files: fs,
    share: share.sheet,
    inFront,
    clientHeader: "mobile/1.0.0 (ios)",
  };
  return {
    fs,
    share,
    inFront,
    session,
    run: createExportData(deps),
    yearPack: createYearPack(deps),
    setToken,
  };
}

const GONE = JSON.stringify({ code: "account_deleted", message: "This account was deleted." });

describe("exportData", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it("downloads with the bearer token into the cache folder, shares the server's file name, then deletes it", async () => {
    const { fs, share, run } = setUp([{ status: 200, headers: ATTACHMENT }]);
    jest.mocked(share.sheet.share).mockImplementation(async (uri: string) => {
      // While the sheet is open the file is there, under the server's name, in the cache folder.
      expect([...fs.files]).toEqual([`${FOLDER}flump-export-2026-11-27.json`]);
      expect(uri).toBe(`${FOLDER}flump-export-2026-11-27.json`);
    });

    expect(await run()).toBe("shared");
    expect(fs.downloads).toHaveLength(1);
    expect(fs.downloads[0]?.url).toBe(`${API}/v1/user-profile/export`);
    expect(fs.downloads[0]?.headers).toEqual({
      Authorization: `Bearer ${FIRST_TOKEN}`,
      "Cache-Control": "no-store",
      "X-Flump-Client": "mobile/1.0.0 (ios)",
    });
    expect(fs.downloads[0]?.to.startsWith(FOLDER)).toBe(true);
    expect(share.sheet.share).toHaveBeenCalledWith(`${FOLDER}flump-export-2026-11-27.json`, {
      mimeType: "application/json",
      UTI: "public.json",
    });
    // Gone once the sheet closed, whether or not it was shared.
    expect([...fs.files]).toEqual([]);
  });

  it("downloads and shares the spreadsheet as a CSV file, then deletes it", async () => {
    const { fs, share, run } = setUp([
      {
        status: 200,
        headers: { "Content-Disposition": 'attachment; filename="flump-export-2026-11-27.csv"' },
      },
      { status: 200 },
    ]);
    const type = { mimeType: "text/csv", UTI: "public.comma-separated-values-text" };
    expect(await run("csv")).toBe("shared");
    expect(fs.downloads[0]?.url).toBe(`${API}/v1/user-profile/export/csv`);
    expect(share.sheet.share).toHaveBeenCalledWith(`${FOLDER}flump-export-2026-11-27.csv`, type);
    // With no name from the server, the plain one is still a CSV.
    expect(await run("csv")).toBe("shared");
    expect(share.sheet.share).toHaveBeenLastCalledWith(`${FOLDER}flump-export.csv`, type);
    expect([...fs.files]).toEqual([]);
  });

  it("downloads and shares a business's year pack as a ZIP, then deletes it", async () => {
    const { fs, share, yearPack } = setUp([
      { status: 401 },
      {
        status: 200,
        headers: {
          "Content-Disposition": 'attachment; filename="business-year-pack-2026-11-30.zip"',
        },
      },
      { status: 200, headers: ATTACHMENT },
      { status: 429 },
    ]);
    const type = { mimeType: "application/zip", UTI: "public.zip-archive" };
    const period = { from: "2025-12-01", to: "2026-11-30" };
    const url = `${API}/v1/business/year-pack?from=2025-12-01&to=2026-11-30`;
    expect(await yearPack(period)).toBe("shared");
    expect(fs.downloads.map((d) => d.url)).toEqual([url, url]);
    expect(share.sheet.share).toHaveBeenCalledWith(
      `${FOLDER}business-year-pack-2026-11-30.zip`,
      type,
    );
    expect(await yearPack(period)).toBe("shared");
    expect(share.sheet.share).toHaveBeenLastCalledWith(`${FOLDER}business-year-pack.zip`, type);
    expect(await yearPack(period)).toBe("rateLimited");
    expect([...fs.files]).toEqual([]);
  });

  it("a refreshed session still asks for the spreadsheet", async () => {
    const { fs, run } = setUp([{ status: 401 }, { status: 200 }]);
    expect(await run("csv")).toBe("shared");
    expect(fs.downloads.map((d) => d.url)).toEqual([
      `${API}/v1/user-profile/export/csv`,
      `${API}/v1/user-profile/export/csv`,
    ]);
  });

  it("reads the header in any case, and falls back to a plain name for an odd one", async () => {
    const lower = setUp([
      {
        status: 200,
        headers: { "content-disposition": 'attachment; filename="flump-export-2026-01-02.json"' },
      },
    ]);
    await lower.run();
    expect(lower.share.sheet.share).toHaveBeenCalledWith(
      `${FOLDER}flump-export-2026-01-02.json`,
      expect.anything(),
    );
    // A name with a path in it is never used.
    const odd = setUp([
      {
        status: 200,
        headers: { "Content-Disposition": 'attachment; filename="../../evil.json"' },
      },
    ]);
    await odd.run();
    expect(odd.share.sheet.share).toHaveBeenCalledWith(
      `${FOLDER}flump-export.json`,
      expect.anything(),
    );
    const none = setUp([{ status: 200 }]);
    await none.run();
    expect(none.share.sheet.share).toHaveBeenCalledWith(
      `${FOLDER}flump-export.json`,
      expect.anything(),
    );
  });

  it("deletes the file when the share sheet fails too", async () => {
    const { fs, share, run } = setUp([{ status: 200, headers: ATTACHMENT }]);
    jest.mocked(share.sheet.share).mockRejectedValueOnce(new Error("no activity"));
    expect(await run()).toBe("failed");
    expect([...fs.files]).toEqual([]);
  });

  it("with no share sheet on this phone: failed, and nothing kept", async () => {
    const { fs, share, run } = setUp([{ status: 200, headers: ATTACHMENT }]);
    jest.mocked(share.sheet.isAvailable).mockResolvedValueOnce(false);
    expect(await run()).toBe("failed");
    expect(share.sheet.share).not.toHaveBeenCalled();
    expect([...fs.files]).toEqual([]);
  });

  it("a 401 runs the session's one shared refresh and tries once more with the new token", async () => {
    const { fs, session, run } = setUp([{ status: 401 }, { status: 200, headers: ATTACHMENT }]);
    expect(await run()).toBe("shared");
    expect(session.refresh).toHaveBeenCalledTimes(1);
    expect(fs.downloads.map((d) => d.headers.Authorization)).toEqual([
      `Bearer ${FIRST_TOKEN}`,
      `Bearer ${SECOND_TOKEN}`,
    ]);
    expect([...fs.files]).toEqual([]);
  });

  it("a second 401 is failed, with no second refresh", async () => {
    const { fs, session, run } = setUp([{ status: 401 }, { status: 401 }]);
    expect(await run()).toBe("failed");
    expect(session.refresh).toHaveBeenCalledTimes(1);
    expect(fs.downloads).toHaveLength(2);
    expect([...fs.files]).toEqual([]);
  });

  it("a refresh that ends the session is ended; one that cannot reach WorkOS is failed", async () => {
    const ended = setUp([{ status: 401 }], { refresh: "ended" });
    expect(await ended.run()).toBe("ended");
    expect(ended.fs.downloads).toHaveLength(1);
    const retryable = setUp([{ status: 401 }], { refresh: "retryable" });
    expect(await retryable.run()).toBe("failed");
    expect(retryable.fs.downloads).toHaveLength(1);
  });

  it.each([
    ["account_deleted", GONE, "accountDeleted"],
    ["another code", JSON.stringify({ code: "gone" }), "failed"],
    ["no code", JSON.stringify({ message: "Gone" }), "failed"],
    ["a body that is not JSON", "<html>Gone</html>", "failed"],
    ["an empty body", "", "failed"],
  ] as const)(
    "a 410 with %s (%s) is %s, and the body written is deleted",
    async (_name, body, outcome) => {
      const { fs, share, run } = setUp([{ status: 410, body }]);
      expect(await run()).toBe(outcome);
      expect(share.sheet.share).not.toHaveBeenCalled();
      expect([...fs.files]).toEqual([]);
    },
  );

  it("a sign-out while the file downloads: ended, the file deleted and no share sheet", async () => {
    const answers: Array<Answer> = [{ status: 200, headers: ATTACHMENT }];
    const { fs, share, run, setToken } = setUp(answers);
    answers[0] = { ...answers[0], status: 200, during: () => setToken(null) };
    expect(await run()).toBe("ended");
    expect(share.sheet.share).not.toHaveBeenCalled();
    expect(fs.move).not.toHaveBeenCalled();
    expect([...fs.files]).toEqual([]);
  });

  it("a different session by the time the file is in: failed, the file deleted and no share sheet", async () => {
    const answers: Array<Answer> = [{ status: 200, headers: ATTACHMENT }];
    const { fs, share, run, setToken } = setUp(answers);
    answers[0] = { ...answers[0], status: 200, during: () => setToken("access_other") };
    expect(await run()).toBe("failed");
    expect(share.sheet.share).not.toHaveBeenCalled();
    expect([...fs.files]).toEqual([]);
  });

  it.each([
    [429, "rateLimited"],
    [503, "failed"],
    [500, "failed"],
    [403, "failed"],
    [404, "failed"],
  ] as const)("a %i is %s, and the body written is deleted", async (status, outcome) => {
    const { fs, share, run } = setUp([{ status }]);
    expect(await run()).toBe(outcome);
    expect(share.sheet.share).not.toHaveBeenCalled();
    expect([...fs.files]).toEqual([]);
  });

  it("a 2xx other than 200 still shares (206 is not expected, but a body came)", async () => {
    const { run } = setUp([{ status: 299, headers: ATTACHMENT }]);
    expect(await run()).toBe("shared");
  });

  it("a download that throws (no network, a full disk) is failed", async () => {
    const { fs, run } = setUp([new Error("offline")]);
    expect(await run()).toBe("failed");
    expect([...fs.files]).toEqual([]);
  });

  it("opens the share sheet only once the app is back on the screen", async () => {
    const { fs, share, inFront, run } = setUp([{ status: 200, headers: ATTACHMENT }]);
    const back = Promise.withResolvers<undefined>();
    inFront.wait.mockReturnValueOnce(back.promise);
    const outcome = run();
    await jest.advanceTimersByTimeAsync(0);
    expect(inFront.wait).toHaveBeenCalledTimes(1);
    expect(share.sheet.share).not.toHaveBeenCalled();
    expect(fs.files.size).toBe(1);
    back.resolve(undefined);
    expect(await outcome).toBe("shared");
    expect(fs.files.size).toBe(0);
  });

  it("shares nothing after a sign-out while it waited", async () => {
    const { fs, share, inFront, run, setToken } = setUp([{ status: 200, headers: ATTACHMENT }]);
    inFront.wait.mockImplementationOnce(async () => setToken(null));
    expect(await run()).toBe("ended");
    expect(share.sheet.share).not.toHaveBeenCalled();
    expect(fs.files.size).toBe(0);
  });

  it("asks again, once the app is back, for a file cut off because the app left the screen", async () => {
    const { fs, inFront, run } = setUp(
      [new Error("connection abort"), { status: 200, headers: ATTACHMENT }],
      { leaves: [true, false] },
    );
    expect(await run()).toBe("shared");
    expect(fs.downloads).toHaveLength(2);
    expect(inFront.wait).toHaveBeenCalledTimes(2);
  });

  it("joins a second ask for the same file, and opens one share sheet at a time", async () => {
    const { fs, share, run } = setUp([
      { status: 200, headers: ATTACHMENT },
      { status: 200, headers: ATTACHMENT },
    ]);
    const closed = Promise.withResolvers<undefined>();
    jest.mocked(share.sheet.share).mockReturnValueOnce(closed.promise);
    const first = run("json");
    await jest.advanceTimersByTimeAsync(0);
    const same = run("json");
    const other = run("csv");
    await jest.advanceTimersByTimeAsync(0);
    expect(fs.downloads).toHaveLength(2);
    expect(share.sheet.share).toHaveBeenCalledTimes(1);
    closed.resolve(undefined);
    expect(await Promise.all([first, same, other])).toEqual(["shared", "shared", "shared"]);
    expect(fs.downloads).toHaveLength(2);
    expect(await run("json")).toBe("failed");
    expect(fs.downloads).toHaveLength(3);
  });

  it("asks again for the next person, and never gives them the last one's answer", async () => {
    const cutShort = Promise.withResolvers<undefined>();
    const { fs, share, run, setToken } = setUp([{ status: 200, headers: ATTACHMENT }], {
      token: tokenOf("s1", 1),
    });
    jest.mocked(fs.download).mockImplementationOnce(async () => {
      await cutShort.promise;
      throw new Error("connection abort");
    });
    const first = run();
    await jest.advanceTimersByTimeAsync(0);
    setToken(tokenOf("s2", 1));
    expect(await run()).toBe("shared");
    expect(share.sheet.share).toHaveBeenCalledTimes(1);
    cutShort.resolve(undefined);
    expect(await first).toBe("failed");
  });

  it.each(["restoredOffline", "termsRequired"] as const)(
    "says a finished file failed when the connection went meanwhile: %s",
    async (status) => {
      const { fs, inFront, run, setToken } = setUp([{ status: 200, headers: ATTACHMENT }]);
      inFront.wait.mockImplementationOnce(async () => setToken(null, status));
      expect(await run()).toBe("failed");
      expect(fs.files.size).toBe(0);
    },
  );

  it.each([{ status: 401 }, { status: 410, body: GONE }])(
    "does nothing to the next person with a late answer to the last one: %j",
    async (late) => {
      const during = jest.fn();
      const { fs, share, session, run, setToken } = setUp([{ ...late, during }]);
      during.mockImplementation(() => setToken(tokenOf("s2", 1)));
      expect(await run()).toBe("failed");
      expect(session.refresh).not.toHaveBeenCalled();
      expect(fs.downloads).toHaveLength(1);
      expect(share.sheet.share).not.toHaveBeenCalled();
      expect(fs.files.size).toBe(0);
    },
  );

  it("opens one share sheet at a time for the year pack and the export together", async () => {
    const { share, run, yearPack } = setUp([{ status: 200 }, { status: 200 }]);
    const closed = Promise.withResolvers<undefined>();
    jest.mocked(share.sheet.share).mockReturnValueOnce(closed.promise);
    const both = Promise.all([run(), yearPack({ from: "2026-01-01", to: "2026-12-31" })]);
    await jest.advanceTimersByTimeAsync(0);
    expect(share.sheet.share).toHaveBeenCalledTimes(1);
    closed.resolve(undefined);
    expect(await both).toEqual(["shared", "shared"]);
    expect(share.sheet.share).toHaveBeenCalledTimes(2);
  });

  it("gives up after three cut off files", async () => {
    const { fs, run } = setUp(
      Array.from({ length: 4 }, () => new Error("connection abort")),
      {
        leaves: [true, true, true, true],
      },
    );
    expect(await run()).toBe("failed");
    expect(fs.downloads).toHaveLength(3);
  });

  it("does not ask again for somebody who signed out while away", async () => {
    const { fs, inFront, run, setToken } = setUp([new Error("connection abort")], {
      leaves: [true],
    });
    inFront.wait.mockImplementationOnce(async () => setToken(null));
    expect(await run()).toBe("failed");
    expect(fs.downloads).toHaveLength(1);
  });

  it.each([
    ["another request refreshed the token", "s1", "shared"],
    ["somebody signed in again", "s2", "failed"],
  ])("when %s while the file came in", async (_name, sid, outcome) => {
    const during = jest.fn();
    const { run, setToken, fs } = setUp([{ status: 200, headers: ATTACHMENT, during }], {
      token: tokenOf("s1", 1),
    });
    during.mockImplementation(() => setToken(tokenOf(sid, 2)));
    expect(await run()).toBe(outcome);
    expect([...fs.files]).toEqual([]);
  });

  it("with no token in memory, nothing is sent", async () => {
    const { fs, run } = setUp([], { token: null });
    expect(await run()).toBe("failed");
    expect(fs.downloads).toHaveLength(0);
  });

  it("with no cache folder (it never happens on a phone), nothing is sent", async () => {
    const { fs, run } = setUp([{ status: 200 }]);
    fs.cacheDirectory = null;
    expect(await run()).toBe("failed");
    expect(fs.downloads).toHaveLength(0);
  });
});

describe("sweepExports", () => {
  it("removes the whole export folder and expo-print's folder in the cache, and nothing else", async () => {
    const fs = memoryFiles([]);
    fs.files.add(`${FOLDER}flump-export-2026-11-27.json`);
    fs.files.add(`${FOLDER}download-1.json`);
    fs.files.add(`${FOLDER}invoice-INV-0001.pdf`);
    // Where expo-print writes its PDF before it is moved (S23 follow-ups ruling 3).
    fs.files.add(`${CACHE}${PRINT_FOLDER}/6F9619FF-8B86-D011-B42D-00C04FC964FF.pdf`);
    fs.files.add(`${CACHE}other-app-cache.bin`);
    await sweepExports(fs);
    expect([...fs.files]).toEqual([`${CACHE}other-app-cache.bin`]);
    expect(fs.remove).toHaveBeenCalledWith(FOLDER);
    expect(fs.remove).toHaveBeenCalledWith(`${CACHE}Print/`);
  });

  it("removes the pickers' and the image manipulator's folders, which hold receipt files", async () => {
    const fs = memoryFiles([]);
    fs.files.add(`${CACHE}ImagePicker/photo.heic`);
    fs.files.add(`${CACHE}DocumentPicker/invoice.pdf`);
    fs.files.add(`${CACHE}ImageManipulator/receipt.jpg`);
    fs.files.add(`${CACHE}receipts/receipt-1.pdf`);
    fs.files.add(`${CACHE}other-app-cache.bin`);
    await sweepExports(fs);
    expect([...fs.files]).toEqual([`${CACHE}other-app-cache.bin`]);
    for (const folder of ["ImagePicker", "DocumentPicker", "ImageManipulator"]) {
      expect(fs.remove).toHaveBeenCalledWith(`${CACHE}${folder}/`);
    }
  });

  it("removes iOS's own copies: staged for the share sheet and picked from Files", async () => {
    const container = "file:///var/mobile/Containers/Data/Application/ABC";
    const fs = memoryFiles([]);
    fs.cacheDirectory = `${container}/Library/Caches/`;
    fs.files.add(`${container}/Library/Caches/expo-sharing-tmp/S1/L1/receipt-1.jpg.jpeg`);
    fs.files.add(`${container}/tmp/io.flump.app-Inbox/bill.pdf`);
    fs.files.add(`${container}/tmp/ReactNativeDevBundle.js`);
    await sweepExports(fs);
    expect([...fs.files]).toEqual([`${container}/tmp/ReactNativeDevBundle.js`]);
  });

  it("never throws, and a failure on one folder still sweeps the other", async () => {
    const fs = memoryFiles([]);
    fs.files.add(`${CACHE}${PRINT_FOLDER}/left.pdf`);
    jest.mocked(fs.remove).mockRejectedValueOnce(new Error("busy"));
    await expect(sweepExports(fs)).resolves.toBeUndefined();
    expect([...fs.files]).toEqual([]);
  });

  it("does nothing off a phone", async () => {
    const fs = memoryFiles([]);
    fs.cacheDirectory = null;
    await sweepExports(fs);
    expect(fs.remove).not.toHaveBeenCalled();
  });
});
