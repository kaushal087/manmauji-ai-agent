# Kalah

Two players share a terminal. With Python 3 installed, run `python3 play.py`
from this folder. No extra packages are needed.

Player 1 starts. Enter a number from 1 to 6 to pick a nonempty pit on your
side, or `q` to quit. Sow its stones one per pit around the board, including
your own store but skipping the opponent's store. Ending in your store
earns an extra turn. Ending in a previously empty pit on your side captures
that stone and the opposite pit's stones if that opposite pit is nonempty.

When either side has no stones in its pits, the other player adds the
stones still on their side to their store. The larger store wins; equal
stores are a draw.
