# Peg Solitaire

A single-player puzzle on a triangular board. With Python 3 installed, run
`python3 play.py` from this folder. No extra packages are needed.

Every hole shows a number followed by `*` for a peg or `.` for an empty hole.
Type a starting hole and a landing hole, such as `4 1`, or type `q` to quit.
Jump along one of the triangle's three axes over one peg into an empty hole.
The jumped peg is removed. When no jumps remain, you win if exactly one peg
is left.
