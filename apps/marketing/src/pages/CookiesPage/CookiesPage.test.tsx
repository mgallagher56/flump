import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  OPTIONAL_LOCAL_KEYS,
  OPTIONAL_SESSION_KEY_PREFIXES,
  OPTIONAL_STORAGE_KEY,
  STORAGE_PREFERENCE_LABEL,
} from "@repo/ui";
import { expectPageRules } from "@repo/ui/testing";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { HelmetProvider } from "react-helmet-async";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it } from "vite-plus/test";
import { CookiesPage, NEEDED_ITEMS, OPTIONAL_ITEMS } from "./CookiesPage";

const renderPage = () =>
  render(
    <HelmetProvider>
      <MemoryRouter>
        <CookiesPage />
      </MemoryRouter>
    </HelmetProvider>,
  );

/** Keys in the value map that the page leaves out, each with the reason. */
const NOT_LISTED: Record<string, string> = {
  flump_dev_session: "test-only session for the end-to-end suite; never set for a real person",
  "wos-session": "the development name of the session cookie, and the old name that is cleared",
  flump_setup_checklist_dismissed: "no longer written or read, only removed on sign-out",
  flump_runway_calculator_settings: "no longer written, only removed",
  flump_view_access_draft:
    "set only on pressing 'Sign in again' on the pages that give or change view-only access, which are closed while `viewAccess` is known to be off; the page must list it before that opens",
  flump_view_invite:
    "set only while `viewAccess` is known to be open to whoever opens the link; the page must list it before that opens",
};

/** The browser storage kinds the cookies page covers: the two websites write only these. */
const BROWSER_KINDS = ["cookie", "localStorage", "sessionStorage"] as const;

/**
 * The phone's secure store (iOS Keychain, Android Keystore) holds the mobile app's sign-in. It is
 * not browser storage: the cookies page covers the two websites, and the secure store belongs in
 * the mobile app's own notice before the app is released. Only this one kind is skipped; any other
 * kind this test does not know fails, so a new kind cannot slip past.
 */
const NOT_BROWSER_KINDS = ["secureStore"] as const;

interface StorageEntry {
  key: string;
  storage: string;
}

/** Every entry under `browser_storage:` in the value map, the one list of what the code writes. */
function valueMapEntries(yaml: string): Array<StorageEntry> {
  const block = yaml.slice(yaml.indexOf("\nbrowser_storage:"));
  return [...block.matchAll(/^\s+key: (\S+?),?\s*\n\s+storage: (\S+?),?$/gm)].map(
    ([, key = "", storage = ""]) => ({ key, storage }),
  );
}

function readValueMap(): string {
  return readFileSync(
    join(__dirname, "..", "..", "..", "..", "..", "docs", "system", "value-map.yaml"),
    "utf8",
  );
}

/** The keys the websites write: browser kinds only, unknown kinds refused. */
function browserKeys(entries: ReadonlyArray<StorageEntry>): Array<string> {
  const unknown = entries.filter(
    (e) =>
      !(BROWSER_KINDS as ReadonlyArray<string>).includes(e.storage) &&
      !(NOT_BROWSER_KINDS as ReadonlyArray<string>).includes(e.storage),
  );
  if (unknown.length > 0) {
    throw new Error(
      `storage kinds the cookies page test does not know: ${unknown.map((e) => `${e.key} (${e.storage})`).join(", ")}`,
    );
  }
  return [
    ...new Set(
      entries
        .filter((e) => (BROWSER_KINDS as ReadonlyArray<string>).includes(e.storage))
        .map((e) => e.key),
    ),
  ];
}

function valueMapKeys(): Array<string> {
  return browserKeys(valueMapEntries(readValueMap()));
}

describe("CookiesPage", () => {
  afterEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  it("has the statement's sections, in order", () => {
    renderPage();
    const main = screen.getByRole("main");
    expect(
      screen.getByRole("heading", { level: 1, name: "Cookies and browser storage" }),
    ).toBeDefined();
    expect(
      within(main)
        .getAllByRole("heading", { level: 2 })
        .map((h) => h.textContent),
    ).toEqual([
      "The short version",
      "Items Flump needs",
      "Optional items",
      "Counting visits",
      "Clearing what is stored",
      "Changes to this page",
      "Related pages",
    ]);
    expectPageRules(main, { projectionNotices: 0 });
  });

  it("shows the version of the newest change at the top", () => {
    renderPage();
    const [newest] = within(screen.getByRole("region", { name: "Changes to this page" }))
      .getAllByRole("listitem")
      .map((line) => line.textContent ?? "");
    expect(newest).toContain(`${screen.getByTestId("legal-version").textContent}: `);
  });

  it("lists every key the value map says the code writes, or names why it is left out", () => {
    const keys = valueMapKeys();
    expect(keys.length).toBeGreaterThanOrEqual(13);
    const listed = new Set([...NEEDED_ITEMS, ...OPTIONAL_ITEMS].map((i) => i.name));
    const missing = keys.filter((key) => !listed.has(key) && !(key in NOT_LISTED));
    expect(missing).toEqual([]);
    // And nothing on the page that the code does not write.
    expect([...listed].filter((name) => !keys.includes(name))).toEqual([]);
  });

  it("reads every value-map entry, skips only the phone's secure store, and refuses an unknown kind", () => {
    const entries = valueMapEntries(readValueMap());
    // Every `key:` in the block was paired with its storage kind (none dropped by the parser).
    const block = readValueMap().slice(readValueMap().indexOf("\nbrowser_storage:"));
    expect(entries.length).toBe([...block.matchAll(/^\s+key: /gm)].length);
    const sample = [
      { key: "a_cookie", storage: "cookie" },
      { key: "a_local", storage: "localStorage" },
      { key: "a_session", storage: "sessionStorage" },
      { key: "a_phone", storage: "secureStore" },
    ];
    expect(browserKeys(sample)).toEqual(["a_cookie", "a_local", "a_session"]);
    expect(() => browserKeys([...sample, { key: "a_new", storage: "indexedDB" }])).toThrow(
      "storage kinds the cookies page test does not know: a_new (indexedDB)",
    );
  });

  it("shows each item with what it is for and how long it lasts", () => {
    const { container } = renderPage();
    for (const stored of [...NEEDED_ITEMS, ...OPTIONAL_ITEMS]) {
      const block = container.querySelector(`[data-storage-key="${stored.name}"]`);
      expect(block?.querySelector("dt")?.textContent).toBe(stored.name);
      expect(Array.from(block?.querySelectorAll("dd") ?? []).map((dd) => dd.textContent)).toEqual([
        stored.kind,
        stored.purpose,
        stored.lifetime,
      ]);
    }
  });

  it("offers the switch for exactly the optional keys the code treats as optional", () => {
    expect(OPTIONAL_ITEMS.map((i) => i.name.replace(/\*$/, "")).sort()).toEqual(
      [...OPTIONAL_SESSION_KEY_PREFIXES, ...OPTIONAL_LOCAL_KEYS].sort(),
    );
  });

  it("switching off removes the optional items and records the choice", () => {
    window.sessionStorage.setItem("flump-marketing-scroll", '{"a":1}');
    renderPage();
    const optional = screen.getByRole("region", { name: "Optional items" });
    const control = within(optional).getByRole("switch", { name: STORAGE_PREFERENCE_LABEL });
    if (!(control instanceof HTMLInputElement)) {
      throw new Error("Expected the switch to be an input");
    }
    expect(control.checked).toBe(true);

    fireEvent.click(control);

    expect(control.checked).toBe(false);
    expect(window.sessionStorage.getItem("flump-marketing-scroll")).toBeNull();
    expect(window.localStorage.getItem(OPTIONAL_STORAGE_KEY)).toBe("off");
  });

  it("says there are no advertising or analytics cookies and no banner", () => {
    renderPage();
    const summary = screen.getByRole("region", { name: "The short version" }).textContent ?? "";
    expect(summary).toContain("no advertising cookies and no tracking or analytics cookies");
    expect(summary).toContain("so there is no cookie banner");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("explains counting visits, keeps the no-tracker lines and offers the button, with the change dated", () => {
    renderPage();
    const summary = screen.getByRole("region", { name: "The short version" }).textContent ?? "";
    expect(summary).toContain("No other company's trackers are loaded");
    expect(summary).toContain(
      "Flump counts visits to this site, the Flump app and our phone app with its own tool, without cookies. You can turn this off.",
    );
    const section = screen.getByRole("region", { name: "Counting visits" });
    const text = section.textContent ?? "";
    expect(text).toContain("a visitor code that changes every day");
    expect(text).toContain("Your internet address is not kept.");
    expect(text).toContain("hosted by Railway in the Netherlands");
    expect(text).toContain("The counts are shared with no one else and kept for 25 months.");
    expect(text).toContain("so the tool does not link your visits from one day to the next");
    expect(text).toContain(
      "the site you came from, if your browser says, kept only as that site's address without the page",
    );
    expect(text).toContain(
      "Flump counts visits to this site, to the Flump app and to our phone app, to learn which pages and parts of Flump are used.",
    );
    expect(text).toContain(
      "Our phone app sends less: the name of the screen, your phone's system and its main version number, whether it is a phone or a tablet, and your language. It sends no screen size and no site you came from, and nothing until you sign in.",
    );
    expect(text).toContain(
      "turn on Do Not Track or Global Privacy Control in your browser, which covers this site and the Flump app",
    );
    expect(text).toContain(
      'in our phone app, switch off "Count my visits" in Settings, under "Data". That choice is kept on your phone. If you delete the app and install it again, switch it off again',
    );
    const button = within(section).getByRole("button", { name: "Don't count my visits" });
    fireEvent.click(button);
    expect(window.localStorage.getItem("umami.disabled")).toBe("1");
    expect(button.getAttribute("aria-pressed")).toBe("true");
    const stored = NEEDED_ITEMS.find((i) => i.name === "umami.disabled");
    expect(stored?.purpose).toContain('"Don\'t count my visits"');
    expect(stored?.purpose).toContain('"Count my visits" in the Flump app');
    expect(
      screen.getByText(
        "Version 0.11, 25 December 2026: adds the item that keeps your place while you set up with an AI app.",
      ).tagName,
    ).toBe("LI");
    expect(
      screen.getByText(
        "Version 0.10, 25 December 2026: adds the item that remembers which example you chose to look around with.",
      ).tagName,
    ).toBe("LI");
    expect(
      screen.getByText(
        "Version 0.9, 24 December 2026: adds the item that holds a link to join somebody's household.",
      ).tagName,
    ).toBe("LI");
    expect(
      screen.getByText(
        "Version 0.7, 23 December 2026: adds the item that holds the link to somebody's plan for two.",
      ).tagName,
    ).toBe("LI");
    expect(
      screen.getByText(
        "Version 0.6, 23 December 2026: adds the item that remembers the last expense group link you opened.",
      ).tagName,
    ).toBe("LI");
    expect(
      screen.getByText(
        "Version 0.5, 21 December 2026: adds counting visits to this site, the Flump app and our phone app with Flump's own tool, without cookies, and the item that remembers if you turned it off.",
      ).tagName,
    ).toBe("LI");
  });

  it("names both motion buttons on the motion row, in the Flump app too, with the change dated", () => {
    const motion = NEEDED_ITEMS.find((i) => i.name === "flump-motion");
    expect(motion?.kind).toBe("Local storage on this site and in the Flump app");
    expect(motion?.purpose).toContain('"Reduce motion" on this site');
    expect(motion?.purpose).toContain('"Pause motion" in the Flump app');
    expect(motion?.lifetime).toContain("press the same button again");
    renderPage();
    expect(
      screen.getByText(
        /^Version 0\.3, 2 December 2026: the motion item is now also used by the Flump app/,
      ),
    ).toBeDefined();
  });

  it("lists the remembered sections as an optional local item, with the change dated", () => {
    const sections = OPTIONAL_ITEMS.find((i) => i.name === "flump.section-open");
    expect(sections?.kind).toMatch(/^Local storage/);
    expect(sections?.lifetime).not.toContain("close the tab");
    expect(sections?.lifetime).toContain("It stays when you sign out.");
    renderPage();
    expect(
      screen.getByText(/^Version 0\.4, 9 December 2026: adds the optional item that remembers/),
    ).toBeDefined();
  });
});
