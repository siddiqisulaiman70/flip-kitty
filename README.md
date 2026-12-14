# Flip Kitty

**Daycat by day. Nightbat by night.**

**Play now:** <https://siddiqisulaiman70.github.io/flip-kitty/>

A one-tap endless runner with a twist: tapping flips the whole world. Miso the
street cat becomes a neon nightbat, gravity reverses, and the city changes from
warm daylight to a purple neon night. Dodge rooftop obstacles on both sides,
collect fish coins, chain combos, and chase your best distance.

The whole game is two files — no build step, no dependencies, no external
assets. Works with mouse, touch, and keyboard.

## Play

Open `index.html` in a browser, or serve the folder:

```bash
python3 -m http.server 8080
# then visit http://localhost:8080
```

### Controls

| Action | Input |
| --- | --- |
| Flip the world | Tap / click anywhere, `Space`, `Enter`, `W`, `↑` |
| Pause / resume | `P`, `Esc`, or the pause button |
| Mute / unmute | `M` or the speaker button |

The game runs automatically; you only control when to flip.

## Features

- **World-flip core mechanic** — one tap swaps floor and ceiling, day and night,
  cat and bat
- **Readable two-lane design** — obstacles and fish coins telegraph the safe side
- **6 obstacle types** — crates, barriers, bins, pipes, signs, and AC units
- **5 collectible types** — fish coins build combo score, plus shield, magnet,
  slow motion, and extra-heart pickups
- **Combo multiplier** up to ×5, with a timer bar
- **Near-miss bonus** for skimming past an obstacle
- **Escalating speed and 3 difficulty tiers** with hand-authored patterns
- **Juice** — squash and stretch, full spin flips, particles, rings, screen
  shake, hit flash, procedural WebAudio sound effects
- **Responsive letterboxed canvas** (480 × 800 logical) that scales to any
  desktop or mobile screen
- **Local best score and mute setting** in `localStorage`
- Pause on tab blur, instant retry, no page reloads

## Files

```
index.html   shell, CSS, favicon, canvas
game.js      entire game
```

## Publish on GitHub Pages

1. Create a **public** repository named `flip-kitty` on GitHub.
2. From this folder:

   ```bash
   git init
   git add index.html game.js README.md .gitignore
   git commit -m "Flip Kitty v1.0"
   git branch -M main
   git remote add origin https://github.com/<USER>/flip-kitty.git
   git push -u origin main
   ```

3. In the repository: **Settings → Pages → Build and deployment**
   - Source: **Deploy from a branch**
   - Branch: **main**, folder: **/ (root)**
4. In a minute or two the game is live at:

   ```
   https://siddiqisulaiman70.github.io/flip-kitty/
   ```

Use that public URL as the play link in the YouTube Playables interest form.

## YouTube Playables notes

This build is a **playable prototype** without the Playables SDK. Once you get
access, the integration work is:

1. Load the SDK before `game.js`:

   ```html
   <script src="https://www.youtube.com/game_api/v1"></script>
   ```

2. Send the required lifecycle events: `ytgame.game.firstFrameReady()` once the
   first frame is drawn, then `ytgame.game.gameReady()` when input is accepted.
3. Respect SDK audio state (mute/unmute through the SDK as well as the in-game
   button), and pause/resume when the SDK or page asks.
4. Move `best` score and mute preference to `ytgame.game.loadData()` /
   `saveData()` (cloud save), with `localStorage` as a fallback.
5. Run the [Playables Test Suite](https://developers.google.com/youtube/gaming/playables/test_suite)
   on desktop, mobile web, Android, and iOS.
6. Submit the ZIP through the [Playables Developer Portal](https://www.youtube.com/playables_portal)
   (invite-only, early access).
7. Request access with the [interest form](https://docs.google.com/forms/d/e/1FAIpQLSdvdQ0lgIq2369aemj1O6w8R8FwGn9O5ARRGODDDUbVINCRJQ/viewform).

Docs: <https://developers.google.com/youtube/gaming/playables>

## Design notes

- **One input, two decisions.** Flipping both dodges and changes the palette;
  every tap is instantly readable.
- **Coins teach the mechanic.** Coin arcs sit on the safe side of each obstacle
  so new players learn the rhythm without a text tutorial.
- **Short runs, fast restart.** Death is one panel away from the next run.
- **No dead ends.** The speed curve caps at 560 px/s so the game stays hard but
  fair; patterns are hand-authored, never fully random.

## Roadmap

- Daily missions and a fish-coin shop for cat/bat skins
- A rare golden fish worth a big bonus
- Boss chase sequences every few thousand meters
- Gamepad support
- Playables SDK integration and cloud saves

---

Made for the YouTube Playables interest form. All rights reserved.
