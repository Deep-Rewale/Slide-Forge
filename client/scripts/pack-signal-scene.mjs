// Point a single-atlas GLB at the shared Vite-managed WebP instead of shipping
// the same JPEG with every scene. Keep all quantized geometry and animations.
import { readFile, writeFile } from 'node:fs/promises';

const [source, destination] = process.argv.slice(2);
const glb = await readFile(source);
const manifestEnd = 20 + glb.readUInt32LE(12);
const manifest = JSON.parse(glb.toString('utf8', 20, manifestEnd));
const atlas = manifest.images[0];
if (manifest.images.length !== 1 || atlas.mimeType !== 'image/jpeg' || manifest.buffers.length !== 1) {
  throw new Error('Expected a single JPEG atlas in a single-buffer GLB');
}

const oldView = atlas.bufferView;
manifest.images[0] = { name: 'SlideForge signal atlas', uri: 'signal-atlas.webp' };
const changed = new Map();
const buffers = [];
let size = 0;
manifest.bufferViews = manifest.bufferViews.flatMap((view, i) => {
  if (i === oldView) return [];
  changed.set(i, buffers.length);
  const start = manifestEnd + 8 + (view.byteOffset ?? 0);
  const bytes = glb.subarray(start, start + view.byteLength);
  const aligned = Buffer.alloc(Math.ceil(bytes.length / 4) * 4);
  bytes.copy(aligned);
  buffers.push(aligned);
  const result = { ...view, byteOffset: size };
  size += aligned.length;
  return result;
});
for (const entry of manifest.accessors) {
  if (entry.sparse) throw new Error('Sparse accessors need remapping too');
  if (entry.bufferView !== undefined) entry.bufferView = changed.get(entry.bufferView);
}
manifest.buffers[0].byteLength = size;
const json = Buffer.from(JSON.stringify(manifest));
const padded = Buffer.alloc(Math.ceil(json.length / 4) * 4, ' ');
json.copy(padded);
const header = Buffer.alloc(20);
header.write('glTF');
header.writeUInt32LE(2, 4);
header.writeUInt32LE(28 + padded.length + size, 8);
header.writeUInt32LE(padded.length, 12);
header.write('JSON', 16);
const bin = Buffer.alloc(8);
bin.writeUInt32LE(size, 0);
bin.write('BIN\0', 4);
await writeFile(destination, Buffer.concat([header, padded, bin, ...buffers]));
