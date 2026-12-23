// node blender/veg_pack.mjs name[:baseColorSize,normalSize,ormSize] ...   source GLB -> public/models/toppings (webp + meshopt, identity nodes)
// node blender/veg_pack.mjs --decode in.glb out.glb                       plain GLB for re-import in Blender
import { NodeIO, PropertyType } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression, EXTTextureWebP, KHRMeshQuantization } from '@gltf-transform/extensions';
import { dedup, prune, weld, reorder, dequantize } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';
import fs from 'fs';
import path from 'path';

const SRC = '/home/user/bl/veg/src', OUT = path.resolve(import.meta.dirname, '../public/models/toppings');
await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const args = process.argv.slice(2);

if (args[0] === '--decode') {
  const doc = await io.read(args[1]);
  await doc.transform(dequantize());
  for (const e of doc.getRoot().listExtensionsUsed()) if (['EXT_meshopt_compression', 'KHR_mesh_quantization', 'EXT_texture_webp'].includes(e.extensionName)) e.dispose();
  for (const t of doc.getRoot().listTextures()) { t.setImage(await sharp(t.getImage()).png().toBuffer()).setMimeType('image/png'); }
  await io.write(args[2], doc); process.exit(0);
}

const LIMITS = { mushroom: 252, chili: 214 };
for (const a of args) {
  const [name, sz] = a.split(':'); const [cs, ns, os] = (sz || '1024,1024,512').split(',').map(Number);
  const LIMIT = (LIMITS[name] || 212) * 1024;
  let q = { c: 86, n: 84, o: 72 }, size = 0, info;
  for (let it = 0; it < 14; it++) {
    const doc = await io.read(`${SRC}/${name}.glb`);
    await doc.transform(dedup({ propertyTypes: [PropertyType.MATERIAL, PropertyType.TEXTURE, PropertyType.ACCESSOR] }), weld(), prune(), reorder({ encoder: MeshoptEncoder, target: 'size' }));
    const root = doc.getRoot();
    for (const n of root.listNodes()) { const m = n.getMatrix(); if (m.some((v, i) => Math.abs(v - (i % 5 ? 0 : 1)) > 1e-6)) throw new Error('non identity node ' + n.getName()); }
    doc.createExtension(KHRMeshQuantization).setRequired(true);
    const done = new Set();
    for (const m of root.listMeshes()) for (const p of m.listPrimitives()) for (const sem of p.listSemantics()) {
      const acc = p.getAttribute(sem); if (done.has(acc)) continue; done.add(acc);
      const src = acc.getArray(); let out;
      if (sem === 'POSITION') { out = new Int16Array(src.length); for (let i = 0; i < src.length; i++) { if (Math.abs(src[i]) > 1) throw new Error('range'); out[i] = Math.round(src[i] * 8191.75) * 4; } }
      else if (sem === 'NORMAL') { out = new Int8Array(src.length); for (let i = 0; i < src.length; i++) out[i] = Math.round(src[i] * 127); }
      else if (sem === 'TEXCOORD_0') { out = new Uint16Array(src.length); for (let i = 0; i < src.length; i++) out[i] = Math.min(65535, Math.max(0, Math.round(src[i] * 4095.9375) * 16)); }
      else { p.setAttribute(sem, null); continue; }
      acc.setArray(out).setNormalized(true);
    }
    doc.createExtension(EXTTextureWebP).setRequired(true);
    for (const mat of root.listMaterials()) {
      const jobs = [[mat.getBaseColorTexture(), cs, { quality: q.c, effort: 6, smartSubsample: true }], [mat.getNormalTexture(), ns, { quality: q.n, effort: 6, smartSubsample: true }], [mat.getMetallicRoughnessTexture(), os, { quality: q.o, effort: 6 }]];
      for (const [t, s, o] of jobs) t.setImage(await sharp(t.getImage()).resize(s, s, { kernel: 'lanczos3' }).webp(o).toBuffer()).setMimeType('image/webp').setURI('');
    }
    doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
    const bin = await io.writeBinary(doc); size = bin.byteLength;
    info = { name, kb: +(size / 1024).toFixed(1), q, tex: root.listTextures().map((t) => `${t.getSize()?.[0]}:${(t.getImage().byteLength / 1024).toFixed(0)}KB`), tris: root.listMeshes().map((m) => m.getName() + ':' + m.listPrimitives().reduce((s, p) => s + p.getIndices().getCount() / 3, 0)) };
    if (size <= LIMIT) { fs.writeFileSync(`${OUT}/${name}.glb`, bin); break; }
    q = { c: q.c - 3, n: q.n - 5, o: q.o - 5 };
  }
  console.log(JSON.stringify(info));
  if (size > LIMIT) { console.error('TOO BIG', name); process.exitCode = 1; }
}
