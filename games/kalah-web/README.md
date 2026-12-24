# Kalah (browser edition)

Kalah is a classic mancala sowing game. Pick up all the glass gems in one of your pits, drop them one at a time around a carved wooden board, and try to fill your store faster than your opponent. This edition includes animated gems, capture effects, an original Web Audio soundtrack, and a computer opponent.

## Play online

Play it in your browser: <https://kalah-web.vercel.app>

## Requirements

- A modern desktop or mobile browser, such as Chrome, Edge, Firefox or Safari.
- No installation, build step, server or internet connection is needed.

## How to run

Open `index.html` from this folder in your browser. On macOS you can run this from the folder:

```sh
open index.html
```

You can also double-click the file.

## Controls

- **Mouse / touch:** click or tap one of your glowing pits to sow it. A dashed ring shows where the last gem will land.
- **Keyboard** (click the board or tab to it first):
  - ← / → (or ↑ / ↓) move the highlight between your pits.
  - Enter or Space sows the highlighted pit.
  - 1–6 sow that pit directly, counted in sowing order from your side's first pit.
- **Opponent:** choose *Computer* or *Two players* (same device). Changing it starts a new game.
- **New game** restarts at any time. **Rules** shows or hides the rules.

## Audio

Music and sound effects begin after your first click, tap or key press, because browsers block sound until then. Use the **Music** and **Sound effects** checkboxes and the **Volume** slider to adjust them. These settings are saved in your browser. Audio pauses while the tab is hidden.

## Rules

- Each player owns six pits and one store. Every pit starts with four gems.
- Player 1 owns the near row: the bottom row, or the right column on narrow portrait screens. Player 1's store is at the end of that row. Player 1 moves first.
- On your turn, choose one of your non-empty pits. Its gems are sown one per pit counter-clockwise into the following pits and your own store. Your opponent's store is skipped.
- **Extra turn:** if your last gem lands in your own store, you move again.
- **Capture:** if your last gem lands in an empty pit on your side and the opposite pit holds gems, both pits go into your store.

## How the game ends

When all six pits on either side are empty, the game ends. Each player adds the gems left on their own side to their store. The player with more gems in their store wins; equal stores are a draw.

Each new game opens with an animated title reveal and a rising chime. When the game ends, a result banner sweeps in with a shimmer sound and fades after a few seconds; click the board or press a key to dismiss it sooner. With *reduce motion* on, the title reveal is skipped and the banner appears without animation.

## Computer opponent

When you play the computer, you are Player 1. The computer searches several moves ahead with alpha-beta minimax, takes extra turns into account, and tries to maximise its store lead over yours. A little randomness breaks ties, so games vary.

## Accessibility

- The status line below the board announces every move, capture, extra turn and result for screen readers.
- The game honours the *reduce motion* setting by turning off gem flight animations and particle effects.
- The board redraws sharply on high-DPI screens and resizes with the window.
