import { AI_SET_UP, AI_SET_UP_MESSAGE, aiSetUpMessage } from "@flump/copy/aiSetUp";
import { EXISTING_ACCOUNTS, PREVIEW, STAGED_BATCH } from "@flump/finance-engine/imports-fixtures";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createRoutesStub, redirect, useLoaderData, useLocation } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import type { BillingOutcome } from "~/features/plus/billing";
import { RolloutFeaturesContext } from "~/hooks/useRolloutFeatures";
import { RefusedRootDataContext } from "~/hooks/useRootData";
import { BackendError } from "~/services/backend-error";
import { recentLoginRequired } from "~/testUtils/recentLoginRequired";
import { AI_SET_UP_VISIT_KEY } from "~/utils/userStorage";
import { forgetAiSetUpVisit, updateAiSetUpVisit } from "../../aiSetUpVisit";
import type { AiSetUpFacts, AiSetUpProgress } from "../../loadAiSetUp.server";
import {
  AI_SET_UP_OPEN,
  ARRIVING,
  CLAUDE,
  CONNECTED,
  FRESH,
  SAVED,
  SAVED_IMPORT,
  TO_CHECK,
} from "../../testing";
import { AiSetUpFlow } from "./AiSetUpFlow";

vi.mock("react-router", async () => await vi.importActual("react-router"));

const { updateProfile, approve, disconnect, start, saveAccess, apiFetch, finished, billing } =
  vi.hoisted(() => ({
    billing: { outcome: null as BillingOutcome | null },
    updateProfile: vi.fn(),
    approve: vi.fn(),
    disconnect: vi.fn(),
    start: vi.fn(),
    saveAccess: vi.fn(),
    apiFetch: vi.fn<(path: string) => Promise<object | undefined>>(),
    finished: vi.fn(),
  }));
vi.mock("~/hooks/useUserProfile", () => ({
  useUserProfile: () => ({
    updateProfile,
    profile: {
      userId: "user_1",
      introsSeen: ["tour"],
      country: "GB",
      onboardingCompleted: false,
    },
  }),
}));
vi.mock("~/features/ai-connections/useMcpConnections", () => ({
  useMcpConnections: () => ({ approve, disconnect }),
}));
vi.mock("~/features/ai-connections/useAiDataAccess", () => ({
  DATA_ACCESS_CONFLICT: "conflict",
  useAiDataAccess: () => ({
    access: { showPersonalDetails: true },
    status: "ready",
    reload: vi.fn(),
    save: saveAccess,
  }),
}));
vi.mock("~/features/plus/useBillingSession", () => ({
  useBillingSession: () => ({ start, pending: false, outcome: billing.outcome }),
}));
vi.mock("~/services/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("~/services/api-client")>()),
  apiFetch: (...args: Parameters<typeof apiFetch>) => apiFetch(...args),
}));
vi.mock("../../useAiSetUpFinish", () => ({
  useAiSetUpFinish: () => ({ finish: finished, isSaving: false, error: null }),
}));

const ME = "user_1";

const PLAIN: AiSetUpProgress = {
  ...TO_CHECK,
  review: {
    batch: STAGED_BATCH,
    existingAccounts: EXISTING_ACCOUNTS,
    initialPreview: { ...PREVIEW, rows: PREVIEW.rows.filter((row) => !row.needsTick) },
    nextId: null,
  },
};

const rootData = {
  user: null,
  userProfile: null,
  features: null,
  isMobileClient: false,
  marketingUrl: "",
};

const server: { progress: AiSetUpProgress | null; facts: AiSetUpFacts } = {
  progress: FRESH,
  facts: { setUpDone: false, leftOut: ["salary", "region", "age"] },
};

const Page = () => {
  const loaderData = useLoaderData<typeof server>();
  const { search } = useLocation();
  return (
    <RolloutFeaturesContext.Provider value={AI_SET_UP_OPEN}>
      <AiSetUpFlow
        address="https://api.example.test/mcp"
        asked={new URLSearchParams(search).get("step")}
        facts={loaderData.facts}
        progress={loaderData.progress}
      />
    </RolloutFeaturesContext.Provider>
  );
};

const TwoWays = () => <p>Two ways</p>;
const Questions = () => <p>The questions</p>;
const Home = () => <p>Home</p>;
const SignedOut = () => <p>Signed out</p>;

const open = async (progress: AiSetUpProgress | null, setUpDone = false, step = "") => {
  server.progress = progress;
  server.facts = { ...server.facts, setUpDone };
  const Stub = createRoutesStub([
    { path: "/app/start/ai", loader: () => ({ ...server }), Component: Page },
    { path: "/app/start", Component: TwoWays },
    { path: "/app/onboarding", Component: Questions },
    { path: "/", Component: Home },
    { path: "/logout", action: () => redirect("/signed-out") },
    { path: "/signed-out", Component: SignedOut },
  ]);
  await act(
    async () =>
      void render(
        <RefusedRootDataContext.Provider value={rootData}>
          <Stub initialEntries={[`/app/start/ai${step && `?step=${step}`}`]} />
        </RefusedRootDataContext.Provider>,
      ),
  );
};
const title = (name: string) => screen.findByRole("heading", { level: 1, name });
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const comeBack = () => act(async () => void fireEvent.focus(window));

const save = async () => {
  fireEvent.click(await screen.findByTestId("import-commit"));
};

const asked = (name: string) =>
  within(screen.getByRole("dialog")).queryByText(AI_SET_UP.approve.title(name));
const commitAnswers = (answer: (path: string) => Promise<object>) =>
  apiFetch.mockImplementation((path) =>
    path.endsWith("/commit")
      ? answer(path)
      : Promise.resolve(PLAIN.review?.initialPreview ?? undefined),
  );
const landUnheard = (status: number) =>
  commitAnswers(async (path) => {
    server.progress = SAVED;
    server.facts = { ...server.facts, setUpDone: true };
    throw new BackendError("client", path, status);
  });
const kept = () => window.sessionStorage.getItem(AI_SET_UP_VISIT_KEY);
const check = () =>
  screen.getByRole<HTMLButtonElement>("button", { name: AI_SET_UP.arriving.check });

describe("<AiSetUpFlow />", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    billing.outcome = null;
    rootData.isMobileClient = false;
    forgetAiSetUpVisit();
    updateProfile.mockResolvedValue(undefined);
    approve.mockResolvedValue(undefined);
    disconnect.mockResolvedValue(undefined);
    saveAccess.mockResolvedValue(undefined);
    vi.spyOn(document, "hasFocus").mockReturnValue(true);
    vi.spyOn(window, "scrollTo").mockReturnValue(undefined);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("asks for the app first, picks none, and never offers one that is not available", async () => {
    await open(FRESH);
    await title(AI_SET_UP.app.title);
    expect(screen.queryByRole("radio", { checked: true })).toBeNull();
    expect(screen.getByRole<HTMLInputElement>("radio", { name: /Gemini/ }).disabled).toBe(true);
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Next" }).disabled).toBe(true);
    expect(screen.getByText(AI_SET_UP.app.pickOne)).toBeDefined();
    fireEvent.click(screen.getByRole("radio", { name: /^Claude/ }));
    press("Next");
    await title(AI_SET_UP.before.title);
    expect(screen.getByText("Your file goes to Anthropic, who make Claude.")).toBeDefined();
  });

  it("sends them to pay with the plan they ticked, and has them agreed when they come back", async () => {
    updateAiSetUpVisit(ME, { app: "claude" });
    await open(FRESH, false, "before");
    await title(AI_SET_UP.before.title);
    fireEvent.click(screen.getByRole("radio", { name: /Monthly/ }));
    fireEvent.click(screen.getByRole("checkbox"));
    press(AI_SET_UP.before.buy);
    expect(start).toHaveBeenCalledWith("checkout", "monthly");
    server.progress = { ...FRESH, plus: true };
    await comeBack();
    await screen.findByText(AI_SET_UP.before.hasPlus);
    press("Next");
    await title(AI_SET_UP.data.title);
  });

  it("with Plus already, goes on with nothing to pay", async () => {
    updateAiSetUpVisit(ME, { app: "claude" });
    await open({ ...FRESH, plus: true }, false, "before");
    await title(AI_SET_UP.before.title);
    expect(screen.getByText(AI_SET_UP.before.hasPlus)).toBeDefined();
    press("Next");
    await title(AI_SET_UP.data.title);
  });

  it("saves only the parts ticked, keeping the personal details choice", async () => {
    updateAiSetUpVisit(ME, { app: "claude", agreed: true });
    await open({ ...FRESH, plus: true });
    await title(AI_SET_UP.data.title);
    expect(screen.queryByRole("checkbox", { checked: true })).toBeNull();
    expect(screen.getByText(AI_SET_UP.data.pickOne)).toBeDefined();
    fireEvent.click(screen.getByTestId("ai-set-up-data-accounts"));
    saveAccess.mockImplementation(async () => {
      server.progress = { ...FRESH, plus: true, dataSets: ["accounts"] };
    });
    press("Next");
    await title(AI_SET_UP.connect.title("Claude"));
    expect(saveAccess).toHaveBeenCalledWith({
      dataSets: ["accounts"],
      showPersonalDetails: true,
    });
  });

  it("keeps the visit over signing in again, so set-up carries on where it was", async () => {
    updateAiSetUpVisit(ME, { app: "claude", agreed: true });
    await open({ ...CONNECTED, apps: [{ ...CLAUDE, status: "pending" }] });
    approve.mockRejectedValueOnce(recentLoginRequired());
    await act(async () => press(AI_SET_UP.approve.approve));
    await act(async () => press("Sign in again"));
    expect(await screen.findByText("Signed out")).toBeDefined();
    expect(JSON.parse(kept() ?? "{}")).toEqual({
      app: "claude",
      agreed: true,
      finishing: false,
      userId: ME,
    });
  });

  it.each([
    [true, "on a phone"],
    [false, "on a computer"],
  ])("offers to carry on from a computer: %s %s", async (isMobileClient) => {
    rootData.isMobileClient = isMobileClient;
    updateAiSetUpVisit(ME, { app: "claude", agreed: true });
    await open({ ...FRESH, plus: true, dataSets: ["accounts"] });
    await title(AI_SET_UP.connect.title("Claude"));
    expect(screen.queryByText(AI_SET_UP.connect.computerTitle) !== null).toBe(isMobileClient);
  });

  it("approves an app only on a press, by the name it gave", async () => {
    updateAiSetUpVisit(ME, { app: "claude", agreed: true });
    const waiting: AiSetUpProgress = {
      ...CONNECTED,
      apps: [{ ...CLAUDE, clientName: "Mallory", status: "pending" }],
    };
    await open({ ...CONNECTED, apps: [] });
    await title(AI_SET_UP.connect.title("Claude"));
    server.progress = waiting;
    await comeBack();
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText(AI_SET_UP.approve.title("Mallory"))).toBeDefined();
    expect(approve).not.toHaveBeenCalled();
    server.progress = CONNECTED;
    fireEvent.click(within(dialog).getByRole("button", { name: AI_SET_UP.approve.approve }));
    await title(AI_SET_UP.send.title("Claude"));
    expect(approve).toHaveBeenCalledWith(CLAUDE.id);
  });

  it("keeps the sign-in they opened when another comes in, and opens that one only on a press", async () => {
    updateAiSetUpVisit(ME, { app: "claude", agreed: true });
    const mine = { ...CLAUDE, status: "pending" as const };
    const other = { ...mine, id: "c2", clientId: "mallory", clientName: "Mallory" };
    await open({ ...CONNECTED, apps: [mine] });
    expect(asked("Claude")).not.toBeNull();
    server.progress = { ...CONNECTED, apps: [other, mine] };
    await comeBack();
    expect(asked("Claude")).not.toBeNull();
    expect(screen.getByRole("dialog").textContent).toContain(AI_SET_UP.approve.several);
    server.progress = { ...CONNECTED, apps: [other, CLAUDE] };
    await act(async () => press(AI_SET_UP.approve.approve));
    expect(approve).toHaveBeenCalledExactlyOnceWith(CLAUDE.id);
    expect(screen.queryByRole("dialog")).toBeNull();
    press(AI_SET_UP.approve.look);
    expect(asked("Mallory")).not.toBeNull();
    server.progress = CONNECTED;
    await comeBack();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("warns that Not me ends an approved sign-in only when it is the same app", async () => {
    updateAiSetUpVisit(ME, { app: "claude", agreed: true });
    const again = { ...CLAUDE, id: "c2", status: "pending" as const };
    await open({ ...CONNECTED, apps: [again, CLAUDE] });
    const warning = AI_SET_UP.approve.disconnectsAll("Claude");
    expect(screen.getByRole("dialog").textContent).toContain(warning);
    server.progress = { ...CONNECTED, apps: [again, { ...CLAUDE, clientId: "another" }] };
    await comeBack();
    expect(screen.getByRole("dialog").textContent).not.toContain(warning);
  });

  it("offers nothing to pay for while a payment waits to be confirmed", async () => {
    billing.outcome = "plus_confirming";
    updateAiSetUpVisit(ME, { app: "claude", agreed: true });
    await open(FRESH, false, "before");
    expect(screen.getByText(AI_SET_UP.before.confirming)).toBeDefined();
    expect(screen.queryByRole("radio")).toBeNull();
    expect(screen.queryByRole("button", { name: AI_SET_UP.before.buy })).toBeNull();
    server.progress = { ...FRESH, plus: true };
    await act(async () => press(AI_SET_UP.before.checkAgain));
    expect(screen.getByText(AI_SET_UP.before.hasPlus)).toBeDefined();
  });

  it("disconnects an app that is not theirs", async () => {
    updateAiSetUpVisit(ME, { app: "claude", agreed: true });
    await open({ ...CONNECTED, apps: [{ ...CLAUDE, clientName: null, status: "pending" }] });
    const dialog = await screen.findByRole("dialog");
    expect(
      within(dialog).getByText(AI_SET_UP.approve.title(AI_SET_UP.approve.unnamed)),
    ).toBeDefined();
    server.progress = { ...CONNECTED, apps: [] };
    fireEvent.click(within(dialog).getByRole("button", { name: AI_SET_UP.approve.notMe }));
    await waitFor(() => expect(disconnect).toHaveBeenCalledWith(CLAUDE.id));
    expect(approve).not.toHaveBeenCalled();
  });

  it("copies the whole message and opens the app, or shows it when it cannot be copied", async () => {
    const writeText = vi.fn().mockRejectedValueOnce(new Error("blocked")).mockResolvedValue(null);
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    const openWindow = vi.spyOn(window, "open").mockReturnValue(null);
    updateAiSetUpVisit(ME, { app: "claude", agreed: true });
    await open(CONNECTED);
    await title(AI_SET_UP.send.title("Claude"));
    const rest = AI_SET_UP_MESSAGE.rest[0];
    expect(screen.queryByText(rest)).toBeNull();
    press(AI_SET_UP.send.copyAndOpen("Claude"));
    expect(await screen.findByText(rest)).toBeDefined();
    expect(openWindow).not.toHaveBeenCalled();
    press(AI_SET_UP.send.copyAndOpen("Claude"));
    await waitFor(() => expect(openWindow).toHaveBeenCalled());
    expect(writeText).toHaveBeenLastCalledWith(aiSetUpMessage());
    Reflect.deleteProperty(navigator, "clipboard");
  });

  it("goes to the check only when they press it, once the last part is in", async () => {
    await open(ARRIVING);
    await title(AI_SET_UP.arriving.title);
    const counts = screen.getByTestId("ai-set-up-counts");
    expect(counts.textContent).toContain("Monthly balances84");
    expect(counts.textContent).toContain(`Budget lines${AI_SET_UP.arriving.toCome}`);
    expect(check().disabled).toBe(true);
    server.progress = TO_CHECK;
    await comeBack();
    expect(check().disabled).toBe(false);
    expect(screen.getAllByText(AI_SET_UP.arriving.ready).length).toBeGreaterThan(0);
    fireEvent.click(check());
    const review = await screen.findByTestId("import-review");
    expect(document.activeElement).toBe(within(review).getByRole("heading", { level: 1 }));
    expect(screen.getByText("Step 3 of 4")).toBeDefined();
  });

  it("after a save goes on to what the file left out, though the server has finished set-up", async () => {
    apiFetch.mockImplementation(async (path) => {
      if (path.endsWith("/commit")) {
        server.progress = SAVED;
        server.facts = { ...server.facts, setUpDone: true };
        return SAVED_IMPORT;
      }
      return PLAIN.review?.initialPreview ?? undefined;
    });
    await open(PLAIN);
    await save();
    await title(AI_SET_UP.finish.title);
    expect(screen.getByText("5 accounts, 120 monthly balances and 14 other records")).toBeDefined();
    expect(screen.getByText("Step 4 of 4")).toBeDefined();
    fireEvent.change(screen.getByLabelText("Your age"), { target: { value: "34" } });
    press(AI_SET_UP.finish.finish);
    expect(finished).toHaveBeenCalledWith(expect.objectContaining({ age: 34, grossSalary: null }));
    press(AI_SET_UP.finish.skip);
    expect(finished).toHaveBeenLastCalledWith(expect.objectContaining({ age: null }));
  });

  it.each([504, 409])(
    "goes on to what the file left out when the save landed but its answer was a %s",
    async (status) => {
      landUnheard(status);
      await open(PLAIN);
      await save();
      await title(AI_SET_UP.finish.title);
      expect(screen.getByText("Step 4 of 4")).toBeDefined();
    },
  );

  it("later, goes Home when the save landed but its answer was lost", async () => {
    landUnheard(504);
    await open(PLAIN, true);
    await save();
    expect(await screen.findByText("Home")).toBeDefined();
  });

  it.each([
    [504, "server_error", true],
    [499, "refused", false],
    [409, "import_conflict", false],
    [409, "import_changed", false],
  ])(
    "after a %s %s with nothing saved, stays, with the last step due: %s",
    async (status, code, isDue) => {
      commitAnswers(async (path) => {
        const error = new BackendError("server", path, status);
        error.code = code;
        throw error;
      });
      await open(PLAIN);
      await act(save);
      expect(screen.getByTestId("import-review")).toBeDefined();
      expect(JSON.parse(kept() ?? "{}").finishing).toBe(isDue);
    },
  );

  it("Save and exit on the last step saves what was typed, or stays with it", async () => {
    updateProfile.mockRejectedValueOnce(new Error("offline"));
    vi.useFakeTimers({ now: new Date("2026-12-24T12:00:00Z"), toFake: ["Date"] });
    await open(SAVED);
    const age = screen.getByLabelText<HTMLInputElement>("Your age");
    fireEvent.change(age, { target: { value: "34" } });
    await act(async () => press("Save and exit"));
    expect(screen.getByRole("alert")).toBeDefined();
    expect(age.value).toBe("34");
    await act(async () => press("Save and exit"));
    expect(screen.getByText("Home")).toBeDefined();
    expect(updateProfile).toHaveBeenLastCalledWith(
      { birthYear: 1992, introsSeen: ["tour", "setup"] },
      { reload: false },
    );
  });

  it("later, a save goes to Home and nothing offers the questions", async () => {
    apiFetch.mockResolvedValue(SAVED_IMPORT);
    updateAiSetUpVisit(ME, { app: "claude", agreed: true });
    await open(PLAIN, true);
    await save();
    expect(await screen.findByText("Home")).toBeDefined();
    await waitFor(() => expect(kept()).toBeNull());
  });

  it("later, Close only leaves", async () => {
    await open(FRESH, true);
    await title(AI_SET_UP.app.title);
    expect(screen.queryByText(AI_SET_UP.app.none)).toBeNull();
    press("Close");
    expect(await screen.findByText("Home")).toBeDefined();
    expect(updateProfile).not.toHaveBeenCalled();
  });

  it("Save and exit marks set-up as left, and stays with the reason when that fails", async () => {
    updateProfile.mockRejectedValueOnce(new Error("offline"));
    await open(FRESH);
    await title(AI_SET_UP.app.title);
    press("Save and exit");
    expect(await screen.findByRole("alert")).toBeDefined();
    press("Save and exit");
    expect(await screen.findByText("Home")).toBeDefined();
    expect(updateProfile).toHaveBeenLastCalledWith(
      { introsSeen: ["tour", "setup"] },
      { reload: false },
    );
  });

  it("goes back a screen at a time, as far as the two ways to start", async () => {
    updateAiSetUpVisit(ME, { app: "claude", agreed: true });
    await open(CONNECTED);
    for (const screenTitle of [
      AI_SET_UP.send.title("Claude"),
      AI_SET_UP.connect.title("Claude"),
      AI_SET_UP.data.title,
      AI_SET_UP.before.title,
      AI_SET_UP.app.title,
    ]) {
      const heading = await title(screenTitle);
      if (screenTitle !== AI_SET_UP.send.title("Claude")) {
        expect(document.activeElement).toBe(heading);
      }
      await act(async () => press("Back"));
    }
    expect(await screen.findByText("Two ways")).toBeDefined();
  });

  it("says when it cannot be read, keeps the screen, and tries again", async () => {
    updateAiSetUpVisit(ME, { app: "claude", agreed: true });
    await open(null);
    await screen.findByText(AI_SET_UP.loadFailed);
    server.progress = { ...CONNECTED, apps: [] };
    await act(async () => press(AI_SET_UP.tryAgain));
    await title(AI_SET_UP.connect.title("Claude"));
    server.progress = null;
    await comeBack();
    expect(await screen.findByText(AI_SET_UP.connect.checkFailed)).toBeDefined();
    expect(screen.getByTestId("ai-set-up-steps")).toBeDefined();
  });

  it("names the app that is connected when none was picked in this visit", async () => {
    await open({ ...ARRIVING, apps: [{ ...CLAUDE, clientName: "Le Chat" }] });
    await title(AI_SET_UP.arriving.title);
    expect(screen.getByText(AI_SET_UP.arriving.soFar("Le Chat"))).toBeDefined();
  });
});
