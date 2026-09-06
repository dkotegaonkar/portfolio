/**
 * Loader for the preloaded MuseTalk source frames.
 *
 * The avatar service sends only the region it repaints, so the browser needs
 * the frames underneath it. Those ship as one packed file rather than one
 * request per frame — see avatar/make-frame-pack.py for the writer.
 *
 * Layout (little-endian):
 *
 *   magic  "AVF1"        4 bytes
 *   uint16 count         unique source frames
 *   uint16 size          frame edge in px (square)
 *   uint32 length[count] JPEG byte length per frame
 *   ...concatenated JPEG payloads, in frame order
 *
 * Frames are held as Blobs, not ImageBitmaps: a decoded 512px frame is 1MB of
 * RGBA, so the current 493-frame pack would be ~493MB held open — far too much
 * for a widget. Decoding happens per patch instead, which is affordable
 * because patches arrive seconds ahead of the audio they belong to.
 */

const MAGIC = 0x31465641; // "AVF1" little-endian

export class FramePack {
  private readonly blobs: Blob[] = [];
  /** Edge length of a source frame in px. */
  readonly size: number;

  private constructor(blobs: Blob[], size: number) {
    this.blobs = blobs;
    this.size = size;
  }

  /** Unique frames. The MuseTalk cycle is twice this, mirrored. */
  get count(): number {
    return this.blobs.length;
  }

  static async load(url: string, signal?: AbortSignal): Promise<FramePack> {
    const response = await fetch(url, { signal });
    if (!response.ok) {
      throw new Error(`frame pack ${response.status}`);
    }
    const buffer = await response.arrayBuffer();
    const view = new DataView(buffer);

    if (buffer.byteLength < 8 || view.getUint32(0, true) !== MAGIC) {
      throw new Error("frame pack: bad magic");
    }
    const count = view.getUint16(4, true);
    const size = view.getUint16(6, true);

    const lengths: number[] = [];
    let cursor = 8;
    for (let i = 0; i < count; i++) {
      lengths.push(view.getUint32(cursor, true));
      cursor += 4;
    }

    const blobs: Blob[] = [];
    for (const length of lengths) {
      blobs.push(
        new Blob([buffer.slice(cursor, cursor + length)], {
          type: "image/jpeg",
        }),
      );
      cursor += length;
    }

    if (cursor !== buffer.byteLength) {
      throw new Error(
        `frame pack: expected ${cursor} bytes, got ${buffer.byteLength}`,
      );
    }
    return new FramePack(blobs, size);
  }

  /**
   * Decode the source frame for a cycle index.
   *
   * MuseTalk builds its cycle as `frames + reversed(frames)`, so the second
   * half mirrors back onto the first — only the unique frames are shipped and
   * the index is folded here.
   */
  async frameAt(cycleIdx: number): Promise<ImageBitmap | null> {
    const n = this.blobs.length;
    if (n === 0) return null;

    const wrapped = ((cycleIdx % (n * 2)) + n * 2) % (n * 2);
    const index = wrapped < n ? wrapped : n * 2 - 1 - wrapped;

    try {
      return await createImageBitmap(this.blobs[index]);
    } catch {
      // One undecodable frame should cost one frame, not the conversation.
      return null;
    }
  }
}
