import type { FeatureKey } from "@flump/api-contract";
import { ToastProvider } from "@repo/ui";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { RolloutFeaturesContext } from "~/hooks/useRolloutFeatures";
import { AiAppSetupCard } from "./AiAppSetupCard";

const ADDRESS = "https://api.example.test/mcp";
const writeText = vi.fn();

const choose = (id: string) =>
  fireEvent.change(screen.getByLabelText("Your AI app"), { target: { value: id } });
const steps = () =>
  within(screen.getByTestId("ai-app-steps"))
    .getAllByRole("listitem")
    .map((li) => li.textContent);

describe("AiAppSetupCard", () => {
  beforeEach(() => {
    writeText.mockReset().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
  });

  it("starts with Claude: its steps, then approving in Flump, and what goes in each box", () => {
    render(<AiAppSetupCard open onOpenChange={vi.fn()} serverUrl={ADDRESS} />);
    expect(screen.getByLabelText<HTMLSelectElement>("Your AI app").value).toBe("claude");
    expect(steps()[0]).toContain("open Customize, then Connectors");
    expect(steps().at(-1)).toBe(
      "Flump asks you to approve the app, either as you sign in or here in step 3. It reads nothing until you do.",
    );
    const form = screen.getByTestId("ai-app-form");
    expect([...form.querySelectorAll("dt")].map((dt) => dt.textContent)).toEqual([
      "Address, or server URL",
      "Name",
      "Sign-in method",
      "OAuth client",
      "Client ID, client secret and extra headers",
    ]);
    expect(form.textContent).toContain("Leave these empty.");
    const help = screen.getByRole("link", { name: /^Claude's help page/ });
    expect(help.getAttribute("href")).toMatch(/^https:\/\/support\.claude\.com\//);
    expect(screen.queryByRole("link", { name: /Flump website/ })).toBeNull();
  });

  it("changes the steps with the app, and leaves the boxes out for one with no form", () => {
    render(<AiAppSetupCard open onOpenChange={vi.fn()} serverUrl={ADDRESS} />);
    choose("gemini");
    expect(screen.getByTestId("ai-app-availability").textContent).toContain(
      "Not available in the UK yet.",
    );
    choose("claudeCode");
    expect(screen.queryByTestId("ai-app-form")).toBeNull();
    expect(screen.queryByTestId("ai-app-availability")).toBeNull();
    expect(screen.getByTestId("ai-app-step-copy").textContent).toBe(
      `claude mcp add --scope user --transport http flump ${ADDRESS}`,
    );
    choose("other");
    expect(screen.queryByRole("link", { name: /help page/ })).toBeNull();
  });

  it("copies the address and a command, and says so", async () => {
    render(
      <ToastProvider>
        <AiAppSetupCard open onOpenChange={vi.fn()} serverUrl={ADDRESS} />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Copy the address" }));
    expect(writeText).toHaveBeenCalledWith(ADDRESS);
    expect(await screen.findByText("Address copied")).toBeDefined();
    choose("codex");
    fireEvent.click(screen.getByRole("button", { name: "Copy this text" }));
    await waitFor(() =>
      expect(writeText).toHaveBeenLastCalledWith(
        `codex mcp add flump --url ${ADDRESS}\ncodex mcp login flump`,
      ),
    );
  });

  it("keeps help with problems and the facts closed until asked, and links to the guide", () => {
    render(
      <AiAppSetupCard
        open
        onOpenChange={vi.fn()}
        guideUrl="https://example.test/guide"
        serverUrl={ADDRESS}
      />,
    );
    const facts = screen.getByRole("button", { name: "What a connected app can do" });
    expect(facts.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(facts);
    expect(within(screen.getByTestId("ai-connection-facts")).getAllByRole("listitem")).toHaveLength(
      4,
    );
    fireEvent.click(screen.getByRole("button", { name: "If something goes wrong" }));
    expect(screen.getByText(/sign out of Flump in your browser/)).toBeDefined();
    expect(
      screen.getByRole("link", { name: /Connect AI on the Flump website/ }).getAttribute("href"),
    ).toBe("https://example.test/guide");
  });

  it.each<[Array<FeatureKey>, boolean]>([
    [["connectAi"], false],
    [["connectAi", "plus"], true],
  ])("with the areas %j open, says it is part of Flump Plus: %s", (areas, shown) => {
    render(
      <RolloutFeaturesContext.Provider value={areas}>
        <AiAppSetupCard open onOpenChange={vi.fn()} serverUrl={ADDRESS} />
      </RolloutFeaturesContext.Provider>,
    );
    expect(screen.queryByTestId("plus-prompt") !== null).toBe(shown);
  });
});
