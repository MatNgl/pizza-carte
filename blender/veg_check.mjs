// node blender/veg_check.mjs name... : size, winding (signed volume), flipped normals, open edges of the published GLBs
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import fs from 'fs';
await MeshoptDecoder.ready; const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
for (const n of process.argv.slice(2)) { const f=`/home/user/pizza-carte/public/models/toppings/${n}.glb`; const d = await io.read(f); console.log(n, (fs.statSync(f).size/1024).toFixed(1)+'KB', d.getRoot().listTextures().map(t=>t.getSize()[0]).join('/'));
 for (const nd of d.getRoot().listNodes()) { const p = nd.getMesh().listPrimitives()[0], P = p.getAttribute('POSITION'), N = p.getAttribute('NORMAL'), I = p.getIndices(); let v = 0, bad = 0; const a=[],b=[],c=[],na=[]; let lo=9,hi=-9; const e=new Map(); const key=i=>P.getElement(i,a).map(x=>Math.round(x*8191)).join();
  const K=[]; for(let i=0;i<P.getCount();i++){K.push(key(i)); lo=Math.min(lo,a[1]);hi=Math.max(hi,a[1]);}
  for (let i = 0; i < I.getCount(); i += 3) { const t=[0,1,2].map(k=>I.getScalar(i+k)); P.getElement(t[0],a);P.getElement(t[1],b);P.getElement(t[2],c);
   const u=b.map((x,k)=>x-a[k]),w=c.map((x,k)=>x-a[k]),x=[u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0]]; v+=(a[0]*x[0]+a[1]*x[1]+a[2]*x[2])/6; N.getElement(t[0],na); if(x[0]*na[0]+x[1]*na[1]+x[2]*na[2]<0)bad++;
   for(let k=0;k<3;k++){const p=K[t[k]],q=K[t[(k+1)%3]]; if(p===q)continue; const s=p<q?p+'|'+q:q+'|'+p; e.set(s,(e.get(s)||0)+(p<q?1:-1));} }
  let open=0; for(const x of e.values()) if(x) open++;
  if(v<0)process.exitCode=1; console.log('  ',nd.getName(),'tris',I.getCount()/3,'vol',v.toExponential(2),v<0?'INVERTED':'','badN',bad,'openEdges',open,'y',lo.toFixed(4),hi.toFixed(4)); } }
