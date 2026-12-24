# Breakthrough

Two players race pawns across an 8-by-8 board. With Python 3 installed,
run `python3 play.py` from this folder. No extra packages are needed.

X starts and moves toward rank 8; O moves toward rank 1. Enter a start and
destination such as `a2 b3`, or enter `q` to quit. A pawn moves one square
forward, straight or diagonally, into an empty square. It can also capture
an enemy one square diagonally forward, but not straight ahead.

The first pawn to reach its far rank wins. A player with no legal moves,
including a player whose last pawn has been captured, loses.
