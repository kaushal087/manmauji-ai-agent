# Peg Solitaire (browser edition)

This is the classic single-player jumping puzzle on the English 33-hole cross board. Glass marbles sit in a round green stone board. You jump them over one another, and each captured marble rolls into the groove around the edge. Try to finish with just one. This edition includes smooth jump arcs, hints for legal targets, unlimited undo, a saved best result, and an original Web Audio soundtrack.

## Play online

Play it in your browser: <https://peg-solitaire-web.vercel.app>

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

- **Mouse / touch:** click or tap a marble to pick it up, and its legal landing holes glow. Click a glowing hole to jump. Click the raised marble again to put it down. Hovering a marble previews its jumps.
- **Keyboard** (click the board or tab to it first):
  - Arrow keys move the dashed cursor between holes.
  - Enter or Space picks up the marble under the cursor or jumps the raised marble to the cursor.
  - U (or Backspace) undoes the last jump, and Esc puts the raised marble down.
- **Start:** *Classic* begins with the centre hole empty. *Random empty hole* picks a different starting gap each game. Changing it starts a new game.
- **New game**, **Undo** and **Rules** buttons sit in the toolbar.

## Audio

Music and sound effects begin after your first click, tap or key press, because browsers block sound until then. Use the **Music** and **Sound effects** checkboxes and the **Volume** slider to adjust them. These settings are saved in your browser. Audio pauses while the tab is hidden.

## Rules

- A move jumps one marble straight up, down, left or right over a neighbouring marble into the empty hole directly beyond. The jumped marble is removed.
- Diagonal moves and moves without a jump are not allowed.
- Only marbles that have a legal jump can be picked up.

## How the game ends

The game ends when no jump is possible anywhere on the board. Your result is the number of marbles left. Two or fewer gets a celebration, and one marble in the centre is the master's finish. The fewest marbles you have left is saved for each start option and shown below the board. Undo works even after the game ends, so you can explore other lines.

Each new game opens with an animated title reveal and a rising chime. When the game ends, a result banner sweeps in with a shimmer sound and fades after a few seconds; click the board or press a key to dismiss it sooner. With *reduce motion* on, the title reveal is skipped and the banner appears without animation.

## Accessibility

- The status line announces each pick-up, jump, undo and the final result for screen readers.
- The game honours the *reduce motion* setting by making jumps instant and turning off pulses and particles.
- The canvas redraws sharply on high-DPI screens and resizes with the window.
