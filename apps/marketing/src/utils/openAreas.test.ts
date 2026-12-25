// @vitest-environment node
import { examplesOffered } from "@flump/example/people";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import {
  isAreaOpen,
  isConnectAiOpen,
  isExampleOpen,
  isGroupExpensesOpen,
  isMailingListOpen,
  isPlusForTwoOpen,
  isPlusOpen,
} from "./openAreas";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("isAreaOpen", () => {
  it("is open only when a list was read and holds the key", () => {
    vi.stubGlobal("__FLUMP_OPEN_AREAS__", null);
    expect(isAreaOpen("workLog")).toBe(false);
    vi.stubGlobal("__FLUMP_OPEN_AREAS__", ["pay"]);
    expect(isAreaOpen("workLog")).toBe(false);
    vi.stubGlobal("__FLUMP_OPEN_AREAS__", ["pay", "workLog"]);
    expect(isAreaOpen("workLog")).toBe(true);
  });
});

describe("isConnectAiOpen", () => {
  it("is open only when a list was read and holds it, so Plus never sells it on a guess", () => {
    vi.stubGlobal("__FLUMP_OPEN_AREAS__", null);
    expect(isConnectAiOpen()).toBe(false);
    vi.stubGlobal("__FLUMP_OPEN_AREAS__", ["plus"]);
    expect(isConnectAiOpen()).toBe(false);
    vi.stubGlobal("__FLUMP_OPEN_AREAS__", ["connectAi"]);
    expect(isConnectAiOpen()).toBe(true);
  });

  it("ignores a key it does not know, so an unknown key opens nothing", () => {
    vi.stubGlobal("__FLUMP_OPEN_AREAS__", ["connectAiV2"]);
    expect(isConnectAiOpen()).toBe(false);
  });
});

describe("isMailingListOpen", () => {
  it("is open only when a list was read and holds it", () => {
    vi.stubGlobal("__FLUMP_OPEN_AREAS__", null);
    expect(isMailingListOpen()).toBe(false);
    vi.stubGlobal("__FLUMP_OPEN_AREAS__", ["plus"]);
    expect(isMailingListOpen()).toBe(false);
    vi.stubGlobal("__FLUMP_OPEN_AREAS__", ["mailingList"]);
    expect(isMailingListOpen()).toBe(true);
  });
});

describe("isPlusOpen", () => {
  it("is closed when the build did not read the list: nothing is offered for sale on a guess", () => {
    vi.stubGlobal("__FLUMP_OPEN_AREAS__", null);
    expect(isPlusOpen()).toBe(false);
  });

  it("is open only when plus is on for everyone", () => {
    vi.stubGlobal("__FLUMP_OPEN_AREAS__", ["pay", "budget"]);
    expect(isPlusOpen()).toBe(false);
    vi.stubGlobal("__FLUMP_OPEN_AREAS__", ["pay", "plus"]);
    expect(isPlusOpen()).toBe(true);
  });
});

describe("isGroupExpensesOpen", () => {
  it("is open only when the list was read and its area is on for everyone", () => {
    vi.stubGlobal("__FLUMP_OPEN_AREAS__", null);
    expect(isGroupExpensesOpen()).toBe(false);
    vi.stubGlobal("__FLUMP_OPEN_AREAS__", ["pay", "plus"]);
    expect(isGroupExpensesOpen()).toBe(false);
    vi.stubGlobal("__FLUMP_OPEN_AREAS__", ["pay", "splitCosts"]);
    expect(isGroupExpensesOpen()).toBe(true);
  });
});

describe("isPlusForTwoOpen", () => {
  it("is open only when the list was read with both Flump Plus and the plan for two on", () => {
    vi.stubGlobal("__FLUMP_OPEN_AREAS__", null);
    expect(isPlusForTwoOpen()).toBe(false);
    vi.stubGlobal("__FLUMP_OPEN_AREAS__", ["pay", "plus"]);
    expect(isPlusForTwoOpen()).toBe(false);
    vi.stubGlobal("__FLUMP_OPEN_AREAS__", ["pay", "plusForTwo"]);
    expect(isPlusForTwoOpen()).toBe(false);
    vi.stubGlobal("__FLUMP_OPEN_AREAS__", ["plus", "plusForTwo"]);
    expect(isPlusForTwoOpen()).toBe(true);
  });
});

describe("isExampleOpen", () => {
  const needed = ["budget", "savings", "accountsList"] as const;

  it("is open only while the view is, with the areas the web app needs to offer an example", () => {
    vi.stubGlobal("__FLUMP_OPEN_AREAS__", null);
    expect(isExampleOpen()).toBe(false);
    vi.stubGlobal("__FLUMP_OPEN_AREAS__", needed);
    expect(isExampleOpen()).toBe(false);
    vi.stubGlobal("__FLUMP_OPEN_AREAS__", ["exampleView", ...needed]);
    expect(isExampleOpen()).toBe(true);
    expect(examplesOffered(needed)).toEqual(["renting"]);
  });

  it.each(needed)("is closed without %s, as Renting is", (missing) => {
    const open = needed.filter((key) => key !== missing);
    vi.stubGlobal("__FLUMP_OPEN_AREAS__", ["exampleView", ...open]);
    expect(isExampleOpen()).toBe(false);
    expect(examplesOffered(open)).toEqual([]);
  });
});
