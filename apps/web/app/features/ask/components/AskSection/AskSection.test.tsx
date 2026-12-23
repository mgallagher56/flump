import type { AskResponse, AskStatusResponse, FeatureKey } from "@flump/api-contract";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { RolloutFeaturesContext } from "~/hooks/useRolloutFeatures";
import { BackendError } from "~/services/backend-error";
import type { AskClient } from "../../askClient";
import { AskSection } from "./AskSection";

// The shared setup renders Link as its children; here it is a plain link, so its target is checked.
vi.mock("react-router", async () => {
  const actual = await vi.importActual<typeof import("react-router")>("react-router");
  return {
    ...actual,
    Link: ({
      to,
      children,
      className,
    }: {
      to: string;
      children?: ReactNode;
      className?: string;
    }) => (
      <a className={className} href={to}>
        {children}
      </a>
    ),
  };
});

const STATUS: AskStatusResponse = {
  enabled: true,
  optedIn: true,
  used: 1,
  limit: 3,
  resetsOn: "2027-01-01",
};

/** A client whose calls are mocks: the given ones, else an open status and a fallback. */
function fakeClient(overrides: Partial<AskClient> = {}) {
  return {
    status: vi.fn<AskClient["status"]>(overrides.status ?? (async () => STATUS)),
    ask: vi.fn<AskClient["ask"]>(
      overrides.ask ??
        (async () => ({ status: "fallback", questionId: "budget-improve", reason: "error" })),
    ),
    setConsent: vi.fn<AskClient["setConsent"]>(
      overrides.setConsent ?? (async (enabled) => ({ ...STATUS, optedIn: enabled })),
    ),
  };
}

function renderSection(
  client: AskClient,
  opts: { features?: ReadonlyArray<FeatureKey> | null } = {},
) {
  return render(
    <MemoryRouter>
      <RolloutFeaturesContext.Provider
        value={opts.features === undefined ? ["ask", "budget"] : opts.features}
      >
        <AskSection client={client} page="budget" />
      </RolloutFeaturesContext.Provider>
    </MemoryRouter>,
  );
}

const question = () => screen.getByRole("button", { name: "How can I improve my budget?" });

function setOnline(value: boolean) {
  Object.defineProperty(window.navigator, "onLine", { configurable: true, value });
  window.dispatchEvent(new Event(value ? "online" : "offline"));
}

// Unmount first: the section listens for the connection, so coming back online while it is
// mounted would update it after the test.
afterEach(() => {
  cleanup();
  setOnline(true);
});

/** The backend's 409 when a data set the call needs is not shared in "What AI can use". */
function notShared(path: string): BackendError {
  const error = new BackendError("client", path, 409);
  error.code = "ai_data_access_required";
  return error;
}

describe("<AskSection />", () => {
  it("shows the page's two ideas questions and the allowance once the backend says it is open", async () => {
    const client = fakeClient();
    renderSection(client);
    const section = await screen.findByRole("region", { name: "Ask about this page" });
    expect(
      within(section)
        .getAllByRole("button")
        .map((b) => b.textContent),
    ).toEqual(["How can I improve my budget?", "How could I make my budget easier to keep to?"]);
    // 3 allowed, 1 used: 2 left.
    expect(screen.getByTestId("ask-allowance").textContent).toBe(
      "Written by AI from your figures. 2 of 3 left this month.",
    );
  });

  it("counts the questions being shown once, and not while they stay hidden", async () => {
    const track = vi.fn();
    Object.assign(window, { umami: { track } });
    try {
      const closed = fakeClient({ status: vi.fn(async () => ({ ...STATUS, enabled: false })) });
      const { unmount } = renderSection(closed);
      await waitFor(() => expect(closed.status).toHaveBeenCalledTimes(1));
      expect(track).not.toHaveBeenCalled();
      unmount();
      renderSection(fakeClient());
      await screen.findByRole("region", { name: "Ask about this page" });
      // The count runs in an effect, which React may run just after the section is on screen.
      await waitFor(() => expect(track).toHaveBeenCalled());
      expect(track.mock.calls).toEqual([["ask-open"]]);
    } finally {
      Reflect.deleteProperty(window, "umami");
    }
  });

  it("stays hidden while the backend says AI questions are closed, or the status cannot be read", async () => {
    const closed = fakeClient({ status: vi.fn(async () => ({ ...STATUS, enabled: false })) });
    const { unmount } = renderSection(closed);
    await waitFor(() => expect(closed.status).toHaveBeenCalledTimes(1));
    expect(screen.queryByTestId("ask-section")).toBeNull();
    unmount();
    const failing = fakeClient({
      status: vi.fn(async () => {
        throw new Error("x");
      }),
    });
    renderSection(failing);
    await waitFor(() => expect(failing.status).toHaveBeenCalledTimes(1));
    expect(screen.queryByTestId("ask-section")).toBeNull();
  });

  it("asks nothing while the ask flag or the page's own area is off, or the flags are unknown", async () => {
    const client = fakeClient();
    renderSection(client, { features: ["budget"] }).unmount();
    renderSection(client, { features: null }).unmount();
    renderSection(client, { features: ["ask", "mortgage"] });
    await act(async () => undefined);
    expect(client.status).not.toHaveBeenCalled();
    expect(screen.queryByTestId("ask-section")).toBeNull();
  });

  it("asks for consent in place on a first press, and asks once AI answers are turned on", async () => {
    const client = fakeClient({ status: vi.fn(async () => ({ ...STATUS, optedIn: false })) });
    renderSection(client);
    fireEvent.click(await screen.findByRole("button", { name: "How can I improve my budget?" }));
    const consent = screen.getByTestId("ask-consent");
    expect(consent.textContent).toContain(
      "The figures on this page, rounded, and Flump's own labels. Never your name, account names, notes or anything you typed.",
    );
    expect(consent.textContent).toContain(
      "Anthropic, which runs Claude, in the US. Not used to train AI. Deleted within 30 days, unless the law or Anthropic's safety rules need it kept longer.",
    );
    expect(client.ask).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Turn on AI answers" }));
    await waitFor(() => expect(client.ask).toHaveBeenCalledWith("budget-improve"));
    expect(client.setConsent).toHaveBeenCalledWith(true);
    // The consent call came first.
    expect(client.setConsent.mock.invocationCallOrder[0]).toBeLessThan(
      client.ask.mock.invocationCallOrder[0] ?? 0,
    );
  });

  it("a double press on Turn on AI answers sends one consent call and one question", async () => {
    const consent = Promise.withResolvers<AskStatusResponse>();
    const client = fakeClient({
      status: vi.fn(async () => ({ ...STATUS, optedIn: false })),
      setConsent: vi.fn(() => consent.promise),
    });
    renderSection(client);
    fireEvent.click(await screen.findByRole("button", { name: "How can I improve my budget?" }));
    const turnOn = screen.getByRole("button", { name: "Turn on AI answers" });
    // Both presses land before React renders again, as a quick double click can.
    act(() => {
      turnOn.click();
      turnOn.click();
    });
    expect(client.setConsent).toHaveBeenCalledTimes(1);
    // While the call runs the button says it is busy, keeps focus and ignores presses.
    expect(turnOn.getAttribute("aria-busy")).toBe("true");
    fireEvent.click(turnOn);
    expect(screen.getByRole("button", { name: "Not now" })).toHaveProperty("disabled", true);
    await act(async () => consent.resolve({ ...STATUS, optedIn: true }));
    await waitFor(() => expect(client.ask).toHaveBeenCalledTimes(1));
    expect(client.setConsent).toHaveBeenCalledTimes(1);
  });

  it("a double press on a question asks it once", async () => {
    const pending = Promise.withResolvers<AskResponse>();
    const client = fakeClient({ ask: vi.fn(() => pending.promise) });
    renderSection(client);
    const button = await screen.findByRole("button", { name: "How can I improve my budget?" });
    act(() => {
      button.click();
      button.click();
    });
    fireEvent.click(question());
    expect(client.ask).toHaveBeenCalledTimes(1);
    await act(async () =>
      pending.resolve({ status: "fallback", questionId: "budget-improve", reason: "error" }),
    );
    // Free again once the first has finished.
    await act(async () => fireEvent.click(question()));
    expect(client.ask).toHaveBeenCalledTimes(2);
  });

  it("a failed consent call says nothing changed and asks nothing", async () => {
    const client = fakeClient({
      status: vi.fn(async () => ({ ...STATUS, optedIn: false })),
      setConsent: vi.fn(async () => {
        throw new Error("down");
      }),
    });
    renderSection(client);
    fireEvent.click(await screen.findByRole("button", { name: "How can I improve my budget?" }));
    fireEvent.click(screen.getByRole("button", { name: "Turn on AI answers" }));
    expect((await screen.findByRole("alert")).textContent).toBe(
      "We could not turn on AI answers. Nothing has changed. Try again.",
    );
    expect(client.ask).not.toHaveBeenCalled();
  });

  it("turning answers on with nothing shared with AI says where to share, and asks nothing", async () => {
    const client = fakeClient({
      status: vi.fn(async () => ({ ...STATUS, optedIn: false })),
      setConsent: vi.fn(async () => {
        throw notShared("/me/ask-consent");
      }),
    });
    renderSection(client);
    fireEvent.click(await screen.findByRole("button", { name: "How can I improve my budget?" }));
    fireEvent.click(screen.getByRole("button", { name: "Turn on AI answers" }));
    expect((await screen.findByTestId("ask-fallback")).textContent).toBe(
      'Share something with AI first. You can choose what in Connect AI, under "What AI can use". Nothing has changed.',
    );
    expect(client.ask).not.toHaveBeenCalled();
  });

  it("Not now goes back to the questions without asking, focus on the question pressed", async () => {
    const client = fakeClient({ status: vi.fn(async () => ({ ...STATUS, optedIn: false })) });
    renderSection(client);
    fireEvent.click(await screen.findByRole("button", { name: "How can I improve my budget?" }));
    // The consent step takes focus at its heading.
    expect(document.activeElement).toBe(
      screen.getByRole("heading", { name: "Turn on AI answers" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Not now" }));
    expect(screen.queryByTestId("ask-consent")).toBeNull();
    expect(document.activeElement).toBe(question());
    expect(client.setConsent).not.toHaveBeenCalled();
    expect(client.ask).not.toHaveBeenCalled();
  });

  it("shows the consent step when the backend says consent is needed", async () => {
    const refusal = new BackendError("forbidden", "/ask", 403);
    refusal.code = "ask_consent_required";
    const client = fakeClient({
      ask: vi.fn(async () => {
        throw refusal;
      }),
    });
    renderSection(client);
    fireEvent.click(await screen.findByRole("button", { name: "How can I improve my budget?" }));
    expect(await screen.findByTestId("ask-consent")).toBeDefined();
    // The refusal lands outside act, so the effect that moves focus runs just after the step shows.
    await waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole("heading", { name: "Turn on AI answers" }),
      ),
    );
  });

  it("says it is writing, once, then shows the answer in place of the questions", async () => {
    const pending = Promise.withResolvers<AskResponse>();
    const client = fakeClient({ ask: vi.fn(() => pending.promise) });
    renderSection(client);
    const pressed = await screen.findByRole("button", { name: "How can I improve my budget?" });
    pressed.focus();
    fireEvent.click(pressed);
    const visible = screen.getByTestId("ask-writing");
    expect(visible.textContent).toBe("Writing your answer");
    // Read once: the polite live region carries the words, the visible line is hidden from
    // assistive technology, and no other element says them.
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe("Writing your answer"));
    expect(visible.getAttribute("aria-hidden")).toBe("true");
    const readable = screen
      .getAllByText("Writing your answer")
      .filter((el) => el.closest("[aria-hidden='true']") === null);
    expect(readable).toEqual([screen.getByRole("status")]);
    // The pressed question keeps focus while it is answered, busy, not disabled.
    expect(question().getAttribute("aria-busy")).toBe("true");
    expect(document.activeElement).toBe(question());
    await act(async () =>
      pending.resolve({
        status: "answer",
        questionId: "budget-improve",
        blocks: [
          {
            kind: "paragraph",
            pieces: [
              { text: "Your income is " },
              { slot: "income", kind: "money", value: 2500, sent: 2500 },
              { text: " a month." },
            ],
          },
        ],
        saved: false,
        remaining: 1,
      }),
    );
    const answer = screen.getByTestId("ask-answer");
    expect(answer.textContent).toContain("Your income is £2,500 a month.");
    // The answer is read from focus; the live region says nothing more.
    expect(document.activeElement).toBe(answer);
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe(""));
    expect(screen.queryByRole("button", { name: "How can I improve my budget?" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Ask another" }));
    // Back to the list, focus on the question, the allowance now 1 of 3.
    expect(document.activeElement).toBe(question());
    expect(screen.getByTestId("ask-allowance").textContent).toBe(
      "Written by AI from your figures. 1 of 3 left this month.",
    );
  });

  it("says which figure is missing, once, and links to where it is added", async () => {
    const client = fakeClient({
      ask: vi.fn(async () => ({
        status: "missing" as const,
        questionId: "budget-improve" as const,
        missing: ["budgetIncome"],
        notice: null,
      })),
    });
    renderSection(client);
    fireEvent.click(await screen.findByRole("button", { name: "How can I improve my budget?" }));
    const line = await screen.findByTestId("ask-missing");
    expect(line.textContent).toBe("Add your income to your budget to get this answer. Open Budget");
    expect(within(line).getByRole("link", { name: "Open Budget" }).getAttribute("href")).toBe(
      "/app/budget",
    );
    await waitFor(() =>
      expect(screen.getByRole("status").textContent).toBe(
        "Add your income to your budget to get this answer.",
      ),
    );
    expect(document.activeElement).toBe(question());
  });

  it("at the limit says when it resets, once, with Flump Plus only while Plus is on", async () => {
    const limit = vi.fn(async () => ({
      status: "limit_reached" as const,
      questionId: "budget-improve" as const,
      resetsOn: "2027-01-01",
    }));
    const { unmount } = renderSection(fakeClient({ ask: limit }), { features: ["ask", "budget"] });
    fireEvent.click(await screen.findByRole("button", { name: "How can I improve my budget?" }));
    const line = await screen.findByTestId("ask-limit");
    expect(line.textContent).toBe(
      "You've used your 3 questions this month. They reset on 1 January.",
    );
    expect(question()).toHaveProperty("disabled", true);
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe(line.textContent));
    // The question cannot take focus now, so the section's heading does.
    expect(document.activeElement).toBe(
      screen.getByRole("heading", { name: "Ask about this page" }),
    );
    unmount();

    renderSection(fakeClient({ ask: limit }), { features: ["ask", "budget", "plus"] });
    fireEvent.click(await screen.findByRole("button", { name: "How can I improve my budget?" }));
    const withPlus = await screen.findByTestId("ask-limit");
    expect(
      within(withPlus).getByRole("link", { name: "See Flump Plus" }).getAttribute("href"),
    ).toBe("/app/plus");
  });

  it("with no questions left when it opens, shows the limit line, not questions to press", async () => {
    const client = fakeClient({ status: vi.fn(async () => ({ ...STATUS, used: 3 })) });
    renderSection(client);
    const line = await screen.findByTestId("ask-limit");
    expect(line.textContent).toBe(
      "You've used your 3 questions this month. They reset on 1 January.",
    );
    expect(question()).toHaveProperty("disabled", true);
    expect(screen.queryByTestId("ask-allowance")).toBeNull();
    // Load-time content, not announced.
    expect(screen.getByRole("status").textContent).toBe("");
  });

  it("disables the questions offline and says it needs a connection", async () => {
    const client = fakeClient();
    renderSection(client, { features: ["ask", "budget"] });
    await screen.findByTestId("ask-allowance");
    act(() => setOnline(false));
    expect(screen.getByTestId("ask-offline").textContent).toBe("Needs a connection");
    expect(question()).toHaveProperty("disabled", true);
  });

  it("offline before the status was read, shows nothing, and reads it on reconnecting", async () => {
    setOnline(false);
    const client = fakeClient();
    renderSection(client, { features: ["ask", "budget"] });
    expect(screen.queryByTestId("ask-section")).toBeNull();
    expect(client.status).not.toHaveBeenCalled();
    act(() => setOnline(true));
    await waitFor(() => expect(client.status).toHaveBeenCalledTimes(1));
    expect(await screen.findByTestId("ask-allowance")).toBeDefined();
  });

  it("reads the status again on reconnecting when the first read failed", async () => {
    const status = vi
      .fn<AskClient["status"]>()
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValue(STATUS);
    renderSection(fakeClient({ status }));
    await waitFor(() => expect(status).toHaveBeenCalledTimes(1));
    expect(screen.queryByTestId("ask-section")).toBeNull();
    act(() => setOnline(false));
    act(() => setOnline(true));
    await waitFor(() => expect(status).toHaveBeenCalledTimes(2));
    expect(await screen.findByTestId("ask-allowance")).toBeDefined();
  });

  it.each([
    ["check_failed", "We could not write an answer. Nothing was used. Try again."],
    ["refused", "We could not write an answer. Nothing was used. Try again."],
    ["error", "We could not write an answer. Nothing was used. Try again."],
    [
      "busy",
      "We could not write an answer just now. Nothing was used. Try again in a few minutes.",
    ],
    ["limit", "We could not answer more questions today. Nothing was used. Try again tomorrow."],
  ] as const)(
    "a %s fallback says no answer was written, once, and keeps the questions",
    async (reason, words) => {
      const client = fakeClient({
        ask: vi.fn(async () => ({
          status: "fallback" as const,
          questionId: "budget-improve" as const,
          reason,
        })),
      });
      renderSection(client);
      fireEvent.click(await screen.findByRole("button", { name: "How can I improve my budget?" }));
      expect((await screen.findByTestId("ask-fallback")).textContent).toBe(words);
      await waitFor(() => expect(screen.getByRole("status").textContent).toBe(words));
      expect(question()).toHaveProperty("disabled", false);
      expect(document.activeElement).toBe(question());
      // No allowance line implying one was used.
      expect(screen.queryByTestId("ask-allowance")).toBeNull();
    },
  );

  it("hides the section when the backend says the area is off (404 feature_disabled)", async () => {
    const closed = new BackendError("not-found", "/ask", 404);
    closed.code = "feature_disabled";
    const client = fakeClient({
      ask: vi.fn(async () => {
        throw closed;
      }),
    });
    renderSection(client);
    fireEvent.click(await screen.findByRole("button", { name: "How can I improve my budget?" }));
    await waitFor(() => expect(screen.queryByTestId("ask-section")).toBeNull());
  });

  it("hides the section when turning answers on finds the area off", async () => {
    const closed = new BackendError("not-found", "/me/ask-consent", 404);
    closed.code = "feature_disabled";
    const client = fakeClient({
      status: vi.fn(async () => ({ ...STATUS, optedIn: false })),
      setConsent: vi.fn(async () => {
        throw closed;
      }),
    });
    renderSection(client);
    fireEvent.click(await screen.findByRole("button", { name: "How can I improve my budget?" }));
    fireEvent.click(screen.getByRole("button", { name: "Turn on AI answers" }));
    await waitFor(() => expect(screen.queryByTestId("ask-section")).toBeNull());
    expect(client.ask).not.toHaveBeenCalled();
  });

  it.each([
    [
      "a 429",
      new BackendError("rate-limited", "/ask", 429),
      "We could not ask that just now. Nothing was used. Try again in a minute.",
    ],
    // A timeout is reported as unavailable: the backend may have finished, so no claim either way.
    [
      "a timeout",
      new BackendError("unavailable", "/ask"),
      "We could not get an answer. Try again.",
    ],
    ["a lost connection", new Error("down"), "We could not get an answer. Try again."],
    [
      "a 401",
      new BackendError("unauthorised", "/ask", 401),
      "Your session has ended. Sign in again to ask.",
    ],
    [
      "a 409 for a data set not shared with AI",
      notShared("/ask"),
      'This question needs figures you have not shared with AI, which can include the pay, housing, accounts and debts in your budget. You can share them in Connect AI, under "What AI can use".',
    ],
  ])("%s says so without the allowance line", async (_name, error, words) => {
    const client = fakeClient({
      ask: vi.fn(async () => {
        throw error;
      }),
    });
    renderSection(client);
    fireEvent.click(await screen.findByRole("button", { name: "How can I improve my budget?" }));
    expect((await screen.findByTestId("ask-fallback")).textContent).toBe(words);
    expect(screen.queryByTestId("ask-allowance")).toBeNull();
    expect(screen.getByTestId("ask-section").textContent).not.toMatch(/left this month/);
  });
});
