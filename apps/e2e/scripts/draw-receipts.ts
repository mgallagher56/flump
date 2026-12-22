// Photographs the made-up receipts of `bun run eval:receipts` (docs/runbooks/receipt-eval.md): each
// .html file in the folder given becomes a .jpg of 1,500 by 2,000 px, the size and quality the
// apps upload, or a .pdf when its body is marked data-pdf.
import { execFileSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "@playwright/test";

const folder = process.argv[2];
if (!folder) {
  throw new Error("Usage: bun run draw:receipts FOLDER");
}

const executablePath = process.env.CHROMIUM_PATH;
if (!executablePath) {
  // Each Playwright version draws with its own Chromium build. This fetches the one that this
  // folder's version needs, and does nothing when it is already there.
  execFileSync("playwright", ["install", "--only-shell", "chromium"], { stdio: "inherit" });
}

const browser = await chromium.launch({ executablePath });
try {
  const page = await browser.newPage({
    viewport: { width: 750, height: 1000 },
    deviceScaleFactor: 2,
  });
  for (const file of readdirSync(folder).filter((name) => name.endsWith(".html"))) {
    const path = resolve(folder, file);
    await page.goto(pathToFileURL(path).href);
    if ((await page.locator("body[data-pdf]").count()) > 0) {
      await page.pdf({ path: path.replace(/html$/, "pdf"), format: "A4", printBackground: true });
    } else {
      await page.screenshot({ path: path.replace(/html$/, "jpg"), type: "jpeg", quality: 82 });
    }
  }
} finally {
  await browser.close();
}
