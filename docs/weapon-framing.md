# Framing a first-person weapon

The player should see the top of the rail, a supporting hand under the forearm and a clear target. At rest the receiver fills the lower right. Hold the right mouse button to bring the sight to the center. Yuzu jumps clear and lands on the side mount. Release to reverse the move.

| Hip fire | Halfway through the jump |
| --- | --- |
| ![The glove supports the rifle below the crosshair](../reference/hip-fire.png) | ![Yuzu clears the rail as the window rises](../reference/midair.png) |
| **Aiming down sights** | **After a miss** |
| ![The target and sight share the center of the screen](../reference/sights.png) | ![Yuzu facepalms while the player keeps aiming](../reference/facepalm.png) |

## What changed the silhouette

The earlier camera could see too much of the magazine and stock. Rotating the barrel alone left the whole rifle hanging in the frame. The fix was to move the saddle, the point where Yuzu sits, from `z = -3.12` to `-1.61` and raise it from `y = -0.745` to `-0.248`. The nearer receiver now extends out of frame. Reducing the rider scale from `0.306` to `0.154` kept her apparent size similar at roughly half the distance.

For a first experiment, change only `hip.z` in [src/framing.js](../src/framing.js) to `-1.85` and reload the range. Look at how much more of the stock enters the frame. Restore `-1.61` before tuning the other axes.

## Which camera to change

[The renderer](../src/world.js) draws the rooftop with `gameCam`, clears the depth buffer and draws the foreground with `fps`. The two cameras share an aspect ratio. A third camera, `preview`, frames the spinning lobby model.

| Goal | Start here | What to watch |
| --- | --- | --- |
| Change how much of the rifle fits | `weaponFov` (51° vertical) | A larger angle makes the foreground smaller. |
| Move the shoulder | `hip.x`, `hip.y`, `hip.z` | In camera space, +X is right, +Y is up and the view looks down −Z. |
| Resize the rifle and glove together | `hip.rifle` (0.735), `sights.rifle` (0.688) | The companion has a separate scale. |
| Resize the open sight in the frame | `sights.eyeDistance` (2.62) | Greater distance gives a smaller opening. |
| Change the barrel angle | `hip.convergence` (6.49), `sights.convergence` (7.12) | These depths control where the visible bore meets the aim ray. |
| Change aim timing | `raiseSeconds` (0.195), `releaseSeconds` (0.16) | Try a quick press and release halfway through the jump. |

The range uses a 60° vertical field of view, an eye height of 1.65 and a maximum zoom of 1.58×. If you change those, update `cameraView`, `project` and the zoom limits in [shared/round.js](../shared/round.js) as appropriate. The browser and the score verifier both use that geometry. You can adjust the entire foreground independently.

## How the barrel follows the reticle

1. [src/play.js](../src/play.js) turns the range camera with mouse movement. The reticle stays at the center in mouse look, even if pointer lock fails. **Cursor / tap** keeps the camera still and uses the pointer or tap location. Right-click aiming is available in mouse look.
2. In `render()`, the foreground camera converts the aim position to a 3D point. For normalized coordinates `u, v` with +Y up, depth `d` and aspect `a`, set `h = d × tan(weaponFov × π / 360)`. The point is `(u × h × a, v × h, −d)`. Mouse look uses `(0, 0)`.
3. The renderer subtracts the platform position, applies its inverse rotation and divides by its scale. This expresses the point relative to the moving saddle. Yaw turns the barrel toward it. Pitch accounts for the bore sitting 0.418 units below the saddle. The muzzle flash and tracer use that same model.
4. At full aim, the renderer solves the platform height and depth from the sight mount so its center lies on the reticle. [src/optic.js](../src/optic.js) folds the front post into the rail while lifting the reflex window. The aperture stays empty. The game's reticle is the only dot.

The key distinction is **alignment versus scoring**. The muzzle can appear below the crosshair while the projected barrel line passes exactly through it. The game scores the aim ray against the target plane using `shotDistance()`. Moving the muzzle flash to the crosshair would hide the offset without improving accuracy.

## Tune Yuzu's seat

1. Start with `hip.seatX = 0.028` and `hip.seatY = 0.104` in platform coordinates. Check both boot soles, the riser and the grip during idle and recoil. If you raise the seat considerably, extend the riser geometry in `viewport()` too.
2. Hold right-click. The side mount moves toward `sights.seatX = 1.15` with a width cap. `sights.seatY = -0.735` is a camera-space landing height. The renderer compensates for the raised rifle when computing the local offset.
3. Adjust the arc in `perch.set(...)`. The jump weight `4 × ads × (1 − ads)` peaks halfway through the eased aim transition and returns to zero at either end. Reduced motion removes the arc. [src/partner.js](../src/partner.js) handles the landing, ears, legs and the separate lunge that leaves the seat behind.
4. Try a target on the right, then three misses. If Yuzu blocks the target, inspect `dodgeGoal` in `play.js` and `scoot` in `world.js`. They move the companion independently of the bore.

**A width cap can make an edit look ineffective.** Before sway, the horizontal offset is `min(hip.x, 0.365 × aspect)`. At 16∶9 that is about 0.649, so increasing the default 0.765 has no effect there. Below an aspect of 1.33 the renderer also lowers and shrinks the foreground. Test a wide window and a portrait phone before settling on a value.

## Fit another model

Keep the saddle at the origin in both [weapon.blend](../art/weapon.blend) and [support.blend](../art/support.blend). In Blender the muzzle points along −X, +Z is up and the supporting side is −Y. The glTF export maps Blender `(x, y, z)` to Three.js `(x, z, −y)`.

| Anchor | Three.js local coordinates | Where to update it |
| --- | --- | --- |
| Muzzle | `(-4.15, -0.418, 0)` | `flash.position` in [world.js](../src/world.js) |
| Open sight center | `(-1.34, 0.337, 0)` | `sight.position` in [partner.js](../src/partner.js) |
| Supporting wrist | `(-1.848, -1.237, 0.793)` | `W` in [support.py](../art/support.py) and the probe in [framing.cjs](../test/framing.cjs) |

Keep the bore and sight on local `z = 0` for the current pitch calculation. Attach the glove to the rifle at identity so both follow recoil. For a different barrel length, also adjust the front post in `optic.js` and the stock probe in the framing test. Rebuild after exporting. The browser test prefers compressed meshes in `dist/models` when they exist.

## Verify the result

Run these commands from the repository root with Node.js 22+ and a POSIX shell. They write new captures under `capture-work/`, leaving the checked-in references intact.

```sh
npm ci
npm install --no-save --package-lock=false playwright
npx playwright install chromium
npm run build
MOTION=1 node test/framing.cjs capture-work/desktop
WIDTH=1330 HEIGHT=574 MOTION=1 node test/framing.cjs capture-work/wide
WIDTH=960 HEIGHT=720 MOTION=1 node test/framing.cjs capture-work/tablet
node test/camera.cjs
node test/proof.cjs
```

[The framing test](../test/framing.cjs) uses a fixed Easy target. On the 1440 × 900 reference run the muzzle appeared about 45 pixels right and 42 pixels below center. The test reports these offsets in screen heights. It checks the stock crop, wrist, jump, return and projected barrel line. At full aim both the bore line and sight center must pass within 0.05 CSS pixels of the crosshair.

If only the photos fail after a refactor, check the source replacements in the test. They inject the clock, target and measurement probes into one browser tab. [The camera test](../test/camera.cjs) covers pointer lock, denied capture, retry and free cursor input. [The proof test](../test/proof.cjs) checks scoring against server replay.
