# Breakthrough (browser edition)

Breakthrough is a modern abstract strategy game played on a carved walnut-and-sandstone board. Ivory and Obsidian each advance a phalanx of sixteen stones one square at a time, and the first to slip a stone onto the enemy's home row wins. This edition includes sliding moves, shattering captures, legal-move hints, a searching computer opponent, and an original Web Audio soundtrack.

## Play online

Play it in your browser: <https://breakthrough-web-one.vercel.app>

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

- **Mouse / touch:** click or tap one of your pieces. Cyan dots mark the squares it can move to, and red rings mark captures. Click a marked square to move, or click the selected piece again to cancel. Hovering a piece previews its moves.
- **Keyboard** (click the board or tab to it first):
  - Arrow keys move the dashed cursor.
  - Enter or Space selects the piece under the cursor, or moves the selected piece there.
  - Esc cancels the selection.
- **Opponent:** choose *Computer* or *Two players* (same device). Changing it starts a new game.
- **New game** restarts at any time. **Rules** shows or hides the rules.

## Audio

Music and sound effects begin after your first click, tap or key press, because browsers block sound until then. Use the **Music** and **Sound effects** checkboxes and the **Volume** slider to adjust them. These settings are saved in your browser. Audio pauses while the tab is hidden.

## Rules

- Each side starts with 16 pieces on its two home rows. Ivory starts at the bottom and moves first, and Obsidian starts at the top. The arrow on each piece shows its direction of travel.
- A piece moves one square forward, either straight or diagonally, into an empty square.
- Captures happen only diagonally forward, by moving onto an enemy piece. A straight move can never capture, and captures are never forced.

## How the game ends

You win by moving a piece onto your opponent's home row (the tinted far row) or by capturing all of their pieces. In the rare case that a player has no legal move on their turn, that player loses.

Each new game opens with an animated title reveal and a rising chime. When the game ends, a result banner sweeps in with a shimmer sound and fades after a few seconds; click the board or press a key to dismiss it sooner. With *reduce motion* on, the title reveal is skipped and the banner appears without animation.

## Computer opponent

When you play the computer, you play Ivory. The computer uses alpha-beta search three moves deep, trying captures first. It values advanced stones, stones one step from breaking through, defended stones, and a guarded home row. It always takes an immediate breakthrough and sees threats a couple of moves ahead. A little randomness keeps games varied.

## Accessibility

- The status line announces every move, using board coordinates a–h and 1–8, along with captures and the result, for screen readers.
- The game honours the *reduce motion* setting by making moves instant and turning off pulses and particles.
- The canvas redraws sharply on high-DPI screens and resizes with the window.
