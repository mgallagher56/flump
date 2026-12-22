import { AI_DATA_SETS } from "@flump/api-contract";
import type { AiDataAccessResponse } from "@flump/api-contract";
import { ToastProvider } from "@repo/ui";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { OutsideUk } from "~/testUtils/outsideUk";
import { AiDataAccessCard } from "./AiDataAccessCard";

const NOTHING: AiDataAccessResponse = {
  dataSets: [],
  showPersonalDetails: false,
  version: 0,
  updatedAt: null,
};

const renderCard = (
  props: Partial<Parameters<typeof AiDataAccessCard>[0]> = {},
  onSave = vi.fn().mockResolvedValue(undefined),
) => {
  const onReload = vi.fn();
  render(
    <ToastProvider>
      <AiDataAccessCard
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
    expect(screen.getByTestId<HTMLButtonElement>("ai-data-access-save").disabled).toBe(true);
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

  it("saves the whole choice in settings order and says Saved", async () => {
    const { onSave } = renderCard();
    fireEvent.click(byId("ai-data-set-workLog"));
    fireEvent.click(byId("ai-data-set-accounts"));
    fireEvent.click(screen.getByTestId("ai-data-access-save"));
    await waitFor(() =>
      expect(onSave).toHaveBeenCalledWith({
        dataSets: ["accounts", "workLog"],
        showPersonalDetails: false,
      }),
    );
    expect(await screen.findByText("Saved")).toBeDefined();
  });

  it("turning a set off again leaves nothing to save", () => {
    renderCard();
    fireEvent.click(byId("ai-data-set-budget"));
    expect(screen.getByTestId<HTMLButtonElement>("ai-data-access-save").disabled).toBe(false);
    fireEvent.click(byId("ai-data-set-budget"));
    expect(screen.getByTestId<HTMLButtonElement>("ai-data-access-save").disabled).toBe(true);
  });

  it("offers only the sets given, and keeps a saved choice for a set not offered", async () => {
    const { onSave } = renderCard({
      access: { dataSets: ["debt"], showPersonalDetails: false, version: 1, updatedAt: null },
      offeredSets: ["accounts", "profile"],
    });
    expect(
      screen.getAllByRole("switch").filter((s) => s.id.startsWith("ai-data-set-")),
    ).toHaveLength(2);
    expect(document.getElementById("ai-data-set-debt")).toBeNull();
    fireEvent.click(byId("ai-data-set-profile"));
    fireEvent.click(screen.getByTestId("ai-data-access-save"));
    await waitFor(() =>
      expect(onSave).toHaveBeenCalledWith({
        dataSets: ["debt", "profile"],
        showPersonalDetails: false,
      }),
    );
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
    fireEvent.click(screen.getByTestId("ai-data-access-save"));
    await waitFor(() =>
      expect(onSave).toHaveBeenCalledWith({ dataSets: [], showPersonalDetails: true }),
    );
  });

  it("keeps names hidden when the person chooses Keep them hidden", async () => {
    renderCard();
    fireEvent.click(detailsSwitch());
    const dialog = await screen.findByRole("alertdialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Keep them hidden" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(detailsSwitch().checked).toBe(false);
    expect(screen.getByTestId<HTMLButtonElement>("ai-data-access-save").disabled).toBe(true);
  });

  it("turns names and details off with no confirm", () => {
    renderCard({
      access: { dataSets: [], showPersonalDetails: true, version: 1, updatedAt: null },
    });
    fireEvent.click(detailsSwitch());
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(detailsSwitch().checked).toBe(false);
  });

  it("says when the choices changed somewhere else, and offers Reload", async () => {
    const { onReload } = renderCard(
      {},
      vi
        .fn()
        .mockRejectedValue(new Error("These settings changed somewhere else. Reload to see them.")),
    );
    fireEvent.click(byId("ai-data-set-budget"));
    fireEvent.click(screen.getByTestId("ai-data-access-save"));
    expect((await screen.findByTestId("ai-data-access-error")).textContent).toBe(
      "These settings changed somewhere else. Reload to see them.",
    );
    fireEvent.click(screen.getByTestId("ai-data-access-reload"));
    expect(onReload).toHaveBeenCalledTimes(1);
  });

  it("shows a fixed line for any other failed save, and no Reload", async () => {
    renderCard({}, vi.fn().mockRejectedValue(new Error("Internal detail")));
    fireEvent.click(byId("ai-data-set-budget"));
    fireEvent.click(screen.getByTestId("ai-data-access-save"));
    expect((await screen.findByTestId("ai-data-access-error")).textContent).toBe(
      "Your choices could not be saved. Try again in a moment.",
    );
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
