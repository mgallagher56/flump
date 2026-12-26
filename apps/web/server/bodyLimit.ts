import type { NextFunction, Request, Response } from "express";

export const DEFAULT_BODY_BYTES = 256 * 1024;

export const RECEIPT_FILE_BYTES = 4 * 1024 * 1024;
export const RECEIPT_FORM_BYTES = RECEIPT_FILE_BYTES + DEFAULT_BODY_BYTES;

export const RECEIPT_PHOTO_BYTES = 2 * 1024 * 1024;

const RECEIPT_FORM_PATH =
  /^\/app\/(?:self-assessment(?:\/[^/]+)?|business(?:\/(?:costs|payments))?)(?:\.data)?\/?$/i;
const RECEIPT_PHOTO_PATH = /^\/api\/tax-records\/read-receipt\/?$/;

export function bodyLimitFor(path: string): number {
  if (RECEIPT_FORM_PATH.test(path)) {
    return RECEIPT_FORM_BYTES;
  }
  return RECEIPT_PHOTO_PATH.test(path) ? RECEIPT_PHOTO_BYTES : DEFAULT_BODY_BYTES;
}

export function bodyLimit() {
  return (req: Request, res: Response, next: NextFunction): void => {
    const limit = bodyLimitFor(req.path);
    const refuse = () => {
      res.status(413).set("Connection", "close").type("text/plain").send("Payload Too Large");
    };
    if (Number(req.headers["content-length"]) > limit) {
      refuse();
      return;
    }
    if (req.method !== "GET" && req.method !== "HEAD") {
      let received = 0;
      const count = (chunk: Buffer) => {
        received += chunk.length;
        if (received > limit) {
          req.off("data", count);
          if (!res.headersSent) {
            refuse();
          }
          req.destroy(new Error("Request body over the size limit"));
        }
      };
      req.on("data", count);
    }
    next();
  };
}
