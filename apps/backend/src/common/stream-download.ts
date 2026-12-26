import { Logger, ServiceUnavailableException } from "@nestjs/common";
import type { Response } from "express";
import { safeErrorSummary } from "./log-safe";

export type DownloadWriter<Chunk = string | Uint8Array> = (chunk: Chunk) => Promise<void>;

export class DownloadDeadlineError extends Error {
  override readonly name = "DownloadDeadlineError";
  constructor() {
    super("download deadline exceeded");
  }
}

export function withDeadline<Chunk>(
  rawWrite: DownloadWriter<Chunk>,
  deadlineMs: number,
): DownloadWriter<Chunk> {
  const deadline = Date.now() + deadlineMs;
  return async (chunk) => {
    const left = deadline - Date.now();
    if (left <= 0) {
      throw new DownloadDeadlineError();
    }
    let timer: NodeJS.Timeout | undefined;
    try {
      await Promise.race([
        rawWrite(chunk),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new DownloadDeadlineError()), left);
        }),
      ]);
    } finally {
      clearTimeout(timer);
    }
  };
}

const logger = new Logger("Download");

export async function streamDownload(
  res: Response,
  file: { contentType: string; filename: string },
  run: (write: DownloadWriter) => Promise<void>,
): Promise<void> {
  res.status(200);
  res.setHeader("Content-Type", file.contentType);
  res.setHeader("Content-Disposition", `attachment; filename="${file.filename}"`);
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  const write: DownloadWriter = (chunk) =>
    new Promise<void>((resolve, reject) => {
      if (res.destroyed) {
        reject(new Error("client closed the download"));
        return;
      }
      if (typeof chunk === "string" ? res.write(chunk, "utf8") : res.write(chunk)) {
        resolve();
        return;
      }
      const onDrain = () => {
        res.off("close", onClose);
        resolve();
      };
      const onClose = () => {
        res.off("drain", onDrain);
        reject(new Error("client closed the download"));
      };
      res.once("drain", onDrain);
      res.once("close", onClose);
    });
  try {
    await run(write);
    res.end();
  } catch (error) {
    logger.warn(`Download failed: ${safeErrorSummary(error)}`);
    if (!res.headersSent) {
      res.removeHeader("Content-Disposition");
      // Thrown so the exception filter answers in the shared error envelope (BE-09).
      throw new ServiceUnavailableException("We could not prepare your download. Try again.");
    }
    res.destroy();
  }
}
