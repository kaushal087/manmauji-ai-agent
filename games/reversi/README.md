# Reversi

Two players share a terminal. With Python 3 installed, run `python3 play.py`
from this folder. No extra packages are needed.

X starts. Enter a row and column (1-8), for example `3 4`, or enter `q` to
quit. Legal moves are marked `+`. Placing a disc must trap at least one
straight line of opposing discs between your new disc and one already on
the board. All trapped lines flip to your mark. If you have no move, your
turn is skipped. When neither side can move, the side with more discs
wins; equal counts are a draw.
