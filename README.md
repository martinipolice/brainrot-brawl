# Martini's Brainrot Brawl

An open-source 1v1 pixel-art fighting game for the browser, starring the Italian brainrot memes. It has no install, no build step and no dependencies.

[![Play now](https://img.shields.io/badge/play-in_your_browser-ff3b5c)](https://martinipolice.github.io/brainrot-brawl/)
[![Pages](https://img.shields.io/github/deployments/martinipolice/brainrot-brawl/github-pages?label=pages)](https://github.com/martinipolice/brainrot-brawl/deployments)
![Version](https://img.shields.io/badge/version-1.9.1-ffde3b)
[![License: MIT](https://img.shields.io/badge/license-MIT-4d8b3a)](LICENSE)

![Tralalero Tralala, Tung Tung Tung Sahur, Bombardiro Crocodilo and Ballerina Cappuccina on Sunset Beach](img/og-image.png)

**[▶ Play it in your browser](https://martinipolice.github.io/brainrot-brawl/)**. It works on desktop, and on phones and tablets with on-screen controls.

## Features
- **Three modes:**
  - **Arcade:** beat the other three fighters, then a shadow copy of yourself, and see the ending.
  - **Versus CPU:** Easy, Normal or Hard.
  - **2 Players:** on one keyboard.
- **Four fighters:**
  - Tralalero Tralala
  - Tung Tung Tung Sahur
  - Bombardiro Crocodilo
  - Ballerina Cappuccina

  Each has their own special and a cinematic ultimate.
- **Fighting system:**
  - light, heavy and special attacks;
  - guarding by holding back, dashes, rush attacks and launchers;
  - L, L, H chains and special cancels;
  - an SP gauge, a SUPER meter and rage mode.
- **Six stages:** each reacts to the fight with swinging lanterns, cheering crowds, a bomber flyover, a falling chandelier, smashing crates and lightning.
- **Arcade feel:**
  - hitstop, screen shake, particles and tumbling KO physics;
  - a 320×180 palette-locked pixel look and an optional CRT filter.
- **Sound:**
  - all sound is synthesized live with the Web Audio API, with no audio files;
  - the music builds as the fight heats up;
  - an announcer in Japanese-accented or plain English.

## Controls
| | Player 1 | Player 2 |
|---|---|---|
| Move · jump | A D · W | ← → · ↑ |
| Guard | hold S or back | hold ↓ or back |
| Light · heavy · special | J K L | , . / (Numpad 1 2 3) |
| Ultimate (full SUPER) | K + L | . + / |

| Input (facing right) | Move |
|---|---|
| → → / ← ← | Dash / backstep |
| → + Heavy | Rush attack |
| ← + Heavy | Launcher |
| Light, Light, Heavy | Chain combo |

Other keys:
- Esc pauses, M mutes and C toggles the CRT filter.
- Light, Heavy or Special skips the ROUND call, ultimate cut-ins and the end-of-round tally.
- In menus, the arrows or WASD move and Enter or J selects.
- On phones and tablets, an on-screen pad controls Player 1: slide your thumb on the d-pad (diagonals work), tap L, H, S or ULT, and ❚❚ pauses. Play in landscape for the biggest view.

## Run it locally
The game is plain HTML, CSS and JavaScript modules. Browsers only load modules over HTTP, so serve the folder rather than opening `index.html` directly.

```bash
git clone https://github.com/martinipolice/brainrot-brawl.git
```

```bash
cd brainrot-brawl
```

```bash
python -m http.server 8000
```

Then open http://localhost:8000. Any static server works. Settings and the hi-score are saved in the browser's `localStorage`.

### Optional phone controls on a shared screen

The normal game above still needs no dependencies or build. For a shared monitor, you can run a separate [Controller+](https://github.com/controller-plus/sdk/tree/35e3a4132e9a8eced61333e1b179463ba9e55c09) launcher with Node 22+ and a trusted external SDK checkout. From the game folder, set up the SDK **next to** the game once:

```bash
git clone --depth 1 --branch v0.40.5 https://github.com/controller-plus/sdk.git ../sdk
(cd ../sdk && test "$(git rev-parse HEAD)" = 35e3a4132e9a8eced61333e1b179463ba9e55c09 && npm ci --omit=dev --ignore-scripts --no-audit --no-fund)
```

Run `node phones/serve.mjs ../sdk 192.168.1.23`, replacing the example with **this computer's private Wi-Fi IPv4 address**. Open http://127.0.0.1:8420 on the computer.

1. Choose **Phone controls → Open on Wi-Fi**. On the same trusted Wi-Fi, scan the code on the computer with your phone camera. Open it in a browser and tap **Skip** or use a nickname. No account or app needed.
2. Match the phone number, choose **Use P1** or **Use P2** on the computer, then **Done**. P1 plays Arcade and Versus CPU. For **2 Players**, pair both phones or leave either side on its keys. You can also press a button on a standard gamepad and assign it here.
3. Tap Start on the phone. Move through menus with the d-pad. Pick your fighter and, in Versus CPU, your opponent. Slide for diagonals, double-tap to dash, hold down or back to guard. Light, Heavy and Special also skip intros. Ultimate needs full SUPER. Start pauses or resumes. On a pad use the bottom, right, left and top buttons respectively for the four attacks.
4. A drop pauses play and keeps the seat for five minutes. Return in the same browser tab, lift your fingers and resume. Reopen **Phone controls** to change devices. **Use keys** frees a side, **Remove** frees a phone slot and changes the code. **Disconnect phones**, Exit or closing the game tab stops pairing. Stop the launcher with Ctrl+C.

Only **Open on Wi-Fi** loads the external SDK's Node host and its installed dependencies and starts the local HTTP/WebSocket controller service on port 8421. The game stays on loopback. The phone loads the SDK browser controller from the computer. The helper disables its usage counter and omits the game's web fonts. No public relay or short-code service is used. Keep the QR private. Nicknames, session tickets, controller status, inputs and private button layouts travel unencrypted on the LAN. The SDK shares a roster with joined phones. The fight runs on the computer. Keep the [SDK license and notices](https://github.com/controller-plus/sdk/blob/35e3a4132e9a8eced61333e1b179463ba9e55c09/LICENSE.md) with the separate checkout.

For a local check, use `127.0.0.1` in place of the Wi-Fi address. With the launcher running and Chromium or Chrome installed, run `node phones/test.mjs ../sdk` in another terminal. This runs the self-check and uses two simulated phone browsers. Use the ordinary static server to play without the launcher.

## Project structure
`index.html` loads `js/main.js` as an ES module, and that module imports everything else.

| Path | Contents |
|---|---|
| `js/main.js` | Entry point and the fixed 60 Hz game loop |
| `js/core/` | Constants, saved settings, shared state, helpers |
| `js/game/` | Fighters, roster, match flow, combat, effects |
| `js/stages/` | One file per stage: backdrop, ambient motion, reactions |
| `js/render/` | Canvas, shape helpers, pixel pass, camera, HUD |
| `js/audio/` | Mixer, sound effects, music, announcer |
| `js/input/` | Key maps, hotkeys, touch pad |
| `js/ai/cpu.js` | CPU opponent |
| `js/ui/` | Title, select, VS, ending, menus, screen flow |
| `js/tests/selftest.js` | Self-check |
| `css/` | Styles, one file per part of the page |

Shared state lives in the module that owns it, and other modules change it through setters such as `setGame()`. All art is drawn in code with canvas shapes; there are no sprite sheets.

## Contributing
Bug reports, ideas and pull requests are welcome. [Open an issue](https://github.com/martinipolice/brainrot-brawl/issues) to report a bug or suggest something.

For a pull request:
1. Keep it dependency-free and build-free.
2. Before you submit, run the self-check by opening `http://localhost:8000/#selftest` or calling `selfTest()` in the browser console. All 20 checks should pass.
3. If the change is visible to players, add a line to [CHANGELOG.md](CHANGELOG.md).

## AI disclosure
This game was built with Claude, Anthropic's AI, as a coding assistant. I directed the project. The game design, features, characters, stages, look and feel, and the approval of every change are mine. Most of the code was written by Claude under that direction, and I checked it in play.

## License
The code is under the [MIT License](LICENSE).

This is a fan-made parody. The characters are internet memes, redrawn here from scratch with canvas shapes, and are not owned by this project.
