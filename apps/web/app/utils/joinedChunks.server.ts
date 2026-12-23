import { Transform } from "node:stream";
import type { TransformCallback } from "node:stream";

/** Enough to be worth a chunk of its own, so a long page still starts to arrive early. */
const CHUNK_BYTES = 16 * 1024;

/**
 * Joins what is written in one go into few chunks. On Bun, react-dom writes every tag and attribute
 * on its own (its Node build joins them), React Router flushes the response after every chunk, and
 * a flush ends a gzip block. A page then left in about 15,000 pieces, larger than uncompressed,
 * and the browser took over a second longer to read it.
 *
 * What is held goes out at the end of the current turn of the event loop, so a part streamed in
 * later is never kept waiting for the next one.
 */
export class JoinedChunks extends Transform {
  #held: Array<Buffer> = [];
  #heldBytes = 0;
  #timer: NodeJS.Immediate | undefined;

  override _transform(chunk: Buffer, _encoding: BufferEncoding, done: TransformCallback): void {
    this.#held.push(chunk);
    this.#heldBytes += chunk.length;
    if (this.#heldBytes >= CHUNK_BYTES) {
      this.#send();
    } else {
      this.#timer ??= setImmediate(() => this.#send());
    }
    done();
  }

  override _flush(done: TransformCallback): void {
    this.#send();
    done();
  }

  override _destroy(error: Error | null, done: (error?: Error | null) => void): void {
    clearImmediate(this.#timer);
    this.#held = [];
    done(error);
  }

  #send(): void {
    clearImmediate(this.#timer);
    this.#timer = undefined;
    if (this.#held.length > 0) {
      this.push(Buffer.concat(this.#held));
      this.#held = [];
      this.#heldBytes = 0;
    }
  }
}
