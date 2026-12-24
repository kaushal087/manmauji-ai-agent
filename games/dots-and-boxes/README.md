# Dots and Boxes

Two players share a 4-by-4 grid of dots. With Python 3 installed, run
`python3 play.py` from this folder. No extra packages are needed.

X starts. Enter `h row column` to draw an edge rightward from that dot, or
`v row column` to draw one downward. For example, `h 1 1` draws the first
top edge. Dot coordinates start at 1. Enter `q` to quit.

If your edge completes one or two boxes, you claim them and take another
turn. Otherwise the turn passes. When every box is claimed, whoever
claimed more boxes wins.
