import { HEADERS } from "@flump/product";

export type DownloadFailure = "rate_limited" | "failed";

export class DownloadError extends Error {
  readonly reason: DownloadFailure;
  constructor(reason: DownloadFailure) {
    super(`Download failed: ${reason}`);
    this.name = "DownloadError";
    this.reason = reason;
  }
}

export async function downloadFile(
  path: string,
  { filename, fallback }: { filename: RegExp; fallback: string },
): Promise<void> {
  let res: Response;
  try {
    res = await fetch(path, {
      method: "GET",
      credentials: "same-origin",
      cache: "no-store",
      headers: { [HEADERS.webRequest]: "1" },
    });
  } catch {
    throw new DownloadError("failed");
  }
  if (!res.ok) {
    throw new DownloadError(res.status === 429 ? "rate_limited" : "failed");
  }

  let blob: Blob;
  try {
    blob = await res.blob();
  } catch {
    throw new DownloadError("failed");
  }

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename.exec(res.headers.get("Content-Disposition") ?? "")?.[1] ?? fallback;
  link.hidden = true;
  document.body.append(link);
  link.click();
  link.remove();
  // Revoke after the click has been handed to the browser's download manager.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
