import http from "node:http";
import { expect, test } from "@playwright/test";
import { WEB_URL } from "../support/env";

/** Bytes of a page's HTML as sent, before any decompression. */
const sentBytes = (path: string, encoding: string) =>
  new Promise<number>((resolve, reject) => {
    http
      .get(`${WEB_URL}${path}`, { headers: { "accept-encoding": encoding } }, (response) => {
        expect(response.statusCode).toBe(200);
        expect(response.headers["content-encoding"] ?? "identity").toBe(encoding);
        let bytes = 0;
        response.on("data", (chunk: Buffer) => {
          bytes += chunk.length;
        });
        response.on("end", () => resolve(bytes));
        response.on("error", reject);
      })
      .on("error", reject);
  });

// Needs the real server on Bun: there react-dom writes each tag on its own, and with every piece
// flushed a compressed page was larger than the plain one (JoinedChunks, 23 December 2026).
test("a compressed page is a fraction of the plain one", async () => {
  const plain = await sentBytes("/tools", "identity");
  const compressed = await sentBytes("/tools", "gzip");
  expect(compressed).toBeLessThan(plain * 0.4);
});
