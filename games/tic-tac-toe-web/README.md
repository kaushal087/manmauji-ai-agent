# Neon Tic-Tac-Toe (browser edition)

A glowing, high-resolution take on the classic three-in-a-row game, with
animated marks, a light-trail win line, particle celebrations, and an
original generated soundtrack. Play a friend on the same device or take on
the computer.

## Play online

Play it in your browser: <https://tic-tac-toe-web-peach.vercel.app>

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

- **Mouse:** hover over a square to preview your mark, then click to place it.
- **Touch:** tap an empty square.
- **Keyboard:** click or Tab to the board. Use the arrow keys to move the dashed
  cursor and Enter or Space to place a mark. Number keys 1–9 pick a square
  directly, numbered left to right and top to bottom.
- **New game** starts a fresh round. **Rules** shows or hides the in-game rules.
- **Opponent** switches between Computer (hard), Computer (easy), and
  Two players. Changing it resets the score.

## Audio

Music and sound effects are generated in the browser with the Web Audio API
and start after your first click, tap, or key press. Use the **Music** and
**Sound effects** checkboxes and the **Volume** slider. Your choices are saved
in the browser's local storage for next time.

## Rules

- X always moves first; players alternate placing marks in empty squares.
- Three of your marks in a row, column, or diagonal wins.
- If all nine squares fill with no line, the round is a draw.

## Computer opponent

Against the computer you play X and it plays O. **Hard** searches every
possible continuation and never loses, so the best you can do is a draw.
**Easy** takes wins and blocks threats most of the time but sometimes
misses them, and otherwise prefers the centre or a random square.

## How it ends

The round ends when someone completes a line, which is drawn across the
board with a celebration, or when the board fills for a draw. The status
line announces the result and the score line tracks wins and draws.
Press **New game** to play again.

Each new game opens with an animated title reveal and a rising chime. When the game ends, a result banner sweeps in with a shimmer sound and fades after a few seconds; click the board or press a key to dismiss it sooner. With *reduce motion* on, the title reveal is skipped and the banner appears without animation.
