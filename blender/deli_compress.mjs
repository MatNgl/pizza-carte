// node deli_compress.mjs in.glb out.glb budgetKB [maxTexture] [qualityMax]
// WebP textures + meshopt. Positions stay float (rounded) so that every node keeps an identity transform.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { dedup, prune, quantize, reorder, weld, textureCompress } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';
import fs from 'node:fs';
const [, , src, dst, budget = '215', size = '1024', qmax = '88'] = process.argv;
await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
let out, q = +qmax;
for (; q >= 40; q -= 4) {
  const doc = await io.read(src);
  for (const a of doc.getRoot().listAccessors()) if (a.getType() === 'VEC3' && a.getComponentType() === 5126) {
    const arr = a.getArray(); for (let i = 0; i < arr.length; i++) arr[i] = Math.round(arr[i] * 16384) / 16384; a.setArray(arr);
  }
  const S = [+size, +size];
  await doc.transform(dedup(), weld(), quantize({ pattern: /^(NORMAL|TEXCOORD_\d)$/, quantizeNormal: 10, quantizeTexcoord: 12 }),
    reorder({ encoder: MeshoptEncoder }), prune(),
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: S, slots: /^baseColor/, quality: q, effort: 80 }),
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: S, slots: /^normal/, quality: Math.min(92, q + 4), effort: 80 }),
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: S, slots: /^(metallic|occlusion)/, quality: Math.max(40, q - 15), effort: 80 }));
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  out = await io.writeBinary(doc);
  if (out.byteLength <= +budget * 1024) break;
}
fs.writeFileSync(dst, out);
const doc = await io.readBinary(out);
const tex = doc.getRoot().listTextures().map((t) => `${t.getName()} ${t.getSize()} ${(t.getImage().byteLength / 1024).toFixed(0)}KB`);
console.log(`  -> ${dst} ${(out.byteLength / 1024).toFixed(1)} KB (q${q}) nodes ${doc.getRoot().listNodes().map((n) => n.getName())} | ${tex.join(' | ')}`);
