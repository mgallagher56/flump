import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { BRAND_BOOK_FILE } from "./brandBook";

const here = import.meta.dirname;

/** docs/brand stays the one source: the build copies it next to the client build, never into git. */
export const BRAND_BOOK_SOURCE = path.resolve(here, "../../../docs/brand");
export const BRAND_BOOK_BUILD_DIR = path.resolve(here, "../dist/brand-book");

/** Replaces `dest` with the page and its assets folder from `src`. Throws if either is missing. */
export function copyBrandBook(src: string, dest: string): void {
  const page = path.join(src, BRAND_BOOK_FILE);
  const assets = path.join(src, "assets");
  for (const required of [page, assets]) {
    if (!fs.existsSync(required)) {
      throw new Error(`Brand book copy: missing ${required}`);
    }
  }
  fs.rmSync(dest, { recursive: true, force: true });
  fs.mkdirSync(dest, { recursive: true });
  fs.copyFileSync(page, path.join(dest, BRAND_BOOK_FILE));
  fs.cpSync(assets, path.join(dest, "assets"), { recursive: true });
}

if (import.meta.main) {
  copyBrandBook(BRAND_BOOK_SOURCE, BRAND_BOOK_BUILD_DIR);
  // oxlint-disable-next-line eslint/no-console -- CLI entry point: reports what it copied.
  console.log(`Brand book copied to ${path.relative(process.cwd(), BRAND_BOOK_BUILD_DIR)}`);
}
