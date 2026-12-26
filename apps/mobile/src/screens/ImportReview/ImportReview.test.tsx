import { PreviewImportRequest } from "@flump/api-contract";
import { SAVED_IMPORT } from "@flump/copy/importReview";
import type { ImportBatch, ImportPreview } from "@flump/finance-engine/imports";
import {
  BUSINESS_DETAILS_PREVIEW,
  INVOICE_STATUS_PREVIEW,
  INVOICE_STATUS_ROWS,
  JOINED_BATCH,
  JOINED_COMMITTED_BATCH,
  JOINED_PREVIEW,
  joinedPreviewFor,
  TAX_RECORD_ROW,
  CHANGE_COMMITTED_BATCH,
  CHANGE_EXPIRED_BATCH,
  CHANGE_PREVIEW,
  CHANGE_PREVIEW_AFTER_CONFLICT,
  CHANGE_REVERTED_BATCH,
  CHANGE_ROWS,
  CHANGE_STAGED_BATCH,
  changePreview,
  COMMITTED_BATCH,
  DISCARDED_BATCH,
  EXISTING_ACCOUNTS,
  EXPIRED_BATCH,
  FIRST_LOAD_PREVIEW,
  PREVIEW,
  previewFor,
  REVERTED_BATCH,
  STAGED_BATCH,
} from "@flump/finance-engine/imports-fixtures";
import { act, render, screen, userEvent, waitFor, within } from "@testing-library/react-native";
import type { ComponentProps } from "react";
import { AccessibilityInfo, Alert } from "react-native";
import { fail, fakeApi, withApi } from "../../data/fakeApi";
import type { FakeRoute } from "../../data/fakeApi";
import { onTheWire } from "../../data/importsTestData";
import { ImportReview } from "./ImportReview";
import type { ImportReviewProps } from "./ImportReview";

const BALANCES_ID = STAGED_BATCH.batchId;
const CHANGES_ID = CHANGE_STAGED_BATCH.batchId;
const SAVER = EXISTING_ACCOUNTS[1]?.id ?? "";
const CURRENT = EXISTING_ACCOUNTS[0]?.id ?? "";

// The balances import expires on 20 Nov 2026 10:00 UTC, the change set on 17 Dec 2026 10:00 UTC.
const BALANCES_NOW = new Date("2026-11-17T10:00:00.000Z");
const CHANGES_NOW = new Date("2026-12-14T10:00:00.000Z");

/**
 * The sheets' last props by test id. A closed `Modal` draws nothing, so its `onDismiss` (which iOS
 * calls once a sheet has finished closing) is read from what the sheet was last given.
 */
const mockSheetProps = new Map<string, { onDismiss?: () => void }>();
jest.mock("../../components/SheetModal/SheetModal", () => {
  const actual = jest.requireActual<typeof import("../../components/SheetModal/SheetModal")>(
    "../../components/SheetModal/SheetModal",
  );
  const { createElement } = jest.requireActual<typeof import("react")>("react");
  return {
    ...actual,
    SheetModal: (props: ComponentProps<typeof actual.SheetModal>) => {
      mockSheetProps.set(props.testID ?? "", props);
      return createElement(actual.SheetModal, props);
    },
  };
});
const finishClosing = async (testID: string) => {
  await act(async () => {
    mockSheetProps.get(testID)?.onDismiss?.();
  });
};

const answerFor = (preview: ImportPreview, body: unknown) =>
  previewFor(preview, PreviewImportRequest.parse(body).accountMap);

type Routes = Parameters<typeof fakeApi>[0];

/** The reads and writes of one import, each answered as the backend would. */
function importRoutes(
  id: string,
  {
    batch,
    preview,
    commit,
    revert,
    discard,
    previewAnswer,
    list = [batch],
  }: {
    batch: ImportBatch;
    preview?: ImportPreview;
    commit?: FakeRoute;
    revert?: FakeRoute;
    discard?: FakeRoute;
    /** The imports list, for what a saved import held and the next one waiting. */
    list?: Array<ImportBatch>;
    previewAnswer?: FakeRoute;
  },
): Routes {
  return {
    [`GET /imports/${id}`]: () => onTheWire(batch),
    "GET /imports": () => list.map(onTheWire),
    "GET /accounts": () => EXISTING_ACCOUNTS,
    [`POST /imports/${id}/preview`]:
      previewAnswer ?? ((body) => preview && answerFor(preview, body)),
    [`POST /imports/${id}/commit`]: commit ?? (() => fail("client", 500)),
    [`POST /imports/${id}/revert`]: revert ?? (() => fail("client", 500)),
    [`POST /imports/${id}/discard`]: discard ?? (() => fail("client", 500)),
  };
}

async function show(routes: Routes, id: string, now: Date, over: Partial<ImportReviewProps> = {}) {
  const api = fakeApi(routes);
  const props: ImportReviewProps = {
    id,
    offline: false,
    onRetry: jest.fn(),
    onSignOut: jest.fn(),
    onOpenList: jest.fn(),
    onOpenHistory: jest.fn(),
    onOpenNext: jest.fn(),
    now,
    ...over,
  };
  const { ui } = withApi(<ImportReview {...props} />, api.client);
  await render(ui);
  return { api, props };
}

const posts = (api: ReturnType<typeof fakeApi>, suffix: string) =>
  api.calls.filter((c) => c.method === "POST" && c.path.endsWith(suffix)).map((c) => c.body);

/** The alert's button with this text is pressed, as the person would. */
async function pressAlert(
  alert: jest.SpyInstance<void, Parameters<typeof Alert.alert>>,
  text: string,
) {
  const buttons = alert.mock.calls.at(-1)?.[2];
  await act(async () => {
    buttons?.find((b) => b.text === text)?.onPress?.();
  });
}

beforeEach(() => {
  jest.useRealTimers();
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(false);
});

afterEach(() => jest.restoreAllMocks());

type RouteOptions = Partial<Parameters<typeof importRoutes>[1]>;

const balancesRoutes = (over: RouteOptions = {}) =>
  importRoutes(BALANCES_ID, { batch: STAGED_BATCH, preview: PREVIEW, ...over });

const openBalances = async (over: RouteOptions = {}) => {
  const shown = await show(balancesRoutes(over), BALANCES_ID, BALANCES_NOW);
  await waitFor(() => expect(screen.getByTestId("import-list")).toBeOnTheScreen());
  return shown;
};

const areaClosed = () => fail("not-found", 404, "feature_disabled");

describe("ImportReview, accounts and balances", () => {
  it("opens on the suggested account matches: one dry run for them, then one with them", async () => {
    const { api } = await openBalances();
    expect(posts(api, "/preview")).toEqual([
      {},
      // Easy access saver is suggested the saver account (a...02); Stocks ISA has no match.
      { accountMap: { saver: SAVER, isa: null } },
    ]);
  });

  it("leaves the screen reader where the stack puts it, outside set-up", async () => {
    const focus = jest.spyOn(AccessibilityInfo, "setAccessibilityFocus").mockImplementation();
    const event = jest.spyOn(AccessibilityInfo, "sendAccessibilityEvent").mockImplementation();
    await openBalances();
    expect(focus.mock.calls.length + event.mock.calls.length).toBe(0);
    focus.mockRestore();
    event.mockRestore();
  });

  it("says what is in the import, when it expires and what saving will do", async () => {
    await openBalances();
    expect(screen.getByRole("header", { name: "Review import" })).toBeOnTheScreen();
    expect(screen.getByTestId("import-status")).toBeOnTheScreen();
    // 6 balances for 2 accounts, August to October 2026.
    expect(screen.getByTestId("import-description")).toHaveTextContent(
      "6 monthly balances for 2 accounts, August 2026 to October 2026. Nothing is saved until you confirm.",
    );
    expect(screen.getByTestId("import-expiry")).toHaveTextContent("This import expires in 3 days.");
    // Nothing ticked: 3 new (Stocks ISA), 1 replaced (saver, Oct), 1 unchanged, 1 flagged skipped.
    expect(screen.getByTestId("commit-bar-summary")).toHaveTextContent(
      "1 new account, 3 new balances, 1 replaced, 1 unchanged, 1 skipped.",
    );
    expect(
      screen.getByRole("button", { name: "Save 1 new account and 4 monthly balances" }),
    ).toBeOnTheScreen();
  });

  it("lists the accounts, each with its months a press away", async () => {
    const user = userEvent.setup();
    await openBalances();
    expect(screen.getByTestId("import-accounts-help")).toHaveTextContent(
      "1 new account will be created. Untick an account or a month to leave it out. Debts show as negative.",
    );
    expect(screen.getByTestId("import-account-saver-outcome")).toHaveTextContent("Your account");
    expect(screen.getByTestId("import-account-isa-outcome")).toHaveTextContent("New account");
    expect(screen.queryByTestId("import-month-isa:2026-08")).toBeNull();
    await user.press(screen.getByRole("button", { name: "Show all 3 in Easy access saver" }));
    expect(screen.getByTestId("import-month-saver:2026-10-value")).toHaveTextContent(
      "£4,500, was £4,480",
    );
    expect(screen.getByTestId("import-month-saver:2026-10-outcome")).toHaveTextContent("Replaces");
    expect(screen.getByTestId("import-month-saver:2026-08-outcome")).toHaveTextContent("No change");
    await user.press(screen.getByRole("button", { name: "Hide all 3 in Easy access saver" }));
    expect(screen.queryByTestId("import-month-saver:2026-10")).toBeNull();
  });

  it("holds a flagged row back until it is ticked, and its tick box names the month and account", async () => {
    const user = userEvent.setup();
    await openBalances();
    await user.press(screen.getByRole("button", { name: "Show all 3 in Easy access saver" }));
    expect(screen.getByTestId("import-month-saver:2026-09-outcome")).toHaveTextContent("Skipped");
    const box = screen.getByRole("checkbox", {
      name: "Replace the value you entered (£4,300), September 2026, Easy access saver",
    });
    expect(box.props.accessibilityState).toMatchObject({ checked: false });
    await user.press(box);
    expect(box.props.accessibilityState).toMatchObject({ checked: true });
    expect(screen.getByTestId("import-month-saver:2026-09-outcome")).toHaveTextContent("Replaces");
    // Ticked: 3 new, 2 replaced, 1 unchanged, none kept back.
    expect(screen.getByTestId("commit-bar-summary")).toHaveTextContent(
      "1 new account, 3 new balances, 2 replaced, 1 unchanged.",
    );
    expect(
      screen.getByRole("button", { name: "Save 1 new account and 5 monthly balances" }),
    ).toBeOnTheScreen();
  });

  it("leaves out an unticked month, renames a new account and sends both", async () => {
    const user = userEvent.setup();
    const { api } = await openBalances({ commit: () => onTheWire(COMMITTED_BATCH) });
    await user.press(screen.getByRole("button", { name: "Show all 3 in Stocks ISA" }));
    await user.press(screen.getByRole("checkbox", { name: "Stocks ISA, August 2026" }));
    expect(
      screen.getByRole("checkbox", { name: "Stocks ISA" }).props.accessibilityState,
    ).toMatchObject({ checked: "mixed" });
    await user.press(screen.getByTestId("import-edit-isa"));
    await user.type(screen.getByTestId("import-name-isa"), " 2");
    await user.press(
      screen.getByRole("button", { name: "Save 1 new account and 3 monthly balances" }),
    );
    await waitFor(() => expect(screen.getByTestId("import-result")).toBeOnTheScreen());
    expect(posts(api, "/commit")).toEqual([
      {
        version: 3,
        accountMap: { saver: SAVER, isa: null },
        overwriteManual: [],
        leaveOutRows: ["isa:2026-08"],
        accountNames: { isa: "Stocks ISA 2" },
      },
    ]);
  });

  it("leaves out a whole account, which is then not created", async () => {
    const user = userEvent.setup();
    const { api } = await openBalances({ commit: () => onTheWire(COMMITTED_BATCH) });
    await user.press(screen.getByRole("checkbox", { name: "Stocks ISA" }));
    expect(screen.getByTestId("commit-bar-summary")).toHaveTextContent(
      "1 replaced, 1 unchanged, 4 skipped.",
    );
    await user.press(screen.getByRole("button", { name: "Save 1 monthly balance" }));
    await waitFor(() => expect(posts(api, "/commit")).toHaveLength(1));
    expect(posts(api, "/commit")[0]).toEqual({
      version: 3,
      accountMap: { saver: SAVER, isa: null },
      overwriteManual: [],
      leaveOutAccounts: ["isa"],
    });
  });

  it("cannot be saved while it is still arriving, and looks again keeping what was left out", async () => {
    const user = userEvent.setup();
    let previews = 0;
    await openBalances({
      previewAnswer: (body) => {
        previews += 1;
        const all = answerFor(PREVIEW, body);
        return previews <= 2 ? { ...all, stillArriving: true } : { ...all, version: 4 };
      },
    });
    expect(screen.getByTestId("import-arriving")).toBeOnTheScreen();
    await user.press(screen.getByRole("checkbox", { name: "Stocks ISA" }));
    expect(screen.getByRole("button", { name: "Save 1 monthly balance" })).toBeDisabled();
    await user.press(screen.getByRole("button", { name: "Check again" }));
    await waitFor(() => expect(screen.queryByTestId("import-arriving")).toBeNull());
    expect(screen.getByTestId("import-notice")).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Save 1 monthly balance" })).toBeEnabled();
  });

  it("discards it once confirmed, and says nothing was saved", async () => {
    const user = userEvent.setup();
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
    const { api } = await openBalances({ discard: () => onTheWire(DISCARDED_BATCH) });
    await user.press(screen.getByRole("button", { name: "Discard" }));
    await pressAlert(alert, "Discard import");
    await waitFor(() => expect(screen.getByTestId("import-expired")).toBeOnTheScreen());
    expect(posts(api, "/discard")).toEqual([{}]);
    expect(screen.getByText("You discarded this import")).toBeOnTheScreen();
    expect(screen.getByTestId("import-status")).toHaveTextContent("Discarded");
  });

  it("an import with nothing left that can be saved can only be discarded", async () => {
    await show(
      balancesRoutes({ preview: { ...PREVIEW, accounts: [], rows: [] } }),
      BALANCES_ID,
      BALANCES_NOW,
    );
    await waitFor(() => expect(screen.getByTestId("import-empty")).toBeOnTheScreen());
    expect(screen.getByRole("button", { name: "Discard" })).toBeOnTheScreen();
    expect(screen.queryByTestId("commit-bar")).toBeNull();
  });

  it("a saved import says what it held and offers the next one waiting", async () => {
    const user = userEvent.setup();
    const next = { ...STAGED_BATCH, batchId: "b0000000-0000-4000-8000-000000000077" };
    const holds = { accounts: ["Stocks ISA"], accountCount: 3, from: "2026-08", to: "2026-10" };
    const { props } = await show(
      balancesRoutes({ batch: COMMITTED_BATCH, list: [next, { ...COMMITTED_BATCH, holds }] }),
      BALANCES_ID,
      BALANCES_NOW,
    );
    await waitFor(() => expect(screen.getByTestId("import-next")).toBeOnTheScreen());
    expect(screen.getByText("Stocks ISA, 2 more")).toBeOnTheScreen();
    expect(screen.getByText("August 2026 to October 2026")).toBeOnTheScreen();
    await user.press(screen.getByRole("link", { name: "Review the next import" }));
    expect(props.onOpenNext).toHaveBeenCalledWith(next.batchId);
  });

  it("commits with the account map and only the ticked flagged rows, then says what was saved", async () => {
    const user = userEvent.setup();
    const { api } = await openBalances({ commit: () => onTheWire(COMMITTED_BATCH) });
    await user.press(screen.getByTestId("import-tick-saver:2026-09"));
    await user.press(
      screen.getByRole("button", { name: "Save 1 new account and 5 monthly balances" }),
    );
    await waitFor(() => expect(screen.getByTestId("import-result")).toBeOnTheScreen());
    expect(posts(api, "/commit")).toEqual([
      { version: 3, accountMap: { saver: SAVER, isa: null }, overwriteManual: ["saver:2026-09"] },
    ]);
    expect(screen.getByRole("header", { name: "Import saved" })).toBeOnTheScreen();
    // 3 new + 1 replaced + 1 unchanged + 1 skipped, as the server counted them.
    expect(screen.getByTestId("import-result")).toHaveTextContent(
      "3 new balances saved, 1 replaced, 1 unchanged, 1 skipped.",
    );
    expect(screen.getByLabelText("Saved on, 13 Nov 2026")).toBeOnTheScreen();
    expect(screen.queryByTestId("import-list")).toBeNull();
  });

  it("says why when the import adds a mortgage and that area is closed", async () => {
    const user = userEvent.setup();
    const accounts = PREVIEW.accounts.map((a) =>
      a.ref === "isa" ? { ...a, type: "Mortgage" } : a,
    );
    await openBalances({ commit: areaClosed, preview: { ...PREVIEW, accounts } });
    await user.press(
      screen.getByRole("button", { name: "Save 1 new account and 4 monthly balances" }),
    );
    await waitFor(() =>
      expect(screen.getByTestId("import-error")).toHaveTextContent(
        /mortgages are not open to you in Flump yet/,
      ),
    );
    await screen.unmount();
    // The same refusal with no mortgage in it (imports closed) does not blame one.
    await openBalances({ commit: areaClosed });
    await user.press(
      screen.getByRole("button", { name: "Save 1 new account and 4 monthly balances" }),
    );
    await waitFor(() => expect(screen.getByTestId("import-error")).toBeOnTheScreen());
    expect(screen.getByTestId("import-error")).not.toHaveTextContent(/mortgage/);
  });

  it.each([
    [
      "import_changed",
      "More of this import arrived after you opened it, so nothing was saved. Check the new rows and figures, then save again.",
      3,
    ],
    [
      "import_still_arriving",
      "This import is still arriving, so nothing was saved. Try again in a few minutes.",
      2,
    ],
  ])("says so when the save is refused with %s", async (code, words, previews) => {
    const user = userEvent.setup();
    const { api } = await openBalances({ commit: () => fail("client", 409, code) });
    await user.press(
      screen.getByRole("button", { name: "Save 1 new account and 4 monthly balances" }),
    );
    await waitFor(() => expect(screen.getByText(words)).toBeOnTheScreen());
    await waitFor(() => expect(posts(api, "/preview").length).toBeGreaterThanOrEqual(previews));
    expect(screen.getByText(words)).toBeOnTheScreen();
  });

  it("a changed match that brings in rows that arrived says so, and drops a tick whose figure moved", async () => {
    const user = userEvent.setup();
    const grown = {
      ...PREVIEW,
      version: 4,
      rows: PREVIEW.rows.map((r) => (r.needsTick ? { ...r, value: r.value + 5000 } : r)),
    };
    let previews = 0;
    const { api } = await openBalances({
      commit: () => onTheWire(COMMITTED_BATCH),
      previewAnswer: (body) => {
        previews += 1;
        return answerFor(previews <= 2 ? PREVIEW : grown, body);
      },
    });
    await user.press(screen.getByTestId("import-tick-saver:2026-09"));
    await user.press(screen.getByTestId("import-edit-isa"));
    await user.press(screen.getByTestId("import-map-isa"));
    await user.press(screen.getByTestId(`import-map-isa-option-${CURRENT}`));
    await waitFor(() =>
      expect(
        screen.getByText(
          "More of this import has arrived. Check the new rows and figures before you save.",
        ),
      ).toBeOnTheScreen(),
    );
    await user.press(screen.getByRole("button", { name: "Save 4 monthly balances" }));
    await waitFor(() => expect(posts(api, "/commit")).toHaveLength(1));
    expect(posts(api, "/commit")[0]).toEqual({
      version: 4,
      accountMap: { saver: SAVER, isa: CURRENT },
      overwriteManual: [],
    });
  });

  it("commits with no overwrite keys when nothing flagged is ticked", async () => {
    const user = userEvent.setup();
    const { api } = await openBalances({ commit: () => onTheWire(COMMITTED_BATCH) });
    await user.press(
      screen.getByRole("button", { name: "Save 1 new account and 4 monthly balances" }),
    );
    await waitFor(() => expect(screen.getByTestId("import-result")).toBeOnTheScreen());
    expect(posts(api, "/commit")).toEqual([
      { version: 3, accountMap: { saver: SAVER, isa: null }, overwriteManual: [] },
    ]);
  });

  it("runs the dry run again when an account is matched differently, and unticks rows no longer flagged", async () => {
    const user = userEvent.setup();
    const { api } = await openBalances();
    await user.press(screen.getByTestId("import-tick-saver:2026-09"));
    await user.press(screen.getByTestId("import-edit-isa"));
    await user.press(screen.getByTestId("import-map-isa"));
    await user.press(screen.getByTestId(`import-map-isa-option-${CURRENT}`));
    await waitFor(() => expect(posts(api, "/preview")).toHaveLength(3));
    expect(posts(api, "/preview")[2]).toEqual({ accountMap: { saver: SAVER, isa: CURRENT } });
    // The new dry run (the fake answers the same rows) still flags the saver row, so it stays ticked.
    await waitFor(() =>
      expect(screen.getByTestId("commit-bar-summary")).toHaveTextContent(
        "3 new balances, 2 replaced, 1 unchanged.",
      ),
    );
  });

  it("says Updating changes… and holds the save while the dry run is out", async () => {
    const user = userEvent.setup();
    let release: (() => void) | undefined;
    let calls = 0;
    await openBalances({
      previewAnswer: () => {
        calls += 1;
        return calls <= 1
          ? PREVIEW
          : new Promise((resolve) => {
              release = () => resolve(PREVIEW);
            });
      },
    });
    await user.press(screen.getByTestId("import-edit-isa"));
    await user.press(screen.getByTestId("import-map-isa"));
    await user.press(screen.getByTestId(`import-map-isa-option-${CURRENT}`));
    await waitFor(() =>
      expect(screen.getByTestId("commit-bar-summary")).toHaveTextContent("Updating changes…"),
    );
    expect(screen.getByRole("button", { name: "Save 4 monthly balances" })).toBeDisabled();
    release?.();
    await waitFor(() =>
      expect(screen.getByTestId("commit-bar-summary")).not.toHaveTextContent("Updating changes…"),
    );
  });

  it("a failed save says nothing changed and leaves the review as it was", async () => {
    const user = userEvent.setup();
    await openBalances({ commit: () => fail("client", 400) });
    await user.press(
      screen.getByRole("button", { name: "Save 1 new account and 4 monthly balances" }),
    );
    await waitFor(() => expect(screen.getByTestId("import-error")).toBeOnTheScreen());
    expect(
      screen.getByText(
        "The import could not be saved. Nothing has changed. Try again in a moment.",
      ),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole("button", { name: "Save 1 new account and 4 monthly balances" }),
    ).toBeEnabled();
  });

  it("says how many rows cannot be saved, and why", async () => {
    await openBalances({ preview: { ...PREVIEW, totals: { ...PREVIEW.totals, errors: 2 } } });
    expect(screen.getByTestId("import-invalid")).toBeOnTheScreen();
    expect(screen.getByText(/2 rows in the import cannot be saved/)).toBeOnTheScreen();
  });

  it("offers nothing to save when every row is unchanged", async () => {
    await openBalances({
      preview: {
        ...PREVIEW,
        accounts: PREVIEW.accounts.filter((a) => a.ref === "saver"),
        rows: PREVIEW.rows.filter((r) => r.status === "unchanged"),
        totals: { new: 0, overwrite: 0, unchanged: 1, needsTick: 0, errors: 0 },
      },
    });
    expect(screen.getByRole("button", { name: "Nothing to save" })).toBeDisabled();
  });

  it("a saved import shows the figures, links to net worth history and can be undone", async () => {
    const user = userEvent.setup();
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
    const { api, props } = await show(
      balancesRoutes({ batch: COMMITTED_BATCH, revert: () => onTheWire(REVERTED_BATCH) }),
      BALANCES_ID,
      BALANCES_NOW,
    );
    await waitFor(() => expect(screen.getByTestId("import-result")).toBeOnTheScreen());
    // Not open: no dry run was sent.
    expect(posts(api, "/preview")).toEqual([]);
    await user.press(screen.getByRole("link", { name: "View net worth history" }));
    expect(props.onOpenHistory).toHaveBeenCalledTimes(1);
    await user.press(screen.getByRole("button", { name: "Undo import" }));
    expect(alert).toHaveBeenCalledTimes(1);
    expect((alert.mock.calls[0] ?? [])[0]).toBe("Undo this import?");
    // Cancel sends nothing.
    await pressAlert(alert, "Cancel");
    expect(posts(api, "/revert")).toEqual([]);
    await user.press(screen.getByRole("button", { name: "Undo import" }));
    await pressAlert(alert, "Undo import");
    await waitFor(() =>
      expect(screen.getByRole("header", { name: "Import undone" })).toBeOnTheScreen(),
    );
    expect(posts(api, "/revert")).toEqual([{}]);
    expect(screen.getByTestId("import-result")).toHaveTextContent(
      "Import undone: 1 restored, 3 removed.",
    );
    expect(screen.getByLabelText("Undone on, 13 Nov 2026")).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Undo import" })).toBeNull();
  });

  it("a failed undo says nothing changed and keeps the import saved", async () => {
    const user = userEvent.setup();
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
    await show(
      balancesRoutes({ batch: COMMITTED_BATCH, revert: () => fail("client", 400) }),
      BALANCES_ID,
      BALANCES_NOW,
    );
    await waitFor(() => expect(screen.getByTestId("import-result")).toBeOnTheScreen());
    await user.press(screen.getByRole("button", { name: "Undo import" }));
    await pressAlert(alert, "Undo import");
    await waitFor(() => expect(screen.getByTestId("import-undo-error")).toBeOnTheScreen());
    expect(screen.getByRole("header", { name: "Import saved" })).toBeOnTheScreen();
  });

  it("an undone import has no way to undo it again", async () => {
    await show(balancesRoutes({ batch: REVERTED_BATCH }), BALANCES_ID, BALANCES_NOW);
    await waitFor(() =>
      expect(screen.getByRole("header", { name: "Import undone" })).toBeOnTheScreen(),
    );
    expect(screen.queryByRole("button", { name: "Undo import" })).toBeNull();
    expect(screen.queryByTestId("import-history")).toBeNull();
  });

  it("an expired import says so, with no dry run and nothing to save", async () => {
    const { api } = await show(balancesRoutes({ batch: EXPIRED_BATCH }), BALANCES_ID, BALANCES_NOW);
    await waitFor(() => expect(screen.getByTestId("import-expired")).toBeOnTheScreen());
    expect(screen.getByText("This import has expired")).toBeOnTheScreen();
    expect(posts(api, "/preview")).toEqual([]);
    expect(screen.queryByTestId("commit-bar")).toBeNull();
  });
});

const changeRoutes = (over: RouteOptions = {}) =>
  importRoutes(CHANGES_ID, { batch: CHANGE_STAGED_BATCH, preview: CHANGE_PREVIEW, ...over });

const openChanges = async (over: RouteOptions = {}) => {
  const shown = await show(changeRoutes(over), CHANGES_ID, CHANGES_NOW);
  await waitFor(() => expect(screen.getByTestId("import-list")).toBeOnTheScreen());
  return shown;
};

const withBusiness = () =>
  changeRoutes({
    preview: BUSINESS_DETAILS_PREVIEW,
    commit: () => onTheWire(CHANGE_COMMITTED_BATCH),
  });

/** Whether the tick box with this name is ticked. */
const isTicked = (name: string): boolean =>
  Boolean(screen.getByRole("checkbox", { name }).props.accessibilityState.checked);

const openFirstLoad = async (over: RouteOptions = {}) => {
  const shown = await show(
    changeRoutes({ preview: FIRST_LOAD_PREVIEW, ...over }),
    CHANGES_ID,
    CHANGES_NOW,
  );
  await waitFor(() => expect(screen.getByTestId("import-list")).toBeOnTheScreen());
  return shown;
};

describe("ImportReview, change sets", () => {
  it("Check again says when a change shown can no longer be saved, though nothing new came", async () => {
    const user = userEvent.setup();
    let previews = 0;
    await openChanges({
      previewAnswer: () => {
        previews += 1;
        return previews === 1
          ? { ...changePreview(CHANGE_ROWS), stillArriving: true }
          : CHANGE_PREVIEW_AFTER_CONFLICT;
      },
    });
    await user.press(screen.getByRole("button", { name: "Check again" }));
    await waitFor(() =>
      expect(screen.getByTestId("import-notice")).toHaveTextContent(
        /Some of these changes can no longer be saved. They are marked below./,
      ),
    );
  });

  it("Check again says that more came, and that all of it has once it has", async () => {
    const user = userEvent.setup();
    const [first, ...rest] = CHANGE_ROWS.filter((c) => c.action === "add");
    let previews = 0;
    await openChanges({
      previewAnswer: () => {
        previews += 1;
        return previews === 1
          ? { ...changePreview(first ? [first] : []), stillArriving: true }
          : {
              ...changePreview(first ? [first, ...rest] : rest),
              version: 4,
              stillArriving: previews === 2,
            };
      },
    });
    await user.press(screen.getByRole("button", { name: "Check again" }));
    await waitFor(() =>
      expect(screen.getByTestId("import-notice")).toHaveTextContent(
        /More changes have arrived. Check them before you save./,
      ),
    );
    await user.press(screen.getByRole("button", { name: "Check again" }));
    await waitFor(() =>
      expect(screen.getByTestId("import-notice")).toHaveTextContent(
        /That is everything your assistant sent. You can save it now./,
      ),
    );
    expect(screen.queryByTestId("import-arriving")).toBeNull();
  });

  it("asks for the changes with no account map, and lists them by kind", async () => {
    const { api } = await openChanges();
    expect(posts(api, "/preview")).toEqual([{}]);
    expect(screen.getByRole("header", { name: "Review changes" })).toBeOnTheScreen();
    expect(screen.getByTestId("import-description")).toHaveTextContent(
      "7 changes prepared for your work log. Nothing is saved until you confirm.",
    );
    expect(screen.getByTestId("import-expiry")).toHaveTextContent(
      "These changes expire in 3 days.",
    );
    expect(screen.getByRole("header", { name: "Work log" })).toBeOnTheScreen();
  });

  it("starts with every ready change ticked except a possible duplicate, and says what saving does", async () => {
    await openChanges();
    expect(isTicked("Add: Website build, sprint 3")).toBe(true);
    expect(isTicked("Add: Client call")).toBe(false);
    expect(isTicked("Edit: Logo revisions")).toBe(true);
    expect(isTicked("Delete: Test entry")).toBe(true);
    // The conflict and the blocked change cannot be ticked.
    expect(
      screen.getByRole("checkbox", { name: "Edit: Copywriting" }).props.accessibilityState,
    ).toMatchObject({ checked: false, disabled: true });
    expect(
      screen.getByRole("checkbox", { name: "Delete: November retainer" }).props.accessibilityState,
    ).toMatchObject({ checked: false, disabled: true });
    // 1 add, 1 edit, 2 deletes ticked; 1 duplicate left; 2 that cannot be saved.
    expect(screen.getByTestId("commit-bar-summary")).toHaveTextContent(
      "1 to add, 1 to edit, 2 to delete, 1 skipped, 2 cannot be saved.",
    );
    expect(screen.getByRole("button", { name: "Save 4 changes" })).toBeOnTheScreen();
  });

  it("says what an edit changes from and to, and what a delete removes", async () => {
    await openChanges();
    // 3 hours becomes 4.5; £120.00 becomes £180.00.
    expect(screen.getByTestId("change-row-c3-field-hoursWorked")).toHaveTextContent(
      "Hours worked: 4.5, was 3",
    );
    expect(screen.getByTestId("change-row-c3-field-amount")).toHaveTextContent(
      "£180.00, was £120.00",
    );
    expect(screen.getByTestId("change-row-c5-field-hoursWorked")).toHaveTextContent(
      "Hours worked: 0.5",
    );
  });

  it("ticks and unticks everything at once, but never a possible duplicate", async () => {
    const user = userEvent.setup();
    await openChanges();
    const all = screen.getByRole("checkbox", { name: "Tick everything" });
    expect(all.props.accessibilityState).toMatchObject({ checked: true });
    await user.press(all);
    expect(all.props.accessibilityState).toMatchObject({ checked: false });
    expect(screen.getByRole("button", { name: "Nothing to save" })).toBeDisabled();
    await user.press(all);
    expect(isTicked("Add: Client call")).toBe(false);
    expect(screen.getByRole("button", { name: "Save 4 changes" })).toBeOnTheScreen();
  });

  describe("a first load by an assistant", () => {
    it("sums up the plain new records and lists the rest one by one", async () => {
      await openFirstLoad();
      // 90 + 240.50 + 65 + 410.
      expect(screen.getByTestId("change-group-t1-total")).toHaveTextContent("£805.50 in total");
      expect(screen.getByTestId("change-group-b1-total")).toHaveTextContent(
        "£4,200.00 to £4,650.00",
      );
      expect(screen.queryByTestId("change-row-t1")).toBeNull();
      // The repeating record, the possible duplicate and the draft invoice.
      for (const ref of ["t5", "t6", "i1"]) {
        expect(screen.getByTestId(`change-row-${ref}`)).toBeOnTheScreen();
      }
    });

    it("one tick can be taken out of a summary, which is then mixed", async () => {
      const user = userEvent.setup();
      const { api } = await openFirstLoad({ commit: () => onTheWire(CHANGE_COMMITTED_BATCH) });
      await user.press(screen.getByTestId("change-group-t1-show"));
      await user.press(screen.getByRole("checkbox", { name: "Add: Fence repair" }));
      expect(screen.getByTestId("change-group-t1-tick").props.accessibilityState).toMatchObject({
        checked: "mixed",
      });
      await user.press(screen.getByRole("checkbox", { name: "Tick all in Month-end balances" }));
      await user.press(screen.getByRole("button", { name: "Save 5 changes" }));
      await waitFor(() => expect(posts(api, "/commit")).toHaveLength(1));
      expect(posts(api, "/commit")).toEqual([{ version: 3, rows: ["t1", "t3", "t4", "t5", "i1"] }]);
    });
  });

  it("cannot be saved while the changes are still arriving", async () => {
    const user = userEvent.setup();
    let previews = 0;
    await openChanges({
      previewAnswer: () => {
        previews += 1;
        return previews === 1 ? { ...CHANGE_PREVIEW, stillArriving: true } : CHANGE_PREVIEW;
      },
    });
    expect(screen.getByRole("button", { name: "Save 4 changes" })).toBeDisabled();
    await user.press(screen.getByRole("button", { name: "Check again" }));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Save 4 changes" })).toBeEnabled(),
    );
  });

  it("with a delete ticked, Save opens the delete warning first and sends nothing", async () => {
    const user = userEvent.setup();
    const { api } = await openChanges({ commit: () => onTheWire(CHANGE_COMMITTED_BATCH) });
    await user.press(screen.getByRole("button", { name: "Save 4 changes" }));
    expect(screen.getByRole("header", { name: "Delete 2 work log entries?" })).toBeOnTheScreen();
    expect(posts(api, "/commit")).toEqual([]);
    // Cancel leaves the review as it was.
    await user.press(screen.getByTestId("delete-changes-sheet-cancel"));
    expect(screen.queryByRole("header", { name: "Delete 2 work log entries?" })).toBeNull();
    expect(posts(api, "/commit")).toEqual([]);
  });

  it("confirming the delete warning commits the ticked changes with confirmDeletes only", async () => {
    const user = userEvent.setup();
    const { api } = await openChanges({ commit: () => onTheWire(CHANGE_COMMITTED_BATCH) });
    await user.press(screen.getByRole("button", { name: "Save 4 changes" }));
    await user.press(screen.getByRole("button", { name: "Delete and save" }));
    await waitFor(() =>
      expect(screen.getByRole("header", { name: "Changes saved" })).toBeOnTheScreen(),
    );
    expect(posts(api, "/commit")).toEqual([
      { version: 3, rows: ["c1", "c3", "c5", "c6"], confirmDeletes: true },
    ]);
    expect(screen.getByTestId("import-result")).toHaveTextContent("4 changes saved, 1 skipped.");
  });

  it("with no delete ticked, Save commits at once with no confirmation keys", async () => {
    const user = userEvent.setup();
    const { api } = await openChanges({ commit: () => onTheWire(CHANGE_COMMITTED_BATCH) });
    await user.press(screen.getByRole("checkbox", { name: "Delete: Test entry" }));
    await user.press(screen.getByRole("checkbox", { name: "Delete: Duplicate of client call" }));
    await user.press(screen.getByRole("button", { name: "Save 2 changes" }));
    await waitFor(() =>
      expect(screen.getByRole("header", { name: "Changes saved" })).toBeOnTheScreen(),
    );
    expect(posts(api, "/commit")).toEqual([{ version: 3, rows: ["c1", "c3"] }]);
  });

  it("a delete warning that fails stays open and says so, and the review is unchanged", async () => {
    const user = userEvent.setup();
    await openChanges({ commit: () => fail("client", 400) });
    await user.press(screen.getByRole("button", { name: "Save 4 changes" }));
    await user.press(screen.getByRole("button", { name: "Delete and save" }));
    await waitFor(() => expect(screen.getByTestId("delete-changes-sheet-error")).toBeOnTheScreen());
    expect(screen.getByRole("header", { name: "Delete 2 work log entries?" })).toBeOnTheScreen();
  });

  describe("the business details warning", () => {
    it("starts unticked, and ticking it brings the business details warning before the save", async () => {
      const user = userEvent.setup();
      const { api } = await show(withBusiness(), CHANGES_ID, CHANGES_NOW);
      await waitFor(() => expect(screen.getByTestId("import-list")).toBeOnTheScreen());
      const box = screen.getByRole("checkbox", { name: "Edit: Invoicing settings" });
      expect(box.props.accessibilityState).toMatchObject({ checked: false });
      await user.press(box);
      await user.press(screen.getByRole("button", { name: "Save 5 changes" }));
      expect(
        screen.getByRole("header", { name: "Change your business details?" }),
      ).toBeOnTheScreen();
      expect(posts(api, "/commit")).toEqual([]);
      await user.press(screen.getByTestId("business-details-sheet-cancel"));
      expect(posts(api, "/commit")).toEqual([]);
    });

    it("with only business details ticked, its confirm alone sends confirmBusinessDetails", async () => {
      const user = userEvent.setup();
      const { api } = await show(withBusiness(), CHANGES_ID, CHANGES_NOW);
      await waitFor(() => expect(screen.getByTestId("import-list")).toBeOnTheScreen());
      await user.press(screen.getByRole("checkbox", { name: "Edit: Invoicing settings" }));
      await user.press(screen.getByRole("checkbox", { name: "Delete: Test entry" }));
      await user.press(screen.getByRole("checkbox", { name: "Delete: Duplicate of client call" }));
      await user.press(screen.getByRole("button", { name: "Save 3 changes" }));
      await user.press(screen.getByRole("button", { name: "Change and save" }));
      await waitFor(() =>
        expect(screen.getByRole("header", { name: "Changes saved" })).toBeOnTheScreen(),
      );
      expect(posts(api, "/commit")).toEqual([
        { version: 3, rows: ["c1", "c3", "s1"], confirmBusinessDetails: true },
      ]);
    });

    it("with deletes ticked too, the business warning is followed by the delete warning, and both confirmations are sent", async () => {
      const user = userEvent.setup();
      const { api } = await show(withBusiness(), CHANGES_ID, CHANGES_NOW);
      await waitFor(() => expect(screen.getByTestId("import-list")).toBeOnTheScreen());
      await user.press(screen.getByRole("checkbox", { name: "Edit: Invoicing settings" }));
      await user.press(screen.getByRole("button", { name: "Save 5 changes" }));
      await user.press(screen.getByRole("button", { name: "Change and save" }));
      // Nothing is sent by the first confirm, and the delete warning waits for the first to close.
      expect(posts(api, "/commit")).toEqual([]);
      expect(screen.queryByRole("header", { name: "Delete 2 work log entries?" })).toBeNull();
      await finishClosing("business-details-sheet");
      await waitFor(() =>
        expect(
          screen.getByRole("header", { name: "Delete 2 work log entries?" }),
        ).toBeOnTheScreen(),
      );
      await user.press(screen.getByRole("button", { name: "Delete and save" }));
      await waitFor(() =>
        expect(screen.getByRole("header", { name: "Changes saved" })).toBeOnTheScreen(),
      );
      expect(posts(api, "/commit")).toEqual([
        {
          version: 3,
          rows: ["c1", "c3", "c5", "c6", "s1"],
          confirmDeletes: true,
          confirmBusinessDetails: true,
        },
      ]);
    });

    it("cancelling the delete warning after the business one sends nothing, and starts over on the next save", async () => {
      const user = userEvent.setup();
      const { api } = await show(withBusiness(), CHANGES_ID, CHANGES_NOW);
      await waitFor(() => expect(screen.getByTestId("import-list")).toBeOnTheScreen());
      await user.press(screen.getByRole("checkbox", { name: "Edit: Invoicing settings" }));
      await user.press(screen.getByRole("button", { name: "Save 5 changes" }));
      await user.press(screen.getByRole("button", { name: "Change and save" }));
      await finishClosing("business-details-sheet");
      await waitFor(() =>
        expect(
          screen.getByRole("header", { name: "Delete 2 work log entries?" }),
        ).toBeOnTheScreen(),
      );
      await user.press(screen.getByTestId("delete-changes-sheet-cancel"));
      expect(posts(api, "/commit")).toEqual([]);
      await user.press(screen.getByRole("button", { name: "Save 5 changes" }));
      expect(
        screen.getByRole("header", { name: "Change your business details?" }),
      ).toBeOnTheScreen();
    });
  });

  it("asks about the invoices to issue or mark as paid, then the deletes, and sends both flags", async () => {
    const user = userEvent.setup();
    const { api } = await show(
      changeRoutes({
        preview: INVOICE_STATUS_PREVIEW,
        commit: () => onTheWire(CHANGE_COMMITTED_BATCH),
      }),
      CHANGES_ID,
      CHANGES_NOW,
    );
    await waitFor(() => expect(screen.getByTestId("import-list")).toBeOnTheScreen());
    const box = screen.getByRole("checkbox", { name: "Edit: INV-0006: Slipway Ltd" });
    expect(box.props.accessibilityState).toMatchObject({ checked: false });
    await user.press(box);
    await user.press(screen.getByRole("button", { name: "Save 5 changes" }));
    expect(
      screen.getByRole("header", { name: "Issue 1 invoice and mark it as paid?" }),
    ).toBeOnTheScreen();
    await user.press(screen.getByRole("button", { name: "Confirm and save" }));
    expect(posts(api, "/commit")).toEqual([]);
    await finishClosing("invoice-status-sheet");
    await waitFor(() =>
      expect(screen.getByRole("header", { name: "Delete 2 work log entries?" })).toBeOnTheScreen(),
    );
    await user.press(screen.getByRole("button", { name: "Delete and save" }));
    await waitFor(() =>
      expect(screen.getByRole("header", { name: "Changes saved" })).toBeOnTheScreen(),
    );
    expect(posts(api, "/commit")).toEqual([
      {
        version: 3,
        rows: ["c1", "c3", "c5", "c6", "p3"],
        confirmInvoiceStatus: true,
        confirmDeletes: true,
      },
    ]);
  });

  it("says on the page, where rows can be unticked, that the free plan's limit refused the save", async () => {
    const user = userEvent.setup();
    await openChanges({
      preview: changePreview([...INVOICE_STATUS_ROWS]),
      commit: () => fail("client", 403, "plan_limit_reached"),
    });
    await user.press(screen.getByRole("checkbox", { name: "Edit: INV-0006: Slipway Ltd" }));
    await user.press(screen.getByRole("button", { name: "Save 1 change" }));
    await user.press(screen.getByRole("button", { name: "Confirm and save" }));
    await waitFor(() =>
      expect(screen.getByTestId("import-error")).toHaveTextContent(
        /would pass the free plan's limit for this month/,
      ),
    );
    expect(isTicked("Edit: INV-0006: Slipway Ltd")).toBe(true);
  });

  it("says that keeping an order of goals needs Flump Plus when the save is refused for it", async () => {
    const user = userEvent.setup();
    await openChanges({
      preview: changePreview([...INVOICE_STATUS_ROWS]),
      commit: () => fail("client", 403, "plus_required"),
    });
    await user.press(screen.getByRole("checkbox", { name: "Edit: INV-0006: Slipway Ltd" }));
    await user.press(screen.getByRole("button", { name: "Save 1 change" }));
    await user.press(screen.getByRole("button", { name: "Confirm and save" }));
    await waitFor(() =>
      expect(screen.getByTestId("import-error")).toHaveTextContent(
        /order of your goals is part of/,
      ),
    );
  });

  it("warns about Self Assessment records saved with an invoice, and not while that area is off", async () => {
    const user = userEvent.setup();
    const openWarning = async (features: Array<string>) => {
      const shown = await show(
        {
          ...changeRoutes({ preview: changePreview([TAX_RECORD_ROW, ...INVOICE_STATUS_ROWS]) }),
          "GET /features": () => ({ features }),
        },
        CHANGES_ID,
        CHANGES_NOW,
      );
      await user.press(
        await screen.findByRole("checkbox", { name: "Edit: INV-0005: Quayside Ltd" }),
      );
      return shown;
    };
    await openWarning(["selfAssessment", "invoicing"]);
    await user.press(screen.getByRole("button", { name: "Save 2 changes" }));
    expect(screen.getByText(/Check that none of them is for these invoices/)).toBeOnTheScreen();
    await screen.unmount();
    await openWarning(["invoicing"]);
    await user.press(screen.getByRole("checkbox", { name: "Add: Design work" }));
    await user.press(screen.getByRole("button", { name: "Save 1 change" }));
    expect(screen.getByRole("header", { name: "Mark 1 invoice as paid?" })).toBeOnTheScreen();
    await waitFor(() => expect(screen.queryByText(/add it to Self Assessment/)).toBeNull());
  });

  it("names the invoices an undo puts back to draft", async () => {
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
    const user = userEvent.setup();
    await show(
      changeRoutes({ batch: { ...CHANGE_COMMITTED_BATCH, backToDraft: ["INV-0006", "INV-0007"] } }),
      CHANGES_ID,
      CHANGES_NOW,
    );
    await user.press(await screen.findByTestId("import-undo"));
    expect(alert.mock.lastCall?.[1]).toContain(
      "2 invoices will go back to draft. If you have sent any of them to a client, keep them issued instead.\n\nINV-0006, INV-0007",
    );
  });

  it("a commit refused because records changed writes nothing: it checks again and marks what changed", async () => {
    const user = userEvent.setup();
    let previews = 0;
    const { api } = await openChanges({
      commit: () => fail("client", 409, "import_conflict"),
      previewAnswer: () => {
        previews += 1;
        return previews === 1 ? CHANGE_PREVIEW : CHANGE_PREVIEW_AFTER_CONFLICT;
      },
    });
    await user.press(screen.getByRole("button", { name: "Save 4 changes" }));
    await user.press(screen.getByRole("button", { name: "Delete and save" }));
    await waitFor(() => expect(screen.getByTestId("import-notice")).toBeOnTheScreen());
    // The edit c3 and the delete c5 changed: 2 entries.
    expect(
      screen.getByText(
        "Nothing was saved. 2 entries have changed since you opened this page and cannot be saved now. The rest are ready to save again.",
      ),
    ).toBeOnTheScreen();
    expect(screen.getByTestId("change-row-c3-changed")).toBeOnTheScreen();
    expect(screen.getByTestId("change-row-c5-changed")).toBeOnTheScreen();
    expect(screen.queryByTestId("change-row-c1-changed")).toBeNull();
    // The warning is closed, and what is still ready keeps its tick: c1 and c6.
    expect(screen.queryByRole("header", { name: "Delete 2 work log entries?" })).toBeNull();
    expect(screen.getByTestId("commit-bar-summary")).toHaveTextContent(
      "1 to add, 1 to delete, 1 skipped, 4 cannot be saved.",
    );
    expect(posts(api, "/preview")).toHaveLength(2);
    expect(screen.queryByTestId("import-error")).toBeNull();
  });

  it("shows the changes that arrived after opening, keeps the person's ticks and saves nothing", async () => {
    const user = userEvent.setup();
    let previews = 0;
    const arrived = CHANGE_ROWS.filter((c) => c.ref === "c1").map((c) => ({
      ...c,
      ref: "late",
      title: "Late entry",
    }));
    const { api } = await openChanges({
      commit: () => fail("client", 409, "import_changed"),
      previewAnswer: () => {
        previews += 1;
        return previews === 1
          ? CHANGE_PREVIEW
          : { ...changePreview([...CHANGE_ROWS, ...arrived]), version: 4 };
      },
    });
    await user.press(screen.getByRole("checkbox", { name: "Delete: Test entry" }));
    await user.press(screen.getByRole("button", { name: "Save 3 changes" }));
    await user.press(screen.getByRole("button", { name: "Delete and save" }));
    await waitFor(() => expect(screen.getByTestId("import-notice")).toBeOnTheScreen());
    expect(
      screen.getByText(
        "More changes arrived after you opened this page, so nothing was saved. Check them, then save again.",
      ),
    ).toBeOnTheScreen();
    // c1, c3, one delete left ticked, and the late add.
    expect(screen.getByTestId("commit-bar-summary")).toHaveTextContent(
      "2 to add, 1 to edit, 1 to delete, 2 skipped, 2 cannot be saved.",
    );
    await user.press(screen.getByRole("button", { name: "Save 4 changes" }));
    await user.press(screen.getByRole("button", { name: "Delete and save" }));
    await waitFor(() => expect(posts(api, "/commit")).toHaveLength(2));
    expect(posts(api, "/commit")).toEqual([
      expect.objectContaining({ version: 3 }),
      expect.objectContaining({ version: 4 }),
    ]);
  });

  it("a refused commit whose check also fails says the changes could not be checked", async () => {
    const user = userEvent.setup();
    let previews = 0;
    await openChanges({
      commit: () => fail("client", 409, "import_conflict"),
      previewAnswer: () => {
        previews += 1;
        return previews === 1 ? CHANGE_PREVIEW : fail("client", 400);
      },
    });
    await user.press(screen.getByRole("checkbox", { name: "Delete: Test entry" }));
    await user.press(screen.getByRole("checkbox", { name: "Delete: Duplicate of client call" }));
    await user.press(screen.getByRole("button", { name: "Save 2 changes" }));
    await waitFor(() => expect(screen.getByTestId("import-error")).toBeOnTheScreen());
    expect(
      screen.getByText(
        "The changes could not be checked again. Nothing was saved. Reload the page to see them.",
      ),
    ).toBeOnTheScreen();
  });

  it("a saved change set says until when it can be undone, and undoing it sends an empty body", async () => {
    const user = userEvent.setup();
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
    const { api } = await show(
      changeRoutes({
        batch: CHANGE_COMMITTED_BATCH,
        revert: () => onTheWire(CHANGE_REVERTED_BATCH),
      }),
      CHANGES_ID,
      CHANGES_NOW,
    );
    await waitFor(() => expect(screen.getByTestId("import-result")).toBeOnTheScreen());
    expect(screen.getByTestId("import-result")).toHaveTextContent("4 changes saved, 1 skipped.");
    // Committed on 10 Dec 2026: 30 days later is 9 Jan 2027.
    expect(screen.getByLabelText("Undo until, 9 Jan 2027")).toBeOnTheScreen();
    expect(posts(api, "/preview")).toEqual([]);
    await user.press(screen.getByRole("button", { name: "Undo changes" }));
    expect((alert.mock.calls[0] ?? [])[0]).toBe("Undo these changes?");
    await pressAlert(alert, "Undo changes");
    await waitFor(() =>
      expect(screen.getByRole("header", { name: "Changes undone" })).toBeOnTheScreen(),
    );
    expect(posts(api, "/revert")).toEqual([{}]);
    expect(screen.getByTestId("import-result")).toHaveTextContent(
      "Changes undone: 3 restored, 1 deleted.",
    );
    expect(screen.queryByRole("button", { name: "Undo changes" })).toBeNull();
  });

  it("after 30 days there is no undo, only the line that says how long it lasts", async () => {
    await show(
      changeRoutes({ batch: CHANGE_COMMITTED_BATCH }),
      CHANGES_ID,
      new Date("2027-01-10T00:00:00.000Z"),
    );
    await waitFor(() => expect(screen.getByTestId("import-undo-expired")).toBeOnTheScreen());
    expect(
      screen.getByText("Changes can be undone for 30 days after they are saved."),
    ).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Undo changes" })).toBeNull();
  });

  it("the last day of the window still offers undo", async () => {
    await show(
      changeRoutes({ batch: CHANGE_COMMITTED_BATCH }),
      CHANGES_ID,
      new Date("2027-01-09T10:04:59.000Z"),
    );
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Undo changes" })).toBeOnTheScreen(),
    );
  });

  it("expired changes say so and offer nothing to save", async () => {
    await show(changeRoutes({ batch: CHANGE_EXPIRED_BATCH }), CHANGES_ID, CHANGES_NOW);
    await waitFor(() => expect(screen.getByTestId("import-expired")).toBeOnTheScreen());
    expect(screen.getByText("These changes have expired")).toBeOnTheScreen();
    expect(screen.queryByTestId("commit-bar")).toBeNull();
  });

  it("a long list of changes is drawn a screenful at a time", async () => {
    const many = {
      ...CHANGE_PREVIEW,
      changes: Array.from({ length: 150 }, (_, i) => ({
        ref: `m${i}`,
        kind: "work_log",
        action: "add" as const,
        status: "ready" as const,
        possibleDuplicate: false,
        title: `Entry ${i}`,
        fields: [],
      })),
    };
    await show(changeRoutes({ preview: many }), CHANGES_ID, CHANGES_NOW);
    await waitFor(() => expect(screen.getByTestId("import-list")).toBeOnTheScreen());
    expect(screen.queryByRole("checkbox", { name: "Add: Entry 149" })).toBeNull();
    expect(screen.getByRole("button", { name: "Save 150 changes" })).toBeOnTheScreen();
  });
});

const JOINED_ID = JOINED_BATCH.batchId;

const openJoined = async (over: RouteOptions = {}) => {
  const shown = await show(
    importRoutes(JOINED_ID, {
      batch: JOINED_BATCH,
      previewAnswer: (body) => joinedPreviewFor(JOINED_PREVIEW, PreviewImportRequest.parse(body)),
      ...over,
    }),
    JOINED_ID,
    BALANCES_NOW,
  );
  await waitFor(() => expect(screen.getByTestId("import-list")).toBeOnTheScreen());
  return shown;
};
const next = (user: ReturnType<typeof userEvent.setup>) =>
  user.press(screen.getByRole("button", { name: "Next" }));
/** Save takes no press for half a second after Next, so a double press cannot save. */
const settle = () => {
  const later = Date.now() + 550;
  jest.spyOn(Date, "now").mockReturnValue(later);
};

describe("ImportReview, accounts and other records together", () => {
  it("asks about set-up answers first, with one of each picked", async () => {
    await openJoined();
    expect(
      screen.getByRole("header", { name: "You already have some of these" }),
    ).toBeOnTheScreen();
    expect(screen.getByTestId("import-net-worth")).toHaveTextContent(
      "Net worth now£3,800After saving£9,530",
    );
    const cash = within(screen.getByTestId("import-match-cash"));
    expect(cash.getByRole("radio", { name: "Use my file" }).props.accessibilityState).toMatchObject(
      { checked: true },
    );
    expect(screen.getByTestId("commit-bar-summary")).toHaveTextContent(
      "Next: check 4 new accounts, 5 monthly balances and 5 changes.",
    );
    expect(screen.queryByRole("button", { name: /^Save/ })).toBeNull();
  });

  it("saves everything together, with the choices that were shown", async () => {
    const user = userEvent.setup();
    const { api } = await openJoined();
    await user.press(
      within(screen.getByTestId("import-match-debts")).getByRole("radio", { name: "Keep both" }),
    );
    await waitFor(() =>
      expect(posts(api, "/preview").at(-1)).toMatchObject({
        matches: { cash: "file", debts: "both", housing: "saved", living: "file" },
      }),
    );
    await waitFor(() => expect(screen.getByRole("button", { name: "Next" })).toBeEnabled());
    const clock = jest.spyOn(Date, "now").mockReturnValue(Date.now());
    await next(user);
    expect(screen.getByRole("header", { name: "Review import" })).toBeOnTheScreen();
    const save = "Save 4 new accounts, 5 monthly balances and 5 changes";
    await user.press(screen.getByRole("button", { name: save }));
    expect(posts(api, "/commit")).toEqual([]);
    clock.mockRestore();
    settle();
    await user.press(
      screen.getByRole("button", {
        name: "Save 4 new accounts, 5 monthly balances and 5 changes",
      }),
    );
    expect(posts(api, "/commit")).toEqual([]);
    const list = within(screen.getByTestId("delete-changes-sheet-list"));
    expect(list.getByText("Cash and emergency savings")).toBeOnTheScreen();
    expect(list.getByText("General living and outgoings")).toBeOnTheScreen();
    await user.press(screen.getByRole("button", { name: "Delete and save" }));
    await waitFor(() =>
      expect(posts(api, "/commit")).toEqual([
        {
          version: 4,
          parts: ["accounts", "changes"],
          matches: [
            { id: "cash", choice: "file", version: "v-cash" },
            { id: "debts", choice: "both", version: "v-debts" },
            { id: "housing", choice: "saved", version: "v-housing" },
            { id: "living", choice: "file", version: "v-living" },
          ],
          accountMap: { current: null, easy: null, "cash-isa": null, card: null },
          overwriteManual: [],
          rows: ["food", "energy", "car", "phone", "goal"],
          confirmDeletes: true,
        },
      ]),
    );
  });

  it("says when only part of what replaces a set-up answer is saved, and drops the net worth", async () => {
    const user = userEvent.setup();
    await openJoined();
    expect(screen.getByTestId("import-net-worth")).toBeOnTheScreen();
    await next(user);
    expect(screen.queryByTestId("import-partly")).toBeNull();
    await user.press(screen.getByTestId("import-tick-account-cash-isa"));
    expect(screen.getByTestId("import-partly")).toHaveTextContent(
      /^You left out some of what takes the place of Cash and emergency savings\./,
    );
    await user.press(screen.getByTestId("import-back-step"));
    expect(screen.queryByTestId("import-net-worth")).toBeNull();
  });

  it("asks before saving when a set-up answer comes up only once more has arrived", async () => {
    const user = userEvent.setup();
    let isFirst = true;
    await openJoined({
      previewAnswer: (body) => {
        const shown = joinedPreviewFor(JOINED_PREVIEW, PreviewImportRequest.parse(body));
        const early = { ...shown, stillArriving: true, matches: [], netWorth: null };
        const answer = isFirst ? early : shown;
        isFirst = false;
        return answer;
      },
    });
    expect(screen.getByRole("header", { name: "Review import" })).toBeOnTheScreen();
    await user.press(screen.getByRole("button", { name: "Check again" }));
    await waitFor(() =>
      expect(
        screen.getByRole("header", { name: "You already have some of these" }),
      ).toBeOnTheScreen(),
    );
    expect(screen.queryByRole("button", { name: /^Save/ })).toBeNull();
    await waitFor(() => expect(screen.getByRole("button", { name: "Next" })).toBeEnabled());
  });

  it("offers another try when a choice could not be checked", async () => {
    const user = userEvent.setup();
    let calls = 0;
    await openJoined({
      previewAnswer: (body) => {
        calls += 1;
        return calls === 3
          ? fail("client", 400)
          : joinedPreviewFor(JOINED_PREVIEW, PreviewImportRequest.parse(body));
      },
    });
    await user.press(
      within(screen.getByTestId("import-match-cash")).getByRole("radio", { name: "Keep both" }),
    );
    await waitFor(() =>
      expect(screen.getByTestId("import-error")).toHaveTextContent(
        /Your choices could not be checked/,
      ),
    );
    await user.press(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Next" })).toBeEnabled());
  });

  it("goes back to the answers from the check", async () => {
    const user = userEvent.setup();
    await openJoined();
    await next(user);
    expect(screen.queryByTestId("import-match-cash")).toBeNull();
    await user.press(screen.getByTestId("import-back-step"));
    expect(screen.getByTestId("import-match-cash")).toBeOnTheScreen();
  });

  it("returns to the answers when the figures in Flump changed since", async () => {
    const user = userEvent.setup();
    await openJoined({ commit: () => fail("client", 409, "import_changed") });
    await next(user);
    settle();
    await user.press(screen.getByRole("button", { name: /^Save 4 new accounts/ }));
    await user.press(screen.getByRole("button", { name: "Delete and save" }));
    await waitFor(() =>
      expect(screen.getByTestId("import-notice")).toHaveTextContent(
        /^Your figures in Flump changed after you opened this import, so nothing was saved\./,
      ),
    );
    expect(screen.getByTestId("import-match-cash")).toBeOnTheScreen();
  });

  it("a saved one says what it held and that undoing takes everything back", async () => {
    const user = userEvent.setup();
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
    await show(importRoutes(JOINED_ID, { batch: JOINED_COMMITTED_BATCH }), JOINED_ID, BALANCES_NOW);
    await waitFor(() => expect(screen.getByTestId("import-undo")).toBeOnTheScreen());
    expect(
      screen.getByText("4 new accounts created, 5 new balances saved, 5 changes saved, 1 skipped."),
    ).toBeOnTheScreen();
    await user.press(screen.getByTestId("import-undo"));
    expect(alert.mock.calls.at(-1)?.[1]).toBe(SAVED_IMPORT.undoAll);
  });
});

describe("ImportReview, around the import", () => {
  it("an id that is not a UUID is not found, and nothing is sent", async () => {
    const user = userEvent.setup();
    const { api, props } = await show({}, "not-an-import", BALANCES_NOW);
    expect(screen.getByText("This import was not found")).toBeOnTheScreen();
    await user.press(screen.getByRole("button", { name: "Back to imports" }));
    expect(props.onOpenList).toHaveBeenCalledTimes(1);
    expect(api.calls).toEqual([]);
  });

  it("an import the server does not have is not found", async () => {
    await show(
      { [`GET /imports/${BALANCES_ID}`]: () => fail("not-found", 404) },
      BALANCES_ID,
      BALANCES_NOW,
    );
    await waitFor(() => expect(screen.getByText("This import was not found")).toBeOnTheScreen());
  });

  it("a failed read is a failure with Try again, never an empty review", async () => {
    const user = userEvent.setup();
    let down = true;
    await show(
      {
        ...importRoutes(BALANCES_ID, { batch: COMMITTED_BATCH }),
        [`GET /imports/${BALANCES_ID}`]: () =>
          down ? fail("client", 400) : onTheWire(COMMITTED_BATCH),
      },
      BALANCES_ID,
      BALANCES_NOW,
    );
    await waitFor(() => expect(screen.getByTestId("import-load-error")).toBeOnTheScreen());
    down = false;
    await user.press(screen.getByTestId("import-retry"));
    await waitFor(() => expect(screen.getByTestId("import-result")).toBeOnTheScreen());
  });

  it("offline it shows the Offline state and sends nothing", async () => {
    const { api } = await show(
      importRoutes(BALANCES_ID, { batch: STAGED_BATCH, preview: PREVIEW }),
      BALANCES_ID,
      BALANCES_NOW,
      { offline: true },
    );
    expect(screen.getByText("We could not reach Flump")).toBeOnTheScreen();
    expect(api.calls).toEqual([]);
  });

  it("opens a change set whose batch an older backend sent without a mode as a balances import", async () => {
    const { mode: _mode, ...older } = STAGED_BATCH;
    await show(
      importRoutes(BALANCES_ID, { batch: older, preview: PREVIEW }),
      BALANCES_ID,
      BALANCES_NOW,
    );
    await waitFor(() => expect(screen.getByTestId("import-list")).toBeOnTheScreen());
    expect(screen.getByRole("header", { name: "Review import" })).toBeOnTheScreen();
  });
});
