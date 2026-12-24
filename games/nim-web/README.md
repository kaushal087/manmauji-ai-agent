# Nim (browser edition)

Nim is an old strategy game about taking objects. Four rows of glowing crystals float against a starry sky. Players take turns removing crystals, and whoever takes the very last crystal wins. This edition includes animated crystals, sparkle effects, an original Web Audio soundtrack, and two computer opponents.

## Play online

Play it in your browser: <https://nim-web-gamma.vercel.app>

## Requirements

- A modern desktop or mobile browser, such as Chrome, Edge, Firefox or Safari.
- No installation, build step, server or internet connection is needed.

## How to run

Open `index.html` from this folder in your browser. On macOS, run this from the folder:

```sh
open index.html
```

You can also double-click the file.

## Controls

- **Mouse / touch:** hover over a crystal to preview a move, then click or tap it. You take that crystal and every crystal to its right in the same row.
- **Keyboard** (click the board or tab to it first):
  - ↑ / ↓ or keys 1–4 choose a row.
  - ← takes one more crystal and → takes one fewer. The preview shows the count.
  - Enter or Space takes the highlighted crystals.
- **Opponent:** choose *Computer (expert)*, *Computer (casual)* or *Two players* (same device). Changing the opponent resets the win tally and starts a new game.
- **New game** starts the next round. **Rules** shows or hides the rules.

## Audio

Music and sound effects begin after your first click, tap or key press, because browsers block sound until then. Use the **Music** and **Sound effects** checkboxes and the **Volume** slider to adjust them. These settings are saved in your browser. Audio pauses while the tab is hidden.

## Rules

- The game starts with rows of 1, 3, 5 and 7 crystals.
- On your turn, remove at least one crystal from exactly one row. You may take as many as you like from that row, including the whole row.
- Players alternate turns, and passing is not allowed.
- The first player alternates every game.

## How the game ends

The game ends when the last crystal is taken, and the player who took it wins. A win tally for the session appears below the board.

Each new game opens with an animated title reveal and a rising chime. When the game ends, a result banner sweeps in with a shimmer sound and fades after a few seconds; click the board or press a key to dismiss it sooner. With *reduce motion* on, the title reveal is skipped and the banner appears without animation.

## Computer opponents

- **Expert** uses the classic nim-sum strategy. It XORs the row sizes and always moves to a position with nim-sum zero when it can. When the computer moves first, the opening position already has nim-sum zero, so careful play can beat it.
- **Casual** plays the expert move about half the time and a random small move otherwise.

## Accessibility

- The status line announces every move and the result for screen readers.
- The game honours the *reduce motion* setting by turning off floating, twinkling and particle effects.
- The canvas redraws sharply on high-DPI screens and resizes with the window.
