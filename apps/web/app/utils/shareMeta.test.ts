// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { shareMetaTags } from "./shareMeta";

const content = (tags: ReturnType<typeof shareMetaTags>, key: string) =>
  tags.filter((tag) => ("property" in tag ? tag.property : tag.name) === key).map((t) => t.content);

describe("shareMetaTags", () => {
  const tags = shareMetaTags("https://app.flump.example/share-image.png");

  it("points og:image and twitter:image at the given absolute URL, once each", () => {
    expect(content(tags, "og:image")).toEqual(["https://app.flump.example/share-image.png"]);
    expect(content(tags, "twitter:image")).toEqual(["https://app.flump.example/share-image.png"]);
  });

  it("gives the image's real size and a large card", () => {
    // The generator draws a 1200 by 630 image (apps/e2e/scripts/generate-site-images.ts).
    expect(content(tags, "og:image:width")).toEqual(["1200"]);
    expect(content(tags, "og:image:height")).toEqual(["630"]);
    expect(content(tags, "twitter:card")).toEqual(["summary_large_image"]);
  });

  it("names the site and leaves the title to each page", () => {
    expect(content(tags, "og:site_name")).toEqual(["Flump"]);
    expect(content(tags, "og:title")).toEqual([]);
  });
});
