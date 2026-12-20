# Build and animate an AIMPOP companion

A companion combines two Blender models, a live face and a small seat with a handle. The head and body files contain geometry and named joints. JavaScript controls the pose, so the same models can point, recoil, blink and react to a hit at any time.

[Open the 3D viewer](https://aimpop.vercel.app/viewer/) · [Run a companion in your own scene](#try-a-companion-in-its-own-scene) · [Edit in Blender](#edit-in-blender) · [Change a reaction](#change-a-reaction) · [Add a companion](#add-a-companion)

## Try a companion in its own scene

To inspect a pose without installing anything, open [Yuzu’s facepalm](https://aimpop.vercel.app/viewer/?id=0&pose=palm), turn on **Loop** and rotate the model to see how her wrist bends. **Copy link** saves the character ID and the pose key used by `actor.react()` in the URL. Try any of the six links in the table below.

To edit the code, run `npm ci` and `npm run dev` from the repository root. At the address Vite prints, open `/viewer/` for the [full viewer](../viewer/) or `/examples/companion.html?id=3` for a [minimal WebGL 2 example](../examples/companion.html) with Sora. Click the example canvas to cycle through gestures. You can also copy the following into a new HTML file next to the repository’s `index.html`.

```html
<!doctype html>
<meta charset="utf-8">
<title>AIMPOP character viewer</title>
<style>body { margin: 0; background: #d3f0ff } canvas { display: block }</style>
<script type="module">
  import * as THREE from 'three'
  import { studio, makePartner } from './src/partner.js'

  const scene = studio()
  const actor = await makePartner(0)
  scene.add(actor.group)
  actor.group.rotation.y = -.43
  const camera = new THREE.PerspectiveCamera(35, 1, 0.05, 40)
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
  document.body.append(renderer.domElement)

  function resize() {
    camera.aspect = innerWidth / innerHeight
    camera.position.set(0, 1.35, 7.8 / Math.min(1, camera.aspect))
    camera.updateProjectionMatrix()
    renderer.setSize(innerWidth, innerHeight)
  }
  resize()
  window.addEventListener('resize', resize)

  const poses = ['wave', 'palm', 'salute', 'shy', 'laugh']
  let next = 0
  renderer.domElement.onclick = () => actor.react(poses[next++ % poses.length])
  let last = performance.now()
  renderer.setAnimationLoop(ms => {
    actor.update(ms / 1000, Math.min(0.05, (ms - last) / 1000), { menu: true })
    last = ms
    renderer.render(scene, camera)
  })
</script>
```

For another Three.js project, bring over [partner.js](../src/partner.js), [face.js](../src/face.js), [foxtail.js](../src/foxtail.js), [optic.js](../src/optic.js) and [data.js](../src/data.js) together. Use the Three.js version from [package.json](../package.json). Serve the matching pair of GLBs under `/models/` or change the `load` helper in `partner.js` to your own asset base. A standalone character needs only its own pair. This minimal example omits the rifle, game logic, speech and sound.

| ID | Character | Head | Body | Try this pose |
| --- | --- | --- | --- | --- |
| 0 | Yuzu | [head0.glb](../public/models/head0.glb) | [body0.glb](../public/models/body0.glb) | [`palm`](https://aimpop.vercel.app/viewer/?id=0&pose=palm) |
| 1 | Nami | [head1.glb](../public/models/head1.glb) | [body1.glb](../public/models/body1.glb) | [`fluff`](https://aimpop.vercel.app/viewer/?id=1&pose=fluff) |
| 2 | Momo | [head2.glb](../public/models/head2.glb) | [body2.glb](../public/models/body2.glb) | [`rally`](https://aimpop.vercel.app/viewer/?id=2&pose=rally) |
| 3 | Sora | [head3.glb](../public/models/head3.glb) | [body3.glb](../public/models/body3.glb) | [`inspect`](https://aimpop.vercel.app/viewer/?id=3&pose=inspect) |
| 4 | Rei | [head4.glb](../public/models/head4.glb) | [body4.glb](../public/models/body4.glb) | [`smug`](https://aimpop.vercel.app/viewer/?id=4&pose=smug) |
| 5 | Mika | [head5.glb](../public/models/head5.glb) | [body5.glb](../public/models/body5.glb) | [`mask`](https://aimpop.vercel.app/viewer/?id=5&pose=mask) |

## Edit in Blender

| Editable scene | Generator | Where to start |
| --- | --- | --- |
| [heads.blend](../art/heads.blend) | [heads.py](../art/heads.py) | `hairbase` sets the palette and silhouette. `bangs` shapes the fringe. `fox`, `nami`, `momo`, `sora`, `rei` and `mika` add details. |
| [outfits.blend](../art/outfits.blend) | [outfits.py](../art/outfits.py) and [hands.py](../art/hands.py) | `outfit`, `arm`, `glove` and `leg` build the clothing and moving parts. The hand generator supplies the shape keys. |
| [weapon.blend](../art/weapon.blend) | [weapon.py](../art/weapon.py) | The construction pieces remain separate in the scene. The exporter joins them for the browser. |
| [support.blend](../art/support.blend) | [support.py](../art/support.py) | The player's glove, wrist, cuff and sleeve share the rifle's coordinate system. |

**Save hand edits in a separate file before running a generator.** A full run replaces its GLBs and corresponding Blender scene. The generators start with an empty scene and do not read edits from a saved `.blend`.

For a quick change, edit Yuzu's first color tuple in `hairbase`. It sets the base, shadow, tip and highlight colors using six-digit RGB hex strings. Run this with Blender 4.3.2 from the project root.

```sh
blender -b --factory-startup -P art/heads.py -- 0
npm run build
npm run preview
```

With indices after `--`, the head script writes only the selected GLBs and leaves `heads.blend` alone. Omit the indices to rebuild the whole head lineup. The other three scripts each regenerate their complete set. Run just the ones you changed.

```sh
blender -b --factory-startup -P art/heads.py
blender -b --factory-startup -P art/outfits.py
blender -b --factory-startup -P art/weapon.py
blender -b --factory-startup -P art/support.py
npm run build
```

### Exporting hand edits

The scripts export each character **before** arranging the lineup for display. In the saved scenes, heads have a position offset and names like `Yuzu_EarL`. Bodies have a parent empty, display poses and names like `Yuzu.UpperL`. Exporting the whole lineup can put the head off center or leave the arms motionless.

For small manual changes, import one source GLB from [public/models](../public/models) into an empty Blender scene. Edit its mesh in Edit Mode, preserve object origins and parent relationships, then export the selected hierarchy as binary glTF with +Y up, materials, normals and vertex colors. The Blender generators use the `Pigment` color attribute. Check for `COLOR_0` in the exported character mesh if it appears white. The runtime supplies the animation.

If you start from the lineup instead, isolate the character, restore the original pivot names and neutral transforms, and remove the lineup offset. Compare against the corresponding source GLB before replacing it. The packed files in `dist/models` are generated on every build.

## How the joints move

`makePartner(id)` places a moving doll and a seat under one group. The doll contains the body and a neck pivot around Y = 1.88. The head hangs from that pivot. The seat stays independent of the doll's lean. In Blender the face looks along −Y with +Z up. After export it looks along +Z with +Y up. The suffix `L` is camera-left when the character faces you.

| Joint or object | What to keep intact |
| --- | --- |
| `Head`, `EarL`, `EarR` | Keep each ear pivot where it meets the head. Some heads also have `Sprout`, `TailL` and `TailR`. |
| `UpperL` → `LowerL` → `HandL` | The shoulder starts at (−0.45, 0.8, 0.02) in Three.js. Both arm segments extend 0.52 units along local −Y. Mirror X for the right side. |
| `HandL` → `PalmL` and `HandR` → `PalmR` | The wrist carries the trim and props. The palm mesh includes the thumb and all four fingers. Preserve the shape key names on both sides. |
| `LegL` → `FootL` and the right pair | The boots follow the leg swing on jumps and landings. Check both soles against the rail. |

In [partner.js](../src/partner.js), `solve` normally uses two equal-length segments to place the wrist, bends the elbow outward and converts the target hand orientation into the forearm's local space. If you change arm lengths, update the solver's `0.52`, the rest length in `stretchSocket` and the `1.0395` reach limit together. For unequal segments, replace the equal-length triangle calculation.

## Shape the hands

![Mika gripping the rail, saluting and waving before and after the hand and hair changes](../reference/AIMPOP-Hands.jpg)

In [outfits.blend](../art/outfits.blend), select a coach’s `PalmL` or `PalmR` and open **Object Data Properties → Shape Keys**. Set all sliders to zero for the flat salute. Try one key at a time at 1.0. `Spread` opens the wave, `Relax` softens the fingers, `Grip` wraps the rail, `Fist` closes the palm and `Point` extends the index.

[hands.py](../art/hands.py) builds one closed mesh from the wrist to all five fingertips. Change the finger lengths in `cage`, the curl paths in `GRIP` and `FIST`, or the thumb path for one pose in `THUMB`. Keep the vertex order and face layout identical across poses. Run `art/outfits.py` in Blender to regenerate all six bodies. Both the WebGL and software renderers blend the exported poses.

**Tune the grip in two places.** The transverse bar in `makePerch` sits at Y = 0.18, Z = 0.603. The resting wrist targets start at (±0.375, 0.419, 0.611). The vertical gap lets the fingers curl around the bar. The code compensates for the doll's lean before solving the arms. If you move the bar, move both wrist targets by the same amount, then check pointing and the return from a reaction.

**Keep the salute straight.** Start at the index fingertip on the outer brow. In `solve`, the contact follows the moving head. Adjust `saluteDepth` for the coach’s forehead, then use `salutePlane` to set the palm angle. The solver works back from the fingertip to the wrist and elbow along one line. The sleeve stretches locally so the hand keeps its proportions. Compare [Mika’s salute](https://aimpop.vercel.app/viewer/?id=5&pose=salute) with [Nami’s bow and salute](https://aimpop.vercel.app/viewer/?id=1&pose=salute).

**Check the whole wave.** In [heads.py](../art/heads.py), `mika_tails` sweeps each ponytail outward and behind the shoulders. Keep its pivot at the ribbon. During the wave the shoulder advances, the head leans away and the hair swings back. The locks settle after the wrist drops. Loop [Mika’s wave](https://aimpop.vercel.app/viewer/?id=5&pose=wave) and rotate to inspect both the sleeve and fingertips. Run `npm run test:hands` after building to check all six coaches, including the sightline to the raised palm and sleeve.

## Animate a wearable prop

Play [Mika’s fox mask](https://aimpop.vercel.app/viewer/?id=5&pose=mask) on **Loop**. Rotate her a quarter turn to see how the ears clear her fringe. Select **Lucky paw** while the mask is down to check that it returns to its pin without snapping.

1. In [heads.py](../art/heads.py), `mika_mask` models the mask facing forward, then stores its tilted hairpin pose on `FoxMask`. Its child `FoxBell` pivots where the cord meets the mask. Keep both names in the [packer](../art/pack.mjs) when changing the mesh.
2. In [partner.js](../src/partner.js), `makeFoxMask` reads that rest pose. As `slide` runs from 0 to 1, the center moves to (0, −0.12, 1.15) in head coordinates, the rotation straightens and the mask grows to 1.86 times its original size. The extra forward offset peaks at 0.39 halfway through the move. Increase it for thicker bangs.
3. The bell responds to the change in `slide`. The spring pulls it back toward its hanging angle while damping settles the swing. A second cue, `peek`, plays 1.95 seconds into the viewer pose. The shorter in-game version leaves the shot clock running.
4. For [Lucky paw](https://aimpop.vercel.app/viewer/?id=5&pose=lucky), the wrist dips at 0.37 and 0.81 seconds, then the hands come together. If you retime those dips, change the two notes in [sound.js](../src/sound.js) as well.

## Animate a handheld prop

Open [Nami’s foxtail](https://aimpop.vercel.app/viewer/?id=1&pose=fluff), turn on Loop and drag to a side view. The camera stays put. Her hand moves toward you, the stem bends and the tuft gets larger as it reaches the lens.

* In [foxtail.js](../src/foxtail.js), `makeFoxtail` attaches a group to `HandR`. The grip starts at (0, −0.202, 0.126) in hand coordinates. Its local Y points through the thumb side of the fist. For another prop, keep that mount and replace the geometry above it.
* The tuft combines a tapered core with 1,480 seeded blades in one mesh. Seven short joints bend with progressively more delay. Try changing the 0.023 second delay per joint, then replay at a side angle. Both renderers use the same static mesh.
* In [partner.js](../src/partner.js), `fluff` controls the wrist, eyes and head. Passing `{ menu: true }` to `update` enables the long sweep. In play, a shorter swing keeps the tuft on the outside of the shoulder. Changing reactions hides it immediately. Use the optional `cue(name, pan)` callback for the swishes and the second syllable of [Ta-da!](https://aimpop.vercel.app/viewer/?id=1&pose=brag).
* Look up `TailR` on the **body** to wag Nami’s whale tail. The **head** has its own `TailR` and `TailL` for the two curls. Resolve each joint from its own model so the names stay unambiguous.

## Change a reaction

[reactions.js](../src/reactions.js) chooses a pose, line, sound and intensity. [partner.js](../src/partner.js) blends that pose into the body and face. For a first edit, replace a single entry in a character's `miss` pool with `['wince', 'I felt that one.']`. Reusing a known pose gives you the timing, hands, face and sound together.

To make a new pose, add its duration to `durations` for everyone or to the character’s own table in `timingsFor(id)`. Add its button label in [viewer.js](../viewer/viewer.js) and its icon in [glyphs.js](../viewer/glyphs.js). Compute its weight with `is('yourPose')`, then use that weight to drive the head, face and arm targets. Wrist rotations use the `YXZ` Euler order. Set `fold` near zero for open fingers or one for a fist. Set `extend` to one to free the index. Add a sound cue in [sound.js](../src/sound.js) or map the pose to an existing cue in `makeCoach`.

### Why the heads look blank in Blender

[face.js](../src/face.js) draws the eyes, eyebrows, cheeks and mouth on an 864 × 512 canvas. It caches the iris, updates the expression when it changes, and wraps the result around a curved mesh just above the skin. A separate mesh supplies the reaction symbol. In the minimal example above, replace the `actor.update(...)` line temporarily with this call to check the face in isolation.

```js
actor.face.update(ms / 1000, 1 / 60, {
  happy: 0.75, blush: 0.9, gazeX: -0.5, gazeY: 0.2
})
```

Run the normal actor update at least once first to position the neck. For a frozen body, add `actor.update(0, 0.05, { menu: true, still: true })` before the animation loop. The face profile controls the lash, brow and iris colors, eyelid lift and brow slope. The skin ellipsoid in `hairbase` has radii (1, 0.87, 0.93) in Blender. If the skin shape changes, update `shell()` as well. Its 0.006-unit clearance prevents flickering when the head turns.

## Fit the rifle and the player's hand

The AP-05 uses the center of the saddle as its origin. In Blender, −X points toward the muzzle and +Z points up. [weapon.glb](../public/models/weapon.glb) and [support.glb](../public/models/support.glb) share that origin. Keep the glove's local transform at identity when adding it to the rifle. To inspect the grip, import both into one empty scene without centering either object.

`makeGun()` attaches the support model and the [folding sight](../src/optic.js) to the rifle. The lobby hides the sleeve. The game shows it during play, so recoil and aim move the glove with the gun. Materials whose names begin with `Accent` receive the selected companion's `tone` color.

The muzzle is at (−4.15, 0, −0.418) in Blender and (−4.15, −0.418, 0) in Three.js. If the barrel changes length or height, update the flash anchor in [world.js](../src/world.js). The sight mount is at (−1.34, 0.337, 0) in Three.js. See [weapon framing](weapon-framing.md) for the camera, aim alignment and shoulder position.

## Add a companion

For a first fork, replacing an existing pair of GLBs in a local copy is the quickest way to test a new silhouette. For a permanent addition, **append** a new ID so saved scores and leaderboard rows keep referring to the original cast.

1. Add `head6.glb` and `body6.glb` for the next ID under `public/models`. For script-generated art, extend the name lists, dispatch functions, palettes, per-character dimensions and generation loops.
2. Append a profile to `cast` in [data.js](../src/data.js) and a matching event script to [reactions.js](../src/reactions.js). Give the actor a distinct response to a hit, miss, comeback and broken streak.
3. Extend the profile **and** indexed eye, mouth and accent tables in [face.js](../src/face.js). Update the portrait expression in [world.js](../src/world.js). Extend the voice and greeting tables in [sound.js](../src/sound.js) for a unique voice.
4. Selection wraps using `cast.length`. The [lobby](../src/style.css) and [viewer](../viewer/viewer.css) add columns automatically. Check portrait crops, labels and tap targets on a phone.
5. Extend `validPartner` in [shared/round.js](../shared/round.js). Both [session creation](../server/service.js) and replay use it to accept IDs 0–5. A change to gameplay timing, such as a new reaction that stops the clock, also needs matching logic in [play.js](../src/play.js) and the verifier.
6. Extend the cast-size checks in [test/reactions.mjs](../test/reactions.mjs) and [test/viewer.cjs](../test/viewer.cjs) and test the new ID through a full round. Check the existing coaches as well.

## Pack and verify

`npm run build` runs Vite and then [art/pack.mjs](../art/pack.mjs). The packer reads every source GLB, moves geometry off animated pivots onto child nodes, then welds and compresses the mesh with Meshopt. It checks each protected pivot's local matrix within 0.000001. When adding a moving part, extend the joint-name pattern in the packer and drive that pivot in `partner.js`. Otherwise the compression transform can interfere with the motion.

```sh
npm run build
node --test test/*.mjs
npm install --no-save --package-lock=false playwright
npx playwright install chromium
npm run test:viewer
MOTION=1 node test/framing.cjs capture-work/framing
```

Inspect the [resting grip](../reference/hip-fire.png), [jump](../reference/midair.png), [clear sight](../reference/sights.png) and [facepalm](../reference/facepalm.png). The framing test exercises Yuzu. For a different companion, select that character in the lobby and check the same poses manually. The production preview is especially useful for catching a joint that moves correctly before packing but jumps after compression.
