# Manmauji

A collection of board games for the browser, with high-resolution graphics,
animations, and original music and sound effects. The games were built by the
Manmauji Copilot agent.

## Play online

Open a link in any modern desktop or mobile browser. Nothing needs to be
installed.

| Game | Play |
|---|---|
| Breakthrough | <https://breakthrough-web-one.vercel.app> |
| Four in a Row | <https://connect-four-web-murex.vercel.app> |
| Dots and Boxes | <https://dots-and-boxes-web.vercel.app> |
| Fifteen Puzzle | <https://fifteen-puzzle-web.vercel.app> |
| Hex | <https://hex-web-sigma.vercel.app> |
| Kalah | <https://kalah-web.vercel.app> |
| Nim | <https://nim-web-gamma.vercel.app> |
| Peg Solitaire | <https://peg-solitaire-web.vercel.app> |
| Reversi | <https://reversi-web-tawny.vercel.app> |
| Neon Tic-Tac-Toe | <https://tic-tac-toe-web-peach.vercel.app> |

## How to play

- Click once on the page to turn on the music and sound effects. Browsers
  keep sound off until you interact with a page. The **Music** and **Sound
  effects** checkboxes and the **Volume** slider adjust the audio.
- Play with a mouse, touch, or keyboard. Open **Rules** in a game for its
  rules and controls.
- Where a game has two sides, choose a computer opponent or two players on
  the same device. **New game** (**New shuffle** in the Fifteen Puzzle)
  restarts at any time.

Each game's folder in [`games/`](games/) also has a `README.md` with its rules
and controls.

## Play offline

Open a game's `index.html` in a browser. On macOS, run this from the
repository root:

```sh
open games/hex-web/index.html
```

Replace `hex-web` with any folder ending in `-web`.

The folders without `-web` hold older terminal versions. To play one, run
this inside its folder (requires Python 3):

```sh
python3 play.py
```

## Running the agent

To have the Manmauji agent build more games, see
[docs/manmauji-agent.md](docs/manmauji-agent.md).
