import { act, fireEvent, render, screen } from "@testing-library/react";
import { createContext, Suspense, use, useState } from "react";
import type { ReactNode } from "react";
import { hydrateRoot } from "react-dom/client";
import type { Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { lateChunk, LatePart } from "./latePart";
import { ChunkPage, LATE_PARTS_WAIT_MS, loadLateParts, pageChunk } from "./pageChunk";

const Words = ({ words }: { words: string }) => <p id="charts">{words}</p>;
const PROPS = { words: "Charts" };

/** A chunk that arrives, or fails, when the test says so. */
const heldChunk = () => {
  let arrive: (() => void) | undefined;
  let fail: (() => void) | undefined;
  const chunk = new Promise<typeof Words>((resolve, reject) => {
    arrive = () => resolve(Words);
    fail = () => reject(new Error("offline"));
  });
  return { load: () => chunk, arrive: () => arrive?.(), fail: () => fail?.() };
};

const Theme = createContext("light");
const Page = ({ children }: { children: ReactNode }) => {
  const [theme, setTheme] = useState("light");
  return (
    <Theme value={theme}>
      <main>
        <Heading />
        <button onClick={() => setTheme("dark")} type="button">
          Dark
        </button>
        {children}
      </main>
    </Theme>
  );
};
const Heading = () => <h1>{use(Theme)}</h1>;

const AreaHeading = ({ area }: { area: string }) => <h1>{area}</h1>;

const part = () => document.getElementById("charts")?.textContent;

/** As in the build: the part adds itself when the page's own chunk runs, and one page has areas. */
const pageWithPart = (load: () => Promise<typeof Words>) =>
  pageChunk(
    async () => {
      const chunk = lateChunk("charts", load);
      return ({ area = "accounts" }: { area?: string }) => (
        <main>
          <h1>{area}</h1>
          <LatePart chunk={chunk} key={area} props={PROPS} />
        </main>
      );
    },
    () => ["charts"],
  );

describe("late parts", () => {
  let root: Root | undefined;
  afterEach(async () => {
    await act(async () => root?.unmount());
    root = undefined;
    document.body.replaceChildren();
    vi.useRealTimers();
    window.history.replaceState(null, "", "/");
  });

  /** The page as the server sends it, then the browser's own render over it. */
  const hydratePage = async (load: () => Promise<typeof Words>) => {
    const container = document.createElement("div");
    container.innerHTML = renderToString(
      <Page>
        <LatePart
          chunk={{ id: "charts", loaded: Words, preload: async () => Words }}
          props={PROPS}
        />
      </Page>,
    );
    document.body.append(container);
    const chunk = lateChunk("charts", load);
    await act(async () => {
      root = hydrateRoot(
        container,
        <Page>
          <LatePart chunk={chunk} props={PROPS} />
        </Page>,
        { onRecoverableError: () => {} },
      );
    });
    return chunk;
  };

  it("keeps the server's drawing while the code loads, even when the theme changes", async () => {
    const { load, arrive } = heldChunk();
    await hydratePage(load);
    expect(part()).toBe("Charts");
    await act(async () => {
      fireEvent.click(screen.getByRole("button"));
    });
    expect(screen.getByRole("heading").textContent).toBe("dark");
    expect(part()).toBe("Charts");
    await act(async () => arrive());
    expect(part()).toBe("Charts");
    expect(document.querySelectorAll("#charts")).toHaveLength(1);
  });

  it("keeps the server's drawing for good when the code cannot load", async () => {
    const { load, fail } = heldChunk();
    await hydratePage(load);
    await act(async () => fail());
    expect(part()).toBe("Charts");
    await act(async () => {
      fireEvent.click(screen.getByRole("button"));
    });
    expect(screen.getByRole("heading").textContent).toBe("dark");
    expect(part()).toBe("Charts");
  });

  it("keeps the drawing on the old page while a link to the next one waits", async () => {
    const { load } = heldChunk();
    await hydratePage(load);
    // The address changes first; the old page stays up until the next is ready.
    window.history.pushState(null, "", "/features/budget");
    await act(async () => {
      fireEvent.click(screen.getByRole("button"));
    });
    expect(part()).toBe("Charts");
  });

  it("tries again on the next area after a failure, once for each", async () => {
    const load = vi.fn<() => Promise<typeof Words>>().mockRejectedValue(new Error("offline"));
    const page = pageWithPart(load);
    window.history.pushState(null, "", "/features/accounts");
    const { rerender } = await act(async () =>
      render(<ChunkPage chunk={page} props={{ area: "accounts" }} />),
    );
    expect(screen.getByRole("heading").textContent).toBe("accounts");
    expect(part()).toBeUndefined();
    const tries = load.mock.calls.length;
    await act(async () => rerender(<ChunkPage chunk={page} props={{ area: "accounts" }} />));
    expect(load).toHaveBeenCalledTimes(tries);

    load.mockResolvedValue(Words);
    await act(async () => rerender(<ChunkPage chunk={page} props={{ area: "budget" }} />));
    expect(screen.getByRole("heading").textContent).toBe("budget");
    expect(part()).toBe("Charts");
    expect(load).toHaveBeenCalledTimes(tries + 1);
  });

  it("shows at once when it has already loaded, and loads once", async () => {
    const load = vi.fn(async () => Words);
    const chunk = lateChunk("charts", load);
    await loadLateParts();
    render(<LatePart chunk={chunk} props={PROPS} />);
    expect(part()).toBe("Charts");
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("holds a page reached by a link until its late parts have loaded", async () => {
    const { load, arrive } = heldChunk();
    const page = pageWithPart(load);
    await act(async () => {
      render(<ChunkPage chunk={page} props={{}} />);
    });
    expect(screen.queryByRole("main")).toBeNull();
    await act(async () => arrive());
    expect(part()).toBe("Charts");
  });

  it("opens on a loaded page at once, then waits for a part only the next area has", async () => {
    const charts = heldChunk();
    const tryIt = heldChunk();
    const page = pageChunk(
      async () => {
        lateChunk("charts", charts.load);
        lateChunk("try-it", tryIt.load);
        return AreaHeading;
      },
      ({ area }) => (area === "pay" ? ["charts", "try-it"] : ["charts"]),
    );
    await page.preload();
    const show = (area: string) => (
      <Suspense fallback={<p>Waiting</p>}>
        <ChunkPage chunk={page} props={{ area }} />
      </Suspense>
    );
    const { rerender } = render(show("accounts"));
    expect(screen.getByRole("heading").textContent).toBe("accounts");
    // The same parts as the page the visit opened on: nothing more to wait for.
    rerender(show("budget"));
    expect(screen.getByRole("heading").textContent).toBe("budget");
    await act(async () => rerender(show("pay")));
    expect(screen.getByText("Waiting")).toBeDefined();
    await act(async () => {
      charts.arrive();
      tryIt.arrive();
    });
    expect(screen.queryByText("Waiting")).toBeNull();
    expect(screen.getByRole("heading").textContent).toBe("pay");
  });

  it("never holds a page for another page's late part", async () => {
    lateChunk("charts", heldChunk().load);
    const page = pageChunk(async () => () => <main>Privacy</main>);
    await act(async () => {
      render(<ChunkPage chunk={page} props={{}} />);
    });
    expect(screen.getByRole("main").textContent).toBe("Privacy");
  });

  it("never holds that page for longer than the limit", async () => {
    vi.useFakeTimers();
    const { load, arrive } = heldChunk();
    const page = pageWithPart(load);
    await act(async () => {
      render(<ChunkPage chunk={page} props={{}} />);
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(LATE_PARTS_WAIT_MS);
    });
    expect(screen.getByRole("heading").textContent).toBe("accounts");
    expect(part()).toBeUndefined();
    await act(async () => arrive());
    expect(part()).toBe("Charts");
  });
});
