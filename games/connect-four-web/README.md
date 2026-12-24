# Four in a Row (browser edition)

A high-resolution browser version of the classic vertical connection game.
Glossy ruby and gold discs bounce into a lacquered board, winning lines
glow, and an original soundtrack plays while you think.

## Play online

Play it in your browser: <https://connect-four-web-murex.vercel.app>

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

- **Mouse:** move over a column to preview where your disc will land, then
  click to drop it.
- **Touch:** tap anywhere in a column.
- **Keyboard:** focus the board by clicking it or pressing Tab. Use ← and → to
  move the dashed column cursor, then Enter, Space, or ↓ to drop. Number keys
  1–7 drop straight into that column.
- **New game** starts over. **Rules** shows or hides the rules panel.
- **Opponent** switches between Computer and Two players. Changing it resets
  the score.

## Audio

The music and sound effects are synthesized live with the Web Audio API and
start after your first click, tap, or key press. Use the **Music** and
**Sound effects** checkboxes and the **Volume** slider. Your settings are saved
in the browser's local storage.

## Rules

- Ruby moves first, then players alternate.
- Choose a column that is not full; your disc falls to its lowest empty space.
- Four of your discs in a line horizontally, vertically, or diagonally wins.
- If all 42 spaces fill without a line of four, the game is a draw.

## Computer opponent

You play Ruby and the computer plays Gold. The computer looks six moves ahead
with alpha-beta search. It scores open three- and two-disc lines and control
of the centre column, takes immediate wins, and blocks your threats.

## How it ends

The game ends when a player connects four, which makes the winning discs glow
with a burst of light, or when the board is full. The status line names the
winner or announces a draw, and the score line keeps a running tally. Press
**New game** to play again.

Each new game opens with an animated title reveal and a rising chime. When the game ends, a result banner sweeps in with a shimmer sound and fades after a few seconds; click the board or press a key to dismiss it sooner. With *reduce motion* on, the title reveal is skipped and the banner appears without animation.
