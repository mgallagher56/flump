import { OrbAreaProvider } from "@repo/ui";
import { documentDefinitions } from "@repo/ui/illustration-data";
import { act, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vite-plus/test";
import { LateEmptyState } from "./LateEmptyState";
import { emptyPicture } from "./LateEmptyState.styles";

const SCENE_FILE = "../EmptyScene/EmptyScene";
afterEach(() => {
  vi.doUnmock(SCENE_FILE);
});

it("draws the scene in the app, once its file is here", async () => {
  const { container } = render(
    <OrbAreaProvider value="savings">
      <LateEmptyState id="empty" scene="empty-savings" title="No savings accounts yet" />
    </OrbAreaProvider>,
  );
  expect(screen.getByRole("heading", { name: "No savings accounts yet" })).toBeDefined();
  await waitFor(() =>
    expect(container.querySelector('svg[data-scene="empty-savings"]')).not.toBeNull(),
  );
});

it("draws no picture outside the app's areas", () => {
  const { container } = render(<LateEmptyState id="empty" scene="empty-savings" title="None" />);
  expect(container.querySelector("#empty-illustration")).toBeNull();
});

it("keeps the words and the picture's space when its file cannot be fetched", async () => {
  vi.resetModules();
  vi.doMock(SCENE_FILE, () => {
    throw new TypeError("Failed to fetch dynamically imported module");
  });
  const offline = await import("./LateEmptyState");
  const ui = await import("@repo/ui");
  const { container } = render(
    <ui.OrbAreaProvider value="budget">
      <offline.LateEmptyState id="empty" scene="feature-budget" title="No budget yet" />
    </ui.OrbAreaProvider>,
  );
  await act(async () => {
    await vi.dynamicImportSettled();
  });
  expect(screen.getByRole("heading", { name: "No budget yet" })).toBeDefined();
  expect(container.querySelector("#empty-illustration")).not.toBeNull();
  expect(container.querySelector("svg[data-scene]")).toBeNull();
});

it.each(["feature-budget", "empty-savings"] as const)("keeps %s's own shape", (scene) => {
  expect(emptyPicture({ scene })).toContain(`asp_300_/_${documentDefinitions[scene].height}`);
});
