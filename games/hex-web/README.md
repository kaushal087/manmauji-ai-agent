# Hex (browser edition)

Hex is the classic connection game played on a rhombus of hexagonal cells. Ruby tries to link the glowing top and bottom edges, and Sapphire tries to link the left and right edges. Every cell you take also blocks your opponent, and the game can never end in a draw. This edition includes faceted gem stones, placement ripples, an animated winning chain, three board sizes, a computer opponent, and an original Web Audio soundtrack.

## Play online

Play it in your browser: <https://hex-web-sigma.vercel.app>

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

- **Mouse / touch:** click or tap any empty cell to place your gem. Hovering shows a faint preview.
- **Keyboard** (click the board or tab to it first):
  - ↑ / ↓ move between rows.
  - ← / → move along a row.
  - Enter or Space places a gem in the highlighted cell.
- **Opponent:** choose *Computer* or *Two players* (same device). Changing it resets the win tally and starts a new game.
- **Board:** choose 7 × 7, 9 × 9 or 11 × 11. Changing it starts a new game.
- **New game** restarts at any time. **Rules** shows or hides the rules.

Moves are announced with coordinates. The letter is the column (a, b, c, … from the left) and the number is the row (1 at the top).

## Audio

Music and sound effects begin after your first click, tap or key press, because browsers block sound until then. Use the **Music** and **Sound effects** checkboxes and the **Volume** slider to adjust them. These settings are saved in your browser. Audio pauses while the tab is hidden.

## Rules

- Players alternate placing one gem on any empty cell. Ruby moves first. Gems never move and are never captured.
- Each cell touches up to six neighbours. Same-coloured gems on touching cells form a chain.
- Ruby owns the top and bottom edges, and Sapphire owns the left and right edges. The corner cells count for both players.
- This edition does not use the optional swap rule.

## How the game ends

The game ends as soon as a player links their two edges with one unbroken chain, and that player wins. The winning chain lights up. Hex can't end in a draw. A win tally for the session appears below the board.

Each new game opens with an animated title reveal and a rising chime. When the game ends, a result banner sweeps in with a shimmer sound and fades after a few seconds; click the board or press a key to dismiss it sooner. With *reduce motion* on, the title reveal is skipped and the banner appears without animation.

## Computer opponent

When you play the computer, you play Ruby and it plays Sapphire. It completes a winning chain if it can and blocks your immediate win. Otherwise it scores each empty cell by how much it shortens its own connection distance and lengthens yours. Distances are counted as the number of empty cells still needed. It favours cells on your shortest routes, two-bridge links to its own gems, and the centre. A little randomness keeps games varied. It plays a decent game but isn't a master, so strong patterns like ladders and edge templates can beat it.

## Accessibility

- The status line announces every move by coordinate, along with the result, for screen readers.
- The game honours the *reduce motion* setting by turning off placement ripples, pulses and particles, and showing the winning chain at once.
- The canvas redraws sharply on high-DPI screens and resizes with the window.
