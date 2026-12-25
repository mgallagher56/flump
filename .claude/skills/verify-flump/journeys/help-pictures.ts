/**
 * help-pictures: goes through the website steps of every article in packages/copy/src/help/ in the
 * real app, and takes the picture each article asks for as it reaches that step, light and dark.
 *
 * It stops short of downloading the files, sending the email code, adding a receipt and deleting
 * the account. Run it on a fresh run, because it changes and then clears what is saved:
 *   verify-flump up, then verify-flump drive help-pictures <run-id>
 * Look at the pictures, then commit only the ones a reader would see a difference in: each stays in
 * the repo's history for good, which is also why they are 1280 wide at a low quality. HELP_PICTURES_OUT=<dir> writes them
 * somewhere else, to compare before replacing.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import type { Locator, Page } from "@playwright/test";
import { clearToNewUser } from "../../../../apps/e2e/support/personas.ts";
import { helpPictureName } from "../../../../packages/copy/src/help/article.ts";
import type { HelpArticle } from "../../../../packages/copy/src/help/article.ts";
import { HELP_ARTICLES } from "../../../../packages/copy/src/help/articles.ts";
import { expect, journey, open, optionalEnv } from "../scripts/lib.ts";

const OUT = resolve(
  optionalEnv("HELP_PICTURES_OUT") ??
    join(import.meta.dirname, "../../../../apps/marketing/public/help-pictures"),
);

/** The website's whole width, so a picture shows where on the page to look. */
const VIEW = { width: 1024, height: 900 };
const HEIGHT = 600;
/** A switch's control covers its label too, so only its end is ringed. */
const SWITCH_WIDTH = 50;
const TEST_EMAIL_DOMAIN = "@flump.com";
const TEST_EMAIL = `dev${TEST_EMAIL_DOMAIN}`;
const THEMES = ["light", "dark"] as const;

type Box = { x: number; y: number; width: number; height: number };

/** The step's control, ringed, with the page around it. */
async function takePicture(page: Page, file: string, target: Locator, lead: number) {
  await target.evaluate((element) => element.scrollIntoView({ block: "center" }));
  const isSwitch = (await target.getAttribute("role")) === "switch";
  for (const theme of THEMES) {
    await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
    await page.waitForTimeout(700);
    await page.getByText(TEST_EMAIL, { exact: true }).evaluateAll((nodes) => {
      for (const node of nodes) {
        node.textContent = "alex@example.com";
      }
    });
    await expect(page.getByText(TEST_EMAIL_DOMAIN)).toHaveCount(0);
    const box = await target.boundingBox();
    if (!box) {
      throw new Error(`${file}: nothing to show`);
    }
    await ring(
      page,
      isSwitch ? { ...box, x: box.x + box.width - SWITCH_WIDTH, width: SWITCH_WIDTH } : box,
    );
    const middle = box.y + box.height / 2 + lead;
    const png = await page.screenshot({
      clip: {
        x: 0,
        y: Math.round(Math.min(Math.max(middle - HEIGHT / 2, 0), VIEW.height - HEIGHT)),
        width: VIEW.width,
        height: HEIGHT,
      },
    });
    await page.evaluate(() => document.querySelector("#help-ring")?.remove());
    writeFileSync(join(OUT, `${file}-${theme}.webp`), await toWebp(page, png));
  }
}

const ring = (page: Page, box: Box) =>
  page.evaluate(({ x, y, width, height }) => {
    const mark = document.createElement("div");
    mark.id = "help-ring";
    mark.popover = "manual";
    mark.style.cssText = `position:fixed;inset:auto;margin:0;padding:0;box-sizing:border-box;background:none;pointer-events:none;left:${x - 6}px;top:${y - 6}px;width:${width + 12}px;height:${height + 12}px;border:3px solid var(--colors-status-warning-solid);border-radius:16px;box-shadow:0 0 0 4px color-mix(in srgb,var(--colors-status-warning-solid) 25%,transparent)`;
    document.body.append(mark);
    mark.showPopover();
  }, box);

/** Playwright saves PNG and JPEG only, so a page of the same browser writes the WebP. */
async function toWebp(page: Page, png: Buffer): Promise<Buffer> {
  const blank = await page.context().newPage();
  try {
    const dataUrl = await blank.evaluate(
      async (source) => {
        const image = new Image();
        image.src = source;
        await image.decode();
        const canvas = document.createElement("canvas");
        canvas.width = image.width;
        canvas.height = image.height;
        canvas.getContext("2d")?.drawImage(image, 0, 0);
        return canvas.toDataURL("image/webp", 0.55);
      },
      `data:image/png;base64,${png.toString("base64")}`,
    );
    return Buffer.from(dataUrl.split(",")[1] ?? "", "base64");
  } finally {
    await blank.close();
  }
}

mkdirSync(OUT, { recursive: true });
await journey(
  "help-pictures",
  async ({ page, step }) => {
    const main = page.getByRole("main");
    const button = (name: string | RegExp) => page.getByRole("button", { name, exact: true });
    const taken = new Set<string>();

    /** Follows one article, giving it the means to take the pictures it asks for. */
    const follow = async (
      id: string,
      walk: (
        picture: (at: number, target: Locator, lead?: number) => Promise<void>,
      ) => Promise<void>,
    ) => {
      await step(`follow ${id}`, () =>
        walk(async (at, target, lead = 0) => {
          const name = helpPictureName({ id }, "web", at);
          taken.add(name);
          await takePicture(page, name, target, lead);
        }),
      );
    };
    const openFromHome = async (name: "Accounts" | "Budget") => {
      await open(page, "/");
      await page.getByRole("banner").getByRole("link", { name, exact: true }).click();
      await expect(
        page.getByRole("heading", { level: 1, name: `Your ${name.toLowerCase()}` }),
      ).toBeVisible();
    };
    const fromYourPicture = async (name: "Settings" | "Profile") => {
      await open(page, "/");
      await button("Your account menu").click();
      return page.getByRole("menuitem", { name, exact: true });
    };

    await follow("choose-what-you-see", async (picture) => {
      const settings = await fromYourPicture("Settings");
      await picture(1, settings);
      await settings.click();
      const tab = page.getByRole("tab", { name: "What you use" });
      await tab.click();
      const selfAssessment = page.getByRole("switch", { name: "Self Assessment" });
      await selfAssessment.click();
      await expect(selfAssessment).toBeChecked();
      await picture(3, selfAssessment);
      await selfAssessment.click();
      await expect(selfAssessment).not.toBeChecked();
    });

    await follow("add-an-account", async (picture) => {
      await openFromHome("Accounts");
      const add = main.getByRole("link", { name: "Add account", exact: true });
      await picture(1, add);
      await add.click();
      const dialog = page.getByRole("dialog", { name: "Add account" });
      await dialog.getByRole("textbox", { name: "Name" }).fill("Holiday savings");
      await dialog.getByRole("combobox", { name: "Account type" }).selectOption("Saving");
      await dialog.getByRole("textbox", { name: "Balance" }).fill("1,200");
      await picture(4, dialog.getByRole("switch", { name: /I already had this money/ }));
      await dialog.getByRole("button", { name: "Add account", exact: true }).click();
      await expect(main.getByRole("link", { name: "Holiday savings", exact: true })).toBeVisible();
    });

    await follow("do-your-monthly-check-in", async (picture) => {
      await open(page, "/");
      const start = page.getByRole("link", { name: "Start monthly check-in" });
      await picture(1, start);
      await start.click();
      const sheet = page.getByRole("dialog", { name: "Monthly check-in" });
      await sheet
        .getByRole("textbox", { name: "New balance in pounds, Current account" })
        .fill("3,600");
      await picture(2, sheet.getByRole("button", { name: /^Update/ }).first());
      await sheet
        .getByRole("button", { name: /^Update/ })
        .first()
        .click();
      await expect(sheet.getByText("Updated £3,600")).toBeVisible();
      const noChange = sheet.getByRole("button", { name: /^No change/ });
      while ((await noChange.count()) > 0) {
        await noChange.first().click();
        await page.waitForTimeout(600);
      }
      await expect(sheet.getByText("What changed")).toBeVisible();
      await sheet.getByRole("button", { name: "Done" }).click();
      await expect(sheet).toBeHidden();
    });

    await follow("add-a-bill", async (picture) => {
      await openFromHome("Budget");
      await picture(1, button("Edit budget"), 220);
      await button("Edit budget").click();
      await picture(2, button("Add to bills"));
      await button("Add to bills").click();
      const name = page.getByRole("textbox", { name: "New entry name in Bills" });
      await name.fill("Gym");
      await page.getByRole("textbox", { name: "New entry amount in Bills" }).fill("28");
      await page
        .getByRole("combobox", { name: "How often for new entry in Bills" })
        .selectOption("monthly");
      await picture(3, name.locator(".."));
      const essential = page.getByRole("switch", {
        name: /^Essential: (?:Gym|new entry in Bills)$/i,
      });
      await essential.click();
      await expect(essential).not.toBeChecked();
      await button("Add to Bills").click();
      await expect(page.getByLabel("Amount for Gym")).toBeVisible();
      await button("Finish editing").first().click();
    });

    await follow("change-your-breathing-room", async (picture) => {
      await openFromHome("Budget");
      await button("How long your money lasts").click();
      await picture(2, button("Edit breathing room"));
      await button("Edit breathing room").click();
      const dialog = page.getByRole("dialog", { name: "Edit breathing room" });
      const travel = dialog.getByRole("switch", { name: "Travel" });
      await travel.click();
      await expect(travel).not.toBeChecked();
      const account = dialog.getByRole("checkbox", { name: "Current account" });
      await picture(
        3,
        dialog
          .getByRole("listitem")
          .filter({ has: page.getByRole("checkbox", { name: "Current account" }) }),
      );
      await account.click();
      await expect(account).not.toBeChecked();
      await dialog.getByRole("checkbox", { name: "Salary after tax" }).click();
    });

    await follow("see-your-take-home-pay", async (picture) => {
      await (await fromYourPicture("Profile")).click();
      await page
        .getByRole("combobox", { name: "How often you are paid" })
        .selectOption("Every month");
      const salary = page.getByRole("textbox", { name: "Yearly salary before tax" });
      await salary.fill("58,000");
      await picture(2, salary.locator(".."));
      await page.getByRole("combobox", { name: "Where do you pay tax?" }).selectOption("England");
      await page.getByRole("combobox", { name: "Student loan plan" }).selectOption("None");
      await page
        .getByRole("navigation", { name: "Primary" })
        .getByRole("link", { name: "Income" })
        .click();
      await picture(4, page.getByRole("group", { name: "Monthly take-home pay" }), 120);
      await expect(page.getByRole("heading", { name: "Where your pay goes" })).toBeVisible();
    });

    await follow("close-an-account", async (picture) => {
      await openFromHome("Accounts");
      await main.getByRole("link", { name: "Cash ISA", exact: true }).click();
      await picture(2, button("Close account"));
      await button("Close account").click();
      const question = page.getByRole("alertdialog", { name: "Close Cash ISA?" });
      const confirm = question.getByRole("button", { name: "Close account" });
      await picture(3, confirm);
      await confirm.click();
      await expect(page.getByTestId("account-closed")).toBeVisible();
      await open(page, "/app/accounts");
      await button("Closed accounts").click();
      await page.getByRole("button", { name: "Reopen Cash ISA" }).click();
      await expect(main.getByRole("link", { name: "Cash ISA", exact: true })).toBeVisible();
    });

    await follow("add-self-assessment-records", async (picture) => {
      await (await fromYourPicture("Settings")).click();
      await page.getByRole("tab", { name: "What you use" }).click();
      const selfAssessment = page.getByRole("switch", { name: "Self Assessment" });
      await selfAssessment.click();
      await expect(selfAssessment).toBeChecked();
      await page
        .getByRole("navigation", { name: "Primary" })
        .getByRole("link", { name: "Income" })
        .click();
      await page
        .getByRole("navigation", { name: "Income pages" })
        .getByRole("link", { name: "Self Assessment" })
        .click();
      await page
        .getByRole("dialog", { name: "New to you: Self Assessment" })
        .getByRole("button", { name: "Close" })
        .last()
        .click();
      await button("Add income or expense").first().click();
      const kind = page.getByRole("menuitem", { name: "Self-employed income" });
      await picture(3, kind);
      await kind.click();
      const dialog = page.getByRole("dialog", { name: "Add income" });
      await dialog.getByRole("textbox", { name: "Name" }).fill("Website for a client");
      await dialog.getByRole("textbox", { name: "Amount" }).fill("850");
      const howOften = dialog.getByRole("combobox", { name: "How often" });
      await howOften.selectOption("Monthly");
      await picture(4, howOften);
      await expect(dialog.getByText("Receipt (optional)")).toBeVisible();
      await dialog.getByRole("button", { name: "Add income", exact: true }).click();
      await expect(dialog).toBeHidden();
    });

    await follow("download-your-data", async (picture) => {
      await (await fromYourPicture("Settings")).click();
      await page.getByRole("tab", { name: "Data" }).click();
      await picture(2, button("Download spreadsheet"));
    });

    await follow("change-your-email", async (picture) => {
      await (await fromYourPicture("Profile")).click();
      await picture(2, button("Change email"));
      await button("Change email").click();
      await page.getByRole("textbox", { name: "New email address" }).fill("alex.new@example.com");
      await picture(3, button("Send code"));
    });

    await follow("delete-your-account", async (picture) => {
      await (await fromYourPicture("Settings")).click();
      await page.getByRole("tab", { name: "Data" }).click();
      await picture(3, button("Delete account"));
      await button("Delete account").click();
      await page.getByRole("textbox", { name: /DELETE/ }).fill("DELETE");
      await picture(4, button("Delete my account"));
    });

    await follow("set-up-flump", async (picture) => {
      await open(page, "/app/settings?tab=what-you-use");
      const selfAssessment = page.getByRole("switch", { name: "Self Assessment" });
      await selfAssessment.click();
      await expect(selfAssessment).not.toBeChecked();
      await open(page, "/");
      await clearToNewUser(page);
      await open(page, "/");
      await button("Get started").click();
      await button("Skip").click();
      const income = page.getByRole("region", { name: "Income" });
      await income.getByRole("radio", { name: /^Employed/ }).check();
      const salary = income.getByRole("textbox", { name: /^Yearly salary before tax/ });
      await salary.fill("36,000");
      await income.getByRole("combobox", { name: /^Where do you pay tax/ }).selectOption("England");
      await picture(2, salary.locator(".."));
      await income.getByRole("button", { name: "Next", exact: true }).click();
      const housing = page.getByRole("region", { name: "Housing" });
      await housing.getByRole("radio", { name: "Renting", exact: true }).check();
      await housing.getByRole("textbox", { name: /^Monthly rent/ }).fill("900");
      await housing.getByRole("textbox", { name: /^Other monthly spending/ }).fill("600");
      await housing.getByRole("button", { name: "Next", exact: true }).click();
      await page
        .getByRole("region", { name: "Savings" })
        .getByRole("button", { name: "Skip this step" })
        .click();
      await picture(4, button("Finish and open Home"));
      await button("Finish and open Home").click();
      await expect(page.getByRole("heading", { level: 1, name: "Your money" })).toBeVisible();
    });

    const articles: ReadonlyArray<HelpArticle> = HELP_ARTICLES;
    const wanted = articles.flatMap((article) =>
      Object.keys(article.web?.pictures ?? {}).map((at) =>
        helpPictureName(article, "web", Number(at)),
      ),
    );
    expect([...taken].sort()).toEqual([...wanted].sort());
  },
  { viewport: VIEW, deviceScaleFactor: 1.25 },
);
