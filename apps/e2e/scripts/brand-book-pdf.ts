/**
 * Prints the brand book to a PDF with selectable text, through the book's own print stylesheet
 * (A4 landscape, light theme, motion settled), the way Chrome's "Save as PDF" would.
 *
 *   bun run brand-book:pdf [out.pdf]   (default docs/brand/BRAND-BOOK.pdf, gitignored)
 *
 * Every lazy image is loaded and the collapsed Reference appendix is opened first, so the PDF has
 * every picture and every table. Run `bun run brand-book` first if the sources changed.
 */
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "@playwright/test";

const ROOT = path.resolve(import.meta.dirname, "../../..");
const SOURCE = path.join(ROOT, "docs/brand/BRAND-BOOK.html");
const out = path.resolve(process.argv[2] ?? path.join(ROOT, "docs/brand/BRAND-BOOK.pdf"));

if (!fs.existsSync(SOURCE)) {
  console.error(`No brand book at ${SOURCE}: run bun run brand-book first.`);
  process.exit(1);
}

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ colorScheme: "light", reducedMotion: "reduce" });
  await page.goto(pathToFileURL(SOURCE).href, { waitUntil: "load" });
  await page.evaluate(async () => {
    for (const img of document.querySelectorAll("img")) {
      img.loading = "eager";
    }
    for (const details of document.querySelectorAll("details")) {
      details.open = true;
    }
    await document.fonts.ready;
    // decode() waits for the file and settles on failure too, which the missing-file check catches.
    await Promise.all([...document.images].map((img) => img.decode().catch(() => undefined)));
    const missing = [...document.images].filter((img) => img.naturalWidth === 0).map((i) => i.src);
    if (missing.length > 0) {
      throw new Error(`Images did not load: ${missing.join(", ")}`);
    }
  });
  await page.emulateMedia({ media: "print" });
  await page.pdf({
    path: out,
    // The book is laid out for screens; 0.72 fits about 1430 CSS pixels across A4 landscape so
    // the wide grids keep their columns. CSS zoom would do the same but breaks Chrome's page breaks.
    scale: 0.72,
    printBackground: true,
    preferCSSPageSize: true,
    tagged: true,
    outline: true,
  });
  console.log(`Brand book PDF written to ${path.relative(process.cwd(), out)}`);
} finally {
  await browser.close();
}
