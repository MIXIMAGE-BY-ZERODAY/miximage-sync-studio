import test from 'node:test';
import assert from 'node:assert/strict';
import { Muxer, StreamTarget } from 'mp4-muxer';
import { createPatchableStreamAccumulator } from './mp4Encoder';

test('createPatchableStreamAccumulator patches header bytes across multiple chunks cleanly', async () => {
  const acc = createPatchableStreamAccumulator();

  acc.write(new Uint8Array([1, 2, 3, 4]), 0);
  acc.write(new Uint8Array([5, 6, 7, 8]), 4);
  acc.write(new Uint8Array([9, 10]), 8);

  // Patch spanning chunk boundary (offsets 2..5)
  acc.write(new Uint8Array([99, 98, 97, 96]), 2);

  assert.equal(acc.getByteLength(), 10);
  const bytes = new Uint8Array(await acc.toBlob().arrayBuffer());
  assert.deepEqual(Array.from(bytes), [1, 2, 99, 98, 97, 96, 7, 8, 9, 10]);
});

test('createPatchableStreamAccumulator handles mp4-muxer mdat finalize patch past chunkSize', async () => {
  const acc = createPatchableStreamAccumulator();
  let writeError: Error | null = null;

  const target = new StreamTarget({
    onData: (data, position) => {
      try {
        acc.write(data, position);
      } catch (err) {
        writeError = err instanceof Error ? err : new Error(String(err));
      }
    },
    chunked: true,
    // Small chunkSize forces multiple flushes before finalize() seeks back to patch mdat size
    chunkSize: 1024,
  });

  const muxer = new Muxer({
    target,
    video: {
      codec: 'avc',
      width: 1080,
      height: 1080,
      frameRate: 60,
    },
    fastStart: false,
    firstTimestampBehavior: 'offset',
  });

  // Write enough synthetic video data (> 12 KB) to cross multiple 1 KB StreamTarget chunks
  const framePayload = new Uint8Array(1500).fill(0x2a);
  for (let i = 0; i < 10; i++) {
    muxer.addVideoChunkRaw(
      framePayload,
      i === 0 ? 'key' : 'delta',
      Math.round((i / 60) * 1_000_000),
      Math.round((1 / 60) * 1_000_000),
      i === 0
        ? {
            decoderConfig: {
              codec: 'avc1.64002a',
              codedWidth: 1080,
              codedHeight: 1080,
            },
          }
        : undefined
    );
  }

  muxer.finalize();
  assert.equal(writeError, null);

  const blob = acc.toBlob('video/mp4');
  const buf = new Uint8Array(await blob.arrayBuffer());
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);

  // Verify top-level MP4 boxes: ftyp -> mdat (with patched non-zero size) -> moov
  const readType = (offset: number) =>
    String.fromCharCode(buf[offset], buf[offset + 1], buf[offset + 2], buf[offset + 3]);

  const ftypSize = view.getUint32(0);
  assert.equal(readType(4), 'ftyp');

  const mdatSize = view.getUint32(ftypSize);
  assert.equal(readType(ftypSize + 4), 'mdat');
  assert.ok(mdatSize >= 15000, `Expected patched mdat size >= 15000, got ${mdatSize}`);

  const moovOffset = ftypSize + mdatSize;
  const moovSize = view.getUint32(moovOffset);
  assert.equal(readType(moovOffset + 4), 'moov');
  assert.equal(moovOffset + moovSize, buf.byteLength);
});
