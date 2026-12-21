import type { AskStatusResponse, FeatureKey } from "@flump/api-contract";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import type { AskClient } from "~/features/ask/askClient";
import { RolloutFeaturesContext } from "~/hooks/useRolloutFeatures";
import { BackendError } from "~/services/backend-error";
import { AiAnswersSetting } from "./AiAnswersSetting";

const STATUS: AskStatusResponse = {
  enabled: true,
  optedIn: true,
  used: 0,
  limit: 3,
  resetsOn: "2027-01-01",
};

function client(status: Partial<AskStatusResponse> = {}, setConsent?: AskClient["setConsent"]) {
  return {
    status: vi.fn(async () => ({ ...STATUS, ...status })),
    ask: vi.fn(),
    setConsent: vi.fn(
      setConsent ?? (async (enabled: boolean) => ({ ...STATUS, ...status, optedIn: enabled })),
    ),
  };
}

const renderWith = (c: AskClient, features: ReadonlyArray<FeatureKey> | null = ["ask"]) =>
  render(
    <RolloutFeaturesContext.Provider value={features}>
      <AiAnswersSetting client={c} />
    </RolloutFeaturesContext.Provider>,
  );

describe("<AiAnswersSetting />", () => {
  it("shows the person's choice, and turning it off says saved answers were deleted", async () => {
    const c = client();
    renderWith(c);
    const control = await screen.findByRole("switch", { name: "AI answers" });
    expect(control).toHaveProperty("checked", true);
    expect(screen.getByTestId("settings-ai-answers").textContent).toContain(
      "Turning this off deletes your saved answers.",
    );
    fireEvent.click(control);
    // Spoken through the shared polite live region.
    await waitFor(() =>
      expect(screen.getByRole("status").textContent).toBe(
        "AI answers turned off. Your saved answers were deleted.",
      ),
    );
    expect(c.setConsent).toHaveBeenCalledWith(false);
    expect(control).toHaveProperty("checked", false);
  });

  it("turns it on", async () => {
    const c = client({ optedIn: false });
    renderWith(c);
    fireEvent.click(await screen.findByRole("switch", { name: "AI answers" }));
    await waitFor(() => expect(c.setConsent).toHaveBeenCalledWith(true));
    expect(await screen.findByText("AI answers turned on.")).toBeDefined();
  });

  it("keeps the choice as it was when saving fails", async () => {
    const c = client({}, async () => {
      throw new Error("down");
    });
    renderWith(c);
    const control = await screen.findByRole("switch", { name: "AI answers" });
    fireEvent.click(control);
    await waitFor(() =>
      expect(screen.getByTestId("ai-answers-message").textContent).toBe(
        "We could not save this choice. Nothing has changed. Try again.",
      ),
    );
    expect(control).toHaveProperty("checked", true);
  });

  it("turning it on with nothing shared with AI says where to share, and stays off", async () => {
    const c = client({ optedIn: false }, async () => {
      const error = new BackendError("client", "/me/ask-consent", 409);
      error.code = "ai_data_access_required";
      throw error;
    });
    renderWith(c);
    const control = await screen.findByRole("switch", { name: "AI answers" });
    fireEvent.click(control);
    await waitFor(() =>
      expect(screen.getByTestId("ai-answers-message").textContent).toBe(
        'Share something with AI first. You can choose what in Connect AI, under "What AI can use". Nothing has changed.',
      ),
    );
    expect(control).toHaveProperty("checked", false);
  });

  it("shows nothing while AI questions are closed, and reads nothing while the flag is off or unknown", async () => {
    const closed = client({ enabled: false });
    const { unmount } = renderWith(closed);
    await waitFor(() => expect(closed.status).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole("switch")).toBeNull();
    unmount();
    const off = client();
    renderWith(off, ["budget"]).unmount();
    renderWith(off, null);
    await act(async () => undefined);
    expect(off.status).not.toHaveBeenCalled();
    expect(screen.queryByRole("switch")).toBeNull();
  });
});
