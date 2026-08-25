# ANAGLYPH TEMPEST

A Tempest-style tunnel shooter rendered in true red/cyan anaglyph 3D. Ride the rim of a neon wireframe web, blast flippers before they reach you, and warp through hyperspace to the next level — with real stereoscopic depth the whole way down the tube.

![gameplay](screenshots/gameplay.png)

![warp](screenshots/warp.png)

## Requirements

- Red/cyan anaglyph 3D glasses
- Node.js 18+
- A browser with WebGL2

## Quick start

```bash
git clone https://github.com/jeromebanks/anaglyph-tempest.git
cd anaglyph-tempest
npm install
npm run dev
```

Open the printed URL (usually `http://localhost:5173`). `npm run build` produces a static bundle in `dist/` you can host anywhere.

> `npm install` downloads headless Chromium (~170 MB) for the browser test suite. To skip it: `PUPPETEER_SKIP_DOWNLOAD=1 npm install`.

## Controls

| Input | Action |
| --- | --- |
| Mouse move / &#9668; &#9658; / A D | Move claw around the rim |
| Left click / Space | Fire (hold for autofire) |
| Z | Superzapper — clears the web (once per level) |
| F | Fullscreen |
| P / M | Pause / Mute |
| Enter | Start |

## The game

- **Flippers** (gold) climb the lanes and hunt you at the rim — one touch kills
- **Tankers** (magenta) split into two flippers when shot
- **Spikers** (green) lay spike trails that block lanes and eat your shots
- **Fuseballs** (blue) hop the wires, invulnerable mid-hop, worth big points
- Clear the wave quota to warp to the next web: 10 shapes, escalating speed, level-clear bonus, extra life every 20,000 points

## How the 3D works

Every frame renders the scene twice from parallel off-axis cameras into separate render targets, then composites them in a fullscreen shader: left eye to the red channel, right eye to green+blue, with a convergence shift that pins the near rim at screen depth so the tunnel interior recedes behind it.

One subtlety worth knowing: tunnel geometry uses desaturated hues on purpose. A pure saturated cyan line is invisible to the red (left) eye, so it carries no stereoscopic information — both eyes need signal in every line for the parallax fringes to fuse into depth.

Tuning knobs:

- `eyeSeparation` / `zeroParallaxDepth` — stereo strength and convergence plane (`src/main.js`)
- `TUNNEL_DEPTH` — how deep the web recedes (`src/tunnel.js`)
- Warp phase timing — `updateWarp()` (`src/main.js`)

## Tests

The suite boots the real game in headless Chromium (SwiftShader GL) and asserts on live state:

```bash
npm test        # geometry smoke tests + browser boot, anaglyph, controls, warp
npm run soak    # 30s autonomous playthrough with screenshots to /tmp
```

- `test/smoke.test.mjs` — web geometry, angle-to-lane mapping for all 10 shapes
- `test/browser.test.mjs` — WebGL context, game boot, red/cyan channel presence in rendered pixels
- `test/controls.test.mjs` — mouse-angle rim mapping, click firing, keyboard fallback, fullscreen
- `test/warp.test.mjs` — drives a level clear and asserts all four warp phases

## Structure

```
src/
  main.js      game state machine, spawn director, warp sequence
  stereo.js    anaglyph twin-camera renderer + composite shader
  tunnel.js    web geometry, lane/arc math, angle-to-arc mapping
  shapes.js    the 10 level webs
  player.js    claw: rim sliding, firing
  enemies.js   flipper / tanker / spiker / fuseball AI
  bullets.js   player shots + spike trails
  effects.js   particle bursts
  audio.js     WebAudio synth SFX (no assets)
  input.js     keyboard state
test/          headless-browser verification suite
```

## Credits

Inspired by Atari's *Tempest* (1981). Built with [three.js](https://threejs.org/) and [Vite](https://vitejs.dev/).

## License

[MIT](LICENSE)
