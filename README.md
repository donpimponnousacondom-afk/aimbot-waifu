# AIMPOP!

**[Play the 30-second challenge](https://aimpop.vercel.app/) · [Open the 3D character viewer](https://aimpop.vercel.app/viewer/) · [Fork the project](https://github.com/donpimponnousacondom-afk/aimbot-waifu/fork) · [Run locally](#run-locally) · [Reuse the art](ATTRIBUTION.md)**

Pick one of six tiny coaches and try to hold a streak on a rooftop shooting range. Miss three times in a row with Yuzu and she takes matters into her own hands.

| Shoulder view · current build | Yuzu’s jump · earlier build |
| --- | --- |
| [![Yuzu hops aside as the reflex sight opens. Three misses earn a slap.](reference/AIMPOP-Shoulder.webp)](https://github.com/donpimponnousacondom-afk/aimbot-waifu/raw/refs/heads/main/reference/AIMPOP-Shoulder.mp4) | [![Early camera angle with a slow-motion replay of Yuzu jumping off the rifle.](reference/AIMPOP-Yuzu.webp)](https://github.com/donpimponnousacondom-afk/aimbot-waifu/raw/refs/heads/main/reference/AIMPOP-Yuzu.mp4) |
| [MP4 with sound · 9 seconds](reference/AIMPOP-Shoulder.mp4) | [MP4 with sound · 13 seconds](reference/AIMPOP-Yuzu.mp4) |

These are Chromium captures of the game. Select either animation for the full MP4. The earlier clip shows why we changed the camera. Look at how much of the stock is visible, then compare the space around the crosshair when Yuzu lands.

## Meet the coaches in 3D

The [character viewer](https://aimpop.vercel.app/viewer/) lets you play 21 shared reactions on each of the six coaches. Mika and Nami each have two extra reactions. No installation or missed shots required.

[Mika hides behind her mask](https://aimpop.vercel.app/viewer/?id=5&pose=mask) · [Yuzu facepalms](https://aimpop.vercel.app/viewer/?id=0&pose=palm) · [Nami dusts the lens](https://aimpop.vercel.app/viewer/?id=1&pose=fluff) · [Momo rallies](https://aimpop.vercel.app/viewer/?id=2&pose=rally) · [Sora inspects](https://aimpop.vercel.app/viewer/?id=3&pose=inspect) · [Rei looks smug](https://aimpop.vercel.app/viewer/?id=4&pose=smug)

* Drag or swipe to rotate, or turn on automatic rotation. Zoom with the wheel, a pinch or the + and − buttons. With the model focused, use the arrow keys to rotate and Home to reset.
* Pick a reaction, replay it or turn on **Loop**. Tap the speaker for sound. **Copy link** shares the selected coach and reaction.

### Mika’s lucky charm

[<img src="reference/AIMPOP-Mika.webp" width="328" alt="Mika slides a fox mask over her face, peeks out with a wink and beckons with her lucky paw.">](https://github.com/donpimponnousacondom-afk/aimbot-waifu/raw/refs/heads/main/reference/AIMPOP-Mika.mp4)

[Watch with sound](reference/AIMPOP-Mika.mp4) · [Fox mask](https://aimpop.vercel.app/viewer/?id=5&pose=mask) · [Lucky paw](https://aimpop.vercel.app/viewer/?id=5&pose=lucky) · [Wave](https://aimpop.vercel.app/viewer/?id=5&pose=wave) · [Salute](https://aimpop.vercel.app/viewer/?id=5&pose=salute)

Select Mika in the lobby and watch the bell when her mask pops back up. Tap her card again for a wish. [See how the mask and bell move](docs/models.md#animate-a-wearable-prop).

All six coaches share a [Blender hand mesh and six poses](docs/models.md#shape-the-hands). See [Mika before and after](reference/AIMPOP-Hands.jpg) for a close-up of the grip, salute and wave.

### Nami’s field experiment

[<img src="reference/AIMPOP-Nami.webp" width="328" alt="Nami watches a fuzzy foxtail, swishes it at the camera and gives a salute.">](https://github.com/donpimponnousacondom-afk/aimbot-waifu/raw/refs/heads/main/reference/AIMPOP-Nami.mp4)

[Watch with sound](reference/AIMPOP-Nami.mp4) · [Foxtail](https://aimpop.vercel.app/viewer/?id=1&pose=fluff) · [Ta-da!](https://aimpop.vercel.app/viewer/?id=1&pose=brag) · [Salute](https://aimpop.vercel.app/viewer/?id=1&pose=salute)

Pick Nami in the lobby and watch her try to clean your screen. Click her again for the tail wag. In a round, let the first target expire and she’ll try a shorter swish beside the rifle. [See how the hand and stem move together](docs/models.md#animate-a-handheld-prop).

## Run locally

Use Node.js 22 or newer and npm. The exported models are checked in, so you can play, change the code and inspect the characters without installing Blender or setting up a server account.

```sh
git clone https://github.com/donpimponnousacondom-afk/aimbot-waifu.git
cd aimbot-waifu
npm ci
npm run dev
```

Open the URL Vite prints. The local game saves personal bests in the browser. The **Offline** badge means the online leaderboard is unavailable. The range, all three difficulties and all six companions still work.

Open `/viewer/` on that same server for the full [character viewer](viewer/). For a minimal Three.js example you can adapt, open `/examples/companion.html?id=0` and click the canvas to cycle through gestures. Try IDs 0 through 4.

## Where to start on a fork

| I want to… | Open this first | A small experiment |
| --- | --- | --- |
| Change the weapon angle or right-click zoom | [Weapon framing guide](docs/weapon-framing.md) · [camera settings](src/framing.js) | Move the rifle farther away by changing `hip.z` to `-1.85`. Compare the visible stock against [hip fire](reference/hip-fire.png). |
| Put a character in my own Three.js scene | [Character guide](docs/models.md) · [standalone example](examples/companion.html) | Call `actor.react('palm')` after loading Yuzu. |
| Edit the mesh, coat, ears or glove | [Blender projects and generators](art/) · [model workflow](docs/models.md#edit-in-blender) | Open [support.blend](art/support.blend) and inspect how the thumb meets the handguard. |
| Give the coaches new reactions | [Decision rules](src/reactions.js) · [pose animation](src/partner.js) · [expressions](src/face.js) | Pair an existing pose with a new response to a broken streak. |
| Change the range or sound | [Rooftop scene](src/range.js) · [sound engine](src/sound.js) | Change the skyline or the pitch of a hit sound. |
| Create a drill or change scoring | [Round simulation](shared/round.js) · [gameplay](src/play.js) · [replay tests](test/round.mjs) | Change target lifetime, then run `npm test`. |
| Host my own leaderboard | [Deployment](#deploy-the-online-game) · [server](server/service.js) · [storage](server/storage.js) | Run the two-browser test against the in-memory store before deploying. |

## How the first-person view works

The rooftop and the foreground use separate perspective cameras. The range camera turns with the mouse. The foreground camera draws the rifle, glove and rider over it. That lets us move the stock outside the bottom-right corner while keeping the aim trainer’s field of view and scoring geometry consistent.

The key change was moving the receiver almost twice as close to the camera. We reduced the companion’s scale so she still fits above the rail. The support hand shares the rifle’s transform. Yuzu has her own seat, so she can leave the rifle without pulling the muzzle away from the target.

| Hip fire | Right-click in progress | Sight raised |
| --- | --- | --- |
| ![Gloved hand under the rifle](reference/hip-fire.png) | ![Yuzu clears the rail](reference/midair.png) | ![Bullseye centered in the open sight](reference/sights.png) |

Hold the right mouse button and the front post folds down as the reflex window rises. The range zooms to 1.58× over 195 ms. Release and the motion reverses in 160 ms. The [framing guide](docs/weapon-framing.md) explains the coordinate system, projection, convergence, jump arc and the alignment checks.

## How the companions work

Each companion combines a head and a body exported from Blender, a face drawn at runtime and named joints driven by JavaScript. The hand targets use inverse kinematics. A reaction selects a line, sound and pose, then the animation blends the eyes, mouth, ears, hands and torso into the new expression. The menu portraits, gameplay models and results screen all use the same characters.

The [model guide](docs/models.md) walks through editing and exporting each part, preserving pivots during compression and adding a new companion.

## Controls

* In Auto or Mouse look, turn with the mouse and left-click to fire. Hold the right button to bring up the reflex sight. Your companion jumps onto the side mount. Release to return to hip fire.
* Esc or P pauses. Resume preserves the view and requests mouse capture again. If capture is unavailable, mouse movement inside the window still turns the camera. The first shot can retry capture.
* For direct clicking with a stationary camera, choose Cursor / tap in Settings.
* On phones, tap the targets. The pause button is at the top right.
* Turn on music, change sensitivity, or soften impacts in Settings. The sound button mutes both effects and music.

## Training

Easy gives you large, stationary targets for 3.3 seconds. Normal targets drift for 2.1 seconds. Hard targets are smaller, move faster and last 1.45 seconds. Each hit earns 100 points, plus up to 50 for speed, 50 for a bullseye and up to 100 for consecutive hits. Misses and expired targets break the streak. Accuracy measures hits divided by shots fired. Expirations are tracked separately.

Click the selected card or the 3D companion in the loadout to try different reactions. Each companion responds to fast shots, double bullseyes, broken streaks, recoveries, missed shots and timeouts.

* Yuzu facepalms, threatens a slap and follows through on the third consecutive mistake. The timer stops until the camera returns to its previous aim.
* Nami tries to work out the math. Two bullseyes in a row can send her eyes spinning.
* Momo pumps her fists, counts streaks and celebrates comebacks.
* Sora adjusts her glasses and grades every shot. Her letter grades have no effect on points.
* Rei bets on the targets. Watch her start to sulk as the hits pile up.
* Mika lends you luck on a bullseye. After three mistakes in a row, she puts on her fox mask and denies seeing anything.

## Build a static site

After `npm ci`, build the browser bundle and preview it locally.

```sh
npm run build
npm run preview
```

Vite builds the game at `/` and the viewer at `/viewer/`, then [the mesh packer](art/pack.mjs) compresses the shared GLBs and checks the animation pivots. The [dist directory](dist/) is also checked in for static hosting. Serve it over HTTP. WebGL 2 provides full detail. A CPU renderer simplifies the lighting and scenery when WebGL is unavailable.

If you publish a fork, update the canonical URL and GitHub footer in [index.html](index.html) and the sharing metadata in both [the game](index.html) and [the viewer](viewer/index.html). Change the URL and repository in [package.json](package.json) too. Keep the credits for reused material.

## Online competition

The lobby shows the top three for the selected difficulty. Select the podium for the top 100, a presence breakdown and the public nickname editor. Pick a nickname before you play. Only the best verified positive score from each anonymous browser profile is ranked per difficulty. Later verified scores update the name even if the previous best stands. Accuracy breaks ties, followed by streak and earlier arrival. Clearing cookies or switching browsers starts a new profile.

The header adds 42 fictional range bots to the live count. Bots never submit scores. The live portion counts browser profiles with a recent validated game checkpoint, starting about five seconds into the round. The lobby refreshes every 12 seconds. Presence expires after 17.5 seconds of inactivity and clears on completion. Pauses, lost connections and caching can briefly affect the estimate.

The server issues a random seed and a signed ticket bound to a secure HTTP-only cookie. The client submits an append-only event history and a SHA-256 checksum covering the ticket, time, points and events every five seconds, then once at completion. The server verifies the ticket, previous prefix and elapsed time. It regenerates targets and calculates hits and points independently. After a successful check it signs the next ticket. The final confirmation includes a receipt and the player's best rank if available. Retried requests cannot add another score to the board. Unverified games retain local scoring.

These checks deter edited scores, changed histories and casual replay. An automated player can still produce plausible inputs. Names are public aliases and may be shared by multiple players. The store holds leaderboard entries, short-lived presence markers and retry metadata. Full shot histories are verified in memory. An anonymous profile cookie lasts up to a year.

## Deploy the online game

Create your own Vercel project and connect a private Vercel Blob store. The function needs `BLOB_READ_WRITE_TOKEN` and an independent, randomly generated `AIMPOP_SCORE_KEY` of at least 32 characters. Keep both in Vercel's server environment. Preview and production data use separate prefixes. A key rotation invalidates active tickets and profile cookies.

After `npm ci` and `npm run build`, stage a self-contained deployment in an unused directory. This keeps the Blender sources, tests, demos and video files out of the web root.

```sh
node art/stage.mjs release
```

Deploy the contents of release with the Other preset, default install step, no frontend build command and public as the static output. Include api, shared and server beside public. The function runs in Frankfurt. Each difficulty uses a private JSON object with conditional writes and retry on conflict. For a sustained high rate of simultaneous finishes, use a transactional database behind server/storage.js.

## Character workshop

The files in [art](art/) contain editable Blender models with mesh colors, named joints and material slots. The heads are intentionally blank in Blender. The runtime projects a procedural expression layer onto the curved face. The 3D reaction symbols and the portrait picker use the same live characters. No illustrated reference or pre-rendered portrait ships with the game.

To regenerate the meshes from the scripts, use Blender 4.3.2 from the project directory. Regeneration overwrites the corresponding .blend and .glb files. Back up hand edits first.

```sh
blender -b --factory-startup -P art/heads.py
blender -b --factory-startup -P art/outfits.py
blender -b --factory-startup -P art/weapon.py
blender -b --factory-startup -P art/support.py
npm run build
```

* art/pack.mjs compresses the exported GLBs into dist/models after Vite builds.
* src/face.js draws eyes, brows, cheeks and lips. src/partner.js drives IK, joint rotations, blinking and secondary motion.
* src/world.js composes the range, weapon view and model preview. src/range.js builds the arena.
* src/framing.js stores the camera, rifle and rider positions for hip fire and the sight. src/optic.js builds the folding reflex sight and retractable front post.
* art/support.blend uses the same saddle origin and axes as art/weapon.blend. Keep the glove attached to the rifle at the identity transform so the left hand follows recoil and aim. The lobby hides the sleeve and glove.
* src/play.js manages hits, target paths, timing, scoring, recoil and slap events.
* src/data.js contains difficulty parameters and character profiles. src/reactions.js pairs lines with gestures and sounds for each situation.
* src/sound.js synthesizes the music, weapon, UI and character sounds with Web Audio.
* src/main.js handles menus, records, session flow and settings.

## Reproduce the framing and run checks

The default desktop view uses a 60° vertical field of view and a separate 51° weapon camera. Holding right-click magnifies the range 1.58× over 195 ms and reduces angular sensitivity. Aiming always uses the same ray for the center of the sight and hit detection. The rider moves independently to clear targets.

After npm ci and npm run build, run the following from the project directory.

```sh
npm test
npm install --no-save --package-lock=false playwright
npx playwright install chromium
npm run test:viewer
npm run test:hands
npm run test:camera
npm run test:online
```

To check the rifle with Mika in the saddle, run `COACH=5 MOTION=1 node test/framing.cjs capture-work/mika-range`. It captures hip fire, the jump and the view through the sight. Each coach uses the same alignment checks.

The [viewer test](test/viewer.cjs) opens the production build in Chromium. It triggers all 130 coach and reaction combinations, checks rotation and playback controls, then opens a shared reaction link on a simulated phone.

The [hand test](test/hands.cjs) checks the grip, pointing finger, salute and wave on every coach. Run `npm run test:hands -- --source` to check fresh Blender exports before packing them.

The proof test compares three full rounds to the server replay. The online test uses two independent browser contexts, the actual HTTP handler and an in-memory storage adapter. It checks the public name, active count, verification receipt and podium without adding a test player to the real board.

The framing test places one fixed Easy target and drives the actual WebGL game in Chromium. The npm script writes hip-fire, facepalm and sight captures to `capture-work/desktop`. It checks the stock crop, wrist, muzzle, sight alignment and rider jump before firing a bullseye and returning to hip fire. Run `WIDTH=1330 HEIGHT=574 MOTION=1 node test/framing.cjs capture-work/wide` for the ultrawide view and midair frame. Set CHROMIUM to use a local browser executable. The camera test covers native capture, refusal, missing support, retry, direct clicks and aiming down sights. It simulates movement deltas during native capture to avoid a headless browser recentering artifact.

## Sharing and screenshots

[The live range](https://aimpop.vercel.app/) has static Open Graph and large card metadata. Its 1200 × 630 JPEG lives in public. The game itself renders the characters and the range in real time.

To retake the share screenshot, run these commands from the project directory after installing dependencies. The screenshot tool runs the same game renderer and facial animation in Chromium, with a tighter camera, the menu logo, comic accents and a depth of field effect. Only the screenshot session uses this framing.

```sh
npm install --no-save --package-lock=false playwright sharp
npx playwright install chromium
node art/capture-card.cjs
npm run build
```

Set CHROMIUM to the path to an existing Chromium executable to use that browser instead. For a new version of the card, update the JPEG filename in the capture script and the image URLs in `index.html` and `viewer/index.html` together.

## Record a gameplay or character clip

Install Playwright and its Chromium browser as described above. With a current build, FFmpeg and ffprobe on your path, run the following in a POSIX shell.

```sh
sh art/record.sh
```

The [capture script](art/capture-demo.cjs) opens a local, unranked round, fixes the target positions and advances the game clock at 30 frames per second. It plays the right-click sequence, fires a bullseye and triggers Yuzu’s slap. Change the mouse positions and shot frames there to direct another take. The [audio renderer](art/render-audio.cjs) plays the recorded sound events through the game’s Web Audio synthesizer. The result is `capture-work/AIMPOP-Shoulder.mp4`. The checked-in movies stay intact.

Run `sh art/record.sh mika` or `sh art/record.sh nami` for a square viewer clip. The [capture script](art/capture-character.cjs) hides the controls and advances a fixed clock. Edit `shots` to change the pose sequence and `accents` to time extra sound cues in seconds. The finished clip goes to `capture-work/AIMPOP-Mika.mp4` or `capture-work/AIMPOP-Nami.mp4`.

## License and credits

Original code and documentation use the [MIT License](LICENSE). Original artwork, Blender scenes, exported models, screenshots and videos use [Creative Commons Attribution 4.0](LICENSE-ART.txt). See [the attribution guide](ATTRIBUTION.md) for a credit line you can copy and [the bundled notices](public/notices.txt) for third-party terms.
