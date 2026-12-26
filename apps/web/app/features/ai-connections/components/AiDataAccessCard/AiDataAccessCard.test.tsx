import { AI_DATA_SETS } from "@flump/api-contract";
import type { AiDataAccessResponse } from "@flump/api-contract";
import { RECENT_LOGIN } from "@flump/copy/conflict";
import { ToastProvider } from "@repo/ui";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vite-plus/test";
import { OutsideUk } from "~/testUtils/outsideUk";
import { recentLoginRequired } from "~/testUtils/recentLoginRequired";
import type { AiDataAccessChoice } from "../../useAiDataAccess";
import { AiDataAccessCard } from "./AiDataAccessCard";
import type { AiDataAccessCardProps } from "./AiDataAccessCard";

const SIGN_IN_AGAIN = {
  message: RECENT_LOGIN,
  action: <button type="button">Sign in again</button>,
};

const NOTHING: AiDataAccessResponse = {
  dataSets: [],
  showPersonalDetails: false,
  version: 0,
  updatedAt: null,
};

/** Holds what is saved, as the tab's hook does: a save that goes through becomes the saved choice. */
const SavingCard = ({ access, onSave, ...props }: AiDataAccessCardProps) => {
  const [saved, setSaved] = useState(access);
  return (
    <AiDataAccessCard
      {...props}
      access={saved}
      onSave={async (choice) => {
        await onSave(choice);
        setSaved((prev) => ({
          dataSets: [...choice.dataSets],
          showPersonalDetails: choice.showPersonalDetails,
          version: (prev?.version ?? 0) + 1,
          updatedAt: null,
        }));
      }}
    />
  );
};

const ELSEWHERE: AiDataAccessResponse = {
  dataSets: ["accounts"],
  showPersonalDetails: false,
  version: 1,
  updatedAt: null,
};

/** A save that fails and reads back a choice made somewhere else. */
const ReadBackCard = () => {
  const [access, setAccess] = useState(NOTHING);
  return (
    <AiDataAccessCard
      access={access}
      offeredSets={AI_DATA_SETS}
      signInAgain={SIGN_IN_AGAIN}
      status="ready"
      onReload={vi.fn()}
      onSave={async () => {
        await Promise.resolve();
        setAccess(ELSEWHERE);
        throw new Error("Your choices could not be saved. Try again in a moment.");
      }}
    />
  );
};

const renderCard = (
  props: Partial<AiDataAccessCardProps> = {},
  onSave = vi.fn().mockResolvedValue(undefined),
) => {
  const onReload = vi.fn();
  render(
    <ToastProvider>
      <SavingCard
        access={NOTHING}
        offeredSets={AI_DATA_SETS}
        signInAgain={SIGN_IN_AGAIN}
        status="ready"
        onReload={onReload}
        onSave={onSave}
        {...props}
      />
    </ToastProvider>,
  );
  return { onSave, onReload };
};

const all = () =>
  screen.getByRole<HTMLInputElement>("switch", { name: /^Let AI use my Flump data/ });

const openDetail = () =>
  fireEvent.click(screen.getByRole("button", { name: "Choose what AI can use" }));

/** The card with its detail window open, where each set has its switch. */
const renderDetail: typeof renderCard = (...args) => {
  const rendered = renderCard(...args);
  openDetail();
  return rendered;
};

const byId = (id: string) => screen.getByTestId<HTMLInputElement>(id);
const detailsSwitch = () => byId("ai-show-personal-details");

describe("<AiDataAccessCard />", () => {
  it("lists every set with its name and one plain line, all off by default", () => {
    renderDetail();
    const group = screen.getByRole("group", { name: "Data AI can read" });
    const switches = within(group).getAllByRole<HTMLInputElement>("switch");
    expect(switches.map((s) => s.id)).toEqual(AI_DATA_SETS.map((set) => `ai-data-set-${set}`));
    expect(switches.every((s) => !s.checked)).toBe(true);
    expect(screen.getByText("Debt details")).toBeDefined();
    expect(
      screen.getByText(
        "Interest rates and minimum payments. Balances and payoff dates also need Accounts and net worth.",
      ),
    ).toBeDefined();
    expect(detailsSwitch().checked).toBe(false);
    // Each switch saves by itself: there is no Save button (14.7).
    expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
  });

  it("turns everything offered on with one switch, names hidden, and says what is shared", async () => {
    const { onSave } = renderCard({ offeredSets: ["accounts", "budget"] });
    expect(screen.getByRole("heading", { level: 2, name: "What AI can use" })).toBeDefined();
    expect(screen.getAllByRole("switch")).toHaveLength(1);
    expect(all().checked).toBe(false);
    expect(
      screen.getByText(
        /^Turning it on shares: Accounts and net worth, Budget\. Names and details stay hidden\./,
      ),
    ).toBeDefined();
    fireEvent.click(all());
    expect(all().checked).toBe(true);
    expect(onSave).toHaveBeenCalledExactlyOnceWith({
      dataSets: ["accounts", "budget"],
      showPersonalDetails: false,
    });
    expect(
      await screen.findByText(
        "AI can use: Accounts and net worth, Budget. Names and details are hidden.",
      ),
    ).toBeDefined();
  });

  it("turns everything off with one switch, and back on to no more than was shared", async () => {
    const { onSave } = renderCard({
      access: { dataSets: ["budget"], showPersonalDetails: true, version: 2, updatedAt: null },
    });
    expect(screen.getByText("AI can use: Budget. Names and details are shown.")).toBeDefined();
    fireEvent.click(byId("ai-access-all"));
    await waitFor(() => expect(byId("ai-access-all").checked).toBe(false));
    expect(onSave).toHaveBeenLastCalledWith({ dataSets: [], showPersonalDetails: false });
    expect(await screen.findByText("Saved")).toBeDefined();
    expect(screen.getByText(/^Turning it on shares: Budget\. /)).toBeDefined();
    fireEvent.click(byId("ai-access-all"));
    expect(onSave).toHaveBeenLastCalledWith({ dataSets: ["budget"], showPersonalDetails: false });
  });

  it("shares no more than before when the last set was turned off in the detail", async () => {
    const { onSave } = renderDetail({
      access: { dataSets: ["budget"], showPersonalDetails: false, version: 2, updatedAt: null },
    });
    fireEvent.click(byId("ai-data-set-budget"));
    await waitFor(() => expect(byId("ai-access-all").checked).toBe(false));
    expect(screen.getByText(/^Turning it on shares: Budget\. /)).toBeDefined();
    fireEvent.click(byId("ai-access-all"));
    expect(onSave).toHaveBeenLastCalledWith({ dataSets: ["budget"], showPersonalDetails: false });
  });

  it("puts the one switch back and says so when its save fails", async () => {
    renderCard({}, vi.fn().mockRejectedValue(new Error("Internal detail")));
    fireEvent.click(byId("ai-access-all"));
    expect((await screen.findByTestId("ai-data-access-error")).textContent).toBe(
      "Your choices could not be saved. Try again in a moment.",
    );
    expect(byId("ai-access-all").checked).toBe(false);
  });

  it("closes the detail on Done, and the one switch shows a set turned on there", async () => {
    renderDetail();
    fireEvent.click(byId("ai-data-set-budget"));
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(byId("ai-access-all").checked).toBe(true);
  });

  it("puts the focus back on the button that opened the detail", async () => {
    renderCard();
    screen.getByTestId("ai-access-choose").focus();
    openDetail();
    fireEvent.click(await screen.findByRole("button", { name: "Done" }));
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByTestId("ai-access-choose")),
    );
  });

  it("names the tax code in the UK and not outside it", () => {
    const line =
      "Your income, tax code and other details from your profile. From 12 January 2027, your past pay too.";
    renderDetail();
    expect(screen.getByText(line)).toBeDefined();
    cleanup();
    render(
      <OutsideUk>
        <ToastProvider>
          <AiDataAccessCard
            access={NOTHING}
            offeredSets={["accounts", "profile"]}
            signInAgain={SIGN_IN_AGAIN}
            status="ready"
            onReload={vi.fn()}
            onSave={vi.fn()}
          />
        </ToastProvider>
      </OutsideUk>,
    );
    openDetail();
    expect(
      screen.getByText(
        "Your income and other details from your profile. From 12 January 2027, your past pay too.",
      ),
    ).toBeDefined();
    expect(screen.queryByText(line)).toBeNull();
  });

  it("starts from the saved choice", () => {
    renderDetail({
      access: { dataSets: ["budget"], showPersonalDetails: true, version: 2, updatedAt: null },
    });
    expect(byId("ai-data-set-budget").checked).toBe(true);
    expect(byId("ai-data-set-accounts").checked).toBe(false);
    expect(detailsSwitch().checked).toBe(true);
  });

  it("saves each switch as it is turned, with the whole choice in settings order, and says Saved", async () => {
    const { onSave } = renderDetail({
      access: { dataSets: ["workLog"], showPersonalDetails: false, version: 1, updatedAt: null },
    });
    fireEvent.click(byId("ai-data-set-accounts"));
    // On at once, before the save comes back, and still able to hold focus.
    expect(byId("ai-data-set-accounts").checked).toBe(true);
    expect(byId("ai-data-set-accounts").disabled).toBe(false);
    expect(onSave).toHaveBeenCalledExactlyOnceWith({
      dataSets: ["accounts", "workLog"],
      showPersonalDetails: false,
    });
    expect(await screen.findByText("Saved")).toBeDefined();
    expect(byId("ai-data-set-accounts").checked).toBe(true);
  });

  it("sends one save at a time, then only the latest choice", async () => {
    const first = Promise.withResolvers<void>();
    const onSave = vi
      .fn<(choice: AiDataAccessChoice) => Promise<void>>()
      .mockReturnValueOnce(first.promise)
      .mockResolvedValue(undefined);
    renderDetail({}, onSave);
    fireEvent.click(byId("ai-data-set-budget"));
    fireEvent.click(byId("ai-data-set-debt"));
    fireEvent.click(byId("ai-data-set-accounts"));
    expect(onSave).toHaveBeenCalledTimes(1);
    first.resolve();
    expect(await screen.findByText("Saved")).toBeDefined();
    expect(onSave.mock.calls.map(([choice]) => choice.dataSets)).toEqual([
      ["budget"],
      ["accounts", "budget", "debt"],
    ]);
    expect(byId("ai-data-set-debt").checked).toBe(true);
  });

  it("offers the sets given and any other set that is on, so it can be turned off", async () => {
    const { onSave } = renderDetail({
      access: { dataSets: ["debt"], showPersonalDetails: false, version: 1, updatedAt: null },
      offeredSets: ["accounts", "profile"],
    });
    expect(
      screen.getAllByRole("switch").filter((s) => s.id.startsWith("ai-data-set-")),
    ).toHaveLength(3);
    expect(byId("ai-data-set-debt").checked).toBe(true);
    fireEvent.click(byId("ai-data-set-profile"));
    await waitFor(() =>
      expect(onSave).toHaveBeenCalledWith({
        dataSets: ["debt", "profile"],
        showPersonalDetails: false,
      }),
    );
    fireEvent.click(byId("ai-data-set-debt"));
    await waitFor(() =>
      expect(onSave).toHaveBeenLastCalledWith({
        dataSets: ["profile"],
        showPersonalDetails: false,
      }),
    );
    await waitFor(() => expect(document.getElementById("ai-data-set-debt")).toBeNull());
  });

  it("shows what a failed save read back, and still says that it failed", async () => {
    render(<ReadBackCard />);
    openDetail();
    fireEvent.click(byId("ai-data-set-budget"));
    expect((await screen.findByTestId("ai-data-access-error")).textContent).toContain(
      "could not be saved",
    );
    expect(byId("ai-data-set-accounts").checked).toBe(true);
    expect(byId("ai-data-set-budget").checked).toBe(false);
  });

  it("asks before showing names and details, saying what is shared and what never is", async () => {
    const { onSave } = renderDetail();
    fireEvent.click(detailsSwitch());
    const dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).getByText("Show names and details to AI?")).toBeDefined();
    expect(dialog.textContent).toContain(
      "AI will see account and provider names, budget and record names, work descriptions, client names and what each savings goal is for.",
    );
    expect(dialog.textContent).toContain(
      "This never shares client email or postal addresses, your notes or your receipts.",
    );
    // Not turned on until confirmed.
    expect(detailsSwitch().checked).toBe(false);
    fireEvent.click(within(dialog).getByRole("button", { name: "Show names and details" }));
    await waitFor(() => expect(detailsSwitch().checked).toBe(true));
    await waitFor(() =>
      expect(onSave).toHaveBeenCalledWith({ dataSets: [], showPersonalDetails: true }),
    );
  });

  it("keeps names hidden, and saves nothing, when the person chooses Keep them hidden", async () => {
    const { onSave } = renderDetail();
    fireEvent.click(detailsSwitch());
    const dialog = await screen.findByRole("alertdialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Keep them hidden" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(detailsSwitch().checked).toBe(false);
    expect(onSave).not.toHaveBeenCalled();
  });

  it("turns names and details off with no confirm", async () => {
    renderDetail({
      access: { dataSets: [], showPersonalDetails: true, version: 1, updatedAt: null },
    });
    fireEvent.click(detailsSwitch());
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(detailsSwitch().checked).toBe(false);
    expect(await screen.findByText("Saved")).toBeDefined();
  });

  it("says when the choices changed somewhere else, and offers Reload", async () => {
    const { onReload } = renderDetail(
      {},
      vi
        .fn()
        .mockRejectedValue(new Error("These settings changed somewhere else. Reload to see them.")),
    );
    fireEvent.click(byId("ai-data-set-budget"));
    expect((await screen.findByTestId("ai-data-access-error")).textContent).toBe(
      "These settings changed somewhere else. Reload to see them.",
    );
    fireEvent.click(screen.getByTestId("ai-data-access-reload"));
    expect(onReload).toHaveBeenCalledTimes(1);
  });

  it("shows a fixed line for any other failed save, puts the switch back, and offers no Reload", async () => {
    renderDetail({}, vi.fn().mockRejectedValue(new Error("Internal detail")));
    fireEvent.click(byId("ai-data-set-budget"));
    expect((await screen.findByTestId("ai-data-access-error")).textContent).toBe(
      "Your choices could not be saved. Try again in a moment.",
    );
    expect(byId("ai-data-set-budget").checked).toBe(false);
    expect(screen.queryByTestId("ai-data-access-reload")).toBeNull();
  });

  it("says it is loading, with no switches yet", () => {
    renderCard({ access: null, status: "loading" });
    expect(screen.getByTestId("ai-data-access-loading").textContent).toBe(
      "Loading what AI can use",
    );
    expect(screen.queryAllByRole("switch")).toHaveLength(0);
  });

  it("offers Try again when the read failed", () => {
    const { onReload } = renderCard({ access: null, status: "failed" });
    expect(screen.getByTestId("ai-data-access-load-error").textContent).toBe(
      "We could not load what AI can use. Try again in a moment.",
    );
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(onReload).toHaveBeenCalledTimes(1);
  });

  it("offers signing in again when sharing more is refused for an old sign-in, and shares nothing", async () => {
    renderCard({}, vi.fn().mockRejectedValue(recentLoginRequired()));
    const all = screen.getByRole("switch", { name: "Let AI use my Flump data" });
    fireEvent.click(all);
    expect(await screen.findByRole("button", { name: "Sign in again" })).toBeDefined();
    expect(screen.getByTestId("ai-data-access-error").textContent).toBe(RECENT_LOGIN);
    expect(all).toHaveProperty("checked", false);
  });
});
