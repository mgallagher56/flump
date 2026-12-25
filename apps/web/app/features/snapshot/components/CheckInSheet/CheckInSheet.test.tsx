import type { HouseholdCheckInResponse } from "@flump/api-contract";
import { DEFAULT_NET_WORTH_BASIS } from "@flump/finance-engine";
import { DOCUMENT_GRID_WIDTH, documentDefinitions } from "@repo/ui";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { CHECK_IN_ACCOUNTS, CHECK_IN_DETAILS } from "../../fixtures";
import type { SaveSnapshotArgs } from "../../useSaveSnapshot";
import { CheckInSheet } from "./CheckInSheet";
import type { CheckInSheetProps } from "./CheckInSheet";

const CURRENT = "a0000000-0000-4000-8000-000000000001";
const MORTGAGE = "a0000000-0000-4000-8000-000000000003";
const BANK = "a0000000-0000-4000-8000-000000000004";
const apiFetch = vi.fn<(path: string) => Promise<HouseholdCheckInResponse>>();
vi.mock("~/services/api-client", () => ({ apiFetch: (path: string) => apiFetch(path) }));

/** The check-in calendar's height in the approved prototype (08bdad7c5), in document grid units. */
const PROTOTYPE_CHECK_IN_PICTURE_HEIGHT = 228;

const accounts = [
  { id: CURRENT, name: "Current account", type: "Current", balance: 1500 },
  { id: MORTGAGE, name: "Mortgage", type: "Mortgage", balance: -180_000 },
  { id: BANK, name: "Joint account", type: "Current", balance: 900, connectionId: "c1" },
];
const details = [
  { accountId: CURRENT, year: 2026, month: 10, value: 1200 },
  { accountId: MORTGAGE, year: 2026, month: 10, value: -181_000 },
  { accountId: CURRENT, year: 2024, month: 3, value: 640 },
];

const phoneWidth = () => {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: vi.fn(() => ({
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  });
};

const setup = (props: Partial<CheckInSheetProps> = {}) => {
  const refresh = vi.fn();
  const onSave = Object.assign(
    vi.fn(async (_args: SaveSnapshotArgs) => true),
    { refresh },
  );
  const onOpenChange = vi.fn();
  render(
    <CheckInSheet
      accountDetails={details}
      accounts={accounts}
      basis={DEFAULT_NET_WORTH_BASIS}
      currentMonth="2026-11"
      onOpenChange={onOpenChange}
      onSave={onSave}
      open
      {...props}
    />,
  );
  return { onSave, onOpenChange, refresh };
};

const field = (name: RegExp) => screen.getByRole("textbox", { name }) as HTMLInputElement;

describe("CheckInSheet", () => {
  afterEach(() => {
    Reflect.deleteProperty(window, "matchMedia");
  });

  describe("one-press keep (E38 S1, owner approved 20 November 2026)", () => {
    const ISA = "a0000000-0000-4000-8000-000000000005";
    const withIsa = {
      accounts: [...accounts, { id: ISA, name: "Stocks ISA", type: "ISA", balance: 5000 }],
      accountDetails: [...details, { accountId: ISA, year: 2026, month: 10, value: 4800 }],
    };

    it("keeps every balance in one save, says how many, and shows the summary", async () => {
      const { onSave } = setup();
      await userEvent.click(
        screen.getByRole("button", { name: "Keep all 2 balances as they are" }),
      );
      await screen.findByRole("heading", { name: "November is checked in." });
      // One save: the saved current balance £1,500, and the mortgage's saved balance of -£180,000,
      // which the check-in sends as £180,000 owed (as in the step-by-step test below). Every step
      // then has a figure, so the month is complete.
      expect(onSave).toHaveBeenCalledTimes(1);
      expect(onSave).toHaveBeenCalledWith({
        month: "2026-11",
        payload: {
          values: [
            { accountId: CURRENT, value: 1500, source: "confirmed" },
            { accountId: MORTGAGE, value: 180_000, source: "confirmed" },
          ],
          checkIn: true,
          complete: true,
        },
        saved: 2,
        skipped: 0,
        quiet: true,
      });
      expect(screen.getByTestId("checkin-kept").textContent).toBe(
        "2 balances kept as they are. You can still change any of them.",
      );
      // Still correctable from the summary.
      expect(screen.getByRole("button", { name: "Change a balance" })).toBeDefined();
    });

    it("leaves a row with a typed figure open, keeps the others and moves the focus to it", async () => {
      const { onSave } = setup(withIsa);
      await userEvent.type(field(/New balance.*Current account/), "1600");
      await userEvent.click(
        screen.getByRole("button", { name: "Keep the other 2 balances as they are" }),
      );
      await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
      const sent = onSave.mock.calls[0]?.[0].payload.values.map((v) => v.accountId);
      expect(sent).toEqual([MORTGAGE, ISA]);
      expect(screen.getByTestId("checkin-kept").textContent).toBe(
        "2 balances kept as they are. You can still change any of them.",
      );
      const current = field(/New balance.*Current account/);
      expect(current.value).toBe("1,600");
      await waitFor(() => expect(document.activeElement).toBe(current));
    });

    it("never overwrites a figure given this month, even on a row reopened with Change", async () => {
      const { onSave } = setup(withIsa);
      // Current account: Update £1,600, then Change reopens it with the figure kept.
      await userEvent.type(field(/New balance.*Current account/), "1600{Enter}");
      await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
      await userEvent.click(await screen.findByRole("button", { name: /^Change/ }));
      await userEvent.click(
        screen.getByRole("button", { name: "Keep the other 2 balances as they are" }),
      );
      await waitFor(() => expect(onSave).toHaveBeenCalledTimes(2));
      const sent = onSave.mock.calls[1]?.[0].payload.values.map((v) => v.accountId);
      expect(sent).toEqual([MORTGAGE, ISA]);
    });

    it("skips a calculated figure and an account with no saved balance", async () => {
      const [everyday, isa, mortgage, card] = CHECK_IN_ACCOUNTS.map((a) => a.id);
      const fresh = {
        id: "b0000000-0000-4000-8000-000000000009",
        name: "New pot",
        type: "Savings",
      };
      const { onSave } = setup({
        accounts: [...CHECK_IN_ACCOUNTS, fresh],
        accountDetails: CHECK_IN_DETAILS,
      });
      // The mortgage (rate and payment, saved balance equal to October) offers a calculated
      // figure, and the new pot has no balance to repeat: 3 of the 5 can be kept.
      await userEvent.click(
        screen.getByRole("button", { name: "Keep the other 3 balances as they are" }),
      );
      await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
      const sent = onSave.mock.calls[0]?.[0].payload.values.map((v) => v.accountId);
      expect([...(sent ?? [])].sort()).toEqual([everyday, isa, card].sort());
      expect(sent).not.toContain(mortgage);
      expect(sent).not.toContain(fresh.id);
    });

    it("is not offered for fewer than two balances", async () => {
      setup();
      await userEvent.click(screen.getAllByRole("button", { name: "No change" })[0] as HTMLElement);
      await waitFor(() =>
        expect(screen.queryByRole("button", { name: /^Keep (all|the other)/ })).toBeNull(),
      );
    });

    it("on a failed save keeps nothing and shows Try again on each row", async () => {
      const onSave = Object.assign(
        vi.fn(async (_args: SaveSnapshotArgs) => false),
        { refresh: vi.fn() },
      );
      setup({ onSave });
      await userEvent.click(
        screen.getByRole("button", { name: "Keep all 2 balances as they are" }),
      );
      await waitFor(() =>
        expect(screen.getAllByRole("button", { name: "Try again" })).toHaveLength(2),
      );
      expect(screen.getByTestId("checkin-kept").textContent).toBe("");
    });

    it("is offered under the card on a phone too", async () => {
      phoneWidth();
      const { onSave } = setup();
      await userEvent.click(
        screen.getByRole("button", { name: "Keep all 2 balances as they are" }),
      );
      await screen.findByRole("heading", { name: "November is checked in." });
      expect(onSave).toHaveBeenCalledTimes(1);
    });
  });

  describe("monthly check-in", () => {
    it("goes account by account in one list from md, skipping connected accounts", () => {
      setup();
      expect(screen.getByRole("dialog", { name: "Monthly check-in" })).toBeDefined();
      const scene = screen.getByTestId("checkin-start-scene");
      expect(scene.getAttribute("data-scene")).toBe("check-in");
      expect(scene.getAttribute("data-variant")).toBe("document");
      // On a 320px phone the sheet leaves 278px: the picture takes its room up to 280px.
      const picture = scene.parentElement;
      expect(picture.className).toContain("w_min(280px,_100%)");
      expect(picture.className).toContain("[&_>_svg]:min-w_0");
      const sceneWrap = scene.closest<HTMLElement>("[data-checkin-scene]");
      const orbs = Array.from(sceneWrap.querySelectorAll("[data-orb-emphasis]"));
      expect(orbs).toHaveLength(2);
      expect(
        orbs.map((o) => [
          o.getAttribute("data-orb-tone"),
          o.getAttribute("data-orb-emphasis"),
          o.getAttribute("aria-hidden"),
        ]),
      ).toEqual([
        ["sky", "quiet", "true"],
        ["violet", "quiet", "true"],
      ]);
      expect(screen.getByTestId("checkin-list")).toBeDefined();
      expect(screen.getByText("Current balance: £1,500")).toBeDefined();
      expect(screen.getByRole("textbox", { name: /New balance.*Current account/ })).toBeDefined();
      expect(screen.getByRole("textbox", { name: /Amount owed now.*Mortgage/ })).toBeDefined();
      expect(screen.queryByText("Joint account")).toBeNull();
    });

    it("shows one card per account below md", () => {
      phoneWidth();
      setup();
      expect(screen.getByTestId("checkin-card")).toBeDefined();
      expect(screen.getByText("1 of 2")).toBeDefined();
      expect(screen.queryByTestId("checkin-list")).toBeNull();
    });

    it("saves quietly as it goes, shows the summary and reloads saved data once on Done", async () => {
      const { onSave, onOpenChange, refresh } = setup();
      // Illustration sits at the bottom of the sheet, after the account list.
      const list = screen.getByTestId("checkin-list");
      const scene = document.getElementById("checkin-start-scene");
      expect(scene).not.toBeNull();
      expect(list.compareDocumentPosition(scene as Node) & Node.DOCUMENT_POSITION_FOLLOWING).toBe(
        Node.DOCUMENT_POSITION_FOLLOWING,
      );

      await userEvent.click(screen.getAllByRole("button", { name: "No change" })[0] as HTMLElement);
      await userEvent.click(screen.getByRole("button", { name: "No change" }));
      await screen.findByRole("heading", { name: "November is checked in." });
      expect(onSave).toHaveBeenNthCalledWith(1, {
        month: "2026-11",
        payload: {
          values: [{ accountId: CURRENT, value: 1500, source: "confirmed" }],
          checkIn: true,
        },
        saved: 1,
        skipped: 0,
        quiet: true,
      });
      expect(onSave).toHaveBeenNthCalledWith(2, {
        month: "2026-11",
        payload: {
          values: [{ accountId: MORTGAGE, value: 180_000, source: "confirmed" }],
          checkIn: true,
          complete: true,
        },
        saved: 1,
        skipped: 0,
        quiet: true,
      });
      // Against October: current +£300, mortgage £1,000 less owed, and £900 in the connected account,
      // which has no figure before now and is not marked as already held: 300 + 1,000 + 900 = 2,200,
      // the same change as Home.
      expect(screen.getByTestId("checkin-net-worth").textContent).toBe(
        "Net worth−£177,600Up £2,200 on October 2026.",
      );
      // The summary keeps only the month in the description, not the step instructions.
      expect(screen.queryByText(/Update each balance or keep it as it is/)).toBeNull();
      expect(screen.getByText("November 2026")).toBeDefined();
      expect(refresh).not.toHaveBeenCalled();
      await userEvent.click(screen.getByRole("button", { name: "Done" }));
      expect(refresh).toHaveBeenCalledTimes(1);
      expect(onOpenChange).toHaveBeenCalledWith(false);
    });

    it("shows the instructions on the first card only", async () => {
      phoneWidth();
      setup();
      expect(screen.getByText(/Update each balance or keep it as it is/)).toBeDefined();
      await userEvent.click(screen.getByRole("button", { name: "No change" }));
      await screen.findByText("2 of 2");
      expect(screen.queryByText(/Update each balance or keep it as it is/)).toBeNull();
      expect(screen.getByText("November 2026")).toBeDefined();
    });

    const allRecorded = [
      ...details,
      { accountId: CURRENT, year: 2026, month: 11, value: 1500 },
      { accountId: MORTGAGE, year: 2026, month: 11, value: -180_000 },
    ];
    // The side sheet carries a drag handle as its first child; a centred dialog does not.
    // The Sheet names its surface; the centred Dialog does not.
    const isSheet = (el: HTMLElement) => el.hasAttribute("data-sheet-side");

    it("shows the summary in a dialog from md when the month is checked in", async () => {
      setup({ accountDetails: allRecorded, checkedIn: true });
      const dialog = screen.getByRole("dialog", { name: "Monthly check-in" });
      expect(isSheet(dialog)).toBe(false);
      expect(screen.getByRole("heading", { name: "November is checked in." })).toBeDefined();
      // Back to the steps: the long task opens in the side sheet.
      await userEvent.click(screen.getByRole("button", { name: "Change a balance" }));
      await waitFor(() => expect(screen.getByTestId("checkin-list")).toBeDefined());
      expect(isSheet(screen.getByRole("dialog", { name: "Monthly check-in" }))).toBe(true);
      await waitFor(() => expect(document.activeElement?.id).toBe(`checkin-change-${CURRENT}`));
    });

    it("opens on the account list when every account has a row this month but the check-in is not finished (slice 4, CH-3)", () => {
      // Balances saved one by one (an edit on each account), with no finished check-in: not
      // "November is checked in.", which only a finished check-in says.
      setup({ accountDetails: allRecorded, checkedIn: false });
      expect(screen.queryByRole("heading", { name: "November is checked in." })).toBeNull();
      expect(screen.getByTestId("checkin-list")).toBeDefined();
    });

    it("finishes such a month without writing a balance, then shows the summary", async () => {
      const { onSave } = setup({ accountDetails: allRecorded, checkedIn: false });
      await userEvent.click(screen.getByRole("button", { name: "Finish check-in" }));
      expect(onSave).toHaveBeenCalledWith(
        expect.objectContaining({ month: "2026-11", payload: { values: [], complete: true } }),
      );
      await screen.findByRole("heading", { name: "November is checked in." });
    });

    it("asks for each balance when the month holds only the rows accounts were added with", () => {
      // Accounts added this month write a first row with source "backfill": the check-in still
      // asks for every balance, as for a month with no rows.
      setup({
        accountDetails: [
          ...details,
          { accountId: CURRENT, year: 2026, month: 11, value: 1500, source: "backfill" },
          { accountId: MORTGAGE, year: 2026, month: 11, value: -180_000, source: "backfill" },
        ],
        checkedIn: false,
      });
      expect(screen.queryByRole("heading", { name: "November is checked in." })).toBeNull();
      expect(
        screen.getAllByRole("textbox", { name: /^New balance in pounds/ }).length,
      ).toBeGreaterThan(0);
    });

    it("keeps the sheet for a check-in finished in this session, and on a phone", async () => {
      setup();
      await userEvent.click(screen.getAllByRole("button", { name: "No change" })[0] as HTMLElement);
      await userEvent.click(screen.getByRole("button", { name: "No change" }));
      await screen.findByRole("heading", { name: "November is checked in." });
      expect(isSheet(screen.getByRole("dialog", { name: "Monthly check-in" }))).toBe(true);
    });

    it("rises as the bottom sheet on a phone when the month is checked in", () => {
      phoneWidth();
      setup({ accountDetails: allRecorded, checkedIn: true });
      expect(isSheet(screen.getByRole("dialog", { name: "Monthly check-in" }))).toBe(true);
    });

    it("does not reload saved data when nothing was saved", async () => {
      const { refresh, onOpenChange } = setup();
      await userEvent.click(screen.getByRole("button", { name: "Close" }));
      expect(onOpenChange).toHaveBeenCalledWith(false);
      expect(refresh).not.toHaveBeenCalled();
    });

    it("says to add an account when there is none to check in", () => {
      setup({ accounts: [accounts[2] as (typeof accounts)[number]] });
      expect(
        screen.getByText("Add an account first, then its balance appears here."),
      ).toBeDefined();
    });
  });

  describe("back-fill", () => {
    it("starts at the latest earlier month with nothing recorded and records any month picked", async () => {
      const { onSave } = setup({ mode: "backfill" });
      expect(screen.getByRole("dialog", { name: "Add an earlier month" })).toBeDefined();
      const month = screen.getByRole("combobox", { name: "Month" }) as HTMLSelectElement;
      const year = screen.getByRole("combobox", { name: "Year" }) as HTMLSelectElement;
      // October 2026 already has balances, so the sheet opens on September.
      expect(month.value).toBe("09");
      expect(year.value).toBe("2026");

      fireEvent.change(year, { target: { value: "2024" } });
      fireEvent.change(month, { target: { value: "03" } });
      // March 2024 has a recorded current account value; the mortgage has none yet, so it is empty.
      await waitFor(() => expect(field(/Current account: balance/).value).toBe("640"));
      expect(field(/Mortgage: amount owed/).value).toBe("");
      await userEvent.type(field(/Mortgage: amount owed/), "195000");
      await userEvent.click(screen.getByRole("button", { name: "Save balances" }));
      await waitFor(() => expect(onSave).toHaveBeenCalled());
      expect(onSave.mock.calls[0]?.[0]).toEqual({
        month: "2024-03",
        payload: {
          values: [
            { accountId: CURRENT, value: 640 },
            { accountId: MORTGAGE, value: 195_000 },
          ],
        },
        saved: 2,
        skipped: 1,
      });
    });

    it("keeps Save on with no balance entered, and says so on press (RC-12)", async () => {
      const { onSave } = setup({ mode: "backfill" });
      for (const box of screen.getAllByRole("textbox")) {
        await userEvent.clear(box);
      }
      await userEvent.click(screen.getByRole("button", { name: "Save balances" }));
      expect(onSave).not.toHaveBeenCalled();
      expect(screen.getByText("Enter at least one balance to save.")).toBeDefined();
      await userEvent.type(field(/Current account: balance/), "100");
      expect(screen.queryByText("Enter at least one balance to save.")).toBeNull();
    });

    it("never saves an earlier month's figure nobody gave for the month shown", async () => {
      const { onSave } = setup({ mode: "backfill" });
      fireEvent.change(screen.getByRole("combobox", { name: "Year" }), {
        target: { value: "2024" },
      });
      fireEvent.change(screen.getByRole("combobox", { name: "Month" }), {
        target: { value: "06" },
      });
      // March 2024 held £640: it is shown beside the field, which stays empty.
      expect(field(/Current account: balance/).value).toBe("");
      expect(
        screen.getByText("Nothing recorded for June 2024. It was £640.00 in March 2024"),
      ).toBeDefined();
      await userEvent.click(screen.getByRole("button", { name: "Save balances" }));
      expect(onSave).not.toHaveBeenCalled();
      await userEvent.type(field(/Mortgage: amount owed/), "190000");
      await userEvent.click(screen.getByRole("button", { name: "Save balances" }));
      await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
      expect(onSave.mock.calls[0]?.[0]).toMatchObject({
        month: "2024-06",
        payload: { values: [{ accountId: MORTGAGE, value: 190_000 }] },
        saved: 1,
        skipped: 2,
      });
    });

    it("stays open after a save and moves on, back a month or forward as the user is working", async () => {
      const { onOpenChange } = setup({ mode: "backfill" });
      const year = screen.getByRole<HTMLSelectElement>("combobox", { name: "Year" });
      const month = screen.getByRole<HTMLSelectElement>("combobox", { name: "Month" });
      const save = async () => {
        await userEvent.type(field(/Mortgage: amount owed/), "100");
        await userEvent.click(screen.getByRole("button", { name: "Save balances" }));
      };
      const shown = () => `${year.value}-${month.value}`;
      fireEvent.change(year, { target: { value: "2024" } });
      fireEvent.change(month, { target: { value: "01" } });
      await save();
      await waitFor(() => expect(shown()).toBe("2023-12"));
      expect(screen.getByTestId("snapshot-month-recorded").textContent).toBe(
        "Balances saved for January 2024. Now showing December 2023.",
      );
      expect(field(/Mortgage: amount owed/).value).toBe("");
      await waitFor(() => expect(document.activeElement).toBe(field(/Current account: balance/)));

      // A later month picked by hand and saved: from here each save moves forward.
      fireEvent.change(year, { target: { value: "2024" } });
      fireEvent.change(month, { target: { value: "04" } });
      expect(screen.getByTestId("snapshot-month-recorded").textContent).toBe("");
      await save();
      await waitFor(() => expect(shown()).toBe("2024-05"));
      expect(onOpenChange).not.toHaveBeenCalled();
      await userEvent.click(screen.getByRole("button", { name: "Done" }));
      expect(onOpenChange).toHaveBeenCalledWith(false);
    });

    it("stays on last month after saving it when working forward", async () => {
      setup({ mode: "backfill" });
      const month = screen.getByRole<HTMLSelectElement>("combobox", { name: "Month" });
      for (const pick of ["09", "10"]) {
        fireEvent.change(month, { target: { value: pick } });
        await userEvent.type(field(/Mortgage: amount owed/), "1");
        await userEvent.click(screen.getByRole("button", { name: "Save balances" }));
        await screen.findByText(
          new RegExp(`^Balances saved for ${pick === "09" ? "September" : "October"} 2026`),
        );
      }
      expect(month.value).toBe("10");
    });

    it("shows the figure just saved, not the one it replaced, until saved data reloads", async () => {
      const { onSave } = setup({ mode: "backfill" });
      const month = screen.getByRole("combobox", { name: "Month" });
      fireEvent.change(month, { target: { value: "10" } });
      const balance = field(/Current account: balance/);
      await userEvent.clear(balance);
      await userEvent.type(balance, "1300");
      await userEvent.click(screen.getByRole("button", { name: "Save balances" }));
      await screen.findByText(/^Balances saved for October 2026/);
      fireEvent.change(month, { target: { value: "10" } });
      expect(field(/Current account: balance/).value).toBe("1,300");
      await userEvent.click(screen.getByRole("button", { name: "Save balances" }));
      await waitFor(() => expect(onSave).toHaveBeenCalledTimes(2));
      expect(onSave.mock.calls[1]?.[0].payload.values).toContainEqual({
        accountId: CURRENT,
        value: 1300,
      });
    });

    it("keeps every figure saved for a month until saved data reloads, not only the last save's", async () => {
      const { onSave } = setup({ mode: "backfill" });
      const month = screen.getByRole("combobox", { name: "Month" });
      const save = async (name: RegExp, value: string) => {
        await userEvent.clear(field(name));
        await userEvent.type(field(name), value);
        await userEvent.click(screen.getByRole("button", { name: "Save balances" }));
        await screen.findByText(/^Balances saved for October 2026/);
        fireEvent.change(month, { target: { value: "10" } });
      };
      fireEvent.change(month, { target: { value: "10" } });
      await save(/Current account: balance/, "1300");
      await userEvent.clear(field(/Current account: balance/));
      await save(/Mortgage: amount owed/, "5");
      expect(onSave.mock.calls[1]?.[0].payload.values).toEqual([{ accountId: MORTGAGE, value: 5 }]);
      expect(field(/Current account: balance/).value).toBe("1,300");
    });

    it("takes nothing new while a save is on its way", async () => {
      const { promise, resolve: finish } = Promise.withResolvers<boolean>();
      const onSave = Object.assign(
        vi.fn(() => promise),
        { refresh: vi.fn() },
      );
      const { onOpenChange } = setup({ mode: "backfill", onSave });
      await userEvent.type(field(/Mortgage: amount owed/), "5");
      await userEvent.click(screen.getByRole("button", { name: "Save balances" }));
      expect(field(/Mortgage: amount owed/).disabled).toBe(true);
      const pickers = screen.getByRole<HTMLFieldSetElement>("group", { name: "Month to record" });
      expect(pickers.disabled).toBe(true);
      await userEvent.keyboard("{Escape}");
      expect(onOpenChange).not.toHaveBeenCalled();
      finish(true);
      await waitFor(() => expect(pickers.disabled).toBe(false));
      expect(field(/Mortgage: amount owed/).value).toBe("");
    });

    it("never carries text that is not a number into the next month", async () => {
      setup({ mode: "backfill" });
      await userEvent.click(field(/Current account: balance/));
      await userEvent.paste("1,5");
      await userEvent.type(field(/Mortgage: amount owed/), "5");
      await userEvent.click(screen.getByRole("button", { name: "Save balances" }));
      await screen.findByText(/^Balances saved for September 2026/);
      expect(field(/Current account: balance/).value).toBe("");
    });

    it("ties the last figure given to its field for a screen reader", () => {
      setup({ mode: "backfill" });
      const input = field(/Current account: balance/);
      const note = document.getElementById(input.getAttribute("aria-describedby") ?? "");
      expect(note?.textContent).toBe(
        "Nothing recorded for September 2026. It was £640.00 in March 2024",
      );
    });

    it("counts a connected account's own earlier months as recorded and saves them", async () => {
      const { onSave } = setup({
        mode: "backfill",
        accounts: accounts.filter((a) => a.id === BANK),
        accountDetails: [
          { accountId: BANK, year: 2026, month: 10, value: 900, source: "connected" },
          { accountId: BANK, year: 2026, month: 9, value: 50, source: "manual" },
        ],
      });
      const month = screen.getByRole("combobox", { name: "Month" });
      fireEvent.change(month, { target: { value: "09" } });
      expect(screen.getByTestId("snapshot-month-recorded").textContent).toBe(
        "September 2026 already has balances. Saving replaces the ones shown.",
      );
      const balance = field(/Joint account: balance/);
      await userEvent.clear(balance);
      await userEvent.type(balance, "60");
      await userEvent.click(screen.getByRole("button", { name: "Save balances" }));
      await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
      expect(onSave.mock.calls[0]?.[0].payload.values).toEqual([{ accountId: BANK, value: 60 }]);
    });

    it("keeps the month and what was typed when a save fails", async () => {
      const onSave = Object.assign(
        vi.fn(async () => false),
        { refresh: vi.fn() },
      );
      setup({ mode: "backfill", onSave });
      await userEvent.type(field(/Mortgage: amount owed/), "123");
      await userEvent.click(screen.getByRole("button", { name: "Save balances" }));
      await waitFor(() => expect(onSave).toHaveBeenCalled());
      expect(field(/Mortgage: amount owed/).value).toBe("123");
      expect(screen.getByRole<HTMLSelectElement>("combobox", { name: "Month" }).value).toBe("09");
      expect(screen.getByRole("button", { name: "Cancel" })).toBeDefined();
    });

    it("opens a connected account's months before the bank's first one, and no later month", () => {
      setup({
        mode: "backfill",
        accountDetails: [
          ...details,
          { accountId: BANK, year: 2026, month: 8, value: 900, source: "connected" },
        ],
      });
      const month = screen.getByRole("combobox", { name: "Month" });
      expect(screen.queryByRole("textbox", { name: /Joint account/ })).toBeNull();
      fireEvent.change(month, { target: { value: "08" } });
      expect(screen.queryByRole("textbox", { name: /Joint account/ })).toBeNull();
      fireEvent.change(month, { target: { value: "07" } });
      expect(field(/Joint account: balance/).value).toBe("");
    });

    it("offers only months before this one in this year, and every month in an earlier year", () => {
      setup({ mode: "backfill" });
      const month = screen.getByRole("combobox", { name: "Month" }) as HTMLSelectElement;
      const year = screen.getByRole("combobox", { name: "Year" }) as HTMLSelectElement;
      const labels = () => [...month.options].map((o) => o.textContent);
      // This month is November 2026: January to October only.
      expect(labels()).toEqual([
        "January",
        "February",
        "March",
        "April",
        "May",
        "June",
        "July",
        "August",
        "September",
        "October",
      ]);
      fireEvent.change(year, { target: { value: "2025" } });
      expect(labels()).toHaveLength(12);
      expect(labels().at(-1)).toBe("December");
    });

    it("leaves this year out of the Year list in January, when it has no earlier month", () => {
      setup({ mode: "backfill", currentMonth: "2027-01" });
      const year = screen.getByRole("combobox", { name: "Year" }) as HTMLSelectElement;
      expect(year.value).toBe("2026");
      expect([...year.options].map((o) => o.value)).not.toContain("2027");
    });

    it("says nothing is recorded for the chosen month when only a later month has a balance", async () => {
      setup({ mode: "backfill" });
      const year = screen.getByRole("combobox", { name: "Year" }) as HTMLSelectElement;
      const month = screen.getByRole("combobox", { name: "Month" }) as HTMLSelectElement;
      fireEvent.change(year, { target: { value: "2023" } });
      fireEvent.change(month, { target: { value: "05" } });
      // All three accounts have later balances (2024 and 2026), none in or before May 2023, and
      // the bank has recorded no month of the connected one.
      await waitFor(() =>
        expect(screen.getAllByText("Nothing recorded for May 2023")).toHaveLength(3),
      );
      expect(screen.queryByText("No balance recorded yet")).toBeNull();
    });

    it("says when the chosen month already has balances, and not otherwise", async () => {
      setup({ mode: "backfill" });
      const note = "October 2026 already has balances. Saving replaces the ones shown.";
      expect(screen.queryByText(note)).toBeNull();
      const month = screen.getByRole("combobox", { name: "Month" }) as HTMLSelectElement;
      fireEvent.change(month, { target: { value: "10" } });
      await waitFor(() => expect(screen.getByText(note)).toBeDefined());
    });

    it("shows the recorded figure beside a different one typed over it", async () => {
      setup({ mode: "backfill" });
      fireEvent.change(screen.getByRole("combobox", { name: "Month" }), {
        target: { value: "10" },
      });
      const mortgage = field(/Mortgage: amount owed/);
      const status = () =>
        document.getElementById(mortgage.getAttribute("aria-describedby") ?? "")?.textContent;
      await waitFor(() => expect(status()).toBe("Recorded for October 2026"));
      const recorded = Number(mortgage.value.replaceAll(",", ""));
      expect(recorded).toBeGreaterThan(0);
      await userEvent.clear(mortgage);
      await userEvent.type(mortgage, "123");
      expect(status()).toBe(
        `Recorded for October 2026: ${recorded.toLocaleString("en-GB", { style: "currency", currency: "GBP" })}`,
      );
    });

    it("counts only accounts it can fill in: a connected account's monthly rows move nothing", () => {
      // The joint account is connected: the bank sync records it every month, so August to
      // October all hold a row for it. The manual accounts only have October.
      const synced = [8, 9, 10].map((m) => ({
        accountId: BANK,
        year: 2026,
        month: m,
        value: 900,
        source: "connected",
      }));
      setup({ mode: "backfill", accountDetails: [...details, ...synced] });
      const month = screen.getByRole("combobox", { name: "Month" }) as HTMLSelectElement;
      expect(month.value).toBe("09");
      expect(screen.queryByText(/already has balances/)).toBeNull();
    });

    it("says the chosen month has balances in a status line a screen reader hears", async () => {
      setup({ mode: "backfill" });
      const status = screen.getByTestId("snapshot-month-recorded");
      expect(status.getAttribute("role")).toBe("status");
      expect(status.textContent).toBe("");
      fireEvent.change(screen.getByRole("combobox", { name: "Month" }), {
        target: { value: "10" },
      });
      await waitFor(() => expect(status.textContent).toMatch(/^October 2026 already has balances/));
    });

    it("opens on last month when every earlier month back to 2000 has balances", () => {
      // One row per month from January 2000 to October 2026 for the current account.
      const full = [];
      for (let y = 2000; y <= 2026; y++) {
        for (let m = 1; m <= 12; m++) {
          if (y === 2026 && m > 10) {
            break;
          }
          full.push({ accountId: CURRENT, year: y, month: m, value: 100 });
        }
      }
      setup({ mode: "backfill", accountDetails: full });
      const month = screen.getByRole("combobox", { name: "Month" }) as HTMLSelectElement;
      expect(month.value).toBe("10");
    });
  });

  describe("net worth choices (back-fill list)", () => {
    it("says a row is not counted only when the choices leave its kind out", () => {
      setup({
        mode: "backfill",
        basis: { countProperty: false, countStudentLoan: false, countPension: true },
      });
      const mortgage = screen.getByText("Mortgage", { selector: "p" }).parentElement;
      expect(mortgage?.textContent).toContain("Not counted in net worth");
      const current = screen.getByText("Current account", { selector: "p" }).parentElement;
      expect(current?.textContent).not.toContain("Not counted in net worth");
    });

    it("counts the mortgage under the default choices", () => {
      setup({ mode: "backfill" });
      expect(screen.queryByText(/Not counted in net worth/)).toBeNull();
    });
  });

  it("at 390 keeps the sheet's top edge, title, Keep button and step counter where the prototype puts them", () => {
    // The phone sheet rises from the bottom and is as tall as its content, so everything above the
    // picture sits as high as the picture area is tall. The approved prototype (08bdad7c5) drew a
    // 228-unit calendar at 280px wide; today's calendar is 220 units, so the scene adds the
    // difference under the picture (never above it, where the prototype puts it straight under
    // the buttons): the picture's box keeps the prototype's 300 by 228 proportions at any width, so
    // the area is exactly as tall as the prototype's, with no rounding left over.
    phoneWidth();
    setup();
    const scene = document.querySelector<HTMLElement>("[data-checkin-scene]");
    expect(scene).not.toBeNull();
    const classes = scene.className.split(" ");
    expect(classes.some((c) => /^p[tby]_/.test(c))).toBe(false);
    const picture = document.getElementById("checkin-start-scene").parentElement;
    expect(picture.className.split(" ")).toContain(
      `asp_${DOCUMENT_GRID_WIDTH}_/_${PROTOTYPE_CHECK_IN_PICTURE_HEIGHT}`,
    );
    // Today's calendar is shorter, so it fits inside that box and starts at its top.
    expect(documentDefinitions["check-in"].height).toBeLessThanOrEqual(
      PROTOTYPE_CHECK_IN_PICTURE_HEIGHT,
    );
  });

  describe("the shared check-in (E34 C5)", () => {
    const REF = "11111111-1111-4111-8111-111111111111";
    const joint = accounts.map((a) => (a.id === CURRENT ? { ...a, ownership: "joint" } : a));

    it("fills the field with the shared balance; only Update saves it", async () => {
      apiFetch.mockResolvedValueOnce({
        month: "2026-11",
        accounts: [{ ref: REF, name: "Joint current", type: "Current", balance: 1350.25 }],
        matches: [{ accountId: CURRENT, ref: REF }],
      });
      const { onSave } = setup({ accounts: joint });
      await userEvent.click(
        await screen.findByRole("button", { name: /^Use £1,350\.25 from your household/ }),
      );
      const input = field(/New balance.*Current account/);
      await waitFor(() => expect(document.activeElement?.id).toBe(`checkin-update-${CURRENT}`));
      expect(input.value).toBe("1,350.25");
      expect(onSave).not.toHaveBeenCalled();
      // The focus is on Update, not in the field, where Tab would save it.
      await userEvent.tab();
      expect(onSave).not.toHaveBeenCalled();
      await userEvent.click(screen.getByTestId(`checkin-update-${CURRENT}`));
      await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
      expect(onSave.mock.calls[0]?.[0].payload.values).toMatchObject([
        { accountId: CURRENT, value: 1350.25 },
      ]);
    });

    it("says a match was not confirmed when nothing is shared any more", async () => {
      apiFetch
        .mockResolvedValueOnce({
          month: "2026-11",
          accounts: [{ ref: REF, name: "Joint current", type: "Current", balance: 1350.25 }],
          matches: [],
        })
        .mockRejectedValueOnce(new Error("no reply"))
        .mockResolvedValueOnce({ month: "2026-11", accounts: [], matches: [] });
      setup({ accounts: joint });
      await userEvent.click(await screen.findByRole("button", { name: /^Match a shared account/ }));
      await userEvent.selectOptions(screen.getByLabelText("Same account as"), REF);
      await userEvent.click(screen.getByRole("button", { name: /^Save match/ }));
      expect(await screen.findByText(/^We could not confirm the match\./)).toBeDefined();
      expect(screen.queryByRole("button", { name: /^Save match/ })).toBeNull();
    });

    it("asks the household nothing when no account is joint", () => {
      apiFetch.mockClear();
      setup();
      expect(apiFetch).not.toHaveBeenCalled();
    });
  });
});
