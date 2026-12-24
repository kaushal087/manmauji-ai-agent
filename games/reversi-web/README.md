# Reversi (browser edition)

A high-resolution Reversi table with a polished wood frame, felt playing
surface, and obsidian and pearl discs. Captured discs flip in a ripple
outward from each move, and the table has its own original soundtrack. Play
against the computer or a friend on the same device.

## Play online

Play it in your browser: <https://reversi-web-tawny.vercel.app>

## Requirements

Any modern browser (Chrome, Edge, Firefox, or Safari) with JavaScript
enabled. No installation, internet connection, or build step is needed.

## Start

Open `index.html` in a modern browser. On macOS, from this folder:

```sh
open index.html
```

You can also double-click the file in Finder or File Explorer.

## Controls

- **Mouse:** glowing dots mark legal moves. Hover over one to preview the
  disc and ring every disc it would flip, then click to play.
- **Touch:** tap a glowing dot.
- **Keyboard:** focus the board by clicking it or pressing Tab. Use the arrow
  keys to move the dashed cursor and Enter or Space to place a disc.
- **New game** restarts. **Rules** shows or hides the rules panel.
- **Opponent** switches between Computer and Two players. Changing it starts a
  new game.

## Audio

The music and sound effects are synthesized in the browser with the Web Audio
API and start after your first click, tap, or key press. The effects cover
placing, flipping, passing, invalid moves, and the result. Use the **Music**
and **Sound effects** checkboxes and the **Volume** slider. Your choices are
saved in local storage.

## Rules

- Obsidian moves first. The game starts with two discs of each colour in the
  centre.
- A move must trap one or more straight lines of opposing discs between the
  new disc and another of your own. Lines can run in any of eight directions.
- All trapped discs flip to your colour.
- If you have no legal move, your turn passes automatically.
- The game ends when neither player can move. The player with more discs
  wins; equal counts are a draw.

## Computer opponent

You play Obsidian and the computer plays Pearl. The computer searches four
moves ahead with alpha-beta pruning. It values corners and edges, avoids the
squares next to empty corners, and tries to keep more legal moves than you.

## How it ends

When no legal moves remain for either side, the status line announces the
final count and winner, with a celebration for a win. The score line always
shows the current disc count. Press **New game** to play again.

Each new game opens with an animated title reveal and a rising chime. When the game ends, a result banner sweeps in with a shimmer sound and fades after a few seconds; click the board or press a key to dismiss it sooner. With *reduce motion* on, the title reveal is skipped and the banner appears without animation.
