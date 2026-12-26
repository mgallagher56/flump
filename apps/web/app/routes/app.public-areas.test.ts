import { RouterContextProvider } from "react-router";
import { expect, it, vi } from "vite-plus/test";
import { loader } from "./app.public-areas";

const read = vi.hoisted(() => vi.fn());
vi.mock("~/services/public-features.server", () => ({ loadPublicFeatures: read }));

const load = () => {
  const request = new Request("http://localhost/app/public-areas");
  return loader({
    request,
    url: new URL(request.url),
    params: {},
    context: new RouterContextProvider(),
    pattern: "/app/public-areas",
  });
};

it("gives the areas on for everyone, and none when they cannot be read", async () => {
  read.mockResolvedValueOnce(["helpCentre"]).mockResolvedValueOnce(null);
  expect(await load()).toEqual({ areas: ["helpCentre"] });
  expect(await load()).toEqual({ areas: [] });
});
