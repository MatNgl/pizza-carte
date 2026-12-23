// Éclairages (CC0, paquet @pmndrs/assets) en .exr, et modèles publiés décompressés pour Blender.
import fs from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { clearNodeTransform, dequantize } from '@gltf-transform/functions';
import { MeshoptDecoder } from 'meshoptimizer';
const BL = process.argv[2], H = 'node_modules/@pmndrs/assets/hdri/';
for (const f of fs.readdirSync(H).filter((f) => f.endsWith('.exr.js'))) {
  const b64 = fs.readFileSync(H + f, 'utf8').match(/base64,([A-Za-z0-9+/=]+)/)[1];
  fs.writeFileSync(`${BL}/hdri/${f.slice(0, -3)}`, Buffer.from(b64, 'base64'));
}
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const DELI = ['goat_cheese', 'gorgonzola', 'ham', 'mozzarella', 'parmesan', 'prosciutto', 'salami', 'tuna'];
const one = async (from, to) => {
  if (fs.existsSync(to)) return; // ne remplace jamais une source déjà travaillée
  const doc = await io.read(from);
  await doc.transform(dequantize());
  doc.getRoot().listExtensionsUsed().filter((e) => /meshopt|quantization/.test(e.extensionName)).forEach((e) => e.dispose());
  doc.getRoot().listNodes().forEach((n) => clearNodeTransform(n));
  await io.write(to, doc);
};
for (const f of fs.readdirSync('public/models/base').filter((f) => f.endsWith('.glb'))) await one(`public/models/base/${f}`, `${BL}/base/src/${f}`);
for (const f of fs.readdirSync('public/models/toppings').filter((f) => f.endsWith('.glb')))
  await one(`public/models/toppings/${f}`, `${BL}/${DELI.includes(f.slice(0, -4)) ? 'deli' : 'veg'}/src/${f}`);
console.log('modèles décodés');
