import { AI_DATA_SETS } from "@flump/api-contract";
import type { AiDataAccessResponse } from "@flump/api-contract";
import { ToastProvider } from "@repo/ui";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vite-plus/test";
import { OutsideUk } from "~/testUtils/outsideUk";
import type { AiDataAccessChoice } from "../../useAiDataAccess";
import { AiDataAccessCard } from "./AiDataAccessCard";
import type { AiDataAccessCardProps } from "./AiDataAccessCard";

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
        status="ready"
        onReload={onReload}
        onSave={onSave}
        {...props}
      />
    </ToastProvider>,
  );
  return { onSave, onReload };
};

const byId = (id: string) => screen.getByTestId<HTMLInputElement>(id);
const detailsSwitch = () => byId("ai-show-personal-details");

describe("<AiDataAccessCard />", () => {
  it("lists every set with its name and one plain line, all off by default", () => {
    renderCard();
    expect(screen.getByRole("heading", { level: 2, name: "What AI can use" })).toBeDefined();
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

  it("says nothing is shared until something is, then says what is on can be read (14.6)", async () => {
    renderCard();
    const none = "Choose what an AI assistant can read. Nothing is shared until you turn it on.";
    const some = "An AI assistant you connect can read what is on here.";
    expect(screen.getByText(none)).toBeDefined();
    fireEvent.click(byId("ai-data-set-budget"));
    expect(await screen.findByText(some)).toBeDefined();
    expect(screen.queryByText(none)).toBeNull();
    fireEvent.click(byId("ai-data-set-budget"));
    expect(await screen.findByText(none)).toBeDefined();
    expect((await screen.findAllByText("Saved")).length).toBeGreaterThan(0);
  });

  it("names the tax code in the UK and not outside it", () => {
    const line = "Your income, tax code and other details from your profile.";
    renderCard();
    expect(screen.getByText(line)).toBeDefined();
    cleanup();
    render(
      <OutsideUk>
        <ToastProvider>
          <AiDataAccessCard
            access={NOTHING}
            offeredSets={["accounts", "profile"]}
            status="ready"
            onReload={vi.fn()}
            onSave={vi.fn()}
          />
        </ToastProvider>
      </OutsideUk>,
    );
    expect(screen.getByText("Your income and other details from your profile.")).toBeDefined();
    expect(screen.queryByText(line)).toBeNull();
  });

  it("starts from the saved choice", () => {
    renderCard({
      access: { dataSets: ["budget"], showPersonalDetails: true, version: 2, updatedAt: null },
    });
    expect(byId("ai-data-set-budget").checked).toBe(true);
    expect(byId("ai-data-set-accounts").checked).toBe(false);
    expect(detailsSwitch().checked).toBe(true);
  });

  it("saves each switch as it is turned, with the whole choice in settings order, and says Saved", async () => {
    const { onSave } = renderCard({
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
    renderCard({}, onSave);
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
    const { onSave } = renderCard({
      access: { dataSets: ["debt"], showPersonalDetails: false, version: 1, updatedAt: null },
      offeredSets: ["accounts", "profile"],
    });
    expect(
      screen.getAllByRole("switch").filter((s) => s.id.startsWith("ai-data-set-")),
    ).toHaveLength(3);
    expect(byId("ai-data-set-debt").checked).toBe(true);
    expect(screen.queryByText(/Nothing is shared/)).toBeNull();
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
    fireEvent.click(byId("ai-data-set-budget"));
    expect((await screen.findByTestId("ai-data-access-error")).textContent).toContain(
      "could not be saved",
    );
    expect(byId("ai-data-set-accounts").checked).toBe(true);
    expect(byId("ai-data-set-budget").checked).toBe(false);
  });

  it("asks before showing names and details, saying what is shared and what never is", async () => {
    const { onSave } = renderCard();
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
    const { onSave } = renderCard();
    fireEvent.click(detailsSwitch());
    const dialog = await screen.findByRole("alertdialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Keep them hidden" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(detailsSwitch().checked).toBe(false);
    expect(onSave).not.toHaveBeenCalled();
  });

  it("turns names and details off with no confirm", async () => {
    renderCard({
      access: { dataSets: [], showPersonalDetails: true, version: 1, updatedAt: null },
    });
    fireEvent.click(detailsSwitch());
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(detailsSwitch().checked).toBe(false);
    expect(await screen.findByText("Saved")).toBeDefined();
  });

  it("says when the choices changed somewhere else, and offers Reload", async () => {
    const { onReload } = renderCard(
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
    renderCard({}, vi.fn().mockRejectedValue(new Error("Internal detail")));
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
});
