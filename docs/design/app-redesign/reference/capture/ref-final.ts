// Final reference set for the production plan. Usage: ref-final.ts <out> <screens|onboarding|drawer|motion|reduced|trend>
import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "@playwright/test";
import type { Browser, Page } from "@playwright/test";

const [OUT, GROUP] = process.argv.slice(2);
// Without an output folder `join` below would throw anyway; say why instead.
if (OUT === undefined) {
  throw new Error("Usage: ref-final.ts <out> <screens|onboarding|drawer|motion|reduced|trend>");
}
const O = {
  data: "http://localhost:5180",
  empty: "http://localhost:5181",
  new: "http://localhost:5182",
  checkin: "http://localhost:5183",
  terms: "http://localhost:5184",
} as const satisfies Record<string, string>;
type Stack = keyof typeof O;
const WIDTHS = [390, 1000, 1440];
const HEIGHTS = [700, 900];
const THEMES = ["light", "dark"] as const;
const LOG = join(OUT, "_log.txt");
const log = (s: string) => {
  // oxlint-disable-next-line eslint/no-console -- capture script: progress output.
  console.log(s);
  appendFileSync(LOG, `${s}\n`);
};
mkdirSync(OUT, { recursive: true });
const b: Browser = await chromium.launch();
const prep = async (p: Page) => {
  await p.waitForSelector("html[data-hydrated]", { timeout: 30_000 }).catch(() => {});
  await p.waitForLoadState("networkidle").catch(() => {});
  await p.waitForTimeout(1800);
  await p.evaluate(() => {
    for (const e of document.querySelectorAll("*")) {
      if (e.tagName.toLowerCase().includes("checker")) {
        e.remove();
      }
    }
  });
  await p.waitForTimeout(150);
};
const url = (o: string, path: string, theme: string, capture = true) =>
  `${o}${path}${path.includes("?") ? "&" : "?"}level=2&theme=${theme}${capture ? "&capture=1" : ""}`;
const signIn = async (p: Page, stacks: Array<Stack>) => {
  for (const s of stacks) {
    await p.goto(`${O[s]}/login`).catch(() => {});
    await p.waitForLoadState("networkidle").catch(() => {});
    await p.waitForTimeout(800);
  }
};
const shoot = async (p: Page, dir: string, w: number, h: number, t: string) => {
  mkdirSync(join(OUT, dir), { recursive: true });
  await p.screenshot({ path: join(OUT, dir, `${w}x${h}-${t}.png`) });
  if (h === 900) {
    await p.screenshot({ path: join(OUT, dir, `${w}xfull-${t}.png`), fullPage: true });
  }
};
let n = 0;

if (GROUP === "screens") {
  const SCREENS: Array<[string, string, Stack]> = [
    ["home", "/", "data"],
    ["home-empty", "/", "empty"],
    ["accounts", "/app/accounts", "data"],
    ["account-page", "/app/accounts/:first", "data"],
    ["history", "/app/accounts/history", "data"],
    ["take-home", "/app/take-home", "data"],
    ["debt", "/app/debt", "data"],
    ["savings", "/app/savings", "data"],
    ["pension", "/app/pension", "data"],
    ["budget-ledger", "/app/budget", "data"],
    ["check-in-step", "/app/accounts/history?checkIn=1", "data"],
    ["check-in-done", "/app/accounts/history?checkIn=1", "checkin"],
    ["settings", "/app/profile", "data"],
    ["settings-data", "/app/profile?tab=data", "data"],
    ["terms", "/terms-acceptance", "terms"],
    ["empty-accounts", "/app/accounts", "empty"],
    ["empty-debt", "/app/debt", "empty"],
    ["empty-savings", "/app/savings", "empty"],
    ["empty-pension", "/app/pension", "empty"],
    ["empty-budget", "/app/budget", "empty"],
    ["empty-take-home", "/app/take-home", "empty"],
    ["not-found", "/app/no-such-page", "data"],
    ["account-not-found", "/app/accounts/not-a-real-account", "data"],
    ["stamp-sheet", "/prototype/icons", "data"],
    ["picture-sheet", "/prototype/pictures", "data"],
  ];
  const ctx = await b.newContext({ reducedMotion: "reduce" });
  const p = await ctx.newPage();
  await signIn(p, ["data", "empty", "checkin", "terms"]);
  await p.goto(`${O.data}/app/accounts`);
  await prep(p);
  const first = await p.evaluate(async () => {
    const r = await fetch("/api/accounts", { headers: { "x-flump-request": "1" } });
    const l = await r.json();
    return (Array.isArray(l) ? l : l.accounts)[0].id;
  });
  for (const [id, path, stack] of SCREENS) {
    for (const w of WIDTHS) {
      for (const h of HEIGHTS) {
        for (const t of THEMES) {
          if (existsSync(join(OUT, id, `${w}x${h}-${t}.png`))) {
            continue;
          }
          try {
            await p.setViewportSize({ width: w, height: h });
            await p.goto(url(O[stack], path.replace(":first", first), t));
            await prep(p);
            await shoot(p, id, w, h, t);
            n++;
          } catch (error) {
            log(`FAIL ${id} ${w}x${h} ${t}: ${String(error).slice(0, 140)}`);
          }
        }
      }
    }
    log(`done ${id} (${p.url().replace(/\?.*/, "")})`);
  }
  await ctx.close();
}

if (GROUP === "onboarding") {
  for (const w of WIDTHS) {
    for (const h of HEIGHTS) {
      for (const t of THEMES) {
        if (existsSync(join(OUT, "onboarding-4-review", `${w}x${h}-${t}.png`))) {
          continue;
        }
        const c = await b.newContext({
          reducedMotion: "reduce",
          viewport: { width: w, height: h },
        });
        const p = await c.newPage();
        try {
          await signIn(p, ["new"]);
          await p.goto(url(O.new, "/app/onboarding", t));
          await prep(p);
          await shoot(p, "onboarding-1-income", w, h, t);
          const r1 = p.getByRole("region", { name: "You and income" });
          await r1.getByRole("textbox", { name: "Your age" }).fill("31");
          await r1.getByRole("textbox", { name: /^Yearly salary before tax/ }).fill("36,000");
          await r1.getByRole("combobox", { name: /^Where do you pay tax/ }).selectOption("England");
          await p.getByRole("button", { name: "Next", exact: true }).click();
          await p.waitForTimeout(900);
          await p.evaluate(() => scrollTo(0, 0));
          await shoot(p, "onboarding-2-housing", w, h, t);
          const r2 = p.getByRole("region", { name: "Housing and spending" });
          await r2.getByRole("radio", { name: "Renting", exact: true }).check();
          await r2.getByRole("textbox", { name: /^Monthly rent/ }).fill("900");
          await r2.getByRole("textbox", { name: /^Other monthly spending/ }).fill("600");
          await p.getByRole("button", { name: "Next", exact: true }).click();
          await p.waitForTimeout(900);
          await p.evaluate(() => scrollTo(0, 0));
          await shoot(p, "onboarding-3-savings", w, h, t);
          await p
            .getByRole("region", { name: "Savings and debt" })
            .getByRole("button", { name: "Skip this step" })
            .click();
          await p.waitForTimeout(900);
          await p.evaluate(() => scrollTo(0, 0));
          await shoot(p, "onboarding-4-review", w, h, t);
          n += 4;
        } catch (error) {
          log(`FAIL onboarding ${w}x${h} ${t}: ${String(error).slice(0, 160)}`);
        }
        await c.close();
      }
    }
  }
  log("done onboarding");
}

if (GROUP === "drawer") {
  const c = await b.newContext({ reducedMotion: "reduce" });
  const p = await c.newPage();
  await signIn(p, ["data"]);
  for (const w of WIDTHS) {
    for (const h of HEIGHTS) {
      for (const t of THEMES) {
        await p.setViewportSize({ width: w, height: h });
        await p.goto(url(O.data, "/app/savings", t));
        await prep(p);
        const btn = p.getByRole("button", { name: "Open navigation menu" });
        if (!(await btn.isVisible().catch(() => false))) {
          log(`drawer: no menu button at ${w}x${h} ${t}`);
          continue;
        }
        await btn.click();
        await p.waitForTimeout(700);
        mkdirSync(join(OUT, "menu-open"), { recursive: true });
        await p.screenshot({ path: join(OUT, "menu-open", `${w}x${h}-${t}.png`) });
        n++;
      }
    }
  }
  await c.close();
  log("done drawer");
}

// Motion: real videos with motion allowed, one context per recording.
const record = async (
  name: string,
  t: string,
  w: number,
  h: number,
  body: (p: Page) => Promise<void>,
  stacks: Array<Stack>,
) => {
  const dir = join(OUT, "motion");
  mkdirSync(dir, { recursive: true });
  const target = join(dir, `${name}-${w}x${h}-${t}.webm`);
  if (existsSync(target)) {
    return;
  }
  // Sign in without recording, then record in a context sharing the cookies.
  const pre = await b.newContext({ viewport: { width: w, height: h } });
  const pp = await pre.newPage();
  await signIn(pp, stacks);
  const state = await pre.storageState();
  await pre.close();
  const c = await b.newContext({
    viewport: { width: w, height: h },
    storageState: state,
    recordVideo: { dir, size: { width: w, height: h } },
  });
  const p = await c.newPage();
  try {
    await body(p);
  } catch (error) {
    log(`FAIL motion ${name} ${t}: ${String(error).slice(0, 160)}`);
  }
  const v = p.video();
  await c.close();
  if (v) {
    renameSync(await v.path(), target);
  }
  n++;
};

if (GROUP === "motion") {
  for (const t of THEMES) {
    await record(
      "orb-drift-home",
      t,
      1440,
      900,
      async (p) => {
        await p.goto(url(O.data, "/", t, false));
        await prep(p);
        mkdirSync(join(OUT, "motion", "frames"), { recursive: true });
        for (let i = 0; i < 6; i++) {
          await p.screenshot({
            path: join(OUT, "motion", "frames", `orb-drift-home-${t}-${i}s.png`),
            clip: { x: 0, y: 0, width: 1440, height: 360 },
          });
          await p.waitForTimeout(1000);
        }
        await p.waitForTimeout(4000);
      },
      ["data"],
    );
    await record(
      "orb-drift-header",
      t,
      1440,
      900,
      async (p) => {
        await p.goto(url(O.data, "/app/savings", t, false));
        await prep(p);
        await p.waitForTimeout(10_000);
      },
      ["data"],
    );
    await record(
      "picture-settle-onboarding",
      t,
      1440,
      900,
      async (p) => {
        await p.goto(url(O.new, "/app/onboarding", t, false));
        await p.waitForTimeout(5000);
      },
      ["new"],
    );
    await record(
      "step-entrance-onboarding",
      t,
      1440,
      900,
      async (p) => {
        await p.goto(url(O.new, "/app/onboarding", t, false));
        await prep(p);
        await p.waitForTimeout(1500);
        const r1 = p.getByRole("region", { name: "You and income" });
        await r1.getByRole("textbox", { name: "Your age" }).fill("31");
        await r1.getByRole("textbox", { name: /^Yearly salary before tax/ }).fill("36,000");
        await r1.getByRole("combobox", { name: /^Where do you pay tax/ }).selectOption("England");
        await p.getByRole("button", { name: "Next", exact: true }).click();
        await p.waitForTimeout(3000);
      },
      ["new"],
    );
    await record(
      "hover-nav",
      t,
      1440,
      900,
      async (p) => {
        await p.goto(url(O.data, "/app/accounts", t, false));
        await prep(p);
        for (const a of await p.locator("header[data-sticky-header] nav a").all()) {
          await a.hover();
          await p.waitForTimeout(700);
        }
        await p.mouse.move(700, 600);
        await p.waitForTimeout(800);
      },
      ["data"],
    );
    await record(
      "hover-cards",
      t,
      1440,
      900,
      async (p) => {
        await p.goto(url(O.data, "/", t, false));
        await prep(p);
        const cards = p.locator("main [data-section-card]");
        const card = cards.nth(1);
        await card.evaluate((el) => el.scrollIntoView({ block: "center" }));
        await p.waitForTimeout(500);
        const cb = await card.boundingBox();
        if (cb) {
          for (let i = 0; i <= 20; i++) {
            await p.mouse.move(cb.x + (cb.width * i) / 20, cb.y + cb.height * 0.4);
            await p.waitForTimeout(80);
          }
        }
        await p.mouse.move(5, 5);
        await p.waitForTimeout(800);
      },
      ["data"],
    );
    await record(
      "hover-check-in-buttons",
      t,
      1440,
      900,
      async (p) => {
        await p.goto(url(O.data, "/app/accounts/history?checkIn=1", t, false));
        await prep(p);
        await p.locator("[data-testid^=checkin-same-]").first().hover();
        await p.waitForTimeout(900);
        await p.locator("[data-testid^=checkin-update-]").first().hover();
        await p.waitForTimeout(900);
        await p.locator("[data-testid^=checkin-value-]").first().fill("4,900");
        await p.locator("[data-testid^=checkin-update-]").first().hover();
        await p.waitForTimeout(1200);
        await p.mouse.move(5, 5);
        await p.waitForTimeout(600);
      },
      ["data"],
    );
  }
  log("done motion");
}

// Reduced motion: two frames of each moving thing, and whether they are byte-identical.
if (GROUP === "reduced") {
  const dir = join(OUT, "motion", "reduced");
  mkdirSync(dir, { recursive: true });
  const same = (a: string, c: string) => readFileSync(a).equals(readFileSync(c));
  for (const t of THEMES) {
    const c = await b.newContext({
      reducedMotion: "reduce",
      viewport: { width: 1440, height: 900 },
    });
    const p = await c.newPage();
    await signIn(p, ["data", "new"]);
    const pair = async (
      name: string,
      act: () => Promise<void>,
      gap = 2000,
      clip?: { x: number; y: number; width: number; height: number },
    ) => {
      const a = join(dir, `${name}-${t}-a.png`),
        z = join(dir, `${name}-${t}-b.png`);
      await act();
      await p.screenshot({ path: a, clip });
      await p.waitForTimeout(gap);
      await p.screenshot({ path: z, clip });
      log(`reduced ${name} ${t}: ${same(a, z) ? "identical, nothing moves" : "DIFFERENT"}`);
    };
    await pair(
      "orb-drift-home",
      async () => {
        await p.goto(url(O.data, "/", t, false));
        await prep(p);
      },
      3000,
    );
    await pair(
      "orb-drift-header",
      async () => {
        await p.goto(url(O.data, "/app/savings", t, false));
        await prep(p);
      },
      3000,
    );
    await pair(
      "picture-settle-onboarding",
      async () => {
        await p.goto(url(O.new, "/app/onboarding", t, false));
        await p.waitForSelector("html[data-hydrated]");
        await p.waitForTimeout(300);
      },
      1500,
    );
    await pair(
      "step-entrance-onboarding",
      async () => {
        await p.goto(url(O.new, "/app/onboarding", t, false));
        await prep(p);
        const r1 = p.getByRole("region", { name: "You and income" });
        await r1.getByRole("textbox", { name: "Your age" }).fill("31");
        await r1.getByRole("textbox", { name: /^Yearly salary before tax/ }).fill("36,000");
        await r1.getByRole("combobox", { name: /^Where do you pay tax/ }).selectOption("England");
        await p.getByRole("button", { name: "Next", exact: true }).click();
        await p.waitForTimeout(60);
      },
      1200,
    );
    await pair(
      "hover-nav",
      async () => {
        await p.goto(url(O.data, "/app/accounts", t, false));
        await prep(p);
        await p.locator("header[data-sticky-header] nav a:not([aria-current])").first().hover();
        await p.waitForTimeout(30);
      },
      600,
      { x: 0, y: 0, width: 1440, height: 90 },
    );
    await pair(
      "hover-cards",
      async () => {
        await p.goto(url(O.data, "/", t, false));
        await prep(p);
        const card = p.locator("main [data-section-card]").nth(1);
        await card.evaluate((el) => el.scrollIntoView({ block: "center" }));
        await p.waitForTimeout(300);
        const cb = await card.boundingBox();
        if (cb) {
          await p.mouse.move(cb.x + cb.width * 0.4, cb.y + cb.height * 0.4);
        }
        await p.waitForTimeout(30);
      },
      600,
    );
    await pair(
      "hover-check-in-buttons",
      async () => {
        await p.goto(url(O.data, "/app/accounts/history?checkIn=1", t, false));
        await prep(p);
        await p.locator("[data-testid^=checkin-same-]").first().hover();
        await p.waitForTimeout(30);
      },
      600,
    );
    await c.close();
  }
  log("done reduced");
}

if (GROUP === "trend") {
  const dir = join(OUT, "home-trend");
  mkdirSync(dir, { recursive: true });
  for (const mode of ["light", "dark", "forced-colours"]) {
    const t = mode === "dark" ? "dark" : "light";
    const c = await b.newContext({
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: 2,
      reducedMotion: "reduce",
      forcedColors: mode === "forced-colours" ? "active" : "none",
    });
    const p = await c.newPage();
    await signIn(p, ["data"]);
    for (const state of ["real", "one", "gaps", "flat", "dip"]) {
      await p.goto(`${url(O.data, "/", t)}&trend=bars&trendstate=${state}`);
      await prep(p);
      await p
        .locator("main [data-tone='hero']")
        .first()
        .screenshot({ path: join(dir, `${state}-${mode}.png`) });
      n++;
    }
    await c.close();
  }
  log("done trend");
}
log(`${GROUP}: captured ${n}`);
await b.close();
