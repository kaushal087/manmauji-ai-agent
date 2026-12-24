# Fifteen Puzzle (browser edition)

This is the classic sliding-tile puzzle. Numbered tiles together form one aurora-over-mountains picture, and you slide them back into order using the single gap. This edition offers three board sizes, smooth sliding animation, a move counter and timer, best scores saved for each size, and an original Web Audio soundtrack.

## Play online

Play it in your browser: <https://fifteen-puzzle-web.vercel.app>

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

- **Mouse / touch:** click or tap any tile in the same row or column as the gap. That tile, and any tiles between it and the gap, slide over. Hovering highlights the tiles that would move.
- **Keyboard** (click the board or tab to it first): each arrow key slides the tile next to the gap in that direction. For example, ↑ moves the tile below the gap up, and ← moves the tile to the right of the gap left.
- **Size:** choose 4 × 4 (classic 15), 3 × 3 (8 puzzle) or 5 × 5 (24 puzzle). Changing the size deals a new shuffle.
- **New shuffle** starts a new puzzle. **Rules** shows or hides the rules.

## Audio

Music and sound effects begin after your first click, tap or key press, because browsers block sound until then. Use the **Music** and **Sound effects** checkboxes and the **Volume** slider to adjust them. These settings are saved in your browser. Audio pauses while the tab is hidden.

## Rules

- Only a tile next to the gap can slide into it. A multi-tile slide counts as one move per tile.
- The goal is to order the tiles left to right and top to bottom (1, 2, 3, …), with the gap in the bottom-right corner.
- Tiles already in their home cell have a gold edge.
- Every shuffle is made of random legal slides from the solved picture, so it can always be solved.

## How the game ends

The puzzle ends when every tile is home. The board shows **SOLVED** with a celebration, and the status line reports your moves and time. The timer starts with your first move. Your best result for each size, with fewest moves first and time as the tie-breaker, is saved in your browser and shown below the board.

Each new game opens with an animated title reveal and a rising chime. When the game ends, a result banner sweeps in with a shimmer sound and fades after a few seconds; click the board or press a key to dismiss it sooner. With *reduce motion* on, the title reveal is skipped and the banner appears without animation.

## Accessibility

- The status line announces each move and the final result for screen readers.
- The game honours the *reduce motion* setting by making slides instant and turning off pulses, shine and particles.
- The canvas, including the tile artwork, redraws sharply on high-DPI screens and resizes with the window.
