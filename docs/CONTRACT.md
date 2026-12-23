# Contract shared by everyone working on this repo

Fictional wood-fired pizzeria "Brace Viva". Menu page (`index.html`) + restaurant page (`restaurant.html`).
Vite multi-page, vanilla JS modules, three r188, gsap (+ScrollTrigger), lenis. UI text in French.
Deployed under a sub-path on GitHub Pages: never use root-absolute URLs; load public files through
`import.meta.env.BASE_URL + 'models/...'`. No CDN or runtime network dependency.

## Quality bar
Client asked for "hyper-realistic Blender pizza", "pro animations", and the same quality on mobile.
Compare your output to a food photograph, not to other WebGL demos. Look at your own renders with the
Read tool, list what betrays them as CG, fix, repeat. Do not stop at the first version that works.

## File ownership (edit only yours)
- BASE     : blender/base*.py, public/models/base/, public/models/props/board.glb
- `models/props/peel.glb` (`blender/peel.py`): wooden peel that takes the pizza away on every change; blade centred on the origin, handle along +X, underside at y=0, blade 0.055 thick.
- VEGETAL  : blender/veg*.py, its files in public/models/toppings/
- DELI     : blender/deli*.py, blender/box.py, its files in public/models/toppings/, public/models/props/box.glb
- ENGINE   : src/stage/**, public/hdri/, dev page stage-dev.html
- UI       : index.html, src/ui/**, src/styles/**, src/main.js, public/favicon*
- FIRE     : restaurant.html, src/fire/**, blender/oven*.py, public/models/oven/
- Coordinator: everything else (src/data/pizzas.js, docs, package.json, vite.config.js). Ask for changes in your report.
Never run git or npm install directly; publish with scripts/publish.sh (see Publishing). three, gsap, lenis, vite, @gltf-transform/cli, playwright are there.

## 3D conventions (as seen in glTF / three: Y up)
- 1 unit = pizza radius (about 16 cm). Base bottom at y=0, centred on origin. Crust outer edge at r = 0.97..1.03,
  irregular; crust top about y 0.13..0.19; cheese surface about y 0.045..0.07, inside r = 0.80.
- `models/base/{margherita,rosso,bianco}.glb`: single mesh node `base`. UV0 = top side unrolled radially
  (distance to centre follows arc length of the profile, no overlap), underside in a small separate island.
  Textures baked in Cycles at 2048: baseColor, normal, ORM (occlusion R, roughness G, metallic B = 0).
  - margherita: a lot of glossy tomato sauce, few melted areas (mozzarella comes as separate topping)
  - rosso: tomato sauce mostly covered by melted browned mozzarella, sauce showing through
  - bianco: cream + mozzarella, no tomato, golden blisters
- `models/toppings/<name>.glb`: one GLB per ingredient holding variant nodes `<name>_a`, `<name>_b`, `<name>_c`
  (more allowed), sharing ONE texture set (1024, or 512 when tiny). Each variant at its own origin: resting centre
  at (0,0,0), rests on y=0, lying as it would on the pizza, TRUE relative scale. Node transforms applied (identity).
  Budget 1.5k-6k triangles per variant (they get instanced 5-40 times).
- `models/props/box.glb`: takeaway corrugated cardboard box, nodes `box_base` and `box_lid`; lid origin ON the hinge axis,
  rotation.x = 0 means CLOSED, rotation about local X opens it, declare the sign in your report. Inner width 2.15.
- `models/props/board.glb`: round wooden serving peel/board, top surface at y=0, radius about 1.25.
- Delivery: compress with `npx gltf-transform` (webp textures + meshopt geometry). Max: base 1.8 MB each, topping 220 KB each,
  props 500 KB each. Verify each final file by loading it back in three.js or gltf-transform inspect.
- `models/layouts/<pizzaId>.json` (made later by the coordinator, from the final assets):
  {"base":"rosso","contact":"textures/contact/<id>.webp","items":[{"n":"basil_a","ing":"basilic","p":[x,y,z],"q":[x,y,z,w],"s":1,"t":0.0..1.0}]}
  `t` = landing order. `contact` = greyscale occlusion on base UV0, multiplied in as toppings land.

## Stage API (ENGINE implements, UI consumes)
```js
import { createPizzaStage } from '/src/stage/index.js';
const stage = createPizzaStage(canvas, { quality:'auto'|'high'|'low', reducedMotion:boolean });
await stage.ready                    // env + core loaded
stage.show(id, { mode })             // mode 'table' | 'box'; plays the exit of the current one then the entrance. Interruptible at any time.
stage.setMode(mode)                  // same pizza, table <-> box with its own transition
stage.replay()
stage.highlight(ingredientId|null)   // lifts/lights that ingredient, dims the rest
stage.setExploded(bool)              // layers float apart
stage.setInsets({top,right,bottom,left})  // CSS px covered by UI; pizza is framed in what remains (animated)
stage.pause(); stage.resume(); stage.dispose()
stage.on('progress'|'phase'|'settled'|'hover'|'error', cb) -> unsubscribe   // phase: 'exit','base','toppings','steam','lid'
```
Canvas is TRANSPARENT; the coloured background is CSS owned by the UI. The canvas covers the whole viewport.

## Machine rules
4 CPU cores shared by six agents. Blender = `/home/user/bl/venv/bin/python script.py` (bpy 5.3 module, works, Cycles CPU).
Cap Cycles: `scene.render.threads_mode='FIXED'; threads=2`, use low samples + denoiser for looks, one render at a time.
Reference timing: 1024 bake at 32 spp about 12 s, 800px render at 32 spp about 9 s. The glTF exporter has no draco/meshopt: compress afterwards.
Lighting HDRIs (CC0, small): /home/user/bl/hdri/*.exr. Scratch files: /home/user/bl/<agent>/, never in the repo.
No internet textures: procedural only. Do not use paid generators (Higgsfield, OpenArt, Canva).
Browser checks: Playwright + Chromium is preinstalled (`require('playwright')`), WebGL is software (SwiftShader), slow but faithful:
use args ['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'], small sizes, deviceScaleFactor 1.
Use your own dev-server port: ENGINE 5181, UI 5182, FIRE 5183. Stop only processes you started.

## Publishing as you go
The client follows progress live at https://matngl.github.io/pizza-carte/avancement.html and gives feedback mid-way.
Publish at every meaningful, non-broken step (roughly every 15-20 min of work, first one as soon as something is visible):
`scripts/publish.sh <AGENT> <percent> "<short French message for the client>" --img <screenshot-or-render.png> -- <your own paths...>`
It locks, commits only your paths, checks the committed state builds, pushes to main; a push deploys. Honest percent and message:
say what is visible now and what is still wrong. Always attach a picture. Never pass other agents' paths, nor `.` or `-A`.
Exit 2 = committed but the build fails: fix if it is yours, else carry on, the next publish pushes it.
