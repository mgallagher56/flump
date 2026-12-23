// @vitest-environment node
import { setImmediate as nextTurn } from "node:timers/promises";
import { describe, expect, it, vi } from "vite-plus/test";
import { JoinedChunks } from "./joinedChunks.server";

const collect = (stream: JoinedChunks) => {
  const chunks: Array<string> = [];
  stream.on("data", (chunk: Buffer) => chunks.push(chunk.toString()));
  return chunks;
};

describe("JoinedChunks", () => {
  it("sends many small writes as one chunk, in order", async () => {
    const stream = new JoinedChunks();
    const chunks = collect(stream);
    for (const part of ["<p", ">", "£5", "</p>"]) {
      stream.write(part);
    }
    await nextTurn();
    await nextTurn();
    expect(chunks).toEqual(["<p>£5</p>"]);
  });

  it("sends what is held without waiting for the next write or the end", async () => {
    const stream = new JoinedChunks();
    const chunks = collect(stream);
    stream.write("shell");
    await nextTurn();
    await nextTurn();
    stream.write("late part");
    await nextTurn();
    await nextTurn();
    expect(chunks).toEqual(["shell", "late part"]);
  });

  it("splits a long page and loses nothing to a slow reader", async () => {
    const stream = new JoinedChunks();
    // Counted as the stream sends them: how a slow reader gets them back differs between Node versions.
    const push = vi.spyOn(stream, "push");
    const parts = Array.from({ length: 20_000 }, (_, i) => `<i>${i}</i>`);
    const accepted = parts.map((part) => stream.write(part));
    // With nobody reading, it asks the writer to wait rather than hold the page without limit.
    expect(accepted.at(-1)).toBe(false);
    stream.end();
    const chunks: Array<string> = [];
    for await (const chunk of stream) {
      chunks.push(String(chunk));
      await nextTurn();
    }
    expect(chunks.join("")).toBe(parts.join(""));
    const sent = push.mock.calls.filter(([chunk]) => chunk !== null).length;
    expect(sent).toBeGreaterThan(1);
    expect(sent).toBeLessThan(40);
  });

  it("sends nothing after it is destroyed", async () => {
    const stream = new JoinedChunks();
    const push = vi.spyOn(stream, "push");
    stream.write("gone");
    stream.destroy();
    await nextTurn();
    await nextTurn();
    expect(push).not.toHaveBeenCalled();
  });
});
