# Dots and Boxes (browser edition)

This is the classic pencil-and-paper game on a glowing blueprint grid. Players take turns joining neighbouring dots with neon lines. Close the fourth side of a box to claim it and move again. This edition includes animated lines that draw themselves, boxes that pop into place, move previews, a chain-aware computer opponent, and an original Web Audio soundtrack.

## Play online

Play it in your browser: <https://dots-and-boxes-web.vercel.app>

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

- **Mouse / touch:** click or tap the gap between two neighbouring dots to draw that line. Hovering shows a dashed preview in your colour, and any box it would close lights up.
- **Keyboard** (click the board or tab to it first): arrow keys move the gold highlight to the nearest line in that direction, and Enter or Space draws it.
- **Opponent:** choose *Computer* or *Two players* (same device). Changing it starts a new game.
- **New game** restarts at any time. **Rules** shows or hides the rules.

## Audio

Music and sound effects begin after your first click, tap or key press, because browsers block sound until then. Use the **Music** and **Sound effects** checkboxes and the **Volume** slider to adjust them. These settings are saved in your browser. Audio pauses while the tab is hidden.

## Rules

- The board has 6 × 6 dots, which make 25 boxes. Player 1 is cyan and moves first. Player 2 (or the computer) is magenta.
- On your turn, draw one undrawn horizontal or vertical line between neighbouring dots.
- Completing the fourth side of a box claims it with your colour and symbol, and you must move again. One line can close two boxes.
- If your line closes nothing, the turn passes to your opponent.

## How the game ends

The game ends when all 60 lines are drawn. The player with more boxes wins. With 25 boxes, a standard game can't end in a tie.

Each new game opens with an animated title reveal and a rising chime. When the game ends, a result banner sweeps in with a shimmer sound and fades after a few seconds; click the board or press a key to dismiss it sooner. With *reduce motion* on, the title reveal is skipped and the banner appears without animation.

## Computer opponent

The computer always takes boxes that are ready to close. Otherwise it plays lines that don't hand you a third side. When every move gives something away, it picks the line that lets you take the fewest boxes in a row. It doesn't use advanced chain-sacrifice tricks, so you can beat it with chain control.

## Accessibility

- The status line announces each move, capture and the result for screen readers.
- The game honours the *reduce motion* setting by drawing lines and boxes instantly and turning off pulses and particles.
- The canvas redraws sharply on high-DPI screens and resizes with the window.
